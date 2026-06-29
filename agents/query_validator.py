import logging
from langchain_core.prompts import ChatPromptTemplate
from kb_builder import load_default_kb
from shared_llm import get_llm

logger = logging.getLogger(__name__)

_default_kb = None


def _get_kb(state):
    global _default_kb
    if state.get("session_kb"):
        return state["session_kb"]
    if _default_kb is None:
        _default_kb = load_default_kb("kb.pkl")
    return _default_kb

def _get_full_schema(kb) -> str:
    schema = ""
    for table, info in kb.items():
        schema += f"\nTable: {table}\n"
        schema += f"Columns: {', '.join(info['columns'])}\n"
    return schema

_prompt = ChatPromptTemplate.from_template("""
You are a SQL validator for a SQLite database.

Real database schema:
{schema}

SQL to validate:
{sql}

Rules:
- Only fix column or table name errors that don't match the schema above
- Do not change query logic or structure
- Do not add tables or joins that are not already in the SQL
- No explanations, no markdown, no backticks
- Return only the corrected raw SQL
- If the SQL looks correct, return it exactly as-is

Corrected SQL:
""")

def validate_sql(state):
    kb = _get_kb(state)
    sql = state["sql_query"]
    schema = _get_full_schema(kb)

    chain = _prompt | get_llm()
    response = chain.invoke({"sql": sql, "schema": schema})

    fixed_sql = response.content.strip()
    # Strip any accidental markdown
    fixed_sql = fixed_sql.replace("```sql", "").replace("```", "").strip()

    logger.info("[validator] Validated SQL: %s", fixed_sql)
    return {**state, "sql_query": fixed_sql}