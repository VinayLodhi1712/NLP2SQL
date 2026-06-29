import sqlite3
import re
import logging
from rapidfuzz import process, fuzz
from kb_builder import load_default_kb

logger = logging.getLogger(__name__)

_default_kb = None

def _get_kb(state):
    global _default_kb
    if state.get("session_kb"):
        return state["session_kb"]
    if _default_kb is None:
        _default_kb = load_default_kb("kb.pkl")
    return _default_kb

def _get_db_path(state) -> str:
    return state.get("session_db_path") or "text2sql.db"

def get_column_values(db_path: str, table: str, column: str) -> list:
    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        cursor.execute(
            f"SELECT DISTINCT [{column}] FROM [{table}] WHERE [{column}] IS NOT NULL LIMIT 500"
        )
        values = [str(row[0]) for row in cursor.fetchall()]
        conn.close()
        return values
    except Exception:
        return []

def find_best_match(word: str, candidates: list, threshold: int = 80) -> str:
    if not candidates:
        return None
    result = process.extractOne(word, candidates, scorer=fuzz.WRatio)
    if result and result[1] >= threshold:
        return result[0]
    return None

def fuzzy_fix_sql(state):
    sql = state["sql_query"]
    db_path = _get_db_path(state)
    kb = _get_kb(state)

    # Find all single-quoted string literals in the SQL
    quoted_strings = re.findall(r"'([^']*)'", sql)
    if not quoted_strings:
        return state

    # For each table that has string/text columns, try fuzzy matching
    for table, info in kb.items():
        col_types = info.get("column_types", {})

        for col in info["columns"]:
            # Only try fuzzy match on text-like columns
            col_type = col_types.get(col, "").upper()
            if col_type and not any(t in col_type for t in ("TEXT", "VARCHAR", "CHAR", "")):
                continue

            # Skip numeric/date columns
            if any(t in col_type for t in ("INT", "REAL", "FLOAT", "NUMERIC", "DATE", "TIME", "BOOL")):
                continue

            values = get_column_values(db_path, table, col)
            if not values:
                continue

            for match in quoted_strings:
                if match in values:
                    continue  # exact match, no fix needed
                best = find_best_match(match, values)
                if best and best != match:
                    logger.info("[fuzzy] Fixed '%s' -> '%s' (table=%s, col=%s)", match, best, table, col)
                    sql = sql.replace(f"'{match}'", f"'{best}'", 1)
                    # Update our list so we don't double-fix
                    quoted_strings = re.findall(r"'([^']*)'", sql)

    return {**state, "sql_query": sql}