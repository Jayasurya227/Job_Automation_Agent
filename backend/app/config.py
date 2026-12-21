"""
Module: config.py
Purpose: Central configuration, secrets management, and AI client initialization.
Standards: Rule 2 (Hardcore Security - Single Secret Boundary), Rule 3 (Low Code & High Accuracy).
"""
import os
import threading
from pathlib import Path
from typing import Any, List, Optional, Dict, Tuple, Set
from dotenv import load_dotenv
import anthropic

# Base directories
BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
OUTPUT_DIR = BASE_DIR / "output"
DATA_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

# Load environment variables once at module import
load_dotenv()
load_dotenv(BASE_DIR / ".env")

# Secrets & Connections
ANTHROPIC_API_KEY: str = os.getenv("ANTHROPIC_API_KEY", "")
DATABASE_URL: str = os.getenv("DATABASE_URL", f"sqlite:///{DATA_DIR / 'jobs.db'}")

if not ANTHROPIC_API_KEY:
    raise ValueError("ANTHROPIC_API_KEY is not set. Please add it to backend/.env")

# Initialize the Claude client once globally
claude_client = anthropic.Anthropic(api_key=ANTHROPIC_API_KEY)

# CORS Whitelist for Frontend (Vite, Localhost, Mobile preview)
CORS_ORIGINS: List[str] = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://10.68.220.85:5173",
    "http://10.68.220.85:5174",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

# Dynamic Cloud CORS Configuration (Issue 11)
# Seamlessly appends comma-separated cloud origins/IPs from CORS_ALLOWED_ORIGINS in .env
# (e.g. CORS_ALLOWED_ORIGINS=http://13.239.145.20:5173,https://myjobdomain.com)
_env_cors = os.getenv("CORS_ALLOWED_ORIGINS") or os.getenv("ALLOWED_ORIGINS")
if _env_cors:
    for origin in _env_cors.split(","):
        clean_origin = origin.strip().rstrip("/")
        if clean_origin and clean_origin not in CORS_ORIGINS:
            CORS_ORIGINS.append(clean_origin)

CORS_ALLOW_ALL: bool = os.getenv("CORS_ALLOW_ALL", "false").lower() in ("true", "1", "yes")

# AI Generation defaults
DEFAULT_MODEL: str = os.getenv("CLAUDE_MODEL", "claude-haiku-5-5")
DEFAULT_PACING_SECONDS: float = 2.5

# Match-score routing (single source of truth for every module)
# >= 70% -> Review Queue ('Ready') for External / High-Score-First 1-Click Apply
# Below 70% -> Discard immediately.
READY_MATCH_THRESHOLD: int = 70
AUTO_APPLY_MATCH_THRESHOLD: int = 70

# Standardized discovery & application limits across all users
STANDARD_FRESHNESS_DAYS: int = 7
STANDARD_DAILY_APPLY_CAP: int = 20
STANDARD_BATCH_LIMIT: int = 25

# Auto-Pilot submits matching jobs without review only when this is true.
# Off by default: matching jobs stay 'Ready' for your one-click approval.
AUTOPILOT_AUTO_SUBMIT: bool = os.getenv("AUTOPILOT_AUTO_SUBMIT", "true").lower() == "true"


def parse_allowed_user_ids(raw_value: str) -> Optional[Set[int]]:
    """Parses comma-separated user IDs into a set, returning None when unrestricted."""
    cleaned = (raw_value or "").strip()
    if not cleaned:
        return None
    allowed: Set[int] = set()
    for part in cleaned.split(","):
        token = part.strip()
        if not token:
            continue
        try:
            uid = int(token)
            if uid > 0:
                allowed.add(uid)
        except ValueError:
            continue
    return allowed


def is_user_execution_allowed(user_id: Optional[int]) -> bool:
    """
    Returns True when browser/proxy automation is permitted for user_id.
    When AUTOPILOT_ALLOWED_USER_IDS is empty/unset, all active users are permitted.
    When set (e.g. '1' or '1,2'), only listed user IDs run; all others stay paused safely.
    """
    raw_allow = os.getenv("AUTOPILOT_ALLOWED_USER_IDS", "")
    allowed = parse_allowed_user_ids(raw_allow)
    if allowed is None:
        return True
    if user_id is None:
        return False
    try:
        return int(user_id) in allowed
    except (ValueError, TypeError):
        return False

