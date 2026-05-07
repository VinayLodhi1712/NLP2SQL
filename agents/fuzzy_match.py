import sqlite3
import re
import pickle
from rapidfuzz import process, fuzz

with open("kb.pkl", "rb") as f:
    kb = pickle.load(f)

def get_column_values(table: str, column: str) -> list:
    conn = sqlite3.connect("text2sql.db")
    cursor = conn.cursor()
    cursor.execute(f"SELECT DISTINCT {column} FROM {table} WHERE {column} IS NOT NULL LIMIT 500")
    values = [row[0] for row in cursor.fetchall()]
    conn.close()
    return values

def find_best_match(word: str, candidates: list, threshold: int = 80) -> str:
    result = process.extractOne(word, candidates, scorer=fuzz.WRatio)
    if result and result[1] >= threshold:
        return result[0]
    return None

def fuzzy_fix_sql(state):
    sql = state["sql_query"]
    domain = state["domain"]

    # Only check relevant column based on domain
    domain_targets = {
        "products": [("products", "product_category_name")],
        "customers": [("customers", "customer_city")],
        "orders": [("customers", "customer_city")],
        "sellers": [("sellers", "seller_city")],
    }

    targets = domain_targets.get(domain, [])

    # Extract quoted strings once
    matches = re.findall(r"'([^']*)'", sql)

    for table, column in targets:
        values = get_column_values(table, column)

        for match in matches:
            if match in values:
                continue

            best = find_best_match(match, values)
            if best and best != match:
                print(f"🔀 Fuzzy fixed: '{match}' → '{best}'")
                sql = sql.replace(f"'{match}'", f"'{best}'", 1)

    return {**state, "sql_query": sql}