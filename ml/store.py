"""Shared app data in a SQLite database (ml/hazardsense.db by default).

The web app keeps a few collections (incidents, alerts, rules, zones, ...). Each one is stored as a
row in `collections` with a version number that goes up on every save; list collections are also
split into one row per item in `records`, so the data can be browsed and queried (e.g. with
"DB Browser for SQLite"). The views `incidents` and `alerts` show the most useful columns,
including the snapshot picture.

Pictures: the app sends captured snapshots as data URLs ("data:image/jpeg;base64,..."). On save
each one is stored once in the `images` table (real image bytes, so DB Browser can show it) and
replaced in the data by a short link, "/api/images/<id>". The save response returns the rewritten
data so the browser switches to the links too; saves then stay small however many incidents there
are, and a picture is only downloaded when it is on screen. Pictures nothing refers to any more
(e.g. of a deleted incident) are removed.

Browsers poll the versions (GET /api/store) every couple of seconds and fetch a collection again
when someone else changed it, so every browser connected to the same server sees the same data.
Saving replaces a whole collection: if two people edit the same collection at the same moment,
the later save wins.
"""
from __future__ import annotations

import base64
import binascii
import hashlib
import json
import os
import re
import sqlite3
import threading
import time
from pathlib import Path

from fastapi import APIRouter, Body, HTTPException, Response

DB_PATH = Path(os.environ.get("HAZARDSENSE_DB", Path(__file__).resolve().parent / "hazardsense.db"))
KEY_RE = re.compile(r"^[a-z0-9_]{1,64}$")
IMAGE_PREFIX = "/api/images/"
DATA_URL_RE = re.compile(r"^data:(image/[a-zA-Z0-9.+-]+);base64,(.+)$", re.S)
IMAGE_ID_RE = re.compile(r"^[0-9a-f]{24}$")
IMAGE_REF_RE = re.compile(r"/api/images/([0-9a-f]{24})")

SCHEMA = """
CREATE TABLE IF NOT EXISTS collections (
    name        TEXT PRIMARY KEY,
    version     INTEGER NOT NULL,
    is_list     INTEGER NOT NULL,
    value       TEXT,              -- JSON, only for non-list collections (e.g. settings)
    updated_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS records (
    collection  TEXT NOT NULL REFERENCES collections(name) ON DELETE CASCADE,
    position    INTEGER NOT NULL,  -- order in the app's list (0 = first / newest)
    record_id   TEXT,              -- the item's "id" field, e.g. INC-2026-091
    data        TEXT NOT NULL,     -- the whole item as JSON
    PRIMARY KEY (collection, position)
);
CREATE INDEX IF NOT EXISTS records_by_id ON records(collection, record_id);
CREATE TABLE IF NOT EXISTS images (
    id          TEXT PRIMARY KEY,  -- first 24 hex digits of the SHA-1 of the bytes (same picture = same row)
    mime        TEXT NOT NULL,     -- e.g. image/jpeg
    bytes       INTEGER NOT NULL,
    data        BLOB NOT NULL,     -- the picture itself
    created_at  TEXT NOT NULL
);
DROP VIEW IF EXISTS incidents;
CREATE VIEW incidents AS
    SELECT r.record_id AS id,
           json_extract(r.data, '$.title')      AS title,
           json_extract(r.data, '$.category')   AS category,
           json_extract(r.data, '$.severity')   AS severity,
           json_extract(r.data, '$.status')     AS status,
           json_extract(r.data, '$.location')   AS location,
           json_extract(r.data, '$.assignee')   AS assignee,
           json_extract(r.data, '$.reportedAt') AS reported_at,
           json_extract(r.data, '$.notes')      AS notes,
           i.data                               AS snapshot
    FROM records r
    LEFT JOIN images i ON i.id = substr(json_extract(r.data, '$.snapshotUrl'), 13)
    WHERE r.collection = 'incidents' ORDER BY r.position;
DROP VIEW IF EXISTS alerts;
CREATE VIEW alerts AS
    SELECT r.record_id AS id,
           json_extract(r.data, '$.title')      AS title,
           json_extract(r.data, '$.category')   AS category,
           json_extract(r.data, '$.severity')   AS severity,
           json_extract(r.data, '$.confidence') AS confidence,
           json_extract(r.data, '$.status')     AS status,
           json_extract(r.data, '$.location')   AS location,
           json_extract(r.data, '$.timestamp')  AS timestamp,
           i.data                               AS snapshot
    FROM records r
    LEFT JOIN images i ON i.id = substr(json_extract(r.data, '$.snapshotUrl'), 13)
    WHERE r.collection = 'alerts' ORDER BY r.position;
"""

_lock = threading.Lock()  # one writer at a time; SQLite itself also locks, this just avoids retries
_ready = False


def _now() -> str:
    return time.strftime("%Y-%m-%d %H:%M:%S")


def _connect() -> sqlite3.Connection:
    global _ready
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB_PATH, timeout=10)
    con.execute("PRAGMA foreign_keys = ON")
    if not _ready:
        with _lock:
            if not _ready:
                con.execute("PRAGMA journal_mode = WAL")  # readers don't block the writer
                con.executescript(SCHEMA)
                _move_existing_images(con)
                _ready = True
    return con


