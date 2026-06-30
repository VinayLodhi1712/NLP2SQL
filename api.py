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

Improvements over v1:
  - async endpoints (non-blocking LLM calls)
  - SQL-level pagination via LIMIT/OFFSET (no full table loads into RAM)
  - Input validation with injection keyword blocking
  - Structured logging (replaces all print statements)
  - Secure CORS (reads FRONTEND_URL from env)
  - File size limits (50MB max)
  - Session cleanup endpoint
"""
import os
import io
import uuid
import asyncio
import logging
import sqlite3
import tempfile
from contextlib import asynccontextmanager

import pandas as pd

from fastapi import FastAPI, File, UploadFile, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, validator
from typing import Optional, List

from graph import run_query
import session_manager as sm
from startup import ensure_assets

# ── Logging setup ──────────────────────────────────────────────────────────

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("nl2sql.api")

# ── App setup ──────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Download large assets (DB + KB) before the server starts accepting requests."""
    ensure_assets()
    yield
    # (teardown logic can go here if needed)

app = FastAPI(
    title="NL2SQL API",
    description="Multi-agent Natural Language to SQL system powered by LangGraph",
    version="2.1.0",
    lifespan=lifespan,
)

# CORS — hardcode known frontend URLs + read FRONTEND_URL from env
_frontend_url = os.getenv("FRONTEND_URL", "")
_allowed_origins = [
    "http://localhost:5173",
    "http://localhost:3000",
    "https://frontend-weld-beta-82.vercel.app",   # your Vercel frontend
]
if _frontend_url and _frontend_url not in _allowed_origins:
    _allowed_origins.append(_frontend_url)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
    allow_credentials=False,
)

GROQ_API_KEY   = os.getenv("GROQ_API_KEY", "")
DEFAULT_DB_PATH = "text2sql.db"
DEFAULT_PAGE_SIZE = 10
MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024   # 50 MB

# SQL keywords that should never appear in a user's NL question
_BLOCKED_KEYWORDS = {"DROP ", "DELETE ", "INSERT ", "UPDATE ", "ALTER ", "TRUNCATE ", "CREATE "}


# ── Request / Response models ──────────────────────────────────────────────

class QueryRequest(BaseModel):
    user_query: str = Field(..., min_length=3, max_length=500,
                            description="Natural language question")
    page: int = Field(1, ge=1, le=1000)
    page_size: int = Field(DEFAULT_PAGE_SIZE, ge=1, le=200)

    @validator("user_query")
    def block_injection(cls, v: str) -> str:
        upper = v.upper()
        for kw in _BLOCKED_KEYWORDS:
            if kw in upper:
                raise ValueError(f"Query contains restricted keyword: {kw.strip()}")
        return v.strip()


class SessionQueryRequest(BaseModel):
    session_id: str = Field(..., description="Session ID from /create-session")
    user_query: str = Field(..., min_length=3, max_length=500,
                            description="Natural language question")
    page: int = Field(1, ge=1, le=1000)
    page_size: int = Field(DEFAULT_PAGE_SIZE, ge=1, le=200)

    @validator("user_query")
    def block_injection(cls, v: str) -> str:
        upper = v.upper()
        for kw in _BLOCKED_KEYWORDS:
            if kw in upper:
                raise ValueError(f"Query contains restricted keyword: {kw.strip()}")
        return v.strip()


# ── Helpers ────────────────────────────────────────────────────────────────

