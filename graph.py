"""
Unified GraphState and compiled LangGraph for NL2SQL.

Key improvements over the original:
- Retry loop: sql_executor failure routes back to sql_generator (max 2 retries)
- Session-aware: kb and db_path travel through state — no hardcoded paths
- New state fields: explanation, confidence, history_entry
"""
import os
from dotenv import load_dotenv
from typing import TypedDict, Optional, Any, Dict
from langgraph.graph import StateGraph, END

from agents.router_agent import route_query
from agents.filter_check import check_filters
from agents.sql_generator import generate_sql
from agents.query_validator import validate_sql
from agents.fuzzy_match import fuzzy_fix_sql
from agents.sql_executor import execute_sql
from agents.result_explainer import explain_result

load_dotenv()


class GraphState(TypedDict):
    # ── Core query fields ──────────────────────────────────────────────────
    user_query: str
    domain: Optional[str]
    sql_query: Optional[str]
    final_query: Optional[str]
    error: Optional[str]

    # ── Retry loop ─────────────────────────────────────────────────────────
    retry_count: int           # starts at 0, incremented on SQL failure
    retry_error: Optional[str] # last SQL error fed back to generator

    # ── Session context (None = use default e-commerce DB) ─────────────────
    session_id: Optional[str]
    session_kb: Optional[Dict[str, Any]]   # kb dict built from uploaded DB
    session_db_path: Optional[str]         # path to uploaded SQLite file

    # ── Result enrichment ──────────────────────────────────────────────────
    explanation: Optional[str]   # plain-English result summary
    confidence: Optional[str]    # "high" | "medium" | "low"


# ── Conditional edges ──────────────────────────────────────────────────────

MAX_RETRIES = 2

def should_retry(state: GraphState) -> str:
    """After sql_executor: retry if error and retries remaining, else explain."""
    if state.get("error") and state.get("retry_count", 0) < MAX_RETRIES:
        return "retry"
    return "explain"


# ── Graph builder ──────────────────────────────────────────────────────────

def build_graph():
    builder = StateGraph(GraphState)

    # Nodes
    builder.add_node("router",        route_query)
    builder.add_node("filter_check",  check_filters)
    builder.add_node("sql_generator", generate_sql)
    builder.add_node("sql_validator", validate_sql)
    builder.add_node("fuzzy_match",   fuzzy_fix_sql)
    builder.add_node("sql_executor",  execute_sql)
    builder.add_node("result_explainer", explain_result)

    # Linear path
    builder.set_entry_point("router")
    builder.add_edge("router",       "filter_check")
    builder.add_edge("filter_check", "sql_generator")
    builder.add_edge("sql_generator","sql_validator")
    builder.add_edge("sql_validator","fuzzy_match")
    builder.add_edge("fuzzy_match",  "sql_executor")

    # Retry loop: executor → retry? → generator (with error) OR explainer → END
    builder.add_conditional_edges(
        "sql_executor",
        should_retry,
        {
            "retry":   "sql_generator",   # loop back with error context
            "explain": "result_explainer",
        }
    )
    builder.add_edge("result_explainer", END)

    return builder.compile()


graph = build_graph()


def run_query(
    user_query: str,
    session_id: str = None,
    session_kb: Dict[str, Any] = None,
    session_db_path: str = None,
) -> GraphState:
    """
    Convenience wrapper used by api.py.
    Returns the full final state dict.
    """
    initial_state: GraphState = {
        "user_query": user_query,
        "domain": None,
        "sql_query": None,
        "final_query": None,
        "error": None,
        "retry_count": 0,
        "retry_error": None,
        "session_id": session_id,
        "session_kb": session_kb,
        "session_db_path": session_db_path,
        "explanation": None,
        "confidence": None,
    }
    return graph.invoke(initial_state)