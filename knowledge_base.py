import sqlite3
import pickle

conn = sqlite3.connect("text2sql.db")
cursor = conn.cursor()

# Get all table names
cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
tables = [row[0] for row in cursor.fetchall()]

knowledge_base = {}

for table in tables:
    # Get column info
    cursor.execute(f"PRAGMA table_info({table});")
    columns = [row[1] for row in cursor.fetchall()]

    # Get 3 sample rows to help LLM understand data
    cursor.execute(f"SELECT * FROM {table} LIMIT 3;")
    samples = cursor.fetchall()

    knowledge_base[table] = {
        "columns": columns,
        "samples": samples,
    }

    print(f"✅ {table}: {columns}")

conn.close()

# Save to pickle file
with open("kb.pkl", "wb") as f:
    pickle.dump(knowledge_base, f)

print("\n✅ Knowledge base saved to kb.pkl")