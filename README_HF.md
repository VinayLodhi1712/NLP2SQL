---
title: Text2SQL — Multi-Agent NL to SQL
emoji: 🗄️
colorFrom: blue
colorTo: purple
sdk: docker
pinned: false
app_port: 7860
---

# Text2SQL — Multi-Agent Natural Language to SQL

A production-grade NL2SQL system powered by **LangGraph + Groq (LLaMA 3.1)**.

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| POST | `/create-session` | Create upload session |
| POST | `/upload-file` | Upload CSV / XLSX |
| POST | `/upload-schema` | Upload SQLite .db file |
| POST | `/query` | Query the demo e-commerce DB |
| POST | `/query-session` | Query your uploaded DB |
| GET | `/schema/{session_id}` | Get schema for session |
| GET | `/history/{session_id}` | Get query history |
| GET | `/docs` | Interactive API docs (Swagger) |

## Environment Variables

Set these in the HF Space **Settings → Variables and secrets**:

| Variable | Required | Description |
|----------|----------|-------------|
| `GROQ_API_KEY` | ✅ | Your Groq API key (get free at console.groq.com) |
| `DB_DOWNLOAD_URL` | ✅ | Direct URL to download `text2sql.db` |
| `KB_DOWNLOAD_URL` | ✅ | Direct URL to download `kb.pkl` |
| `FRONTEND_URL` | Optional | Your deployed frontend URL (for CORS) |
