import os
from dotenv import load_dotenv
import pickle
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_groq import ChatGroq

load_dotenv() 

# Load knowledge base
with open("kb.pkl", "rb") as f:
    kb = pickle.load(f)

# Get table names from kb
tables = list(kb.keys())

llm = ChatGroq(
    model="llama-3.1-8b-instant",
    api_key=os.getenv("GROQ_API_KEY"),
    temperature=0
)

prompt = ChatPromptTemplate.from_template("""
You are a query router for an e-commerce database.
Based on the user query, decide which domain it belongs to.

Available domains:
- customers: customer info, location, city, state
- orders: orders, payments, delivery, reviews
- products: product details, categories, sellers

Available tables: {tables}

User query: {query}

Reply with just one word - the domain name: customers, orders, or products
""")

def route_query(state):
    query = state["user_query"]
    
    chain = prompt | llm
    response = chain.invoke({
        "query": query,
        "tables": tables
    })
    
    domain = response.content.strip().lower()
    print(f"🔀 Routed to domain: {domain}")
    
    return {**state, "domain": domain}