# ---------------------------------------------------------------- pictures
def _extract_images(con: sqlite3.Connection, obj):
    """Store every data-URL picture inside obj and replace it by its link.
    Returns (new_obj, changed)."""
    if isinstance(obj, str):
        m = DATA_URL_RE.match(obj)
        if not m:
            return obj, False
        try:
            raw = base64.b64decode(m.group(2), validate=False)
        except (binascii.Error, ValueError):
            return obj, False  # not valid base64: keep as it is
        image_id = hashlib.sha1(raw).hexdigest()[:24]
        con.execute(
            "INSERT OR IGNORE INTO images (id, mime, bytes, data, created_at) VALUES (?, ?, ?, ?, ?)",
            (image_id, m.group(1), len(raw), raw, _now()),
        )
        return IMAGE_PREFIX + image_id, True
    if isinstance(obj, list):
        out, changed = [], False
        for v in obj:
            nv, c = _extract_images(con, v)
            out.append(nv)
            changed |= c
        return out, changed
    if isinstance(obj, dict):
        out, changed = {}, False
        for k, v in obj.items():
            nv, c = _extract_images(con, v)
            out[k] = nv
            changed |= c
        return out, changed
    return obj, False


def _remove_unused_images(con: sqlite3.Connection) -> None:
    used: set[str] = set()
    for (text,) in con.execute("SELECT data FROM records UNION ALL SELECT value FROM collections WHERE value IS NOT NULL"):
        used.update(IMAGE_REF_RE.findall(text))
    stored = [i for (i,) in con.execute("SELECT id FROM images")]
    gone = [(i,) for i in stored if i not in used]
    if gone:
        con.executemany("DELETE FROM images WHERE id = ?", gone)


def _move_existing_images(con: sqlite3.Connection) -> None:
    """One-time upgrade: pictures saved inside the data before the images table existed."""
    names = [n for (n,) in con.execute("SELECT name FROM collections")]
    for name in names:
        found = _load(con, name)
        if found is None:
            continue
        _, value = found
        new_value, changed = _extract_images(con, value)
        if changed:
            con.commit()
            _write(con, name, new_value)
            print(f"[store] moved the pictures of {name!r} into the images table", flush=True)


# ---------------------------------------------------------------- collections
def _load(con: sqlite3.Connection, name: str) -> tuple[int, object] | None:
    row = con.execute("SELECT version, is_list, value FROM collections WHERE name = ?", (name,)).fetchone()
    if row is None:
        return None
    version, is_list, value = row
    if not is_list:
        return version, json.loads(value)
    items = con.execute("SELECT data FROM records WHERE collection = ? ORDER BY position", (name,)).fetchall()
    return version, [json.loads(d) for (d,) in items]


def _write(con: sqlite3.Connection, name: str, value: object) -> tuple[int, object, bool]:
    """Save value (pictures moved to the images table). Returns (version, stored value, rewritten?)."""
    with con:  # one transaction: readers see the old or the new collection, never half
        value, rewritten = _extract_images(con, value)
        is_list = isinstance(value, list)
        cur = con.execute("SELECT version FROM collections WHERE name = ?", (name,)).fetchone()
        version = (cur[0] if cur else 0) + 1
        con.execute(
            "INSERT INTO collections (name, version, is_list, value, updated_at) VALUES (?, ?, ?, ?, ?) "
            "ON CONFLICT(name) DO UPDATE SET version = excluded.version, is_list = excluded.is_list, "
            "value = excluded.value, updated_at = excluded.updated_at",
            (name, version, int(is_list), None if is_list else json.dumps(value), _now()),
        )
        con.execute("DELETE FROM records WHERE collection = ?", (name,))
        if is_list:
            con.executemany(
                "INSERT INTO records (collection, position, record_id, data) VALUES (?, ?, ?, ?)",
                [
                    (name, i, str(item["id"]) if isinstance(item, dict) and "id" in item else None,
                     json.dumps(item))
                    for i, item in enumerate(value)
                ],
            )
        _remove_unused_images(con)
    return version, value, rewritten


def versions() -> dict[str, int]:
    con = _connect()
    try:
        return dict(con.execute("SELECT name, version FROM collections").fetchall())
    finally:
        con.close()


def load(name: str) -> tuple[int, object] | None:
    con = _connect()
    try:
        return _load(con, name)
    finally:
        con.close()


def save(name: str, value: object) -> tuple[int, object, bool]:
    con = _connect()
    try:
        with _lock:
            return _write(con, name, value)
    finally:
        con.close()


def image(image_id: str) -> tuple[str, bytes] | None:
    con = _connect()
    try:
        row = con.execute("SELECT mime, data FROM images WHERE id = ?", (image_id,)).fetchone()
        return (row[0], bytes(row[1])) if row else None
    finally:
        con.close()


# ---------------------------------------------------------------- HTTP
router = APIRouter(prefix="/api")


def _check(name: str) -> None:
    if not KEY_RE.match(name):
        raise HTTPException(400, "collection names are lowercase letters, digits and _")


@router.get("/store")
def get_versions():
    return {"versions": versions(), "database": str(DB_PATH)}


@router.get("/store/{name}")
def get_collection(name: str):
    _check(name)
    found = load(name)
    if found is None:
        raise HTTPException(404, f"no saved data for {name!r} yet")
    version, value = found
    return {"name": name, "version": version, "value": value}


@router.put("/store/{name}")
def put_collection(name: str, body: dict = Body(...)):
    _check(name)
    if "value" not in body:
        raise HTTPException(400, 'body must be {"value": ...}')
    version, value, rewritten = save(name, body["value"])
    out = {"name": name, "version": version}
    if rewritten:
        out["value"] = value  # pictures became links: the browser should use this copy
    return out


@router.get("/images/{image_id}")
def get_image(image_id: str):
    if not IMAGE_ID_RE.match(image_id):
        raise HTTPException(400, "bad image id")
    found = image(image_id)
    if found is None:
        raise HTTPException(404, "no such image")
    mime, data = found
    # The id is a hash of the bytes, so the picture behind a link never changes: cache it for good.
    return Response(data, media_type=mime, headers={"Cache-Control": "public, max-age=31536000, immutable"})
