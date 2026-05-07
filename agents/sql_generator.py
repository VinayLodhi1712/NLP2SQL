import os
import pickle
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

def build_schema_context(domain: str) -> str:
    # Map domain to relevant tables
    domain_tables = {
        "customers": ["customers", "orders", "order_payments"],
        "orders": ["orders", "order_items", "order_payments", "order_reviews"],
        "products": ["products", "order_items", "sellers", "category_translation"],
    }

    relevant_tables = domain_tables.get(domain, list(kb.keys()))
    
    context = ""
    for table in relevant_tables:
        if table in kb:
            cols = kb[table]["columns"]
            samples = kb[table]["samples"]
            context += f"\nTable: {table}\n"
            context += f"Columns: {', '.join(cols)}\n"
            context += f"Sample rows: {samples[:2]}\n"
    
    return context

prompt = ChatPromptTemplate.from_template("""
You are an expert SQL generator for a SQLite e-commerce database.

Database schema:
{schema}

Table relationships:
- customers → orders: customers.customer_id = orders.customer_id
- orders → order_items: orders.order_id = order_items.order_id
- orders → order_payments: orders.order_id = order_payments.order_id
- orders → order_reviews: orders.order_id = order_reviews.order_id
- order_items → products: order_items.product_id = products.product_id
- order_items → sellers: order_items.seller_id = sellers.seller_id

Critical rules:
- customer_id only exists in customers and orders tables, NOT in order_items
- For revenue or payment amounts always use order_payments.payment_value
- Never use order_items.price for order totals, only for product level pricing
- Always use these aliases: customers AS c, orders AS o, order_payments AS op, order_items AS oi, products AS p, sellers AS s
- Never use T1 T2 T3 style aliases
- products table has only one category column: product_category_name which stores PORTUGUESE names like 'eletronicos'
- products table does NOT have product_category_name_english column
- CORRECT example: WHERE p.product_category_name = 'eletronicos'
- NEVER join category_translation for filtering or counting
- Only use category_translation when user explicitly asks for English category names
- customer_state uses 2 letter codes like SP, RJ, MG
- Always add LIMIT 100 if query has no limit
- Generate only a single valid SQLite query
- No explanations, no markdown, no backticks
- Just raw SQL ending with semicolon
- review_score is in order_reviews table NOT orders table
- For average review score: JOIN order_reviews AS orv ON o.order_id = orv.order_id, then use AVG(orv.review_score)

User question: {query}

SQL:
""")

def clean_sql(sql: str) -> str:
    # Remove markdown backticks
    sql = sql.replace("```sql", "").replace("```", "").strip()
    # Remove any text after the first semicolon
    if ";" in sql:
        sql = sql.split(";")[0].strip() + ";"
    # Remove any trailing text after semicolon
    sql = sql.strip()
    return sql

def generate_sql(state):
    query = state["user_query"]
    domain = state["domain"]

    schema_context = build_schema_context(domain)

    chain = prompt | llm
    response = chain.invoke({
        "query": query,
        "schema": schema_context
    })

    sql = clean_sql(response.content.strip())
    print(f"⚙️ Generated SQL: {sql}")

    return {**state, "sql_query": sql}