def _paginate_results(db_path: str, sql: str, page: int, page_size: int):
    """
    Execute SQL on a DB file and return paginated rows.
    Uses SQL-level LIMIT/OFFSET so we never load the full result into RAM.
    NaN/Inf values are replaced with None so JSON serialisation never crashes.
    """
    bare_sql = sql.rstrip(";").strip()
    offset    = (page - 1) * page_size

    count_sql = f"SELECT COUNT(*) FROM ({bare_sql});"
    page_sql  = f"SELECT * FROM ({bare_sql}) LIMIT {page_size} OFFSET {offset};"

    conn = sqlite3.connect(db_path)
    try:
        total_rows = conn.execute(count_sql).fetchone()[0]
        df         = pd.read_sql_query(page_sql, conn)
        columns    = df.columns.tolist()
        # Replace NaN / Inf with None so FastAPI can JSON-serialise the response
        df = df.where(pd.notnull(df), other=None)
        rows       = df.values.tolist()
        total_pages = max(1, -(-total_rows // page_size))   # ceiling div
        return columns, rows, total_rows, total_pages, None
    except Exception as e:
        logger.warning("Pagination error: %s", e)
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
    error   = result.get("error")
    sql     = result.get("sql_query") or result.get("final_query")
    explanation = result.get("explanation")
    confidence  = result.get("confidence", "medium")
    domain      = result.get("domain")

    columns, rows, total_rows, total_pages, exec_error = [], [], 0, 1, None

    if not error and sql:
        columns, rows, total_rows, total_pages, exec_error = _paginate_results(
            db_path, sql, page, page_size
        )
        if exec_error:
            error = exec_error

    agent_pipeline = [
        "router", "filter_check", "sql_generator", "sql_validator",
        "fuzzy_match", "sql_executor", "result_explainer",
    ]
    retry_count = result.get("retry_count", 0)

    # Persist to session history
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
        "success":        error is None and sql is not None,
        "domain":         domain,
        "sql_query":      sql,
        "explanation":    explanation,
        "confidence":     confidence,
        "columns":        columns,
        "rows":           rows,
        "total_rows":     total_rows,
        "page":           page,
        "page_size":      page_size,
        "total_pages":    total_pages,
        "error":          error,
        "retry_count":    retry_count,
        "agent_pipeline": agent_pipeline,
    }


# ── Endpoints ──────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    return {"status": "ok", "version": "2.1.0"}


@app.get("/")
def root():
    return {
        "message": "NL2SQL API v2.1 — Multi-agent Natural Language to SQL",
        "docs": "/docs",
    }


# ── Session management ─────────────────────────────────────────────────────

@app.post("/create-session")
def create_session():
    """Create a new upload session."""
    session_id = sm.create_session()
    logger.info("Session created: %s", session_id)
    return {"session_id": session_id}


@app.delete("/session/{session_id}")
def delete_session(session_id: str):
    """
    Explicitly clean up a session and its temp files.
    Call this when the user closes the tab (via navigator.sendBeacon).
    """
    if not sm.session_exists(session_id):
        raise HTTPException(status_code=404, detail="Session not found.")
    sm.cleanup_session(session_id)
    logger.info("Session deleted: %s", session_id)
    return {"success": True}


# ── File uploads ───────────────────────────────────────────────────────────

@app.post("/upload-schema")
async def upload_schema(session_id: str = Query(...), file: UploadFile = File(...)):
    """
    Upload a SQLite .db file. The system introspects it automatically.
    Returns schema preview and LLM-generated suggested queries.
    """
    if not file.filename.endswith(".db"):
        raise HTTPException(
            status_code=400,
            detail="Only SQLite .db files are supported here. For CSV/XLSX use /upload-file",
        )

    if not sm.session_exists(session_id):
        raise HTTPException(status_code=404, detail="Session not found. Call /create-session first.")

    try:
        contents = await file.read()
        if len(contents) > MAX_FILE_SIZE_BYTES:
            raise HTTPException(status_code=413, detail="File too large. Maximum size is 50 MB.")

        tmp_dir = tempfile.mkdtemp(prefix="nl2sql_")
        db_path = os.path.join(tmp_dir, f"{session_id}_{file.filename}")

        with open(db_path, "wb") as f:
            f.write(contents)

        # Verify valid SQLite
        try:
            conn = sqlite3.connect(db_path)
            conn.execute("SELECT name FROM sqlite_master WHERE type='table' LIMIT 1;")
            conn.close()
        except Exception:
            raise HTTPException(status_code=400, detail="File does not appear to be a valid SQLite database.")

        sm.ingest_sqlite(session_id, db_path, file.filename)
        kb     = sm.get_kb(session_id)
        schema = sm.get_schema(session_id)

        suggestions = sm.generate_suggested_queries_llm(kb, GROQ_API_KEY)
        sm.set_suggested_queries(session_id, suggestions)

        logger.info("Schema uploaded for session %s: %s", session_id, file.filename)
        return {
            "success":           True,
            "session_id":        session_id,
            "source_file":       file.filename,
            "schema":            schema,
            "suggested_queries": suggestions,
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.error("Schema upload failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")


@app.post("/upload-file")
async def upload_file(session_id: str = Query(...), file: UploadFile = File(...)):
    """
    Upload a CSV or XLSX file. Converts to SQLite automatically.
    Returns schema preview and suggested queries.
    """
    if not file.filename.endswith((".csv", ".xlsx", ".xls")):
        raise HTTPException(
            status_code=400,
            detail="Only CSV and XLSX files are supported. For SQLite use /upload-schema",
        )

    if not sm.session_exists(session_id):
        raise HTTPException(status_code=404, detail="Session not found. Call /create-session first.")

    try:
        contents = await file.read()
        if len(contents) > MAX_FILE_SIZE_BYTES:
            raise HTTPException(status_code=413, detail="File too large. Maximum size is 50 MB.")

        if file.filename.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(contents))
        else:
            df = pd.read_excel(io.BytesIO(contents))

        table_name = (
            file.filename.rsplit(".", 1)[0]
            .lower()
            .replace(" ", "_")
            .replace("-", "_")
        )

        sm.ingest_dataframe(session_id, table_name, df, file.filename)
        kb     = sm.get_kb(session_id)
        schema = sm.get_schema(session_id)

        suggestions = sm.generate_suggested_queries_llm(kb, GROQ_API_KEY)
        sm.set_suggested_queries(session_id, suggestions)

        logger.info("File uploaded for session %s: %s (%d rows)", session_id, file.filename, len(df))
        return {
            "success":           True,
            "session_id":        session_id,
            "source_file":       file.filename,
            "table_name":        table_name,
            "row_count":         len(df),
            "schema":            schema,
            "suggested_queries": suggestions,
        }

    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error("File upload failed: %s", e)
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")


# ── Query endpoints ────────────────────────────────────────────────────────

@app.post("/query")
async def query_default(request: QueryRequest):
    """
    Query the bundled e-commerce SQLite database using natural language.
    No session required. Uses run_in_executor so the LLM call is non-blocking.
    """
    try:
        loop   = asyncio.get_event_loop()
        result = await loop.run_in_executor(None, run_query, request.user_query)
        return _build_response(result, DEFAULT_DB_PATH, request.page, request.page_size)
    except Exception as e:
        logger.error("Query failed: %s", e)
        return {
            "success":     False,
            "error":       str(e),
            "sql_query":   None,
            "columns":     [],
            "rows":        [],
            "total_rows":  0,
            "page":        request.page,
            "page_size":   request.page_size,
            "total_pages": 1,
        }


@app.post("/query-session")
async def query_session(request: SessionQueryRequest):
    """
    Query an uploaded database using natural language.
    Requires a session_id from /create-session with a file already uploaded.
    """
    if not sm.session_exists(request.session_id):
        raise HTTPException(status_code=404, detail="Session not found.")

    db_path = sm.get_db_path(request.session_id)
    kb      = sm.get_kb(request.session_id)

    if not db_path or not kb:
        raise HTTPException(
            status_code=400,
            detail="No database uploaded for this session. Call /upload-schema or /upload-file first.",
        )

    try:
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None,
            lambda: run_query(
                user_query=request.user_query,
                session_id=request.session_id,
                session_kb=kb,
                session_db_path=db_path,
            ),
        )
        return _build_response(
            result, db_path, request.page, request.page_size,
            session_id=request.session_id,
        )
    except Exception as e:
        logger.error("Session query failed: %s", e)
        return {
            "success":     False,
            "error":       str(e),
            "sql_query":   None,
            "columns":     [],
            "rows":        [],
            "total_rows":  0,
            "page":        request.page,
            "page_size":   request.page_size,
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
    return {"schema": schema, "suggested_queries": suggested}


@app.get("/history/{session_id}")
def get_history(session_id: str):
    """
    Return all past queries and results for a session (newest first).
    """
    if not sm.session_exists(session_id):
        raise HTTPException(status_code=404, detail="Session not found.")

    history = sm.get_history(session_id)
    return {
        "session_id":    session_id,
        "total_queries": len(history),
        "history":       history,
    }


@app.get("/schema/default/tables")
def get_default_schema():
    """
    Return the schema of the bundled e-commerce database.
    Used by the frontend to show the 'Use Demo Database' option.
    """
    from kb_builder import build_kb_from_sqlite
    kb = build_kb_from_sqlite(DEFAULT_DB_PATH)
    schema = sm.build_schema_summary(kb)
    return {"schema": schema}