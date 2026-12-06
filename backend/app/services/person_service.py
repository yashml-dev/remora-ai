from datetime import datetime, timezone
import sqlite3
import uuid
from typing import Optional

from app.core.database import DEFAULT_OWNER_ACCOUNT_ID
from app.models.schemas import PersonCreate, PersonOut, PersonUpdate


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_person(conn: sqlite3.Connection, row: sqlite3.Row) -> PersonOut:
    person_id = row["id"]
    owner_id = row["owner_account_id"]
    emb_count = conn.execute(
        "SELECT COUNT(*) FROM face_embeddings WHERE person_id = ?", (person_id,)
    ).fetchone()[0]
    src_count = conn.execute(
        "SELECT COUNT(*) FROM sources WHERE person_id = ? AND owner_account_id = ?",
        (person_id, owner_id),
    ).fetchone()[0]
    app_count = conn.execute(
        "SELECT COUNT(*) FROM memories WHERE person_id = ? AND owner_account_id = ? AND status = 'approved'",
        (person_id, owner_id),
    ).fetchone()[0]
    pen_count = conn.execute(
        "SELECT COUNT(*) FROM memories WHERE person_id = ? AND owner_account_id = ? AND status = 'pending'",
        (person_id, owner_id),
    ).fetchone()[0]

    return PersonOut(
        id=row["id"],
        full_name=row["full_name"],
        role=row["role"] or "",
        organization=row["organization"] or "",
        notes=row["notes"] or "",
        consent_given=bool(row["consent_given"]),
        consent_timestamp=row["consent_timestamp"],
        embedding_count=emb_count,
        source_count=src_count,
        approved_memory_count=app_count,
        pending_memory_count=pen_count,
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def list_persons(conn: sqlite3.Connection, account_id: str = DEFAULT_OWNER_ACCOUNT_ID) -> list[PersonOut]:
    rows = conn.execute(
        "SELECT * FROM persons WHERE owner_account_id = ? ORDER BY created_at DESC",
        (account_id,),
    ).fetchall()
    return [_row_to_person(conn, r) for r in rows]


def get_person(
    conn: sqlite3.Connection,
    person_id: str,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> Optional[PersonOut]:
    row = conn.execute(
        "SELECT * FROM persons WHERE id = ? AND owner_account_id = ?",
        (person_id, account_id),
    ).fetchone()
    if not row:
        return None
    return _row_to_person(conn, row)


def create_person(
    conn: sqlite3.Connection,
    payload: PersonCreate,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
    person_id: Optional[str] = None,
) -> PersonOut:
    pid = person_id or f"per_{uuid.uuid4().hex[:12]}"
    now = _now_iso()
    consent_ts = now if payload.consent_given else None
    conn.execute(
        """
        INSERT INTO persons (
            id, owner_account_id, full_name, role, organization, notes,
            consent_given, consent_timestamp, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            pid,
            account_id,
            payload.full_name.strip(),
            payload.role.strip(),
            payload.organization.strip(),
            payload.notes.strip(),
            1 if payload.consent_given else 0,
            consent_ts,
            now,
            now,
        ),
    )
    return get_person(conn, pid, account_id)


def update_person(
    conn: sqlite3.Connection,
    person_id: str,
    payload: PersonUpdate,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> Optional[PersonOut]:
    existing = conn.execute(
        "SELECT * FROM persons WHERE id = ? AND owner_account_id = ?",
        (person_id, account_id),
    ).fetchone()
    if not existing:
        return None

    now = _now_iso()
    full_name = payload.full_name.strip() if payload.full_name is not None else existing["full_name"]
    role = payload.role.strip() if payload.role is not None else existing["role"]
    organization = payload.organization.strip() if payload.organization is not None else existing["organization"]
    notes = payload.notes.strip() if payload.notes is not None else existing["notes"]

    if payload.consent_given is not None:
        consent_given = 1 if payload.consent_given else 0
        consent_ts = now if payload.consent_given else None
        if not payload.consent_given:
            conn.execute("DELETE FROM face_embeddings WHERE person_id = ?", (person_id,))
    else:
        consent_given = existing["consent_given"]
        consent_ts = existing["consent_timestamp"]

    conn.execute(
        """
        UPDATE persons
        SET full_name = ?, role = ?, organization = ?, notes = ?,
            consent_given = ?, consent_timestamp = ?, updated_at = ?
        WHERE id = ? AND owner_account_id = ?
        """,
        (full_name, role, organization, notes, consent_given, consent_ts, now, person_id, account_id),
    )
    return get_person(conn, person_id, account_id)


def delete_person(
    conn: sqlite3.Connection,
    person_id: str,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> bool:
    cur = conn.execute(
        "DELETE FROM persons WHERE id = ? AND owner_account_id = ?",
        (person_id, account_id),
    )
    return cur.rowcount > 0


def ensure_demo_profile(conn: sqlite3.Connection) -> PersonOut:
    """Ensure the primary demo profile exists under the default owner account without fabricating memories."""
    demo_id = "per_yash_malviya"
    existing = get_person(conn, demo_id, DEFAULT_OWNER_ACCOUNT_ID)
    if existing:
        return existing
    # If another profile already exists under default owner, preserve without duplicating
    existing_any = list_persons(conn, DEFAULT_OWNER_ACCOUNT_ID)
    if existing_any:
        return existing_any[0]
    return create_person(
        conn,
        PersonCreate(
            full_name="Yash Malviya",
            role="Founder",
            organization="Remora AI",
            notes="Primary demo profile.",
            consent_given=True,
        ),
        account_id=DEFAULT_OWNER_ACCOUNT_ID,
        person_id=demo_id,
    )
