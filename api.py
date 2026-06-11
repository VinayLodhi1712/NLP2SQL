"""
api.py — FastAPI backend for NL2SQL
Endpoints:
  POST /create-session           → create a new session
  POST /upload-schema            → upload a SQLite .db file
  POST /upload-file              → upload CSV / XLSX file
  POST /query                    → query the default e-commerce DB (no session)
  POST /query-session            → query an uploaded DB via session
  GET  /schema/{session_id}      → get tables/columns for uploaded DB
  GET  /history/{session_id}     → get query history for session
  GET  /health                   → health check
"""
import os
import io
import uuid
import shutil
import sqlite3
import tempfile
import pandas as pd

from fastapi import FastAPI, File, UploadFile, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional, List

from graph import run_query
import session_manager as sm

# ── App setup ──────────────────────────────────────────────────────────────

app = FastAPI(
    title="NL2SQL API",
    description="Multi-agent Natural Language to SQL system powered by LangGraph",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "*"],
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=True,
)

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
DEFAULT_DB_PATH = "text2sql.db"
DEFAULT_PAGE_SIZE = 10

# ── Request / Response models ──────────────────────────────────────────────

class QueryRequest(BaseModel):
    user_query: str = Field(..., description="Natural language question")
    page: int = Field(1, ge=1)
    page_size: int = Field(DEFAULT_PAGE_SIZE, ge=1, le=200)

class SessionQueryRequest(BaseModel):
    session_id: str = Field(..., description="Session ID from /create-session")
    user_query: str = Field(..., description="Natural language question")
    page: int = Field(1, ge=1)
    page_size: int = Field(DEFAULT_PAGE_SIZE, ge=1, le=200)


# ── Helpers ────────────────────────────────────────────────────────────────

