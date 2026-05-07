import os
import pickle
import sqlite3
from dotenv import load_dotenv
from langchain_groq import ChatGroq
from langchain_core.prompts import ChatPromptTemplate

load_dotenv()

with open("kb.pkl", "rb") as f:
    kb = pickle.load(f)

llm = ChatGroq(
    model="llama-3.1-8b-instant",
    api_key=os.getenv("GROQ_API_KEY"),
    temperature=0
)

def get_full_schema() -> str:
    schema = ""
    for table, info in kb.items():
        schema += f"\nTable: {table}\n"
        schema += f"Columns: {', '.join(info['columns'])}\n"
    return schema

prompt = ChatPromptTemplate.from_template("""
You are a SQL validator for a SQLite e-commerce database.

Real database schema:
{schema}

Table relationships:
- customers → orders: customers.customer_id = orders.customer_id
- orders → order_items: orders.order_id = order_items.order_id
- orders → order_payments: orders.order_id = order_payments.order_id
- order_items → products: order_items.product_id = products.product_id
- order_items → sellers: order_items.seller_id = sellers.seller_id

Critical facts:
- customer_id only exists in customers and orders tables NOT order_items
- products table has ONLY one category column: product_category_name (Portuguese)
- products table does NOT have product_category_name_english column
- CORRECT: WHERE p.product_category_name = 'eletronicos'
- WRONG: WHERE p.product_category_name_english = 'eletronicos'
- customer_zip_code_prefix NOT customer_zip_code
- seller_zip_code_prefix NOT seller_zip_code
- Do NOT add category_translation unless it already exists in the SQL
- Do NOT change query logic, joins, or structure
- Only fix genuinely wrong column or table names
- review_score column is in order_reviews table NOT in orders table
- orders table does NOT have review_score or order_status as a metric column

SQL to validate:
{sql}

Rules:
- Only fix column or table name errors
- Do not change logic or structure
- No explanations, no markdown, no backticks
- Return only corrected raw SQL
- If SQL looks correct already, return it exactly as is

Corrected SQL:
""")

def validate_sql(state):
    sql = state["sql_query"]
    schema = get_full_schema()

    chain = prompt | llm
    response = chain.invoke({
        "sql": sql,
        "schema": schema
    })

    fixed_sql = response.content.strip()
    print(f"🔍 Validated SQL: {fixed_sql}")

    return {**state, "sql_query": fixed_sql}