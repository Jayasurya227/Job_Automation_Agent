"""
Module: proxy_geo.py
Purpose: Smart Indian Metro Proxy Geo-Resolution & Client IP Auto-Detection.
Priority Order for each candidate user_id:
  1. Auto-detected real Indian client city (from latest non-VPN app login / Naukri connect IP)
  2. Candidate PersonalInfo.location (current home city/town/state from profile/resume)
  3. Candidate Preferences.preferred_locations (1st valid Indian city)
  4. Deterministic Indian metro fallback scoped by user_id
"""

import ipaddress
import json
import logging
import threading
import urllib.request
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

logger = logging.getLogger("core.proxy_geo")

SUPPORTED_METRO_CITIES: Tuple[str, ...] = (
    "hyderabad",
    "bangalore",
    "chennai",
    "mumbai",
    "pune",
    "delhi",
)

SOUTH_MAIN_CITIES: Tuple[str, ...] = (
    "hyderabad",
    "bangalore",
    "chennai",
)


def get_south_fallback_cities(primary_city: Optional[str] = None) -> List[str]:
    """
    Returns ordered fallback metro cities anchored to South Indian main hubs
    ('hyderabad', 'bangalore', 'chennai'), starting with primary_city when valid.
    Never introduces non-South cities such as Delhi or Mumbai as fallbacks.
    """
    clean = (primary_city or "").strip().lower()
    ordered: List[str] = []
    if clean in SUPPORTED_METRO_CITIES:
        ordered.append(clean)
    for city in SOUTH_MAIN_CITIES:
        if city not in ordered:
            ordered.append(city)
    return ordered

_IGNORED_LOCATION_TOKENS = {
    "",
    "remote",
    "work from home",
    "wfh",
    "hybrid",
    "anywhere",
    "any",
    "india",
    "pan india",
}

# Ordered longest/most-specific keys first so e.g. 'navi mumbai' or 'new delhi' matches cleanly.
_CITY_OR_STATE_TO_METRO: Tuple[Tuple[str, str], ...] = (
    # Hyderabad / Telangana / Andhra Pradesh zone
    ("secunderabad", "hyderabad"),
    ("hyderabad", "hyderabad"),
    ("warangal", "hyderabad"),
    ("karimnagar", "hyderabad"),
    ("nizamabad", "hyderabad"),
    ("khammam", "hyderabad"),
    ("mahabubnagar", "hyderabad"),
    ("telangana", "hyderabad"),
    ("visakhapatnam", "hyderabad"),
    ("vijayawada", "hyderabad"),
    ("amaravati", "hyderabad"),
    ("rajahmundry", "hyderabad"),
    ("kakinada", "hyderabad"),
    ("tirupati", "hyderabad"),
    ("nellore", "hyderabad"),
    ("guntur", "hyderabad"),
    ("kurnool", "hyderabad"),
    ("vizag", "hyderabad"),
    ("andhra pradesh", "hyderabad"),
    # Bangalore / Karnataka / Kerala zone
    ("bengaluru", "bangalore"),
    ("bangalore", "bangalore"),
    ("mangaluru", "bangalore"),
    ("mangalore", "bangalore"),
    ("mysuru", "bangalore"),
    ("mysore", "bangalore"),
    ("hubli", "bangalore"),
    ("dharwad", "bangalore"),
    ("belgaum", "bangalore"),
    ("belagavi", "bangalore"),
    ("karnataka", "bangalore"),
    ("thiruvananthapuram", "bangalore"),
    ("trivandrum", "bangalore"),
    ("kozhikode", "bangalore"),
    ("ernakulam", "bangalore"),
    ("kochi", "bangalore"),
    ("kerala", "bangalore"),
    # Chennai / Tamil Nadu / Puducherry zone
    ("chennai", "chennai"),
    ("coimbatore", "chennai"),
    ("tiruchirappalli", "chennai"),
    ("trichy", "chennai"),
    ("madurai", "chennai"),
    ("salem", "chennai"),
    ("vellore", "chennai"),
    ("erode", "chennai"),
    ("tirunelveli", "chennai"),
    ("puducherry", "chennai"),
    ("pondicherry", "chennai"),
    ("tamil nadu", "chennai"),
    ("tamilnadu", "chennai"),
    # Pune zone
    ("pimpri", "pune"),
    ("chinchwad", "pune"),
    ("kolhapur", "pune"),
    ("satara", "pune"),
    ("solapur", "pune"),
    ("pune", "pune"),
    # Mumbai / Maharashtra / Gujarat / MP zone
    ("navi mumbai", "mumbai"),
    ("mumbai", "mumbai"),
    ("thane", "mumbai"),
    ("kalyan", "mumbai"),
    ("nashik", "mumbai"),
    ("nagpur", "mumbai"),
    ("aurangabad", "mumbai"),
    ("maharashtra", "mumbai"),
    ("ahmedabad", "mumbai"),
    ("vadodara", "mumbai"),
    ("rajkot", "mumbai"),
    ("surat", "mumbai"),
    ("gujarat", "mumbai"),
    ("indore", "mumbai"),
    ("bhopal", "mumbai"),
    ("goa", "mumbai"),
    # Delhi / NCR / North / East zone
    ("greater noida", "delhi"),
    ("new delhi", "delhi"),
    ("gurugram", "delhi"),
    ("gurgaon", "delhi"),
    ("faridabad", "delhi"),
    ("ghaziabad", "delhi"),
    ("noida", "delhi"),
    ("delhi", "delhi"),
    ("ncr", "delhi"),
    ("chandigarh", "delhi"),
    ("jaipur", "delhi"),
    ("lucknow", "delhi"),
    ("kanpur", "delhi"),
    ("dehradun", "delhi"),
    ("haryana", "delhi"),
    ("uttar pradesh", "delhi"),
    ("rajasthan", "delhi"),
    ("punjab", "delhi"),
    ("uttarakhand", "delhi"),
    ("kolkata", "delhi"),
    ("west bengal", "delhi"),
    ("bhubaneswar", "delhi"),
    ("odisha", "delhi"),
    ("patna", "delhi"),
    ("bihar", "delhi"),
    ("ranchi", "delhi"),
    ("guwahati", "delhi"),
)


