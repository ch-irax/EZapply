from dataclasses import dataclass
from app.core.config import get_settings


@dataclass(frozen=True)
class AIConfig:
    api_key: str
    model: str
    embedding_model: str
    timeout_seconds: float
    max_retries: int

    @property
    def enabled(self) -> bool:
        return bool(self.api_key and self.api_key.strip())


def get_ai_config() -> AIConfig:
    settings = get_settings()
    return AIConfig(
        api_key=settings.openai_api_key.strip(),
        model=settings.openai_model,
        embedding_model=settings.openai_embedding_model,
        timeout_seconds=settings.ai_timeout_seconds,
        max_retries=settings.ai_max_retries,
    )
