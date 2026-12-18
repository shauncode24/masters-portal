"""Task reminders by email, sent by the worker. Off until SMTP settings are present and the
owner turns reminders on in Settings."""

import logging
import smtplib
from email.message import EmailMessage

from ..config import Settings
from ..db import Database

logger = logging.getLogger(__name__)


def _message(settings: Settings, row: dict) -> EmailMessage:
    when = f"{row['due_date']:%d %b %Y}"
    if row["due_time"]:
        when += f", {row['due_time']:%H:%M} ({row['zone']})"
    message = EmailMessage()
    message["From"] = settings.smtp_from
    message["To"] = row["email"]
    message["Subject"] = " ".join(f"Reminder: {row['title']}".split())[:150]
    message.set_content(
        f"{row['title']}\nDue {when}.\n\n{settings.origins[0]}/calendar\n\n"
        "You can turn these emails off in Settings.\n"
    )
    return message


def send_due(database: Database, settings: Settings) -> int:
    """Send what is due. A reminder that cannot be sent is tried again next time."""
    if not settings.smtp_host:
        return 0
    with database.worker() as conn:
        rows = conn.execute("select * from app.claim_email_reminders()").fetchall()
    if not rows:
        return 0
    unsent = list(rows)
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as smtp:
            if settings.smtp_starttls:
                smtp.starttls()
            if settings.smtp_user:
                smtp.login(settings.smtp_user, settings.smtp_password.get_secret_value())
            while unsent:
                smtp.send_message(_message(settings, unsent[0]))
                unsent.pop(0)
    except (OSError, smtplib.SMTPException):
        # The address and title stay out of the log.
        logger.exception("could not send reminders")
        with database.worker() as conn:
            for row in unsent:
                conn.execute("select app.release_email_reminder(%s)", [row["task_id"]])
    return len(rows) - len(unsent)
