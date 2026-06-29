"""
startup.py — Downloads large assets (text2sql.db, kb.pkl) at container startup
if they don't already exist locally.

Set these env vars in your deployment dashboard:
  DB_DOWNLOAD_URL   → direct download URL for text2sql.db
  KB_DOWNLOAD_URL   → direct download URL for kb.pkl

If the env vars are not set, the app assumes the files already exist on disk
(e.g. local dev, or a platform that supports persistent volumes).
"""
import os
import urllib.request
import logging

logger = logging.getLogger("nl2sql.startup")

def download_if_missing(url: str | None, dest_path: str, label: str) -> bool:
    """Download a file from `url` to `dest_path` if it doesn't exist yet."""
    if os.path.exists(dest_path):
        logger.info("%s already exists at %s — skipping download.", label, dest_path)
        return True

    if not url:
        logger.warning(
            "%s not found at %s and %s_DOWNLOAD_URL is not set. "
            "Some features may not work.",
            label, dest_path, label.upper().replace(" ", "_")
        )
        return False

    logger.info("Downloading %s from %s …", label, url)
    try:
        urllib.request.urlretrieve(url, dest_path)
        size_mb = os.path.getsize(dest_path) / (1024 * 1024)
        logger.info("%s downloaded successfully (%.1f MB).", label, size_mb)
        return True
    except Exception as e:
        logger.error("Failed to download %s: %s", label, e)
        return False


def ensure_assets():
    """Called once at FastAPI startup to make sure DB and KB are present."""
    logging.basicConfig(level=logging.INFO, format="%(asctime)s  %(levelname)s  %(message)s")

    download_if_missing(
        url=os.getenv("DB_DOWNLOAD_URL"),
        dest_path="text2sql.db",
        label="text2sql.db",
    )
    download_if_missing(
        url=os.getenv("KB_DOWNLOAD_URL"),
        dest_path="kb.pkl",
        label="kb.pkl",
    )
