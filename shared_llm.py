"""
shared_llm.py — Singleton LLM instance shared across all agents.

Why: Previously each agent (router, filter_check, sql_generator, query_validator,
result_explainer) created its own ChatGroq() at module import time.
This wastes resources and makes it hard to change the model in one place.

Usage in agents:
    from shared_llm import get_llm
    llm = get_llm()
"""
import os
import logging
from dotenv import load_dotenv
from langchain_groq import ChatGroq

load_dotenv()
logger = logging.getLogger(__name__)

_llm_instance = None


def get_llm() -> ChatGroq:
    """Return the shared ChatGroq instance. Creates it on first call."""
    global _llm_instance
    if _llm_instance is None:
        api_key = os.getenv("GROQ_API_KEY", "")
        if not api_key:
            logger.warning("GROQ_API_KEY is not set. LLM calls will fail.")
        _llm_instance = ChatGroq(
            model="llama-3.1-8b-instant",
            api_key=api_key,
            temperature=0,
        )
        logger.info("ChatGroq LLM instance created (model=llama-3.1-8b-instant)")
    return _llm_instance
