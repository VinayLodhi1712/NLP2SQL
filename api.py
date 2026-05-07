from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from graph import graph
import sqlite3
import pandas as pd
import io
from session_manager import SessionManager, generate_schema_from_df, generate_suggested_queries

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

class QueryRequest(BaseModel):
    query: str
    page: int = 1
    page_size: int = 10

class UploadQueryRequest(BaseModel):
    session_id: str
    query: str
    table_name: str
    page: int = 1
    page_size: int = 10

@app.get("/")
def root():
    return {"status": "NL2SQL API running"}

@app.post("/query")
def run_query(request: QueryRequest):
    try:
        # Track which agents completed
        completed_agents = []
        failed_agent = None

        # Use stream to track agent progress
        agent_order = [
            "router",
            "filter_check", 
            "sql_generator",
            "sql_validator",
            "fuzzy_match",
            "sql_executor"
        ]

        result = graph.invoke({
            "user_query": request.query,
            "domain": None,
            "sql_query": None,
            "final_query": None,
            "error": None,
        })

        rows = []
        columns = []
        total_rows = 0

        if not result["error"] and result["sql_query"]:
            conn = sqlite3.connect("text2sql.db")
            try:
                df = pd.read_sql_query(result["sql_query"], conn)
                total_rows = len(df)
                columns = df.columns.tolist()
                start = (request.page - 1) * request.page_size
                end = start + request.page_size
                rows = df.iloc[start:end].values.tolist()
                completed_agents = agent_order  # all passed
            except Exception as e:
                result["error"] = str(e)
                # SQL executor failed
                completed_agents = agent_order[:-1]
                failed_agent = "sql_executor"
            finally:
                conn.close()
        else:
            # Find which agent failed based on what state we have
            if result.get("domain") is None:
                failed_agent = "router"
                completed_agents = []
            elif result.get("sql_query") is None:
                failed_agent = "sql_generator"
                completed_agents = ["router", "filter_check"]
            else:
                failed_agent = "sql_executor"
                completed_agents = agent_order[:-1]

        return {
            "domain": result["domain"],
            "sql_query": result["sql_query"],
            "columns": columns,
            "rows": rows,
            "total_rows": total_rows,
            "page": request.page,
            "page_size": request.page_size,
            "total_pages": max(1, -(-total_rows // request.page_size)),
            "error": result["error"],
            "success": result["error"] is None,
            "completed_agents": completed_agents,
            "failed_agent": failed_agent,
        }

    except Exception as e:
        return {
            "error": str(e),
            "success": False,
            "completed_agents": [],
            "failed_agent": "router"
        }

@app.post("/create-session")
def create_session():
    """Create a new session for file uploads"""
    session_id = SessionManager.create_session()
    return {"session_id": session_id}

@app.post("/upload-file")
async def upload_file(session_id: str, file: UploadFile = File(...)):
    """Upload and parse CSV or XLSX file"""
    try:
        # Check file type
        if not file.filename.endswith(('.csv', '.xlsx', '.xls')):
            raise HTTPException(status_code=400, detail="Only CSV and XLSX files are supported")
        
        # Read file
        contents = await file.read()
        
        try:
            if file.filename.endswith('.csv'):
                df = pd.read_csv(io.BytesIO(contents))
            else:  # xlsx or xls
                df = pd.read_excel(io.BytesIO(contents))
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Error reading file: {str(e)}")
        
        # Get table name from filename
        table_name = file.filename.rsplit('.', 1)[0].lower().replace(' ', '_')
        
        # Store in session
        SessionManager.store_dataframe(session_id, table_name, df)
        
        # Generate schema
        schema = generate_schema_from_df(df)
        SessionManager.set_schema(session_id, schema)
        
        # Generate suggested queries
        suggested = generate_suggested_queries(table_name, schema)
        SessionManager.set_suggested_queries(session_id, suggested)
        
        return {
            "success": True,
            "table_name": table_name,
            "row_count": len(df),
            "columns": schema["columns"],
            "column_types": schema["column_types"],
            "suggested_queries": suggested
        }
    
    except HTTPException as e:
        raise e
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }

@app.get("/session/{session_id}/schema")
def get_session_schema(session_id: str):
    """Get schema and suggested queries for uploaded data"""
    schema = SessionManager.get_schema(session_id)
    suggested = SessionManager.get_suggested_queries(session_id)
    
    if not schema:
        raise HTTPException(status_code=404, detail="Session not found or no data uploaded")
    
    return {
        "schema": schema,
        "suggested_queries": suggested
    }

@app.post("/query-upload")
def query_uploaded_data(request: UploadQueryRequest):
    """Query uploaded data using natural language"""
    try:
        df = SessionManager.get_dataframe(request.session_id, request.table_name)
        
        if df is None:
            return {
                "error": f"Table '{request.table_name}' not found in session",
                "success": False
            }
        
        # Create temporary in-memory SQLite database
        import tempfile
        conn = sqlite3.connect(":memory:")
        df.to_sql(request.table_name, conn, index=False, if_exists="replace")
        
        # Run query through agent pipeline
        # For now, we'll need to modify the agents to work with in-memory db
        # This is a simplified version - you may need to adjust
        try:
            result = graph.invoke({
                "user_query": request.query,
                "domain": request.table_name,
                "sql_query": None,
                "final_query": None,
                "error": None,
            })
            
            rows = []
            columns = []
            total_rows = 0
            
            if not result["error"] and result["sql_query"]:
                try:
                    df_result = pd.read_sql_query(result["sql_query"], conn)
                    total_rows = len(df_result)
                    columns = df_result.columns.tolist()
                    start = (request.page - 1) * request.page_size
                    end = start + request.page_size
                    rows = df_result.iloc[start:end].values.tolist()
                except Exception as e:
                    result["error"] = str(e)
            
            conn.close()
            
            return {
                "domain": result.get("domain"),
                "sql_query": result.get("sql_query"),
                "columns": columns,
                "rows": rows,
                "total_rows": total_rows,
                "page": request.page,
                "page_size": request.page_size,
                "total_pages": max(1, -(-total_rows // request.page_size)) if total_rows > 0 else 1,
                "error": result.get("error"),
                "success": result.get("error") is None,
            }
        except Exception as e:
            conn.close()
            return {
                "error": str(e),
                "success": False
            }
    
    except Exception as e:
        return {
            "error": str(e),
            "success": False
        }