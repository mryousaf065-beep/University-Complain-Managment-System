import html
import logging
import smtplib
from email.message import EmailMessage
import httpx
from .config import settings

logger = logging.getLogger("ucms.email")


class EmailDeliveryError(Exception):
    def __init__(self, message: str, status_code: int = 502, code: str = "EMAIL_DELIVERY_FAILED"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


def _build_otp_content(recipient_name: str, otp: str) -> tuple[str, str, str]:
    safe_name = html.escape(recipient_name or "Student")
    safe_otp = html.escape(otp)
    system_name = "University Complaint Management System (UCMS)"
    subject = "Your Verification Code — University Complaint Management System"

    text_body = (
        f"{system_name}\n\n"
        f"Hello {recipient_name or 'Student'},\n\n"
        "Use the 6-digit verification code below to verify your email address:\n\n"
        f"    {otp}\n\n"
        "This verification code expires in 5 minutes and allows up to 5 attempts.\n"
        "If you did not request this code, please ignore this email.\n"
    )

    html_body = f"""<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#0f172a;padding:20px 26px;">
        <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#93c5fd;font-weight:600;">Official Campus Portal</div>
        <div style="font-size:18px;font-weight:700;color:#ffffff;margin-top:4px;">{system_name}</div>
      </td>
    </tr>
    <tr>
      <td style="padding:26px;">
        <h1 style="margin:0 0 14px;font-size:20px;font-weight:700;color:#0f172a;">Student Email Verification</h1>
        <p style="margin:0 0 12px;font-size:15px;">Hello <strong>{safe_name}</strong>,</p>
        <p style="margin:0 0 20px;font-size:14px;color:#475569;line-height:1.6;">
          Enter the 6-digit verification code below to verify your email address:
        </p>
        <div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:10px;padding:16px;text-align:center;margin-bottom:20px;">
          <div style="font-family:Consolas,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:0.32em;color:#1d4ed8;">{safe_otp}</div>
        </div>
        <p style="margin:0 0 12px;font-size:13px;color:#334155;">
          <strong>Expiration Notice:</strong> This code expires in <strong>5 minutes</strong> (max 5 attempts).
        </p>
        <p style="margin:0;font-size:12px;color:#991b1b;">
          <strong>Security Warning:</strong> Never share this verification code with anyone.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>"""
    return subject, html_body, text_body


def _clean_env_val(raw: str, prefix: str = "") -> str:
    val = (raw or "").strip().strip('"').strip("'")
    if prefix and val.upper().startswith(f"{prefix.upper()}="):
        val = val[len(prefix) + 1 :].strip().strip('"').strip("'")
    if not val or val.startswith("MY_"):
        return ""
    return val


def send_otp_email(to_email: str, recipient_name: str, otp: str) -> None:
    subject, html_body, text_body = _build_otp_content(recipient_name, otp)
    explicit_from = _clean_env_val(settings.EMAIL_FROM, "EMAIL_FROM")
    smtp_user = _clean_env_val(settings.SMTP_USER, "SMTP_USER")
    email_from = explicit_from or smtp_user

    resend_key = _clean_env_val(settings.RESEND_API_KEY, "RESEND_API_KEY")
    if resend_key.lower().startswith("bearer "):
        resend_key = resend_key[7:].strip()

    if resend_key:
        lower_key = resend_key.lower()
        if not resend_key.startswith("re_") or len(resend_key) < 10 or any(
            token in lower_key for token in ("your_actual_key", "your-actual-key", "placeholder", "replace_me", "re_xxx")
        ):
            raise EmailDeliveryError(
                "RESEND_API_KEY is invalid or still set to a placeholder value. Set an active Resend API key (starts with re_).",
                503,
                "RESEND_INVALID_API_KEY",
            )
        if not explicit_from or "@" not in explicit_from:
            raise EmailDeliveryError(
                "EMAIL_FROM is missing or invalid. Set EMAIL_FROM to an address on your verified Resend domain.",
                503,
                "EMAIL_NOT_CONFIGURED",
            )
        try:
            resp = httpx.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {resend_key}"},
                json={
                    "from": explicit_from,
                    "to": [to_email],
                    "subject": subject,
                    "html": html_body,
                    "text": text_body,
                },
                timeout=12.0,
            )
            if resp.status_code >= 400:
                payload = {}
                try:
                    payload = resp.json()
                except Exception:
                    payload = {}
                err_name = str(payload.get("name", "")).lower()
                err_msg = str(payload.get("message", f"HTTP {resp.status_code}"))
                logger.error("Resend error %s (%s): %s", resp.status_code, err_name, err_msg)
                if "invalid_api_key" in err_name or "api key is invalid" in err_msg.lower():
                    raise EmailDeliveryError(
                        "Resend rejected the server RESEND_API_KEY (API key is invalid). Update RESEND_API_KEY and redeploy.",
                        502,
                        "RESEND_INVALID_API_KEY",
                    )
                if "not verified" in err_msg.lower() or "testing emails" in err_msg.lower():
                    raise EmailDeliveryError(
                        f"Resend rejected EMAIL_FROM: {err_msg}. Verify your domain in Resend Dashboard -> Domains.",
                        502,
                        "RESEND_SENDER_NOT_VERIFIED",
                    )
                raise EmailDeliveryError(f"Resend could not deliver the verification email: {err_msg}", 502, "EMAIL_DELIVERY_FAILED")
            return
        except httpx.RequestError as exc:
            logger.error("Resend request error: %s", exc)
            raise EmailDeliveryError("Unable to reach Resend email service.")

    if settings.SENDGRID_API_KEY.strip():
        if not email_from:
            raise EmailDeliveryError("EMAIL_FROM must be set when using SendGrid.", 503, "EMAIL_NOT_CONFIGURED")
        sender_addr = email_from.split("<")[-1].rstrip(">").strip()
        try:
            resp = httpx.post(
                "https://api.sendgrid.com/v3/mail/send",
                headers={"Authorization": f"Bearer {settings.SENDGRID_API_KEY.strip()}"},
                json={
                    "personalizations": [{"to": [{"email": to_email, "name": recipient_name}]}],
                    "from": {"email": sender_addr},
                    "subject": subject,
                    "content": [
                        {"type": "text/plain", "value": text_body},
                        {"type": "text/html", "value": html_body},
                    ],
                },
                timeout=12.0,
            )
            if resp.status_code >= 400:
                logger.error("SendGrid error %s", resp.status_code)
                raise EmailDeliveryError("Failed to deliver OTP email via SendGrid.")
            return
        except httpx.RequestError as exc:
            logger.error("SendGrid request error: %s", exc)
            raise EmailDeliveryError("Unable to reach SendGrid email service.")

    if settings.SMTP_HOST.strip():
        if not email_from:
            raise EmailDeliveryError("EMAIL_FROM or SMTP_USER must be set for SMTP.", 503, "EMAIL_NOT_CONFIGURED")
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = email_from
        msg["To"] = to_email
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")
        try:
            if settings.SMTP_PORT == 465:
                with smtplib.SMTP_SSL(settings.SMTP_HOST.strip(), settings.SMTP_PORT, timeout=15) as server:
                    if settings.SMTP_USER:
                        server.login(settings.SMTP_USER, settings.SMTP_PASS)
                    server.send_message(msg)
            else:
                with smtplib.SMTP(settings.SMTP_HOST.strip(), settings.SMTP_PORT, timeout=15) as server:
                    if settings.SMTP_USE_TLS:
                        server.starttls()
                    if settings.SMTP_USER:
                        server.login(settings.SMTP_USER, settings.SMTP_PASS)
                    server.send_message(msg)
            return
        except Exception as exc:
            logger.error("SMTP error: %s", exc)
            raise EmailDeliveryError("Failed to send OTP email via SMTP.")

    raise EmailDeliveryError(
        "Real email delivery is not configured. Set RESEND_API_KEY, SENDGRID_API_KEY, or SMTP credentials.",
        503,
        "EMAIL_NOT_CONFIGURED",
    )
