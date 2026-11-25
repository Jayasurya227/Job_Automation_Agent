"""
Module: session.py
Purpose: Database engine and session lifecycle manager for SQLite/PostgreSQL.
Standards: Rule 1 (Relational Integrity), Rule 2 (ACID Safety), Rule 3 (Concise & Modular).
"""
import os
from pathlib import Path
from typing import Generator
from dotenv import load_dotenv
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker, Session

load_dotenv()

# Compute absolute path to the data directory relative to this module file.
# This prevents silent creation of a new empty DB when the server starts
# from a different working directory.
_DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data"
_DATA_DIR.mkdir(parents=True, exist_ok=True)

# Default to local SQLite database (absolute path), or cloud PostgreSQL if configured.
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{_DATA_DIR / 'jobs.db'}")

engine_kwargs = {"echo": False}
if DATABASE_URL.startswith("sqlite"):
    engine_kwargs["connect_args"] = {"check_same_thread": False}
elif DATABASE_URL.startswith(("postgresql", "postgres")):
    # Enterprise PostgreSQL Connection Pooling & Health Pre-ping (Bug 28)
    engine_kwargs["pool_pre_ping"] = True
    engine_kwargs["pool_size"] = int(os.getenv("DB_POOL_SIZE", "10"))
    engine_kwargs["max_overflow"] = int(os.getenv("DB_MAX_OVERFLOW", "20"))

engine = create_engine(DATABASE_URL, **engine_kwargs)

# Enable WAL Mode, Busy Timeout, Synchronous Normal, and Foreign Keys in SQLite (Bug 27)
if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA busy_timeout=5000")
        cursor.execute("PRAGMA synchronous=NORMAL")
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

class Base(DeclarativeBase):
    pass

def get_db() -> Generator[Session, None, None]:
    """Yields a thread-safe database session with automatic transaction cleanup."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def init_db() -> None:
    """Creates all database tables defined in models if they do not exist, and runs safe column migrations."""
    from sqlalchemy import inspect, text
    import logging

    # 1. Create tables if they do not exist (Universal across SQLite, PostgreSQL, MySQL)
    Base.metadata.create_all(bind=engine)

    # 2. Universal Schema Inspector & Column Migrations
    with engine.connect() as conn:
        try:
            inspector = inspect(conn)
            table_names = inspector.get_table_names()
            is_sqlite = engine.url.drivername.startswith("sqlite")

            # Check and migrate 'applications' table
            if "applications" in table_names:
                existing_cols = {col["name"] for col in inspector.get_columns("applications")}
                if "portal_status" not in existing_cols:
                    conn.execute(text("ALTER TABLE applications ADD COLUMN portal_status VARCHAR(100) DEFAULT ''"))
                if "portal_updated_at" not in existing_cols:
                    col_type = "DATETIME" if is_sqlite else "TIMESTAMP"
                    conn.execute(text(f"ALTER TABLE applications ADD COLUMN portal_updated_at {col_type}"))
                conn.commit()

            # Check and migrate 'users' table
            if "users" in table_names:
                user_cols = {col["name"] for col in inspector.get_columns("users")}
                bool_default = "0" if is_sqlite else "FALSE"
                dt_type = "DATETIME" if is_sqlite else "TIMESTAMP"

                if "is_approved" not in user_cols:
                    conn.execute(text(f"ALTER TABLE users ADD COLUMN is_approved BOOLEAN DEFAULT {bool_default}"))
                if "role" not in user_cols:
                    conn.execute(text("ALTER TABLE users ADD COLUMN role VARCHAR(50) DEFAULT 'candidate'"))
                if "approval_requested_at" not in user_cols:
                    conn.execute(text(f"ALTER TABLE users ADD COLUMN approval_requested_at {dt_type}"))
                if "approved_at" not in user_cols:
                    conn.execute(text(f"ALTER TABLE users ADD COLUMN approved_at {dt_type}"))
                if "approved_by" not in user_cols:
                    conn.execute(text("ALTER TABLE users ADD COLUMN approved_by VARCHAR(100)"))

                # Guarantee User #1 (JAI) is permanently approved as Super Admin
                bool_val = "1" if is_sqlite else "TRUE"
                conn.execute(text(f"UPDATE users SET is_approved = {bool_val}, role = 'admin', approved_by = 'System' WHERE id = 1"))
                conn.commit()
        except Exception as e:
            logging.getLogger("db.session").warning(f"Database initialization note: {e}")
