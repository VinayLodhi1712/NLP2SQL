import logging
from langchain_core.prompts import ChatPromptTemplate
from kb_builder import build_schema_context_from_kb, get_table_relationships, load_default_kb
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

# Prompt handles both normal generation and retry-with-error-context
_prompt = ChatPromptTemplate.from_template("""
You are an expert SQL generator for a SQLite database.

Database schema:
{schema}

Table relationships:
{relationships}

Critical rules:
- Generate only a single valid SQLite query
- No explanations, no markdown, no backticks
- Just raw SQL ending with semicolon
- Always add LIMIT 100 if query has no explicit limit
- Use table aliases (e.g. customers AS c, orders AS o)
- Never use T1 T2 T3 style aliases
- For the e-commerce DB specifically:
  * customer_id only exists in customers and orders tables, NOT in order_items
  * For revenue use order_payments.payment_value
  * products.product_category_name stores Portuguese names
  * customer_state uses 2-letter codes like SP, RJ, MG
  * review_score is in order_reviews table NOT orders table

{retry_context}

User question: {query}

SQL:
""")

def clean_sql(sql: str) -> str:
    sql = sql.replace("```sql", "").replace("```", "").strip()
    if ";" in sql:
        sql = sql.split(";")[0].strip() + ";"
    return sql.strip()

def generate_sql(state):
    kb = _get_kb(state)
    query = state["user_query"]
    domain = state.get("domain")

    schema_context = build_schema_context_from_kb(kb, domain)
    relationships = get_table_relationships(kb)

    # If this is a retry, inject the previous error as context
    retry_count = state.get("retry_count", 0)
    retry_error = state.get("retry_error")

    retry_context = ""
    if retry_count > 0 and retry_error:
        retry_context = (
            f"IMPORTANT: Your previous SQL attempt failed with this error:\n"
            f"  {retry_error}\n"
            f"Fix the issue and generate a corrected query."
        )

    chain = _prompt | get_llm()
    response = chain.invoke({
        "query": query,
        "schema": schema_context,
        "relationships": relationships,
        "retry_context": retry_context,
    })

    sql = clean_sql(response.content.strip())
    logger.info("Generated SQL (attempt %d): %s", retry_count + 1, sql)

    # Clear error and retry_error on new generation attempt
    return {**state, "sql_query": sql, "error": None, "retry_error": None}