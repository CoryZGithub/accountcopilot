"""Custom domain exceptions for tenant isolation, auth, and tool execution."""


class AccountCopilotError(Exception):
    """Base application exception."""


class AuthenticationError(AccountCopilotError):
    """Raised when a session token is missing, malformed, or invalid."""


class ResourceNotFoundError(AccountCopilotError):
    """Raised when a resource does not exist within the caller's tenant scope.

    Intentionally identical for nonexistent IDs and IDs owned by another tenant
    to prevent cross-tenant resource enumeration.
    """


class PermissionDeniedError(AccountCopilotError):
    """Raised when the authenticated user's role lacks permission for an action."""


class ValidationFailureError(AccountCopilotError):
    """Raised when tool arguments or action transitions are invalid."""
