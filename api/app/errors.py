from fastapi import HTTPException


def api_error(
    status: int, code: str, message: str, headers: dict[str, str] | None = None, **extra: str
) -> HTTPException:
    """Every error the API raises has a stable code and a message fit to show the user."""
    return HTTPException(status, {"code": code, "message": message, **extra}, headers)
