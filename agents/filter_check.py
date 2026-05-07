import os
from dotenv import load_dotenv
from langchain_groq import ChatGroq
from langchain_core.prompts import ChatPromptTemplate

load_dotenv()

llm = ChatGroq(
    model="llama-3.1-8b-instant",
    api_key=os.getenv("GROQ_API_KEY"),
    temperature=0
)

prompt = ChatPromptTemplate.from_template("""
You are a query analyzer for an e-commerce database.

Analyze if the user query is too vague to generate accurate SQL.
A query is vague if it is missing critical filters like:
- "top" without specifying metric (revenue? orders? ratings?)
- "recent" without a time period
- "best" without specifying what best means
- "show me customers" without any filter

User query: {query}

Reply in this exact format:
VAGUE: yes or no
REASON: one line explanation if vague, else 'Query is specific enough'
SUGGESTION: a more specific version of the query if vague, else 'None'
""")

def check_filters(state):
    query = state["user_query"]

    chain = prompt | llm
    response = chain.invoke({"query": query})
    output = response.content.strip()

    print(f"🔍 Filter Check:\n{output}\n")

    # Parse response
    lines = output.split("\n")
    is_vague = False
    suggestion = None

    for line in lines:
        if line.startswith("VAGUE:") and "yes" in line.lower():
            is_vague = True
        if line.startswith("SUGGESTION:") and "None" not in line:
            # Take only first suggestion before any 'or'
            raw = line.replace("SUGGESTION:", "").strip()
            suggestion = raw.split(" or ")[0].strip().strip("'\"")

    # If vague, replace query with suggestion automatically
    if is_vague and suggestion:
        print(f"⚠️  Vague query detected! Using: {suggestion}")
        return {**state, "user_query": suggestion}

    return state