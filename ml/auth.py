"""User accounts for the HazardSense web app, stored in the same SQLite file as the app data
(ml/hazardsense.db, see store.py).

Tables:
    users     one row per account. Passwords are never stored: only a salted scrypt hash.
    sessions  one row per signed-in browser. The browser keeps a random token; the database keeps
              only its SHA-256, so a copy of the database can't be used to sign in.

Endpoints (prefix /api/auth):
    POST /signup   {name, email, password, role?}       -> {token, user}   (creates the account, signs in)
    POST /login    {email, password, remember?}         -> {token, user}
    GET  /me       header "Authorization: Bearer <token>" -> {user}
    POST /logout   same header                          -> {ok}
    PATCH /me      {name?, currentPassword?, newPassword?} -> {user}   (my account)

  Admins only (403 for everyone else):
    GET    /users                                       -> {users: [...]}
    POST   /users        {name, email, password, role}  -> {user}
    PATCH  /users/{id}   {name?, role?, password?}      -> {user}   (new password signs them out)
    DELETE /users/{id}                                  -> {ok}
  There is always at least one admin, and an admin can't delete their own account.

The three demo accounts (admin@ / manager@ / supervisor@hazardsense.io) are created when the users
table is new, with the password DEMO_PASSWORD, so the login page's quick-role buttons work.
"""
from __future__ import annotations

import hashlib
import hmac
import re
import secrets
import sqlite3
import time

from fastapi import APIRouter, Body, Header, HTTPException

import store

