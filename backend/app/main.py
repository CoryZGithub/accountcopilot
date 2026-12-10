"""AccountCopilot FastAPI application entry point."""

from fastapi import FastAPI

app = FastAPI(
    title="AccountCopilot API",
    version="0.1.0",
    description="AI-assisted account & knowledge-base support assistant with tenant-scoped tools and hybrid RAG.",
)


@app.get("/health", tags=["system"])
async def health() -> dict[str, str]:
    """Liveness check endpoint."""
    return {"status": "ok", "service": "accountcopilot-backend"}