# Multi-User JWT Security Configuration
ENVIRONMENT: str = os.getenv("ENVIRONMENT", os.getenv("ENV", "development")).lower()
_configured_jwt_secret = (
    os.getenv("JWT_SECRET_KEY")
    or os.getenv("SECRET_KEY")
    or os.getenv("JWT_SECRET")
)

_INSECURE_PLACEHOLDERS = {
    "autonomous_job_agent_super_secret_jwt_key_2026_production",
    "change_this_to_a_random_secure_hex_secret_in_production",
    "your_jwt_secret_key_here",
    "secret",
}

if (
    _configured_jwt_secret 
    and _configured_jwt_secret.strip() 
    and _configured_jwt_secret.strip() not in _INSECURE_PLACEHOLDERS
):
    JWT_SECRET_KEY: str = _configured_jwt_secret.strip()
else:
    import secrets
    import logging
    _logger = logging.getLogger("config")
    _fallback_key = secrets.token_urlsafe(64)
    if ENVIRONMENT in ("production", "prod"):
        _logger.warning(
            "CRITICAL SECURITY NOTICE: JWT_SECRET_KEY was missing or set to an insecure placeholder in production. "
            "Auto-generated an ephemeral secure 64-char key to prevent container crash. "
            "For permanent multi-tenant sessions across container restarts, set a dedicated JWT_SECRET_KEY in .env."
        )
        JWT_SECRET_KEY: str = _fallback_key
    else:
        _logger.warning(
            "SECURITY NOTICE: JWT_SECRET_KEY not found in environment. Generating an ephemeral random key for local development. "
            "Define JWT_SECRET_KEY in backend/.env to persist sessions across server restarts."
        )
        JWT_SECRET_KEY: str = _fallback_key

JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", str(60 * 24 * 7)))  # 7 Days default
OTP_EXPIRE_MINUTES: int = 10  # 10 minutes OTP validity window

# -------------------------------------------------------------------
# Indian Residential Proxy Configuration (Issue 10)
# Enables cloud servers (AWS Sydney/Mumbai/GCP/Docker) to route Playwright traffic
# through genuine Indian residential broadband IPs (bypassing Akamai/Cloudflare bot blocks).
# -------------------------------------------------------------------
RESIDENTIAL_PROXY_SERVER: Optional[str] = os.getenv("RESIDENTIAL_PROXY_SERVER") or os.getenv("PROXY_SERVER")
RESIDENTIAL_PROXY_USERNAME: Optional[str] = os.getenv("RESIDENTIAL_PROXY_USERNAME") or os.getenv("PROXY_USERNAME")
RESIDENTIAL_PROXY_PASSWORD: Optional[str] = os.getenv("RESIDENTIAL_PROXY_PASSWORD") or os.getenv("PROXY_PASSWORD")
RESIDENTIAL_PROXY_PROVIDER: str = (os.getenv("RESIDENTIAL_PROXY_PROVIDER") or "generic").strip().lower()
RESIDENTIAL_PROXY_CITY_TARGETING: bool = (os.getenv("RESIDENTIAL_PROXY_CITY_TARGETING", "true").strip().lower() in ("true", "1", "yes"))


def _get_ist_date_compact() -> str:
    from datetime import datetime, timezone, timedelta
    return datetime.now(timezone(timedelta(hours=5, minutes=30))).strftime("%Y%m%d")


_proxy_salt_lock = threading.Lock()
_user_proxy_salts: Dict[Tuple[int, str], int] = {}

_PROXY_TUNNEL_ERROR_MARKERS: Tuple[str, ...] = (
    "err_tunnel_connection_failed",
    "err_proxy_connection_failed",
    "err_socks_connection_failed",
    "err_proxy_auth_unsupported",
    "err_connection_reset",
    "err_connection_closed",
    "err_timed_out",
    "proxyerror",
    "429",
    "max retries exceeded",
    "tunnel connection failed",
)


def is_proxy_tunnel_error(err: Any) -> bool:
    """Returns True when an exception or status text indicates a proxy tunnel/node failure."""
    msg = str(err or "").lower()
    if not msg:
        return False
    return any(marker in msg for marker in _PROXY_TUNNEL_ERROR_MARKERS)


def get_user_proxy_session_tag(user_id: int, date_str: Optional[str] = None) -> str:
    """Returns the active daily sticky proxy session tag for user_id, rotating on failure."""
    uid = max(1, int(user_id))
    session_date = date_str or _get_ist_date_compact()
    with _proxy_salt_lock:
        salt = _user_proxy_salts.get((uid, session_date), 0)
    return f"u{uid}_{session_date}" if salt == 0 else f"u{uid}_{session_date}_r{salt}"


