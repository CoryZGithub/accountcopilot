"""FastAPI dependencies for server-derived TenantContext and tenant-scoped repositories."""

from __future__ import annotations

from collections.abc import Generator
from typing import cast

from fastapi import Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import AuthenticationError
from app.core.security import RoleType, TenantContext, verify_session_token
from app.db.models import Organization, User
from app.db.repository import AccountRepository
from app.db.sandbox import SandboxStore
from app.db.session import DatabaseManager
from app.rag.retriever import HybridRetriever
from app.services.orchestrator import ChatOrchestrator


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_db_manager(request: Request) -> DatabaseManager:
    return request.app.state.db_manager


def get_sandbox_store(request: Request) -> SandboxStore:
    return request.app.state.sandboxes


def get_retriever(request: Request) -> HybridRetriever:
    return request.app.state.retriever


def get_orchestrator(request: Request) -> ChatOrchestrator:
    return request.app.state.orchestrator


def get_client_ip(request: Request, settings: Settings = Depends(get_app_settings)) -> str:
    """Return the visitor's address for rate limiting.

    On Render every connection comes from its proxy. Cloudflare, in front of it, sets
    CF-Connecting-IP and rejects visitors who send their own. Elsewhere it can be faked.
    """
    if settings.render and (forwarded := request.headers.get("cf-connecting-ip")):
        return forwarded
    return request.client.host if request.client else "127.0.0.1"


def get_db_session(db_manager: DatabaseManager = Depends(get_db_manager)) -> Generator[Session, None, None]:
    yield from db_manager.get_session()


def get_session_claims(
    authorization: str | None = Header(default=None),
    settings: Settings = Depends(get_app_settings),
) -> TenantContext:
    """Verify the signed Bearer session token and return the identity it claims."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or malformed Authorization Bearer token.",
        )
    raw_token = authorization.split(" ", 1)[1].strip()
    try:
        return verify_session_token(raw_token, settings.session_secret)
    except AuthenticationError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
        ) from exc


def get_sandbox_session(
    claims: TenantContext = Depends(get_session_claims),
    sandboxes: SandboxStore = Depends(get_sandbox_store),
) -> Generator[Session, None, None]:
    """Open the visitor's own copy of the demo data, named by their verified token."""
    yield from sandboxes.get(claims.sandbox_id).get_session()


def get_tenant_context(
    claimed_ctx: TenantContext = Depends(get_session_claims),
    session: Session = Depends(get_sandbox_session),
) -> TenantContext:
    """Re-verify the claimed org/user membership in the visitor's database."""
    # Re-validate user & org exist in DB (prevents stale/forged context drift)
    user = (
        session.query(User)
        .filter(User.user_id == claimed_ctx.user_id, User.org_id == claimed_ctx.org_id)
        .first()
    )
    org = session.query(Organization).filter(Organization.org_id == claimed_ctx.org_id).first()
    if user is None or org is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user or organization no longer exists.",
        )

    return TenantContext(
        user_id=user.user_id,
        org_id=org.org_id,
        role=cast(RoleType, user.role),
        user_name=user.name,
        email=user.email,
        org_name=org.name,
        sandbox_id=claimed_ctx.sandbox_id,
    )


def get_account_repo(
    session: Session = Depends(get_sandbox_session),
    ctx: TenantContext = Depends(get_tenant_context),
) -> AccountRepository:
    return AccountRepository(session=session, ctx=ctx)
