"""User accounts, sessions and the per-user history of generated files (SQLite, stdlib only)."""

import hashlib
import hmac
import json
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

from pydantic import BaseModel

from filmspotting.config import get_settings

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY,
    email         TEXT UNIQUE NOT NULL,
    name          TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS generations (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    thread_id  TEXT NOT NULL,
    prompt     TEXT NOT NULL,
    reply      TEXT NOT NULL,
    titles     TEXT NOT NULL,   -- JSON list
    files      TEXT NOT NULL,   -- JSON list of /outputs/... URLs
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS generations_user ON generations(user_id, id);
"""

SESSION_DAYS = 30
SCRYPT = {"n": 2**14, "r": 8, "p": 1}


class User(BaseModel):
    id: int
    email: str
    name: str


class Generation(BaseModel):
    id: int
    thread_id: str
    prompt: str
    reply: str
    titles: list[str]
    files: list[str]
    created_at: str


class EmailTaken(Exception):
    pass


def _now() -> datetime:
    return datetime.now(timezone.utc)


@contextmanager
def connect():
    conn = sqlite3.connect(get_settings().data_dir / "accounts.db")
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(SCHEMA)
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, **SCRYPT)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    _, salt, digest = stored.split("$")
    candidate = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), **SCRYPT)
    return hmac.compare_digest(candidate.hex(), digest)


def _token_hash(token: str) -> str:
    # Only a hash of the token is stored, so a leaked database can't be used to log in.
    return hashlib.sha256(token.encode()).hexdigest()


def create_user(email: str, name: str, password: str) -> User:
    try:
        with connect() as conn:
            cur = conn.execute(
                "INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)",
                (email.strip().lower(), name.strip(), hash_password(password), _now().isoformat()),
            )
            return User(id=cur.lastrowid, email=email.strip().lower(), name=name.strip())
    except sqlite3.IntegrityError as exc:
        raise EmailTaken(email) from exc


def authenticate(email: str, password: str) -> User | None:
    with connect() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email.strip().lower(),)).fetchone()
    if row is None or not verify_password(password, row["password_hash"]):
        return None
    return User(id=row["id"], email=row["email"], name=row["name"])


def create_session(user: User) -> str:
    token = secrets.token_urlsafe(32)
    expires = (_now() + timedelta(days=SESSION_DAYS)).isoformat()
    with connect() as conn:
        conn.execute("DELETE FROM sessions WHERE expires_at < ?", (_now().isoformat(),))
        conn.execute("INSERT INTO sessions VALUES (?, ?, ?)", (_token_hash(token), user.id, expires))
    return token


def user_for_token(token: str) -> User | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id "
            "WHERE s.token_hash = ? AND s.expires_at > ?",
            (_token_hash(token), _now().isoformat()),
        ).fetchone()
    return User(**dict(row)) if row else None


def delete_session(token: str) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))


def add_generation(user: User, thread_id: str, prompt: str, reply: str, titles: list[str],
                   files: list[str]) -> None:
    with connect() as conn:
        conn.execute(
            "INSERT INTO generations (user_id, thread_id, prompt, reply, titles, files, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (user.id, thread_id, prompt, reply, json.dumps(titles), json.dumps(files), _now().isoformat()),
        )


def list_generations(user: User) -> list[Generation]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT * FROM generations WHERE user_id = ? ORDER BY id DESC", (user.id,)).fetchall()
    return [
        Generation(id=r["id"], thread_id=r["thread_id"], prompt=r["prompt"], reply=r["reply"],
                   titles=json.loads(r["titles"]), files=json.loads(r["files"]), created_at=r["created_at"])
        for r in rows
    ]
