"""
Script: migrate_to_cloud.py
Purpose: Migrates historical SQLite records (Users, Jobs, Applications, ATS scores)
         directly to the live AWS Cloud PostgreSQL database via secure authenticated API.
"""
import os
import sys
import sqlite3
import json
import urllib.request
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR / "backend" / ".env")

DB_PATH = BASE_DIR / "backend" / "data" / "jobs.db"
CLOUD_URL = os.getenv("CLOUD_API_URL", "http://3.111.29.70/api/admin/migrate-sqlite")
JWT_SECRET = os.getenv("JWT_SECRET_KEY", "e338fd4fd23a26e106b251bc72476ce838f53aae48a203903264f405f1606abc")

if not DB_PATH.exists():
    print(f"Error: SQLite database not found at {DB_PATH}")
    sys.exit(1)

print(f"[*] Reading SQLite database from: {DB_PATH}")
conn = sqlite3.connect(DB_PATH)
conn.row_factory = sqlite3.Row

tables = [
    "users",
    "jobs",
    "job_evaluations",
    "applications",
    "application_answers",
    "password_reset_otps",
    "naukri_notifications",
    "feedbacks"
]

payload_tables = {}
total_records = 0

for table in tables:
    try:
        cur = conn.cursor()
        rows = cur.execute(f"SELECT * FROM {table}").fetchall()
        dict_rows = [dict(r) for r in rows]

        # Sanitize data types for PostgreSQL compatibility
        for row in dict_rows:
            for k, v in list(row.items()):
                # Booleans: SQLite uses 1/0, PostgreSQL requires True/False
                if k in ("is_active", "is_approved", "is_used", "is_read", "can_showcase") or k.startswith("is_"):
                    row[k] = bool(v) if v is not None else False
                # Empty strings on potential timestamps/nulls
                elif v == "":
                    row[k] = None
                # Parse string JSON
                elif k in ("matching_skills", "missing_skills", "key_strengths") and isinstance(v, str):
                    try:
                        row[k] = json.loads(v)
                    except Exception:
                        row[k] = []
                # Fallback non-null values
                elif k == "approval_requested_at" and v is None:
                    row[k] = row.get("created_at")
                elif k == "salary_range" and v is None:
                    row[k] = ""

        payload_tables[table] = dict_rows
        total_records += len(dict_rows)
        print(f"  - {table}: {len(dict_rows)} records")
    except Exception as e:
        print(f"  - {table}: (skipped or not found: {e})")

conn.close()

payload = {
    "migration_key": JWT_SECRET,
    "tables": payload_tables
}

print(f"\n[*] Sending {total_records} records to Cloud PostgreSQL at {CLOUD_URL}...")
req_data = json.dumps(payload).encode("utf-8")
req = urllib.request.Request(
    CLOUD_URL,
    data=req_data,
    headers={"Content-Type": "application/json"}
)

try:
    with urllib.request.urlopen(req, timeout=60) as resp:
        res = json.loads(resp.read().decode("utf-8"))
        print("\n[+] Migration Success!")
        print(json.dumps(res, indent=2))
except Exception as e:
    print(f"\n[-] Migration Request Error: {e}")
