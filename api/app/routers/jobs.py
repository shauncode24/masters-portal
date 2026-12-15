from uuid import UUID

from fastapi import APIRouter

from ..deps import User, UserDb
from ..errors import api_error
from ..schemas import Job
from ..services import jobs

router = APIRouter(prefix="/jobs", tags=["jobs"])


@router.get("/{job_id}")
def read_job(job_id: UUID, user: User, db: UserDb) -> Job:
    job = jobs.get_job(db, user.id, job_id)
    if job is None:
        raise api_error(404, "job_not_found", "No such job.")
    return job
