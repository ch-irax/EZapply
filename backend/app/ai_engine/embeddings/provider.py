import logging
import math
from openai import AsyncOpenAI

from app.ai_engine.config import get_ai_config

logger = logging.getLogger(__name__)


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return max(0.0, min(1.0, dot / (norm_a * norm_b)))


async def generate_embedding(text: str) -> list[float] | None:
    config = get_ai_config()
    if not config.enabled or not text.strip():
        return None
    client = AsyncOpenAI(
        api_key=config.api_key,
        timeout=config.timeout_seconds,
        max_retries=config.max_retries,
    )
    try:
        resp = await client.embeddings.create(model=config.embedding_model, input=text[:8000])
        return list(resp.data[0].embedding)
    except Exception:
        logger.exception("Embedding generation failed; continuing with deterministic scoring")
        return None
