"""HTTP and SSE API routes matching the AccountCopilot frontend contract."""

from __future__ import annotations

import uuid
from typing import Any, Literal, cast

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import (
    get_account_repo,
    get_app_settings,
    get_client_ip,
    get_db_session,
    get_orchestrator,
    get_retriever,
    get_tenant_context,
)
from app.core.config import Settings
from app.core.exceptions import (
    PermissionDeniedError,
    ResourceNotFoundError,
    ValidationFailureError,
)
from app.core.security import RoleType, TenantContext, create_session_token
from app.db.models import Organization, User
from app.db.repository import AccountRepository
from app.rag.retriever import HybridRetriever
from app.services.orchestrator import ChatOrchestrator

router = APIRouter()


class HistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., max_length=4000)


class ChatStreamRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    conversation_id: str | None = None
    history: list[HistoryItem] = Field(default_factory=list, max_length=12)
    provider_override: Literal["mock", "live"] | None = None


class ConfirmActionRequest(BaseModel):
    decision: Literal["approve", "cancel"]


@router.get("/health", tags=["system"])
async def health(
    settings: Settings = Depends(get_app_settings),
    retriever: HybridRetriever = Depends(get_retriever),
) -> dict[str, Any]:
    """Liveness check reporting effective LLM provider, model, and indexed KB chunk count."""
    return {
        "status": "ok",
        "service": "accountcopilot-backend",
        "llm_provider": settings.effective_llm_provider,
        "llm_model": settings.effective_llm_model,
        "kb_chunks": len(retriever.chunks),
    }


@router.get("/api/auth/demo-accounts", tags=["auth"])
async def list_demo_accounts(
    session: Session = Depends(get_db_session),
    settings: Settings = Depends(get_app_settings),
) -> dict[str, Any]:
    """Start a visit: demo accounts with signed tokens for one new private copy of the data."""
    sandbox_id = uuid.uuid4().hex
    rows = (
        session.query(User, Organization)
        .join(Organization, User.org_id == Organization.org_id)
        .order_by(Organization.org_id.desc())
        .all()
    )
    accounts: list[dict[str, Any]] = []
    for user, org in rows:
        ctx = TenantContext(
            user_id=user.user_id,
            org_id=org.org_id,
            role=cast(RoleType, user.role),
            user_name=user.name,
            email=user.email,
            org_name=org.name,
            sandbox_id=sandbox_id,
        )
        token = create_session_token(ctx, settings.session_secret)
        accounts.append(
            {
                "user_id": user.user_id,
                "org_id": org.org_id,
                "org_name": org.name,
                "user_name": user.name,
                "email": user.email,
                "role": user.role,
                "plan_tier": org.plan_tier,
                "session_token": token,
                "summary": user.demo_summary,
            }
        )
    # Put Meridian Analytics first as the default demo account
    accounts.sort(key=lambda a: (0 if a["org_id"] == "org_meridian" else 1, a["org_name"]))
    return {"accounts": accounts}


@router.get("/api/account/summary", tags=["account"])
async def get_account_summary(
    repo: AccountRepository = Depends(get_account_repo),
) -> dict[str, Any]:
    """Return the authenticated organization's full live dashboard summary."""
    return repo.get_full_portal_summary()


@router.post("/api/chat/stream", tags=["chat"])
async def stream_chat(
    payload: ChatStreamRequest,
    client_ip: str = Depends(get_client_ip),
    ctx: TenantContext = Depends(get_tenant_context),
    repo: AccountRepository = Depends(get_account_repo),
    orchestrator: ChatOrchestrator = Depends(get_orchestrator),
) -> StreamingResponse:
    """Stream assistant tokens and structured trace events over Server-Sent Events."""
    history = [item.model_dump() for item in payload.history]
    stream = orchestrator.stream_turn(
        message=payload.message,
        ctx=ctx,
        repo=repo,
        history=history,
        provider_override=payload.provider_override,
        client_ip=client_ip,
    )
    return StreamingResponse(
        stream,
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/api/actions/{action_id}/confirm", tags=["actions"])
async def confirm_action(
    action_id: str,
    payload: ConfirmActionRequest,
    repo: AccountRepository = Depends(get_account_repo),
) -> dict[str, Any]:
    """Approve or cancel a pending confirmation-gated account mutation (tenant + RBAC enforced)."""
    try:
        return repo.confirm_pending_action(action_id=action_id, decision=payload.decision)
    except PermissionDeniedError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValidationFailureError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/api/kb/docs", tags=["kb"])
async def list_kb_docs(
    retriever: HybridRetriever = Depends(get_retriever),
) -> dict[str, Any]:
    """List indexed Knowledge Base articles and their section headings."""
    return {
        "docs": [
            {
                "doc_id": d.doc_id,
                "title": d.title,
                "category": d.category,
                "updated_at": d.updated_at,
                "sections": d.sections,
            }
            for d in retriever.docs
        ]
    }


@router.get("/api/traces/recent", tags=["traces"])
async def list_recent_traces(
    repo: AccountRepository = Depends(get_account_repo),
    settings: Settings = Depends(get_app_settings),
) -> dict[str, Any]:
    """Return recent persisted turn traces strictly scoped to the authenticated tenant."""
    # The public demo has no real sign-in. Only expose the visitor's current SSE stream.
    if settings.app_env == "production":
        raise HTTPException(status_code=404, detail="Trace history is disabled.")
    return {"traces": repo.list_recent_traces(limit=20)}
