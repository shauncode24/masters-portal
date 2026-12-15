import logging

from fastapi import APIRouter, Request, Response

from ..schemas import Health

router = APIRouter(tags=["health"])


@router.get("/health")
def health(request: Request, response: Response) -> Health:
    try:
        request.app.state.database.ping()
    except Exception:
        logging.getLogger(__name__).exception("health check: database unreachable")
        response.status_code = 503
        return Health(status="degraded", database=False)
    return Health(status="ok", database=True)
