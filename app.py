import streamlit as st
from dotenv import load_dotenv
from typing import TypedDict, Optional
from langgraph.graph import StateGraph, END
from agents.router_agent import route_query
from agents.filter_check import check_filters
from agents.sql_generator import generate_sql
from agents.query_validator import validate_sql
from agents.fuzzy_match import fuzzy_fix_sql
from agents.sql_executor import execute_sql
import sqlite3
import pandas as pd

load_dotenv()

# --- Build Graph ---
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

# --- UI ---
st.set_page_config(page_title="NL2SQL", page_icon="🧠", layout="wide")
st.title("🧠 NL2SQL — Natural Language to SQL")
st.caption("Ask anything about the e-commerce database in plain English")

# Example queries
st.markdown("**Try these:**")
col1, col2, col3 = st.columns(3)
with col1:
    if st.button("How many customers are from Sao Paulo?"):
        st.session_state.query = "How many customers are from Sao Paulo?"
with col2:
    if st.button("How many orders were delivered late?"):
        st.session_state.query = "How many orders were delivered late?"
with col3:
    if st.button("What is the total revenue per seller?"):
        st.session_state.query = "What is the total revenue per seller?"

# Query input
query = st.text_input(
    "Your question:",
    value=st.session_state.get("query", ""),
    placeholder="e.g. How many products are in the electronics category?"
)

if st.button("Run Query", type="primary") and query:
    with st.spinner("Running agents..."):
        result = graph.invoke({
            "user_query": query,
            "domain": None,
            "sql_query": None,
            "final_query": None,
            "error": None,
        })

    # Show agent results
    col1, col2 = st.columns(2)
    with col1:
        st.metric("Domain Detected", result["domain"].upper())
    with col2:
        status = "✅ Success" if not result["error"] else "❌ Failed"
        st.metric("Status", status)

    # Show SQL
    st.subheader("Generated SQL")
    st.code(result["sql_query"], language="sql")

   # Show results as table
    if not result["error"]:
        st.subheader("Results")
        conn = sqlite3.connect("text2sql.db")
        try:
            df = pd.read_sql_query(result["sql_query"], conn)
            st.write(f"Rows returned: {len(df)}")  # debug line
            st.write(df)                            # use st.write instead of st.dataframe
            st.caption(f"Total rows: {len(df)}")
        except Exception as e:
            st.error(f"Display error: {e}")
            st.write(str(e))                        # show full error
        finally:
            conn.close()
    else:
        st.error(f"Error: {result['error']}")