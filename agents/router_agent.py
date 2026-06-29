import logging
from langchain_core.prompts import ChatPromptTemplate
from kb_builder import load_default_kb
from shared_llm import get_llm

logger = logging.getLogger(__name__)

# Default KB for e-commerce DB (used when no session_kb is provided)
_default_kb = None


def _get_kb(state):
    """Return session KB if present, else fall back to default static KB."""
    global _default_kb
    if state.get("session_kb"):
        return state["session_kb"]
    if _default_kb is None:
        _default_kb = load_default_kb("kb.pkl")
    return _default_kb

# Router uses table names from KB to give the LLM accurate context
_router_prompt = ChatPromptTemplate.from_template("""
You are a query router for a database.
Based on the user query, decide which domain it belongs to.

Available tables and their columns:
{table_summary}

User query: {query}

Reply with just one word — the single most relevant table or domain name from the list above.
""")

def route_query(state):
    kb = _get_kb(state)
    query = state["user_query"]

    # Build a compact table summary
    table_summary = ""
    for table, info in kb.items():
        cols = info["columns"][:8]  # first 8 columns to keep prompt short
        table_summary += f"- {table}: {', '.join(cols)}\n"

    chain = _router_prompt | get_llm()
    response = chain.invoke({"query": query, "table_summary": table_summary})

    domain = response.content.strip().lower().split()[0]  # take first word only
    logger.info("[router] Routed to domain: %s", domain)

    return {**state, "domain": domain}