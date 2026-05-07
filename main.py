from dotenv import load_dotenv
from typing import TypedDict, Optional
from langgraph.graph import StateGraph, END
from agents.router_agent import route_query
from agents.filter_check import check_filters
from agents.sql_generator import generate_sql
from agents.query_validator import validate_sql
from agents.fuzzy_match import fuzzy_fix_sql
from agents.sql_executor import execute_sql

load_dotenv()

class QueryState(TypedDict):
    user_query: str
    domain: Optional[str]
    sql_query: Optional[str]
    final_query: Optional[str]
    error: Optional[str]

builder = StateGraph(QueryState)
builder.add_node("router", route_query)
builder.add_node("filter_check", check_filters)
builder.add_node("sql_generator", generate_sql)
builder.add_node("sql_validator", validate_sql)
builder.add_node("fuzzy_match", fuzzy_fix_sql)
builder.add_node("sql_executor", execute_sql)

builder.set_entry_point("router")
builder.add_edge("router", "filter_check")
builder.add_edge("filter_check", "sql_generator")
builder.add_edge("sql_generator", "sql_validator")
builder.add_edge("sql_validator", "fuzzy_match")
builder.add_edge("fuzzy_match", "sql_executor")
builder.add_edge("sql_executor", END)

graph = builder.compile()

if __name__ == "__main__":
    result = graph.invoke({
        "user_query": "Show me top customers",
        "domain": None,
        "sql_query": None,
        "final_query": None,
        "error": None,
    })

    print("\n--- Final Result ---")
    print("Domain  :", result["domain"])
    print("SQL     :", result["sql_query"])
    print("Error   :", result["error"])