def _paginate_results(db_path: str, sql: str, page: int, page_size: int):
    """Execute SQL on a DB file and return paginated rows."""
    conn = sqlite3.connect(db_path)
    try:
        df = pd.read_sql_query(sql, conn)
        total_rows = len(df)
        columns = df.columns.tolist()
        start = (page - 1) * page_size
        end = start + page_size
        rows = df.iloc[start:end].values.tolist()
        total_pages = max(1, -(-total_rows // page_size))
        return columns, rows, total_rows, total_pages, None
    except Exception as e:
        return [], [], 0, 1, str(e)
    finally:
        conn.close()


def _build_response(
    result: dict,
    db_path: str,
    page: int,
    page_size: int,
    session_id: Optional[str] = None,
):
    """Build a standardised API response dict from a graph result."""
    error = result.get("error")
    sql = result.get("sql_query") or result.get("final_query")
    explanation = result.get("explanation")
    confidence = result.get("confidence", "medium")
    domain = result.get("domain")

    columns, rows, total_rows, total_pages, exec_error = [], [], 0, 1, None

    if not error and sql:
        columns, rows, total_rows, total_pages, exec_error = _paginate_results(
            db_path, sql, page, page_size
        )
        if exec_error:
            error = exec_error

    # Determine which agents completed (for frontend pipeline visualization)
    agent_pipeline = ["router", "filter_check", "sql_generator", "sql_validator",
                      "fuzzy_match", "sql_executor", "result_explainer"]
    retry_count = result.get("retry_count", 0)

    # Persist to history
    if session_id:
        sm.add_history_entry(
            session_id=session_id,
            user_query=result.get("user_query", ""),
            sql_query=sql,
            columns=columns,
            rows=rows,
            total_rows=total_rows,
            explanation=explanation,
            confidence=confidence,
            error=error,
            domain=domain,
        )

    return {
        "success": error is None and sql is not None,
        "domain": domain,
        "sql_query": sql,
        "explanation": explanation,
        "confidence": confidence,
        "columns": columns,
        "rows": rows,
        "total_rows": total_rows,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "error": error,
        "retry_count": retry_count,
        "agent_pipeline": agent_pipeline,
    }


# ── Endpoints ──────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    return {"status": "ok", "version": "2.0.0"}


@app.get("/")
def root():
    return {
        "message": "NL2SQL API v2.0 — Multi-agent Natural Language to SQL",
        "docs": "/docs",
    }


# ── Session management ─────────────────────────────────────────────────────

@app.post("/create-session")
def create_session():
    """Create a new upload session."""
    session_id = sm.create_session()
    return {"session_id": session_id}


# ── File uploads ───────────────────────────────────────────────────────────

@app.post("/upload-schema")
async def upload_schema(session_id: str = Query(...), file: UploadFile = File(...)):
    """
    Upload a SQLite .db file. The system introspects it automatically.
    Returns schema preview and LLM-generated suggested queries.
    """
    if not file.filename.endswith(".db"):
        raise HTTPException(status_code=400, detail="Only SQLite .db files are supported here. For CSV/XLSX use /upload-file")

    if not sm.session_exists(session_id):
        raise HTTPException(status_code=404, detail="Session not found. Call /create-session first.")

    try:
        contents = await file.read()

        # Save to a temp file
        tmp_dir = tempfile.mkdtemp(prefix="nl2sql_")
        db_path = os.path.join(tmp_dir, f"{session_id}_{file.filename}")

        with open(db_path, "wb") as f:
            f.write(contents)

        # Verify it's a valid SQLite file
        try:
            conn = sqlite3.connect(db_path)
            conn.execute("SELECT name FROM sqlite_master WHERE type='table' LIMIT 1;")
            conn.close()
        except Exception:
            raise HTTPException(status_code=400, detail="File does not appear to be a valid SQLite database.")

        # Build session
        sm.ingest_sqlite(session_id, db_path, file.filename)
        kb = sm.get_kb(session_id)
        schema = sm.get_schema(session_id)

        # Generate LLM-powered suggestions
        suggestions = sm.generate_suggested_queries_llm(kb, GROQ_API_KEY)
        sm.set_suggested_queries(session_id, suggestions)

        return {
            "success": True,
            "session_id": session_id,
            "source_file": file.filename,
            "schema": schema,
            "suggested_queries": suggestions,
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")


@app.post("/upload-file")
async def upload_file(session_id: str = Query(...), file: UploadFile = File(...)):
    """
    Upload a CSV or XLSX file. Converts to SQLite automatically.
    Returns schema preview and suggested queries.
    """
    if not file.filename.endswith((".csv", ".xlsx", ".xls")):
        raise HTTPException(status_code=400, detail="Only CSV and XLSX files are supported. For SQLite use /upload-schema")

    if not sm.session_exists(session_id):
        raise HTTPException(status_code=404, detail="Session not found. Call /create-session first.")

    try:
        contents = await file.read()

        if file.filename.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(contents))
        else:
            df = pd.read_excel(io.BytesIO(contents))

        # Use filename without extension as table name
        table_name = file.filename.rsplit(".", 1)[0].lower().replace(" ", "_").replace("-", "_")

        sm.ingest_dataframe(session_id, table_name, df, file.filename)
        kb = sm.get_kb(session_id)
        schema = sm.get_schema(session_id)

        suggestions = sm.generate_suggested_queries_llm(kb, GROQ_API_KEY)
        sm.set_suggested_queries(session_id, suggestions)

        return {
            "success": True,
            "session_id": session_id,
            "source_file": file.filename,
            "table_name": table_name,
            "row_count": len(df),
            "schema": schema,
            "suggested_queries": suggestions,
        }

    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")


# ── Query endpoints ────────────────────────────────────────────────────────

@app.post("/query")
def query_default(request: QueryRequest):
    """
    Query the bundled e-commerce SQLite database using natural language.
    No session required.
    """
    try:
        result = run_query(user_query=request.user_query)
        return _build_response(result, DEFAULT_DB_PATH, request.page, request.page_size)
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "sql_query": None,
            "columns": [],
            "rows": [],
            "total_rows": 0,
            "page": request.page,
            "page_size": request.page_size,
            "total_pages": 1,
        }


@app.post("/query-session")
def query_session(request: SessionQueryRequest):
    """
    Query an uploaded database using natural language.
    Requires a session_id from /create-session with a file already uploaded.
    """
    if not sm.session_exists(request.session_id):
        raise HTTPException(status_code=404, detail="Session not found.")

    db_path = sm.get_db_path(request.session_id)
    kb = sm.get_kb(request.session_id)

    if not db_path or not kb:
        raise HTTPException(status_code=400, detail="No database uploaded for this session. Call /upload-schema or /upload-file first.")

    try:
        result = run_query(
            user_query=request.user_query,
            session_id=request.session_id,
            session_kb=kb,
            session_db_path=db_path,
        )
        return _build_response(
            result, db_path, request.page, request.page_size,
            session_id=request.session_id,
        )
    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "sql_query": None,
            "columns": [],
            "rows": [],
            "total_rows": 0,
            "page": request.page,
            "page_size": request.page_size,
            "total_pages": 1,
        }


# ── Info endpoints ─────────────────────────────────────────────────────────

@app.get("/schema/{session_id}")
def get_schema(session_id: str):
    """
    Return the table/column tree for an uploaded database.
    Useful for the schema explorer UI component.
    """
    if not sm.session_exists(session_id):
        raise HTTPException(status_code=404, detail="Session not found.")

    schema = sm.get_schema(session_id)
    if not schema:
        raise HTTPException(status_code=400, detail="No database uploaded for this session.")

    suggested = sm.get_suggested_queries(session_id)
    return {
        "schema": schema,
        "suggested_queries": suggested,
    }


@app.get("/history/{session_id}")
def get_history(session_id: str):
    """
    Return all past queries and results for a session (newest first).
    """
    if not sm.session_exists(session_id):
        raise HTTPException(status_code=404, detail="Session not found.")

    history = sm.get_history(session_id)
    return {
        "session_id": session_id,
        "total_queries": len(history),
        "history": history,
    }


@app.get("/schema/default/tables")
def get_default_schema():
    """
    Return the schema of the bundled e-commerce database.
    Used by the frontend to show the 'Use Demo Database' option.
    """
    from kb_builder import build_kb_from_sqlite
    kb = build_kb_from_sqlite(DEFAULT_DB_PATH)
    # Use the public build_schema method via session_manager module
    schema = sm.build_schema_summary(kb)
    return {"schema": schema}