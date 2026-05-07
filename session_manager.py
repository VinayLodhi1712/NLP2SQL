"""
Session manager for handling uploaded files and user sessions
"""
import pandas as pd
from typing import Dict, Optional
import uuid

# Global session storage
# In production, use Redis or database
sessions: Dict[str, Dict] = {}

class SessionManager:
    @staticmethod
    def create_session() -> str:
        """Create a new session and return session ID"""
        session_id = str(uuid.uuid4())
        sessions[session_id] = {
            "dataframes": {},  # {table_name: dataframe}
            "schema": {},
            "suggested_queries": []
        }
        return session_id
    
    @staticmethod
    def get_session(session_id: str) -> Optional[Dict]:
        """Get session data"""
        return sessions.get(session_id)
    
    @staticmethod
    def store_dataframe(session_id: str, table_name: str, df: pd.DataFrame):
        """Store dataframe in session"""
        if session_id not in sessions:
            sessions[session_id] = {"dataframes": {}, "schema": {}, "suggested_queries": []}
        sessions[session_id]["dataframes"][table_name] = df
    
    @staticmethod
    def get_dataframe(session_id: str, table_name: str) -> Optional[pd.DataFrame]:
        """Get dataframe from session"""
        if session_id in sessions:
            return sessions[session_id]["dataframes"].get(table_name)
        return None
    
    @staticmethod
    def set_schema(session_id: str, schema: Dict):
        """Store schema info"""
        if session_id in sessions:
            sessions[session_id]["schema"] = schema
    
    @staticmethod
    def set_suggested_queries(session_id: str, queries: list):
        """Store suggested queries"""
        if session_id in sessions:
            sessions[session_id]["suggested_queries"] = queries
    
    @staticmethod
    def get_schema(session_id: str) -> Dict:
        """Get schema"""
        if session_id in sessions:
            return sessions[session_id]["schema"]
        return {}
    
    @staticmethod
    def get_suggested_queries(session_id: str) -> list:
        """Get suggested queries"""
        if session_id in sessions:
            return sessions[session_id]["suggested_queries"]
        return []

def generate_schema_from_df(df: pd.DataFrame) -> Dict:
    """Extract schema information from dataframe"""
    schema = {
        "columns": [],
        "row_count": len(df),
        "column_types": {}
    }
    
    for col in df.columns:
        col_type = str(df[col].dtype)
        schema["columns"].append(col)
        schema["column_types"][col] = col_type
    
    return schema

def generate_suggested_queries(table_name: str, schema: Dict) -> list:
    """Generate common query suggestions based on schema"""
    columns = schema.get("columns", [])
    suggestions = []
    
    if not columns:
        return suggestions
    
    # Suggest basic queries
    suggestions.append(f"Show me the first 10 rows from {table_name}")
    suggestions.append(f"Count total rows in {table_name}")
    
    # Numeric columns - suggest aggregations
    numeric_cols = [col for col, dtype in schema.get("column_types", {}).items() 
                    if "int" in dtype or "float" in dtype]
    if numeric_cols:
        suggestions.append(f"What is the average of {numeric_cols[0]} in {table_name}?")
        suggestions.append(f"What is the maximum {numeric_cols[0]} in {table_name}?")
    
    # String columns - suggest group by
    string_cols = [col for col, dtype in schema.get("column_types", {}).items() 
                   if "object" in dtype or "string" in dtype.lower()]
    if string_cols and numeric_cols:
        suggestions.append(f"Show me {numeric_cols[0]} grouped by {string_cols[0]}")
    
    # Date columns - suggest time-based queries
    date_cols = [col for col in columns if "date" in col.lower() or "time" in col.lower()]
    if date_cols:
        suggestions.append(f"Show me records by {date_cols[0]}")
    
    return suggestions[:5]  # Return top 5 suggestions
