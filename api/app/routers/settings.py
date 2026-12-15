from uuid import UUID

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from ..deps import User, UserDb
from ..errors import api_error
from ..schemas import AccountDeletion, Job
from ..services import account, jobs
from ..services.activity import log
from ..services.export import build_archive

router = APIRouter(prefix="/settings", tags=["settings"])


@router.post("/export", status_code=202)
def request_export(user: User, db: UserDb) -> Job:
    job = jobs.enqueue_once(db, user.id, "export")
    log(db, user.id, "export.requested", job_id=job.id)
    return job


@router.get("/export")
def latest_export(user: User, db: UserDb) -> Job | None:
    return jobs.latest_job(db, user.id, "export")


@router.get(
    "/export/{job_id}/download",
    response_class=StreamingResponse,
    responses={200: {"content": {"application/zip": {}}}},
)
def download_export(job_id: UUID, request: Request, user: User, db: UserDb) -> StreamingResponse:
    row = db.execute(
        "select result, updated_at from app.job "
        "where id = %s and user_id = %s and kind = 'export' and status = 'succeeded'",
        [job_id, user.id],
    ).fetchone()
    if row is None or row["result"] is None:
        raise api_error(404, "export_not_found", "That export is no longer available.")
    exported_at = row["updated_at"]
    head = {
        "account": {"id": str(user.id), "email": user.email},
        "exported_at": exported_at.isoformat(),
    }
    archive = build_archive(
        db,
        user.id,
        head,
        row["result"],
        request.app.state.cipher,
        request.app.state.storage,
    )
    log(db, user.id, "export.downloaded", job_id=job_id)

    def chunks():
        with archive:
            while chunk := archive.read(64 * 1024):
                yield chunk

    filename = f"masters-portal-export-{exported_at:%Y-%m-%d}.zip"
    return StreamingResponse(
        chunks(),
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


@router.delete("/account", status_code=204)
def delete_account(confirmation: AccountDeletion, request: Request, user: User) -> None:
    if confirmation.confirm_email.strip().lower() != user.email.lower():
        raise api_error(400, "confirmation_mismatch", "Type your email address exactly to confirm.")
    account.delete_account(request.app.state.settings, request.app.state.storage, user.id)
