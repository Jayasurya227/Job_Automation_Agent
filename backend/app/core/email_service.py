"""
Module: email_service.py
Purpose: Automated enterprise email delivery service for Jayasurya (JAI).
         Dispatches personalized private beta approval notifications, welcome letters,
         and OTP verification codes with resilient SMTP delivery and JAI creator signature.
Standards: Rule 1 (Zero Vulnerability & Secure Headers),
           Rule 2 (Strict Type & Error Resilience),
           Rule 5 (Principal/Staff Production Reliability).
"""
import os
import smtplib
import logging
from datetime import datetime, timezone
from typing import Dict, Any, Optional
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr

logger = logging.getLogger("core.email_service")

# ---------------------------------------------------------------------------
# JAI Administrator Identity & Email Constants
# ---------------------------------------------------------------------------
JAI_CREATOR_NAME = "JAI - Autonomous Job Agent"
JAI_PERSONAL_CONTACT_EMAIL = "rayavaramjayasurya@gmail.com"
DEFAULT_APP_URL = os.getenv("APP_URL", "https://tinyurl.com/3tpufmku")


def get_smtp_credentials() -> Dict[str, Any]:
    """
    Resolves SMTP delivery credentials from backend/.env or account_settings.json.
    Defaults to the pre-configured system service email (jobagent.auth@gmail.com).
    """
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER", "jobagent.auth@gmail.com")
    smtp_password = os.getenv("SMTP_PASSWORD", "") or os.getenv("SMTP_PASS", "")

    # Fallback to local accounts settings if not in env
    if not smtp_user or not smtp_password:
        try:
            from app.agent.mailer import load_account_settings
            settings = load_account_settings()
            if settings.smtp.sender_email and settings.smtp.app_password:
                smtp_host = settings.smtp.host
                smtp_port = settings.smtp.port
                smtp_user = settings.smtp.sender_email
                smtp_password = settings.smtp.app_password
        except Exception as e:
            logger.debug(f"Could not load account_settings fallback: {e}")

    return {
        "host": smtp_host,
        "port": smtp_port,
        "user": smtp_user,
        "password": smtp_password,
    }


