import sqlite3

def execute_sql(state):
    sql = state["sql_query"]
    
    try:
        conn = sqlite3.connect("text2sql.db")
        cursor = conn.cursor()
        cursor.execute(sql)
        rows = cursor.fetchall()
        conn.close()

        print(f"✅ Query executed successfully")
        print(f"📊 Result: {rows}")

        return {**state, "final_query": sql, "error": None}

    except Exception as e:
        print(f"❌ SQL Error: {e}")
        return {**state, "error": str(e)}