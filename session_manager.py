"""
session_manager.py — manages per-session state for uploaded databases.

Supports:
  - CSV / XLSX files (stored as in-memory DataFrames → SQLite)
  - SQLite .db file uploads (copied to a temp path)
  - Query history per session
  - LLM-powered suggested queries
"""
import os
import re
import uuid
import shutil
import sqlite3
import tempfile
import pandas as pd
from datetime import datetime
from typing import Dict, Optional, Any, List

from kb_builder import build_kb_from_sqlite

# ── In-memory session store ────────────────────────────────────────────────
# In production replace with Redis. For now: process-level dict.
_sessions: Dict[str, Dict] = {}


# ── Session lifecycle ──────────────────────────────────────────────────────

def create_session() -> str:
    session_id = str(uuid.uuid4())
    _sessions[session_id] = {
        "created_at": datetime.utcnow().isoformat(),
        "db_path": None,          # path to the SQLite file for this session
        "kb": None,               # knowledge base dict
        "schema": None,           # simplified schema for API responses
        "suggested_queries": [],
        "history": [],            # list of HistoryEntry dicts
        "source_file": None,      # original filename
    }
    return session_id


def get_session(session_id: str) -> Optional[Dict]:
    return _sessions.get(session_id)


def session_exists(session_id: str) -> bool:
    return session_id in _sessions


def cleanup_session(session_id: str):
    """
    Delete a session and clean up its temp SQLite file from disk.
    Called by DELETE /session/{session_id} endpoint.
    """
    session = _sessions.pop(session_id, None)
    if not session:
        return
    db_path = session.get("db_path")
    if db_path and os.path.exists(db_path):
        try:
            os.remove(db_path)
            # Also remove the temp dir if it's empty
            parent = os.path.dirname(db_path)
            if os.path.isdir(parent) and not os.listdir(parent):
                os.rmdir(parent)
        except Exception as e:
            import logging
            logging.getLogger(__name__).warning("Could not delete temp file %s: %s", db_path, e)



# ── File ingestion ─────────────────────────────────────────────────────────

def ingest_sqlite(session_id: str, sqlite_path: str, source_filename: str):
    """
    Store a SQLite file for the session. Builds kb and schema.
    """
    _ensure_session(session_id)
    session = _sessions[session_id]

    session["db_path"] = sqlite_path
    session["source_file"] = source_filename

    kb = build_kb_from_sqlite(sqlite_path)
    session["kb"] = kb
    session["schema"] = _build_schema_summary(kb)


def _safe_sql_name(value: str, prefix: str = "col") -> str:
    value = str(value or "").strip().lower()
    value = re.sub(r"[^a-z0-9_]+", "_", value)
    value = re.sub(r"__+", "_", value)
    value = value.strip("_")
    if not value:
        value = prefix
    if re.match(r"^[0-9]", value):
        value = f"{prefix}_{value}"
    return value


def _normalize_dataframe_columns(df: pd.DataFrame) -> pd.DataFrame:
    columns = []
    seen = {}

    for idx, col in enumerate(df.columns):
        raw_name = str(col or "")
        if raw_name.lower().startswith("unnamed") or not raw_name.strip():
            safe_name = f"column_{idx + 1}"
        else:
            safe_name = _safe_sql_name(raw_name, prefix=f"column_{idx + 1}")
        if not safe_name:
            safe_name = f"column_{idx + 1}"
        if safe_name in seen:
            seen[safe_name] += 1
            safe_name = f"{safe_name}_{seen[safe_name]}"
        else:
            seen[safe_name] = 1
        columns.append(safe_name)

    df = df.copy()
    df.columns = columns
    return df


def ingest_dataframe(session_id: str, table_name: str, df: pd.DataFrame, source_filename: str):
    """
    Accept a Pandas DataFrame (from CSV/XLSX), write it to a temp SQLite file,
    then treat it like a normal SQLite upload.
    """
    _ensure_session(session_id)
    session = _sessions[session_id]

    if df.empty or df.columns.size == 0:
        raise ValueError("Uploaded file must contain at least one column and one row.")

    df = _normalize_dataframe_columns(df)

    # Create or reuse a temp SQLite file for this session
    if not session["db_path"]:
        tmp_dir = tempfile.mkdtemp(prefix="nl2sql_")
        db_path = os.path.join(tmp_dir, f"{session_id}.db")
        session["db_path"] = db_path
    else:
        db_path = session["db_path"]

    conn = sqlite3.connect(db_path)
    df.to_sql(table_name, conn, index=False, if_exists="replace")
    conn.close()

    session["source_file"] = source_filename

    kb = build_kb_from_sqlite(db_path)
    session["kb"] = kb
    session["schema"] = _build_schema_summary(kb)


def get_db_path(session_id: str) -> Optional[str]:
    session = _sessions.get(session_id)
    return session["db_path"] if session else None