def send_beta_approval_email(
    candidate_name: str,
    candidate_email: str,
    app_url: str = DEFAULT_APP_URL
) -> Dict[str, Any]:
    """
    Dispatches the official Private Beta Approval Welcome Email signed by JAI.
    
    Template details:
    - From: JAI (Creator of Autonomous Job Agent) <jobagent.auth@gmail.com>
    - Reply-To: rayavaramjayasurya@gmail.com
    - Personalized greeting: 'Hey Hi {candidate_name}!'
    - Contains encouraging wish & prompt to share feedback.
    - Signature: JAI (Creator of Autonomous Job Agent)
    """
    clean_name = candidate_name.strip() or "Candidate"
    clean_email = candidate_email.strip().lower()

    creds = get_smtp_credentials()
    smtp_host = creds["host"]
    smtp_port = creds["port"]
    smtp_user = creds["user"]
    smtp_password = creds["password"]

    if not smtp_user or not smtp_password:
        logger.warning(
            f"📧 [EMAIL DISPATCHER] SMTP credentials missing. Simulating approval email to {clean_email}."
        )
        return {
            "success": False,
            "simulated": True,
            "message": f"SMTP not fully configured; welcome email preview logged for {clean_email}.",
            "dispatched_at": datetime.now(timezone.utc).isoformat(),
        }

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = "Access Approved - Autonomous Job Agent Private Beta"
        msg["From"] = formataddr((JAI_CREATOR_NAME, smtp_user))
        msg["To"] = clean_email
        msg["Reply-To"] = JAI_PERSONAL_CONTACT_EMAIL

        # Plain text version (RFC compliant fallback)
        plain_text = f"""Dear {clean_name},

Thank you for your interest in the Autonomous Job Agent.

We have reviewed your request, and your private beta access has been approved. You can now access the platform using your registered email address ({clean_email}).

You can sign in to your dashboard here:
{app_url}

As an early beta user, your experience and feedback will directly help us refine the platform. Once you have explored the application, please feel free to share your thoughts using the feedback option inside your portal.

Wishing you the very best in your job search!

Warm regards,
JAI
Creator, Autonomous Job Agent
Contact: {JAI_PERSONAL_CONTACT_EMAIL}

---
You received this email because you requested private beta access to Autonomous Job Agent.
"""

        # Professional, clean executive HTML template
        html_content = f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Access Approved - Autonomous Job Agent</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 40px 16px; margin: 0; color: #1e293b; -webkit-font-smoothing: antialiased;">
  <div style="max-width: 580px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 36px 32px; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.03);">
    
    <!-- Clean Minimalist Header -->
    <div style="border-bottom: 1px solid #f1f5f9; padding-bottom: 20px; margin-bottom: 24px;">
      <h1 style="margin: 0; font-size: 18px; font-weight: 700; color: #0f172a; letter-spacing: -0.01em;">
        Autonomous Job Agent
      </h1>
    </div>

    <!-- Body Content -->
    <div style="font-size: 15px; line-height: 1.7; color: #0f172a;">
      
      <p style="margin: 0 0 16px; font-size: 15px; color: #0f172a; font-weight: 600;">
        Dear {clean_name},
      </p>

      <p style="margin: 0 0 16px; color: #0f172a;">
        Thank you for your interest in the Autonomous Job Agent.
      </p>

      <p style="margin: 0 0 20px; color: #0f172a;">
        We have reviewed your request, and your private beta access has been approved. You can now access the platform using your registered email address (<strong style="color: #000000;">{clean_email}</strong>).
      </p>

      <!-- Clean Action Button -->
      <div style="margin: 28px 0;">
        <a href="{app_url}" target="_blank" style="display: inline-block; background-color: #0f172a; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 12px 28px; border-radius: 8px;">
          Access Your Account &rarr;
        </a>
      </div>

      <p style="margin: 0 0 20px; color: #0f172a;">
        As an early beta user, your experience and feedback will directly help us refine the platform. Once you have explored the application, please feel free to share your thoughts using the feedback option inside your portal.
      </p>

      <p style="margin: 0 0 28px; color: #0f172a;">
        Wishing you the very best in your job search!
      </p>

      <!-- Signature Section -->
      <div style="padding-top: 20px; border-top: 1px solid #f1f5f9;">
        <p style="margin: 0; color: #1e293b; font-size: 14px; font-weight: 500;">Warm regards,</p>
        <p style="margin: 4px 0 0; color: #0f172a; font-size: 16px; font-weight: 700;">JAI</p>
        <p style="margin: 2px 0 0; color: #1e293b; font-size: 13.5px; font-weight: 500;">Creator, Autonomous Job Agent</p>
        <p style="margin: 4px 0 0; color: #334155; font-size: 13px;">
          Contact: <a href="mailto:{JAI_PERSONAL_CONTACT_EMAIL}" style="color: #1d4ed8; font-weight: 600; text-decoration: underline;">{JAI_PERSONAL_CONTACT_EMAIL}</a>
        </p>
      </div>

    </div>

    <!-- Minimalist Footer -->
    <div style="margin-top: 32px; padding-top: 16px; border-top: 1px solid #f1f5f9; text-align: center; color: #94a3b8; font-size: 12px;">
      <p style="margin: 0;">
        You received this email because you requested private beta access to Autonomous Job Agent.
      </p>
    </div>

  </div>
</body>
</html>
"""

        msg.attach(MIMEText(plain_text, "plain"))
        msg.attach(MIMEText(html_content, "html"))

        # Connect with SMTP server and dispatch
        with smtplib.SMTP(smtp_host, smtp_port, timeout=12) as server:
            server.starttls()
            server.login(smtp_user, smtp_password)
            server.send_message(msg)

        logger.info(
            f"📧 [BETA WELCOME EMAIL] Successfully dispatched approval email to {clean_name} ({clean_email}) signed by JAI."
        )

        return {
            "success": True,
            "recipient_email": clean_email,
            "recipient_name": clean_name,
            "message": f"Welcome email successfully sent to {clean_email}.",
            "dispatched_at": datetime.now(timezone.utc).isoformat(),
        }

    except Exception as e:
        logger.warning(
            f"📧 [BETA WELCOME EMAIL] SMTP dispatch warning for {clean_email}: {e}"
        )
        return {
            "success": False,
            "recipient_email": clean_email,
            "recipient_name": clean_name,
            "error": str(e),
            "message": f"User approved, but email delivery encountered notice: {e}",
            "dispatched_at": datetime.now(timezone.utc).isoformat(),
        }
