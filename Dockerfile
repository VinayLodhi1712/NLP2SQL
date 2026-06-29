# ── Stage 1: builder ───────────────────────────────────────────────────────
FROM python:3.11-slim AS builder

WORKDIR /app

# Install system build deps
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies (cached layer)
COPY requirements.txt .
RUN pip install --no-cache-dir --user -r requirements.txt


# ── Stage 2: runtime ───────────────────────────────────────────────────────
FROM python:3.11-slim AS runtime

WORKDIR /app

# Copy installed packages from builder
COPY --from=builder /root/.local /root/.local
ENV PATH=/root/.local/bin:$PATH

# Copy application source
COPY agents/         ./agents/
COPY api.py          .
COPY graph.py        .
COPY session_manager.py .
COPY kb_builder.py   .
COPY knowledge_base.py  .
COPY shared_llm.py   .

# Copy the pre-built knowledge base and database
COPY kb.pkl          .
COPY text2sql.db     .

# Expose the API port
# Hugging Face Spaces requires port 7860
# Render/Railway use $PORT env var — override via CMD if needed
EXPOSE 7860

# Run with 2 workers (good for Hugging Face Spaces free tier)
# For Render/Railway, use: uvicorn api:app --host 0.0.0.0 --port $PORT
CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "7860", "--workers", "1"]