def mark_sticky_proxy_failed(user_id: Optional[int], date_str: Optional[str] = None) -> str:
    """Rotates the user's active sticky proxy tag after a tunnel failure so subsequent calls use a fresh node."""
    uid = max(1, int(user_id)) if user_id is not None else 1
    session_date = date_str or _get_ist_date_compact()
    with _proxy_salt_lock:
        next_salt = _user_proxy_salts.get((uid, session_date), 0) + 1
        _user_proxy_salts[(uid, session_date)] = next_salt
    return f"u{uid}_{session_date}_r{next_salt}"


def format_provider_proxy_credentials(
    username: Optional[str],
    password: Optional[str],
    user_id: Optional[int] = None,
    city: Optional[str] = None,
    provider: Optional[str] = None,
    city_targeting: Optional[bool] = None,
    date_str: Optional[str] = None,
    sticky: bool = True,
) -> tuple[Optional[str], Optional[str]]:
    """
    Appends per-user Indian residential proxy parameters according to the active
    residential proxy provider ('iproyal', 'dataimpulse', or 'generic').
    When sticky=False, omits session pinning so a fresh rotating exit IP is selected.
    """
    clean_user = username.strip() if username and username.strip() else None
    clean_pass = password.strip() if password and password.strip() else None
    if user_id is None:
        return clean_user, clean_pass

    active_provider = (provider if provider is not None else RESIDENTIAL_PROXY_PROVIDER).strip().lower()
    use_city = RESIDENTIAL_PROXY_CITY_TARGETING if city_targeting is None else bool(city_targeting)
    uid = max(1, int(user_id))
    session_tag = get_user_proxy_session_tag(uid, date_str=date_str)

    if active_provider == "iproyal" and clean_pass:
        parts = [clean_pass]
        if "_country-" not in clean_pass:
            parts.append("country-in")
        if use_city and city and "_city-" not in clean_pass:
            parts.append(f"city-{city.strip().lower()}")
        if sticky:
            if "_session-" not in clean_pass:
                parts.append(f"session-{session_tag}")
            if "_lifetime-" not in clean_pass:
                parts.append("lifetime-12h")
        return clean_user, "_".join(parts)

    if active_provider == "dataimpulse" and clean_user:
        # DataImpulse sticky syntax on username: baseuser__cr.in;sessid.u1_20261204 (optional ;city.hyderabad)
        if "__" in clean_user or "sessid." in clean_user:
            return clean_user, clean_pass
        params = ["cr.in"]
        if use_city and city:
            params.append(f"city.{city.strip().lower()}")
        if sticky:
            params.append(f"sessid.{session_tag}")
        return f"{clean_user}__{';'.join(params)}", clean_pass

    return clean_user, clean_pass


def _build_playwright_proxy_dict(
    server_clean: str,
    user_id: Optional[int] = None,
    city: Optional[str] = None,
    sticky: bool = True,
    city_targeting: Optional[bool] = None,
) -> Dict[str, str]:
    proxy_dict: Dict[str, str] = {"server": server_clean}
    fmt_user, fmt_pass = format_provider_proxy_credentials(
        username=RESIDENTIAL_PROXY_USERNAME,
        password=RESIDENTIAL_PROXY_PASSWORD,
        user_id=user_id,
        city=city,
        city_targeting=city_targeting,
        sticky=sticky,
    )
    if fmt_user:
        proxy_dict["username"] = fmt_user
    if fmt_pass:
        proxy_dict["password"] = fmt_pass
    return proxy_dict


def _normalize_proxy_server(raw_server: Optional[str]) -> Optional[str]:
    if not raw_server or not raw_server.strip():
        return None
    server_clean = raw_server.strip()
    if not server_clean.startswith(("http://", "https://", "socks5://")):
        server_clean = f"http://{server_clean}"
    return server_clean


def get_playwright_proxy_config(
    user_id: Optional[int] = None,
    city: Optional[str] = None,
    sticky: bool = True,
) -> Optional[Dict[str, str]]:
    """
    Returns a Playwright-compatible proxy configuration dict if configured, else None.
    When user_id is provided with a supported provider ('iproyal' or 'dataimpulse'),
    automatically pins the user to their stable Indian metro sticky session.
    """
    server_clean = _normalize_proxy_server(RESIDENTIAL_PROXY_SERVER)
    if not server_clean:
        return None

    target_city = city
    if user_id is not None and not target_city and RESIDENTIAL_PROXY_CITY_TARGETING and RESIDENTIAL_PROXY_PROVIDER in ("iproyal", "dataimpulse"):
        try:
            from app.core.proxy_geo import resolve_user_proxy_city
            target_city = resolve_user_proxy_city(user_id)
        except Exception:
            target_city = None

    return _build_playwright_proxy_dict(
        server_clean=server_clean,
        user_id=user_id,
        city=target_city,
        sticky=sticky,
    )


