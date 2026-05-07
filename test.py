import sqlite3
import pandas as pd
from graph import graph

# Run through pipeline
result = graph.invoke({
    "user_query": "What is the average order value per customer state?",
    "domain": None,
    "sql_query": None,
    "final_query": None,
    "error": None,
})

print("LLM generated SQL:")
print(result["sql_query"])
print()

# Your correct version
correct_sql = """
SELECT c.customer_state, 
       AVG(op.payment_value) as avg_order_value
FROM customers c
JOIN orders o ON c.customer_id = o.customer_id
JOIN order_payments op ON o.order_id = op.order_id
GROUP BY c.customer_state
ORDER BY avg_order_value DESC
LIMIT 5
"""

conn = sqlite3.connect("text2sql.db")
print("Correct version:")
print(pd.read_sql_query(correct_sql, conn).head())
conn.close()