ROLES = {"Admin": "مدير النظام", "Safety Manager": "مدير السلامة", "Supervisor": "مشرف الموقع"}
# Roles a new account may pick for itself. Admin accounts can't be self-created.
SIGNUP_ROLES = ("Supervisor", "Safety Manager")
DEMO_PASSWORD = "HazardSense2026!"
DEMO_USERS = [
    ("admin@hazardsense.io", "Nadia Al-Harbi", "نادية الحربي", "Admin"),
    ("manager@hazardsense.io", "Tariq Al-Mansoor", "طارق المنصور", "Safety Manager"),
    ("supervisor@hazardsense.io", "Omar Al-Zahrani", "عمر الزهراني", "Supervisor"),
]
REMEMBER_DAYS, SESSION_HOURS = 30, 12
MIN_PASSWORD = 8
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name          TEXT NOT NULL,
    name_ar       TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('Admin', 'Safety Manager', 'Supervisor')),
    password_hash TEXT NOT NULL,             -- scrypt$<salt hex>$<hash hex>
    created_at    TEXT NOT NULL,
    last_login_at TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash  TEXT PRIMARY KEY,            -- sha256 of the browser's token
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  TEXT NOT NULL,
    expires_at  REAL NOT NULL                -- unix time
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
"""

_ready = False


def hash_password(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    h = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt${salt.hex()}${h.hex()}"


def check_password(password: str, stored: str) -> bool:
    try:
        _, salt, _ = stored.split("$")
        return hmac.compare_digest(hash_password(password, bytes.fromhex(salt)), stored)
    except ValueError:
        return False


def _connect() -> sqlite3.Connection:
    global _ready
    con = store._connect()
    if not _ready:
        with store._lock:
            if not _ready:
                con.executescript(SCHEMA)
                # Demo accounts only for a brand-new users table, so deleting one sticks.
                empty = con.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
                for email, name, name_ar, role in DEMO_USERS if empty else []:
                    con.execute(
                        "INSERT OR IGNORE INTO users (email, name, name_ar, role, password_hash, created_at)"
                        " VALUES (?, ?, ?, ?, ?, ?)",
                        (email, name, name_ar, role, hash_password(DEMO_PASSWORD), store._now()),
                    )
                con.execute("DELETE FROM sessions WHERE expires_at < ?", (time.time(),))
                con.commit()
                _ready = True
    return con


def _profile(row) -> dict:
    _, email, name, name_ar, role = row[:5]
    return {"name": name, "nameAr": name_ar, "email": email, "role": role, "roleAr": ROLES.get(role, role)}


def _new_session(con: sqlite3.Connection, user_id: int, remember: bool) -> str:
    token = secrets.token_urlsafe(32)
    life = REMEMBER_DAYS * 86400 if remember else SESSION_HOURS * 3600
    con.execute(
        "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (hashlib.sha256(token.encode()).hexdigest(), user_id, store._now(), time.time() + life),
    )
    con.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (store._now(), user_id))
    return token


def _token(authorization: str | None) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Not signed in.")
    return authorization[7:].strip()


router = APIRouter(prefix="/api/auth")


@router.post("/signup")
def signup(body: dict = Body(...)):
    name = str(body.get("name", "")).strip()
    email = str(body.get("email", "")).strip().lower()
    password = str(body.get("password", ""))
    role = str(body.get("role") or "Supervisor")
    if not name or len(name) > 80:
        raise HTTPException(400, "Please enter your name.")
    if not EMAIL_RE.match(email) or len(email) > 120:
        raise HTTPException(400, "Please enter a valid email address.")
    if len(password) < MIN_PASSWORD:
        raise HTTPException(400, f"The password must be at least {MIN_PASSWORD} characters.")
    if role not in SIGNUP_ROLES:
        raise HTTPException(400, "Choose Supervisor or Safety Manager.")
    con = _connect()
    try:
        with store._lock:
            try:
                cur = con.execute(
                    "INSERT INTO users (email, name, name_ar, role, password_hash, created_at)"
                    " VALUES (?, ?, ?, ?, ?, ?)",
                    (email, name, name, role, hash_password(password), store._now()),
                )
            except sqlite3.IntegrityError:
                raise HTTPException(409, "An account with this email already exists.") from None
            token = _new_session(con, cur.lastrowid, bool(body.get("remember", True)))
            con.commit()
        row = con.execute("SELECT id, email, name, name_ar, role FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
        return {"token": token, "user": _profile(row)}
    finally:
        con.close()


@router.post("/login")
def login(body: dict = Body(...)):
    email = str(body.get("email", "")).strip().lower()
    password = str(body.get("password", ""))
    con = _connect()
    try:
        row = con.execute(
            "SELECT id, email, name, name_ar, role, password_hash FROM users WHERE email = ?", (email,)
        ).fetchone()
        # Same message whether the email or the password is wrong, so it can't be used to find accounts.
        if row is None or not check_password(password, row[5]):
            raise HTTPException(401, "Wrong email or password.")
        with store._lock:
            token = _new_session(con, row[0], bool(body.get("remember", True)))
            con.commit()
        return {"token": token, "user": _profile(row)}
    finally:
        con.close()


@router.get("/me")
def me(authorization: str | None = Header(None)):
    con = _connect()
    try:
        return {"user": _profile(_signed_in(con, authorization))}
    finally:
        con.close()


def _signed_in(con: sqlite3.Connection, authorization: str | None):
    """(id, email, name, name_ar, role) of the user the token belongs to, or 401."""
    token = _token(authorization)
    row = con.execute(
        "SELECT u.id, u.email, u.name, u.name_ar, u.role FROM sessions s JOIN users u ON u.id = s.user_id"
        " WHERE s.token_hash = ? AND s.expires_at > ?",
        (hashlib.sha256(token.encode()).hexdigest(), time.time()),
    ).fetchone()
    if row is None:
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    return row


def _admin(con: sqlite3.Connection, authorization: str | None):
    row = _signed_in(con, authorization)
    if row[4] != "Admin":
        raise HTTPException(403, "Only admins can manage users.")
    return row


def _admin_count(con: sqlite3.Connection) -> int:
    return con.execute("SELECT COUNT(*) FROM users WHERE role = 'Admin'").fetchone()[0]


def _listed(row) -> dict:
    """A user as shown on the Users page."""
    uid, email, name, name_ar, role, created, last = row
    return {"id": uid, "email": email, "name": name, "nameAr": name_ar, "role": role,
            "roleAr": ROLES.get(role, role), "createdAt": created, "lastLoginAt": last}


_LIST_SQL = "SELECT id, email, name, name_ar, role, created_at, last_login_at FROM users"


def _check_password(password: str) -> None:
    if len(password) < MIN_PASSWORD:
        raise HTTPException(400, f"The password must be at least {MIN_PASSWORD} characters.")


def _check_name(name: str) -> str:
    name = name.strip()
    if not name or len(name) > 80:
        raise HTTPException(400, "Please enter a name (up to 80 characters).")
    return name


# ---------------------------------------------------------------- my account (any signed-in user)
@router.patch("/me")
def update_me(body: dict = Body(...), authorization: str | None = Header(None)):
    """Change your own name and/or password. A new password needs the current one; other
    browsers signed in to this account are signed out."""
    con = _connect()
    try:
        me_row = _signed_in(con, authorization)
        with store._lock:
            if "name" in body:
                name = _check_name(str(body["name"]))
                con.execute("UPDATE users SET name = ?, name_ar = ? WHERE id = ?", (name, name, me_row[0]))
            if body.get("newPassword"):
                stored = con.execute("SELECT password_hash FROM users WHERE id = ?", (me_row[0],)).fetchone()[0]
                if not check_password(str(body.get("currentPassword", "")), stored):
                    raise HTTPException(400, "The current password is wrong.")
                _check_password(str(body["newPassword"]))
                con.execute("UPDATE users SET password_hash = ? WHERE id = ?",
                            (hash_password(str(body["newPassword"])), me_row[0]))
                keep = hashlib.sha256(_token(authorization).encode()).hexdigest()
                con.execute("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?", (me_row[0], keep))
            con.commit()
        row = con.execute("SELECT id, email, name, name_ar, role FROM users WHERE id = ?", (me_row[0],)).fetchone()
        return {"user": _profile(row)}
    finally:
        con.close()


# ---------------------------------------------------------------- user management (admins only)
@router.get("/users")
def list_users(authorization: str | None = Header(None)):
    con = _connect()
    try:
        _admin(con, authorization)
        return {"users": [_listed(r) for r in con.execute(_LIST_SQL + " ORDER BY created_at, id")]}
    finally:
        con.close()


@router.post("/users")
def create_user(body: dict = Body(...), authorization: str | None = Header(None)):
    """An admin adds an account (any role, including Admin) with a starting password."""
    name = _check_name(str(body.get("name", "")))
    email = str(body.get("email", "")).strip().lower()
    password = str(body.get("password", ""))
    role = str(body.get("role") or "Supervisor")
    if not EMAIL_RE.match(email) or len(email) > 120:
        raise HTTPException(400, "Please enter a valid email address.")
    _check_password(password)
    if role not in ROLES:
        raise HTTPException(400, "Unknown role.")
    con = _connect()
    try:
        _admin(con, authorization)
        with store._lock:
            try:
                cur = con.execute(
                    "INSERT INTO users (email, name, name_ar, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (email, name, name, role, hash_password(password), store._now()),
                )
            except sqlite3.IntegrityError:
                raise HTTPException(409, "An account with this email already exists.") from None
            con.commit()
        return {"user": _listed(con.execute(_LIST_SQL + " WHERE id = ?", (cur.lastrowid,)).fetchone())}
    finally:
        con.close()


@router.patch("/users/{user_id}")
def update_user(user_id: int, body: dict = Body(...), authorization: str | None = Header(None)):
    """Change another user's name, role and/or password (a new password signs them out everywhere)."""
    con = _connect()
    try:
        _admin(con, authorization)
        target = con.execute("SELECT role FROM users WHERE id = ?", (user_id,)).fetchone()
        if target is None:
            raise HTTPException(404, "User not found.")
        with store._lock:
            if "name" in body:
                name = _check_name(str(body["name"]))
                con.execute("UPDATE users SET name = ?, name_ar = ? WHERE id = ?", (name, name, user_id))
            if "role" in body:
                role = str(body["role"])
                if role not in ROLES:
                    raise HTTPException(400, "Unknown role.")
                if target[0] == "Admin" and role != "Admin" and _admin_count(con) <= 1:
                    raise HTTPException(400, "There must always be at least one admin.")
                con.execute("UPDATE users SET role = ? WHERE id = ?", (role, user_id))
            if body.get("password"):
                _check_password(str(body["password"]))
                con.execute("UPDATE users SET password_hash = ? WHERE id = ?",
                            (hash_password(str(body["password"])), user_id))
                con.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
            con.commit()
        return {"user": _listed(con.execute(_LIST_SQL + " WHERE id = ?", (user_id,)).fetchone())}
    finally:
        con.close()


@router.delete("/users/{user_id}")
def delete_user(user_id: int, authorization: str | None = Header(None)):
    con = _connect()
    try:
        me_row = _admin(con, authorization)
        if user_id == me_row[0]:
            raise HTTPException(400, "You can't delete your own account.")
        target = con.execute("SELECT role FROM users WHERE id = ?", (user_id,)).fetchone()
        if target is None:
            raise HTTPException(404, "User not found.")
        with store._lock:
            con.execute("DELETE FROM users WHERE id = ?", (user_id,))  # their sessions go with it (cascade)
            con.commit()
        return {"ok": True}
    finally:
        con.close()


@router.post("/logout")
def logout(authorization: str | None = Header(None)):
    token = _token(authorization)
    con = _connect()
    try:
        with store._lock:
            con.execute("DELETE FROM sessions WHERE token_hash = ?", (hashlib.sha256(token.encode()).hexdigest(),))
            con.commit()
        return {"ok": True}
    finally:
        con.close()
