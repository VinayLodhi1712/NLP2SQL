import sqlite3
import logging

logger = logging.getLogger(__name__)


def _get_db_path(state) -> str:
    return state.get("session_db_path") or "text2sql.db"


def execute_sql(state):
    sql = state.get("sql_query")
    db_path = _get_db_path(state)
    retry_count = state.get("retry_count", 0)

    if not sql:
        return {**state, "error": "No SQL query to execute", "retry_count": retry_count + 1}

    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        cursor.execute(sql)
        conn.close()

        logger.info("[executor] SQL executed successfully on: %s", db_path)
        # Set final_query and clear error so should_retry routes to explain
        return {**state, "final_query": sql, "error": None, "retry_error": None}

    except Exception as e:
        error_msg = str(e)
        new_retry_count = retry_count + 1
        logger.warning("[executor] SQL Error (attempt %d): %s", new_retry_count, error_msg)

        return {
            **state,
            "error": error_msg,
            "retry_error": error_msg,   # preserved for sql_generator to use
            "retry_count": new_retry_count,
            "final_query": None,
        }