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

# Hugging Face Spaces runs as a non-root user — create app dir owned by user 1000
RUN useradd -m -u 1000 appuser
WORKDIR /app

# Copy installed packages from builder
COPY --from=builder /root/.local /home/appuser/.local
ENV PATH=/home/appuser/.local/bin:$PATH

# Copy application source (no large binary files here)
COPY agents/            ./agents/
COPY api.py             .
COPY graph.py           .
COPY session_manager.py .
COPY kb_builder.py      .
COPY knowledge_base.py  .
COPY shared_llm.py      .
COPY startup.py         .

# Give appuser ownership
RUN chown -R appuser:appuser /app
USER appuser

# ── Runtime asset download ──────────────────────────────────────────────────
# text2sql.db (107 MB) and kb.pkl are NOT baked into the image.
# They are downloaded at startup via startup.py from env-configured URLs:
#   DB_DOWNLOAD_URL  → direct link to text2sql.db
#   KB_DOWNLOAD_URL  → direct link to kb.pkl
#
# How to get these URLs (free options):
#   - Upload to Hugging Face Dataset repo → use the raw download URL
#   - Upload to Google Drive → use a direct-download link (gdown)
#   - Upload to any public S3 / R2 / Backblaze bucket

# Hugging Face Spaces requires port 7860
EXPOSE 7860

# Single worker on HF free tier (2 vCPU, 16 GB RAM)
# For Render/Railway: override PORT via env and use --port $PORT
CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "7860", "--workers", "1"]