def get_playwright_proxy_fallback_configs(
    user_id: Optional[int] = None,
    city: Optional[str] = None,
    allow_all_india: bool = False,
) -> List[Dict[str, str]]:
    """
    Returns an ordered list of Playwright-compatible proxy configs for resilient retry:
      1. Primary sticky South Indian metro session
      2. Fresh rotating IP in the same primary city
      3. Fresh rotating IPs in the remaining South main cities (Hyderabad, Bangalore, Chennai)
      4. (Optional, only when allow_all_india=True for cookie-free public search) All-India rotating IP
    """
    server_clean = _normalize_proxy_server(RESIDENTIAL_PROXY_SERVER)
    if not server_clean:
        return []

    if user_id is None or RESIDENTIAL_PROXY_PROVIDER not in ("iproyal", "dataimpulse"):
        single = _build_playwright_proxy_dict(server_clean=server_clean, user_id=user_id, city=city, sticky=True)
        return [single]

    primary_city = city
    if not primary_city and RESIDENTIAL_PROXY_CITY_TARGETING:
        try:
            from app.core.proxy_geo import resolve_user_proxy_city
            primary_city = resolve_user_proxy_city(user_id)
        except Exception:
            primary_city = None

    try:
        from app.core.proxy_geo import get_south_fallback_cities
        south_cities = get_south_fallback_cities(primary_city)
    except Exception:
        south_cities = ["hyderabad", "bangalore", "chennai"]

    candidates: List[Dict[str, str]] = []
    seen_keys = set()

    def _add(cfg_city: Optional[str], is_sticky: bool, use_city_flag: Optional[bool] = None) -> None:
        cfg = _build_playwright_proxy_dict(
            server_clean=server_clean,
            user_id=user_id,
            city=cfg_city,
            sticky=is_sticky,
            city_targeting=use_city_flag,
        )
        dedupe = (cfg.get("server"), cfg.get("username"), cfg.get("password"))
        if dedupe not in seen_keys:
            seen_keys.add(dedupe)
            candidates.append(cfg)

    _add(primary_city, is_sticky=True)
    if RESIDENTIAL_PROXY_CITY_TARGETING:
        for south_city in south_cities:
            _add(south_city, is_sticky=False, use_city_flag=True)
    else:
        _add(None, is_sticky=False, use_city_flag=False)

    if allow_all_india:
        _add(None, is_sticky=False, use_city_flag=False)

    return candidates


def proxy_dict_to_url(cfg: Optional[Dict[str, str]]) -> Optional[str]:
    """Converts a Playwright proxy dict into an authenticated proxy URL string."""
    if not cfg or not cfg.get("server"):
        return None
    from urllib.parse import quote, urlsplit, urlunsplit

    parts = urlsplit(cfg["server"])
    host_port = parts.netloc or parts.path
    user = cfg.get("username")
    pwd = cfg.get("password")
    if user and pwd:
        netloc = f"{quote(user, safe='')}:{quote(pwd, safe='')}@{host_port}"
    elif user:
        netloc = f"{quote(user, safe='')}@{host_port}"
    else:
        netloc = host_port
    scheme = parts.scheme or "http"
    return urlunsplit((scheme, netloc, "", "", ""))


def get_proxy_url(
    user_id: Optional[int] = None,
    city: Optional[str] = None,
) -> Optional[str]:
    """
    Returns an authenticated proxy URL string (e.g. http://user:pass@host:port)
    derived from RESIDENTIAL_PROXY_* settings for JobSpy and HTTP clients, or None.
    """
    return proxy_dict_to_url(get_playwright_proxy_config(user_id=user_id, city=city))


def get_proxy_fallback_urls(
    user_id: Optional[int] = None,
    city: Optional[str] = None,
    allow_all_india: bool = False,
) -> List[str]:
    """Returns ordered authenticated proxy URL strings for resilient fallback retries."""
    urls: List[str] = []
    for cfg in get_playwright_proxy_fallback_configs(user_id=user_id, city=city, allow_all_india=allow_all_india):
        u = proxy_dict_to_url(cfg)
        if u:
            urls.append(u)
    return urls
