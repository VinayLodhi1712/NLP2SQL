"""
result_explainer.py — new agent that adds plain-English explanation
and confidence score to the final result.
"""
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

_explain_prompt = ChatPromptTemplate.from_template("""
You are a helpful data assistant. Given a user's question and the SQL query that answers it,
do two things:

1. Write one plain-English sentence (max 20 words) summarising what the query does.
   This sentence is for a non-technical user. Start with "This shows..." or "This returns..."
2. Rate your confidence that the SQL is correct and complete: high, medium, or low.
   - high: query is straightforward and unambiguous
   - medium: query might be missing edge cases or assumptions were made
   - low: query may be incorrect or the question was very ambiguous

User question: {query}
Generated SQL: {sql}
Error (if any): {error}

Reply in this EXACT format (no other text):
EXPLANATION: <one sentence>
CONFIDENCE: <high|medium|low>
REASON: <one sentence explaining confidence rating>
""")

def explain_result(state):
    query = state.get("user_query", "")
    sql = state.get("sql_query") or state.get("final_query", "")
    error = state.get("error", "None")

    # If SQL completely failed after retries, return a useful explanation anyway
    if not sql and error:
        return {
            **state,
            "explanation": f"Could not generate a valid SQL query. Error: {error}",
            "confidence": "low",
        }

    try:
        chain = _explain_prompt | llm
        response = chain.invoke({
            "query": query,
            "sql": sql,
            "error": error or "None",
        })

        output = response.content.strip()
        print(f"💬 Explanation output:\n{output}")

        # Parse the structured response
        explanation = "Unable to generate explanation."
        confidence = "medium"

        for line in output.splitlines():
            line = line.strip()
            if line.startswith("EXPLANATION:"):
                explanation = line.replace("EXPLANATION:", "").strip()
            elif line.startswith("CONFIDENCE:"):
                raw_conf = line.replace("CONFIDENCE:", "").strip().lower()
                if raw_conf in ("high", "medium", "low"):
                    confidence = raw_conf

        return {**state, "explanation": explanation, "confidence": confidence}

    except Exception as e:
        print(f"⚠️ Explainer failed: {e}")
        return {**state, "explanation": None, "confidence": "medium"}
