"""
KnowledgeBaseBuilder — dynamically introspects any SQLite database
and returns a knowledge base dict identical in structure to kb.pkl
so all existing agents can consume it without changes.
"""
import sqlite3
import pickle
from pathlib import Path
from typing import Dict, Any


def build_kb_from_sqlite(db_path: str) -> Dict[str, Any]:
    """
    Introspect a SQLite file and build a knowledge-base dict.

    Returns:
        {
          "table_name": {
            "columns": ["col1", "col2", ...],
            "column_types": {"col1": "TEXT", "col2": "INTEGER", ...},
            "samples": [(val, val, ...), ...],   # up to 5 rows
            "row_count": int
          },
          ...
        }
    """
    kb: Dict[str, Any] = {}

    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    # Get all user tables (exclude sqlite internal tables)
    cursor.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';"
    )
    tables = [row[0] for row in cursor.fetchall()]

    for table in tables:
        # Column names and declared types
        cursor.execute(f"PRAGMA table_info({table});")
        pragma_rows = cursor.fetchall()
        columns = [row[1] for row in pragma_rows]
        column_types = {row[1]: row[2] for row in pragma_rows}

        # Sample rows (up to 5)
        try:
            cursor.execute(f"SELECT * FROM [{table}] LIMIT 5;")
            samples = cursor.fetchall()
        except Exception:
            samples = []

        # Row count
        try:
            cursor.execute(f"SELECT COUNT(*) FROM [{table}];")
            row_count = cursor.fetchone()[0]
        except Exception:
            row_count = 0

        kb[table] = {
            "columns": columns,
            "column_types": column_types,
            "samples": samples,
            "row_count": row_count,
        }

    conn.close()
    return kb


def build_schema_context_from_kb(kb: Dict[str, Any], domain: str = None) -> str:
    """
    Build a text schema context string from a knowledge base dict.
    Used by sql_generator and query_validator when given a session kb.
    """
    # E-commerce domain table groupings (for the default DB)
    domain_tables = {
        "customers": ["customers", "orders", "order_payments"],
        "orders": ["orders", "order_items", "order_payments", "order_reviews"],
        "products": ["products", "order_items", "sellers", "category_translation"],
    }

    relevant_tables = domain_tables.get(domain, list(kb.keys())) if domain else list(kb.keys())

    context = ""
    for table in relevant_tables:
        if table in kb:
            info = kb[table]
            cols = info["columns"]
            samples = info.get("samples", [])
            context += f"\nTable: {table}\n"
            context += f"Columns: {', '.join(cols)}\n"
            if samples:
                context += f"Sample rows (first 2): {samples[:2]}\n"

    return context


def load_default_kb(kb_path: str = "kb.pkl") -> Dict[str, Any]:
    """Load the static knowledge base pickle (for the bundled e-commerce DB)."""
    with open(kb_path, "rb") as f:
        return pickle.load(f)


def get_table_relationships(kb: Dict[str, Any]) -> str:
    """
    Try to infer relationships from column names.
    Returns a human-readable string like the hardcoded one in sql_generator.
    Falls back to 'No relationships inferred' for totally unknown schemas.
    """
    # Detect foreign keys by looking for matching *_id columns across tables
    relationships = []
    tables = list(kb.keys())

    for table in tables:
        cols = kb[table]["columns"]
        for col in cols:
            if col.endswith("_id") and col != f"{table.rstrip('s')}_id":
                # This might be a FK — look for it as a PK in another table
                ref_table_guess = col.replace("_id", "") + "s"  # naive pluralisation
                alt_ref = col.replace("_id", "")
                for other in tables:
                    if other in (ref_table_guess, alt_ref) and other != table:
                        relationships.append(
                            f"- {table} → {other}: {table}.{col} = {other}.{col}"
                        )
                        break

    if relationships:
        return "\n".join(relationships)
    return "No explicit foreign key relationships detected — infer from column names."
