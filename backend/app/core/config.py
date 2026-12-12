"""Application configuration loaded from environment variables and .env."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Runtime settings for the AccountCopilot backend."""

    model_config = SettingsConfigDict(
        env_file=(REPO_ROOT / ".env", ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    render: bool = False  # Render sets RENDER=true on every service.
    log_level: str = "INFO"
    session_secret: str = "dev-session-secret-change-in-production"

    database_url: str = f"sqlite:///{(REPO_ROOT / 'backend' / 'accountcopilot.db').as_posix()}"
    kb_dir: str = str(REPO_ROOT / "kb")

    # LLM configuration: mock | openai | anthropic | gemini
    llm_provider: str = "mock"
    llm_model: str = "gpt-6.1-terra"
    embedding_provider: str = "local"

    openai_api_key: str = ""
    anthropic_api_key: str = ""
    gemini_api_key: str = ""

    backend_cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Guardrails & cost protection
    rate_limit_per_ip_per_hour: int = 30
    daily_live_request_cap: int = 200
    haiku_monthly_budget_usd: float | None = None
    max_tool_steps: int = 4

    # Hybrid RAG tuning
    rag_top_k: int = 5
    rag_min_rrf_score: float = 0.014

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.backend_cors_origins.split(",") if origin.strip()]

    @property
    def kb_path(self) -> Path:
        return Path(self.kb_dir)

    @property
    def effective_llm_provider(self) -> str:
        provider = self.llm_provider.lower().strip()
        if provider == "openai" and not self.openai_api_key:
            return "mock"
        if provider == "anthropic" and not self.anthropic_api_key:
            return "mock"
        if provider == "gemini" and not self.gemini_api_key:
            return "mock"
        return provider if provider in {"mock", "openai", "anthropic", "gemini"} else "mock"

    @property
    def effective_llm_model(self) -> str:
        if self.effective_llm_provider == "mock":
            return "mock-deterministic-v1"
        return self.llm_model


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