def get_kb(session_id: str) -> Optional[Dict]:
    session = _sessions.get(session_id)
    return session["kb"] if session else None


def get_schema(session_id: str) -> Optional[Dict]:
    session = _sessions.get(session_id)
    return session["schema"] if session else None


# ── Suggested queries ──────────────────────────────────────────────────────

def set_suggested_queries(session_id: str, queries: List[str]):
    if session_id in _sessions:
        _sessions[session_id]["suggested_queries"] = queries


def get_suggested_queries(session_id: str) -> List[str]:
    session = _sessions.get(session_id)
    return session["suggested_queries"] if session else []


# ── History ────────────────────────────────────────────────────────────────

def add_history_entry(
    session_id: str,
    user_query: str,
    sql_query: Optional[str],
    columns: List[str],
    rows: List[List],
    total_rows: int,
    explanation: Optional[str],
    confidence: Optional[str],
    error: Optional[str],
    domain: Optional[str],
):
    """Append a query result to the session's history list."""
    if session_id not in _sessions:
        return
    entry = {
        "id": str(uuid.uuid4()),
        "timestamp": datetime.utcnow().isoformat() + "Z",
        "user_query": user_query,
        "sql_query": sql_query,
        "columns": columns,
        "rows": rows[:5],          # store first 5 rows in history (preview)
        "total_rows": total_rows,
        "explanation": explanation,
        "confidence": confidence,
        "error": error,
        "domain": domain,
        "success": error is None and sql_query is not None,
    }
    _sessions[session_id]["history"].append(entry)


def get_history(session_id: str) -> List[Dict]:
    session = _sessions.get(session_id)
    if not session:
        return []
    # Return newest first
    return list(reversed(session["history"]))


# ── Schema helpers ─────────────────────────────────────────────────────────

def _build_schema_summary(kb: Dict) -> Dict:
    """Build a clean schema dict suitable for the GET /schema endpoint."""
    tables = {}
    for table, info in kb.items():
        col_types = info.get("column_types", {})
        tables[table] = {
            "columns": [
                {
                    "name": col,
                    "type": col_types.get(col, "TEXT"),
                }
                for col in info["columns"]
            ],
            "row_count": info.get("row_count", 0),
            "sample_rows": [list(row) for row in info.get("samples", [])[:3]],
        }
    return {"tables": tables, "table_count": len(tables)}


def _ensure_session(session_id: str):
    if session_id not in _sessions:
        _sessions[session_id] = {
            "created_at": datetime.utcnow().isoformat(),
            "db_path": None,
            "kb": None,
            "schema": None,
            "suggested_queries": [],
            "history": [],
            "source_file": None,
        }


# ── LLM-powered query suggestions ─────────────────────────────────────────

def generate_suggested_queries_llm(kb: Dict, groq_api_key: str) -> List[str]:
    """
    Use the LLM to generate 5 natural language questions for the uploaded schema.
    Falls back to template-based suggestions if LLM call fails.
    """
    try:
        from langchain_groq import ChatGroq
        from langchain_core.prompts import ChatPromptTemplate

        llm = ChatGroq(model="llama-3.1-8b-instant", api_key=groq_api_key, temperature=0.3)

        # Build compact schema text
        schema_text = ""
        for table, info in kb.items():
            cols = info["columns"][:10]
            schema_text += f"Table {table}: {', '.join(cols)}\n"

        prompt = ChatPromptTemplate.from_template("""
You are a data analyst. Given this database schema, suggest exactly 5 interesting
natural language questions a business user might ask.

Schema:
{schema}

Rules:
- Each question on its own line
- No numbering or bullet points
- Questions should be varied: counts, aggregates, filters, comparisons
- Keep questions concise and specific

5 Questions:
""")
        chain = prompt | llm
        response = chain.invoke({"schema": schema_text})
        lines = [l.strip() for l in response.content.strip().splitlines() if l.strip()]
        return lines[:5]

    except Exception as e:
        print(f"⚠️ LLM suggestion generation failed: {e}")
        return _template_suggestions(kb)


def _template_suggestions(kb: Dict) -> List[str]:
    """Fallback template-based suggestions."""
    suggestions = []
    tables = list(kb.keys())
    if tables:
        t = tables[0]
        cols = kb[t]["columns"]
        suggestions.append(f"Show me the first 10 rows from {t}")
        suggestions.append(f"How many records are in {t}?")
        numeric_cols = [c for c, typ in kb[t].get("column_types", {}).items()
                        if any(x in typ.upper() for x in ("INT", "REAL", "FLOAT", "NUMERIC"))]
        if numeric_cols:
            suggestions.append(f"What is the average {numeric_cols[0]} in {t}?")
    return suggestions[:5]


# Public alias so api.py can call sm.build_schema_summary(kb)
build_schema_summary = _build_schema_summary
