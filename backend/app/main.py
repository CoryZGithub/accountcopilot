"""AccountCopilot FastAPI application factory and default ASGI entry point."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.core.config import Settings, get_settings
from app.db.sandbox import SandboxStore
from app.db.seed import seed_demo_data
from app.db.session import DatabaseManager
from app.guardrails.rate_limiter import HaikuBudget, UsageBudgetGuard
from app.rag.retriever import HybridRetriever
from app.services.orchestrator import ChatOrchestrator


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and wire a fully initialized AccountCopilot FastAPI app."""
    app_settings = settings or get_settings()

    db_manager = DatabaseManager(app_settings.database_url)
    db_manager.create_tables()
    with db_manager.session_factory() as session:
        seed_demo_data(session)

    retriever = HybridRetriever(kb_dir=app_settings.kb_path)
    budget_guard = UsageBudgetGuard(
        per_ip_per_hour=app_settings.rate_limit_per_ip_per_hour,
        daily_live_cap=app_settings.daily_live_request_cap,
    )
    orchestrator = ChatOrchestrator(
        settings=app_settings,
        retriever=retriever,
        budget_guard=budget_guard,
        haiku_budget=HaikuBudget(db_manager.session_factory, app_settings.haiku_monthly_budget_usd)
        if app_settings.haiku_monthly_budget_usd is not None else None,
    )

    application = FastAPI(
        title="AccountCopilot API",
        version="0.2.0",
        description=(
            "AI-assisted NimbusCloud account & knowledge-base support assistant with "
            "server-enforced multi-tenant tools, Hybrid RAG, guardrails, and live trace streaming."
        ),
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=app_settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.state.settings = app_settings
    application.state.db_manager = db_manager
    application.state.sandboxes = SandboxStore()
    application.state.retriever = retriever
    application.state.budget_guard = budget_guard
    application.state.orchestrator = orchestrator

    application.include_router(router)
    return application


app = create_app()
