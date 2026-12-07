"""Outgoing email (password resets), sent from the owner's Gmail through a Google Apps Script web app.

The script (deploy/mail-relay/Code.gs) checks a shared secret and calls Gmail. Google's servers send the mail,
so this needs only HTTPS from our host, and no email company that refuses Iranian accounts.
"""
import logging

import httpx

from app.core.config import get_settings

log = logging.getLogger("smoothie.mail")


def configured() -> bool:
    s = get_settings()
    return s.mail_relay_url.startswith("https://script.google.com/") and len(s.mail_relay_secret) >= 24


def send(to: str, subject: str, text: str, html: str) -> None:
    """Runs as a background task, after the response is sent, so a slow mail server never shows in timing."""
    s = get_settings()
    if not configured():
        if not s.is_production:  # local development: the link goes to the server log instead of an inbox
            log.warning("Email not configured. To %s: %s\n%s", to, subject, text)
        return
    try:
        # Apps Script answers a POST with a redirect to its result page; follow it to read the outcome
        r = httpx.post(s.mail_relay_url, timeout=30, follow_redirects=True,
                       json={"secret": s.mail_relay_secret, "to": to, "subject": subject, "text": text, "html": html,
                             "name": s.mail_from_name})
        r.raise_for_status()
        if r.text.strip() != "ok":
            log.error("Mail relay refused: %s", r.text[:200])
    except httpx.HTTPError as e:
        log.error("Sending email failed: %s", e)
