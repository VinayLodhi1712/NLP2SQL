import sqlite3
import pandas as pd
import os

# Connect to SQLite (creates the file automatically)
conn = sqlite3.connect("text2sql.db")

# Map CSV files to table names
csv_tables = {
    "olist_customers_dataset.csv": "customers",
    "olist_orders_dataset.csv": "orders",
    "olist_products_dataset.csv": "products",
    "olist_order_items_dataset.csv": "order_items",
    "olist_order_payments_dataset.csv": "order_payments",
    "olist_order_reviews_dataset.csv": "order_reviews",
    "olist_sellers_dataset.csv": "sellers",
    "olist_geolocation_dataset.csv": "geolocation",
    "product_category_name_translation.csv": "category_translation",
}

for filename, table_name in csv_tables.items():
    filepath = os.path.join("data", filename)
    
    if not os.path.exists(filepath):
        print(f"❌ File not found: {filepath}")
        continue
    
    df = pd.read_csv(filepath)
    df.to_sql(table_name, conn, if_exists="replace", index=False)
    print(f"✅ Loaded {filename} → table: {table_name} ({len(df)} rows)")

conn.close()
print("\n✅ Database created: text2sql.db")