def map_text_to_metro_city(text: Optional[str]) -> Optional[str]:
    """Maps a city, town, or Indian state text to one of SUPPORTED_METRO_CITIES, or None."""
    if not text:
        return None
    cleaned = str(text).strip().lower()
    if cleaned in _IGNORED_LOCATION_TOKENS:
        return None
    for keyword, metro in _CITY_OR_STATE_TO_METRO:
        if keyword in cleaned:
            return metro
    return None


def _get_proxy_geo_path(user_id: int) -> Path:
    from app.core.user_storage import get_user_base_dir
    return get_user_base_dir(user_id) / "proxy_geo.json"


def _load_detected_proxy_geo(user_id: int) -> Dict[str, Any]:
    try:
        geo_file = _get_proxy_geo_path(user_id)
        if geo_file.exists():
            data = json.loads(geo_file.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
    except Exception as err:
        logger.debug(f"Proxy geo load notice for User {user_id}: {err}")
    return {}


def resolve_user_proxy_city(user_id: Optional[int]) -> str:
    """
    Resolves a stable Indian metro city for user_id following the 4-level priority chain.
    Always returns one of SUPPORTED_METRO_CITIES.
    """
    try:
        uid = max(1, int(user_id)) if user_id is not None else 1
    except (TypeError, ValueError):
        uid = 1

    # Level 1: Auto-detected real Indian client IP city
    detected = _load_detected_proxy_geo(uid)
    if detected.get("country_code") == "IN":
        metro = map_text_to_metro_city(detected.get("detected_metro") or detected.get("raw_city"))
        if metro:
            return metro

    # Level 2 & 3: Candidate profile PersonalInfo.location then Preferences.preferred_locations
    try:
        from app.core.user_storage import load_user_profile
        profile = load_user_profile(user_id=uid)

        home_loc = getattr(getattr(profile, "personal_info", None), "location", "")
        metro_from_home = map_text_to_metro_city(home_loc)
        if metro_from_home:
            return metro_from_home

        pref_locs = getattr(getattr(profile, "preferences", None), "preferred_locations", []) or []
        for loc in pref_locs:
            metro_from_pref = map_text_to_metro_city(loc)
            if metro_from_pref:
                return metro_from_pref
    except Exception as err:
        logger.debug(f"Profile metro lookup notice for User {uid}: {err}")

    # Level 4: Deterministic safe Indian metro fallback
    return SUPPORTED_METRO_CITIES[(uid - 1) % len(SUPPORTED_METRO_CITIES)]


def extract_client_ip_from_headers(headers: Any, client_host: Optional[str] = None) -> Optional[str]:
    """Extracts the originating client IP address behind Nginx proxy headers."""
    if headers:
        xff = headers.get("x-forwarded-for") or headers.get("X-Forwarded-For")
        if xff:
            first_ip = str(xff).split(",")[0].strip()
            if first_ip:
                return first_ip
        x_real = headers.get("x-real-ip") or headers.get("X-Real-IP")
        if x_real:
            clean_real = str(x_real).strip()
            if clean_real:
                return clean_real
    if client_host:
        return str(client_host).strip()
    return None


def is_public_routable_ip(ip_str: Optional[str]) -> bool:
    """Returns True only for valid public routable IPv4/IPv6 addresses."""
    if not ip_str:
        return False
    try:
        ip_obj = ipaddress.ip_address(str(ip_str).strip())
        return not (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_multicast
            or ip_obj.is_reserved
            or ip_obj.is_unspecified
        )
    except ValueError:
        return False


def _default_geoip_lookup(ip_str: str) -> Optional[Dict[str, str]]:
    """Lightweight, short-timeout Geo-IP lookup via ip-api.com (no API key required)."""
    url = f"http://ip-api.com/json/{ip_str}?fields=status,countryCode,regionName,city"
    req = urllib.request.Request(url, headers={"User-Agent": "JobAutomationAgent/1.0"})
    with urllib.request.urlopen(req, timeout=1.5) as resp:
        data = json.loads(resp.read().decode("utf-8"))
        if isinstance(data, dict) and data.get("status") == "success":
            return data
    return None


def record_user_client_ip_geo(
    user_id: int,
    client_ip: Optional[str],
    lookup_fn: Optional[Callable[[str], Optional[Dict[str, str]]]] = None,
) -> Optional[str]:
    """
    Resolves client_ip to an Indian metro city and persists it to proxy_geo.json.
    Ignores private IPs and non-Indian VPN IPs without overwriting prior Indian records.
    """
    if not is_public_routable_ip(client_ip):
        return None

    clean_ip = str(client_ip).strip()
    existing = _load_detected_proxy_geo(user_id)
    if existing.get("last_ip") == clean_ip and existing.get("detected_metro"):
        return existing.get("detected_metro")

    resolver = lookup_fn or _default_geoip_lookup
    try:
        geo = resolver(clean_ip)
    except Exception as err:
        logger.debug(f"Client Geo-IP lookup skipped for User {user_id}: {err}")
        return None

    if not geo or geo.get("countryCode") != "IN":
        return None

    raw_city = str(geo.get("city") or "").strip()
    raw_region = str(geo.get("regionName") or "").strip()
    metro = map_text_to_metro_city(raw_city) or map_text_to_metro_city(raw_region)
    if not metro:
        metro = SUPPORTED_METRO_CITIES[(max(1, int(user_id)) - 1) % len(SUPPORTED_METRO_CITIES)]

    try:
        geo_file = _get_proxy_geo_path(user_id)
        geo_file.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "last_ip": clean_ip,
            "country_code": "IN",
            "raw_city": raw_city,
            "raw_region": raw_region,
            "detected_metro": metro,
        }
        geo_file.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        logger.info(f"Updated auto-detected Indian proxy metro for User {user_id}: {metro} (from {raw_city or raw_region})")
    except Exception as save_err:
        logger.debug(f"Proxy geo save notice for User {user_id}: {save_err}")

    return metro


def schedule_client_ip_geo_update(user_id: int, request: Any) -> None:
    """Fires a non-blocking daemon thread to detect and cache client Indian city from Request."""
    try:
        client_host = getattr(getattr(request, "client", None), "host", None)
        client_ip = extract_client_ip_from_headers(getattr(request, "headers", None), client_host)
        if not is_public_routable_ip(client_ip):
            return
        existing = _load_detected_proxy_geo(user_id)
        if existing.get("last_ip") == client_ip and existing.get("detected_metro"):
            return
        t = threading.Thread(
            target=record_user_client_ip_geo,
            args=(user_id, client_ip),
            daemon=True,
        )
        t.start()
    except Exception:
        pass
