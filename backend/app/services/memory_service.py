from datetime import datetime, timezone
import re
import sqlite3
import uuid
from typing import Optional

from app.core.database import DEFAULT_OWNER_ACCOUNT_ID
from app.models.schemas import (
    ContextRetrievalResponse,
    MemoryCompleteRequest,
    MemoryOut,
    MemoryReviewRequest,
    SessionCreate,
    SessionIngestResponse,
    SessionOut,
    SourceCreate,
    SourceIngestResponse,
    SourceOut,
    SourceType,
)
from app.services.extractor_service import extract_memories_from_text
from app.services.person_service import get_person
from app.services.storage_service import (
    extract_text_from_bytes,
    persist_person_artifact,
    persist_session_files,
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_source(row: sqlite3.Row) -> SourceOut:
    keys = row.keys()
    return SourceOut(
        id=row["id"],
        person_id=row["person_id"],
        title=row["title"],
        source_type=row["source_type"],
        interaction_date=row["interaction_date"],
        raw_content=row["raw_content"],
        filename=row["filename"],
        artifact_id=row["artifact_id"] if "artifact_id" in keys else None,
        processing_status=row["processing_status"] if "processing_status" in keys else "completed",
        created_at=row["created_at"],
    )


def _row_to_memory(row: sqlite3.Row) -> MemoryOut:
    keys = row.keys()
    return MemoryOut(
        id=row["id"],
        person_id=row["person_id"],
        source_id=row["source_id"],
        session_id=row["session_id"] if "session_id" in keys else None,
        source_title=row["source_title"] if "source_title" in keys else None,
        source_type=row["source_type"] if "source_type" in keys else None,
        category=row["category"],
        content=row["content"],
        memory_date=row["memory_date"],
        confidence=row["confidence"],
        status=row["status"],
        owner_actor=row["owner_actor"] if "owner_actor" in keys and row["owner_actor"] else "",
        target_person=row["target_person"] if "target_person" in keys and row["target_person"] else "",
        due_date=row["due_date"] if "due_date" in keys and row["due_date"] else "",
        completed=bool(row["completed"]) if "completed" in keys else False,
        created_at=row["created_at"],
        reviewed_at=row["reviewed_at"],
    )


def _row_to_session(row: sqlite3.Row) -> SessionOut:
    return SessionOut(
        id=row["id"],
        person_id=row["person_id"],
        source_id=row["source_id"],
        session_type=row["session_type"],
        started_at=row["started_at"],
        ended_at=row["ended_at"],
        status=row["status"],
        provider_info=row["provider_info"] or "",
        original_transcript=row["original_transcript"] or "",
        final_transcript=row["final_transcript"] or "",
        processing_status=row["processing_status"],
        created_at=row["created_at"],
    )


def _extract_and_save_memories(
    conn: sqlite3.Connection,
    *,
    account_id: str,
    person_id: str,
    person_name: str,
    source_id: str,
    session_id: Optional[str],
    raw_content: str,
    interaction_date: str,
    now: str,
) -> tuple[list[MemoryOut], str, str]:
    extracted_memories: list[MemoryOut] = []
    provider = "none"
    proc_status = "completed"

    try:
        items, provider = extract_memories_from_text(raw_content, person_name)
        existing_rows = conn.execute(
            "SELECT LOWER(TRIM(content)) FROM memories WHERE person_id = ? AND owner_account_id = ?",
            (person_id, account_id),
        ).fetchall()
        existing_norm = {r[0] for r in existing_rows}

        for item in items:
            if item.content.strip().lower() in existing_norm:
                continue
            existing_norm.add(item.content.strip().lower())
            mem_id = f"mem_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT INTO memories (
                    id, owner_account_id, person_id, source_id, session_id, category, content,
                    memory_date, confidence, status, owner_actor, target_person, due_date, completed, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, 0, ?)
                """,
                (
                    mem_id,
                    account_id,
                    person_id,
                    source_id,
                    session_id,
                    item.category,
                    item.content,
                    interaction_date,
                    item.confidence,
                    item.owner_actor,
                    item.target_person,
                    item.due_date,
                    now,
                ),
            )
        rows = conn.execute(
            """
            SELECT m.*, s.title AS source_title, s.source_type AS source_type
            FROM memories m
            JOIN sources s ON s.id = m.source_id
            WHERE m.source_id = ? AND m.owner_account_id = ?
            ORDER BY m.created_at ASC
            """,
            (source_id, account_id),
        ).fetchall()
        extracted_memories = [_row_to_memory(r) for r in rows]
    except Exception:
        proc_status = "extraction_failed"

    conn.execute(
        "UPDATE sources SET processing_status = ? WHERE id = ?",
        (proc_status, source_id),
    )
    return extracted_memories, provider, proc_status


def ingest_source(
    conn: sqlite3.Connection,
    payload: SourceCreate,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
    filename: Optional[str] = None,
    artifact_id: Optional[str] = None,
) -> SourceIngestResponse:
    person = get_person(conn, payload.person_id, account_id)
    if not person:
        raise LookupError("Person not found.")

    src_id = f"src_{uuid.uuid4().hex[:12]}"
    now = _now_iso()
    conn.execute(
        """
        INSERT INTO sources (
            id, owner_account_id, person_id, title, source_type, interaction_date,
            raw_content, filename, artifact_id, processing_status, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?)
        """,
        (
            src_id,
            account_id,
            payload.person_id,
            payload.title.strip(),
            payload.source_type,
            payload.interaction_date.strip(),
            payload.raw_content.strip(),
            filename,
            artifact_id,
            now,
        ),
    )

    extracted_memories: list[MemoryOut] = []
    provider = "none"
    if payload.auto_extract:
        extracted_memories, provider, _ = _extract_and_save_memories(
            conn,
            account_id=account_id,
            person_id=payload.person_id,
            person_name=person.full_name,
            source_id=src_id,
            session_id=None,
            raw_content=payload.raw_content,
            interaction_date=payload.interaction_date.strip(),
            now=now,
        )

    source = _row_to_source(
        conn.execute("SELECT * FROM sources WHERE id = ?", (src_id,)).fetchone()
    )
    return SourceIngestResponse(
        source=source,
        extracted_memories=extracted_memories,
        extractor_provider=provider,
        artifact_id=artifact_id,
    )


def ingest_uploaded_document(
    conn: sqlite3.Connection,
    *,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
    person_id: str,
    title: str,
    source_type: SourceType,
    interaction_date: str,
    auto_extract: bool,
    raw_bytes: bytes,
    original_filename: Optional[str],
    content_type: Optional[str],
) -> SourceIngestResponse:
    person = get_person(conn, person_id, account_id)
    if not person:
        raise LookupError("Person not found.")

    artifact = persist_person_artifact(
        conn,
        person_id=person_id,
        raw_bytes=raw_bytes,
        original_filename=original_filename,
        content_type=content_type,
        category="document",
        owner_account_id=account_id,
    )

    try:
        text = extract_text_from_bytes(raw_bytes, artifact.extension)
    except Exception as exc:
        raise ValueError(f"Could not read text from '{artifact.original_filename}'.") from exc

    if not text:
        raise ValueError("Uploaded document contains no extractable text.")

    payload = SourceCreate(
        person_id=person_id,
        title=title,
        source_type=source_type,
        interaction_date=interaction_date,
        raw_content=text,
        auto_extract=auto_extract,
    )
    resp = ingest_source(
        conn,
        payload,
        account_id=account_id,
        filename=artifact.original_filename,
        artifact_id=artifact.id,
    )
    conn.execute(
        "UPDATE artifacts SET source_id = ?, processing_status = ? WHERE id = ?",
        (resp.source.id, resp.source.processing_status, artifact.id),
    )
    return resp


def create_and_ingest_session(
    conn: sqlite3.Connection,
    payload: SessionCreate,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> SessionIngestResponse:
    person = get_person(conn, payload.person_id, account_id)
    if not person:
        raise LookupError("Person not found.")

    sid = payload.session_id or f"ses_{uuid.uuid4().hex[:12]}"
    existing = conn.execute("SELECT id FROM sessions WHERE id = ?", (sid,)).fetchone()
    if existing:
        raise FileExistsError("This transcription session has already been saved.")

    now = _now_iso()
    ended_at = payload.ended_at or now
    interaction_date = payload.started_at[:10] if len(payload.started_at) >= 10 else now[:10]
    title = (payload.title or f"Live transcription · {interaction_date}").strip()
    final_text = payload.final_transcript.strip()

    src_id = f"src_{uuid.uuid4().hex[:12]}"
    conn.execute(
        """
        INSERT INTO sources (
            id, owner_account_id, person_id, title, source_type, interaction_date,
            raw_content, filename, artifact_id, processing_status, created_at
        )
        VALUES (?, ?, ?, ?, 'transcript', ?, ?, 'transcript.txt', NULL, 'completed', ?)
        """,
        (src_id, account_id, payload.person_id, title, interaction_date, final_text, now),
    )

    conn.execute(
        """
        INSERT INTO sessions (
            id, owner_account_id, person_id, source_id, session_type, started_at, ended_at,
            status, provider_info, original_transcript, final_transcript, processing_status, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 'saved', ?, ?, ?, 'completed', ?)
        """,
        (
            sid,
            account_id,
            payload.person_id,
            src_id,
            payload.session_type,
            payload.started_at,
            ended_at,
            payload.provider_info,
            payload.original_transcript.strip() or final_text,
            final_text,
            now,
        ),
    )

    artifact = persist_session_files(
        conn,
        session_id=sid,
        person_id=payload.person_id,
        source_id=src_id,
        transcript_text=final_text,
        metadata={
            "session_id": sid,
            "owner_account_id": account_id,
            "person_id": payload.person_id,
            "source_id": src_id,
            "session_type": payload.session_type,
            "started_at": payload.started_at,
            "ended_at": ended_at,
            "provider_info": payload.provider_info,
            "saved_at": now,
        },
        owner_account_id=account_id,
    )
    conn.execute("UPDATE sources SET artifact_id = ? WHERE id = ?", (artifact.id, src_id))

    extracted_memories: list[MemoryOut] = []
    provider = "none"
    proc_status = "completed"
    if payload.auto_extract:
        extracted_memories, provider, proc_status = _extract_and_save_memories(
            conn,
            account_id=account_id,
            person_id=payload.person_id,
            person_name=person.full_name,
            source_id=src_id,
            session_id=sid,
            raw_content=final_text,
            interaction_date=interaction_date,
            now=now,
        )
        conn.execute(
            "UPDATE sessions SET processing_status = ? WHERE id = ?",
            (proc_status, sid),
        )

    session_out = _row_to_session(
        conn.execute("SELECT * FROM sessions WHERE id = ?", (sid,)).fetchone()
    )
    source_out = _row_to_source(
        conn.execute("SELECT * FROM sources WHERE id = ?", (src_id,)).fetchone()
    )
    return SessionIngestResponse(
        session=session_out,
        source=source_out,
        artifact=artifact,
        extracted_memories=extracted_memories,
        extractor_provider=provider,
    )


def list_sessions(
    conn: sqlite3.Connection,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
    person_id: Optional[str] = None,
) -> list[SessionOut]:
    if person_id:
        rows = conn.execute(
            "SELECT * FROM sessions WHERE owner_account_id = ? AND person_id = ? ORDER BY started_at DESC",
            (account_id, person_id),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM sessions WHERE owner_account_id = ? ORDER BY started_at DESC",
            (account_id,),
        ).fetchall()
    return [_row_to_session(r) for r in rows]


def get_session(
    conn: sqlite3.Connection,
    session_id: str,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> Optional[SessionOut]:
    row = conn.execute(
        "SELECT * FROM sessions WHERE id = ? AND owner_account_id = ?",
        (session_id, account_id),
    ).fetchone()
    return _row_to_session(row) if row else None


def list_sources(
    conn: sqlite3.Connection,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
    person_id: Optional[str] = None,
) -> list[SourceOut]:
    if person_id:
        rows = conn.execute(
            "SELECT * FROM sources WHERE owner_account_id = ? AND person_id = ? ORDER BY interaction_date DESC, created_at DESC",
            (account_id, person_id),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM sources WHERE owner_account_id = ? ORDER BY interaction_date DESC, created_at DESC",
            (account_id,),
        ).fetchall()
    return [_row_to_source(r) for r in rows]


def list_memories(
    conn: sqlite3.Connection,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
    person_id: Optional[str] = None,
    status: Optional[str] = None,
    source_id: Optional[str] = None,
    session_id: Optional[str] = None,
) -> list[MemoryOut]:
    clauses: list[str] = ["m.owner_account_id = ?"]
    params: list[str] = [account_id]
    if person_id:
        clauses.append("m.person_id = ?")
        params.append(person_id)
    if status:
        clauses.append("m.status = ?")
        params.append(status)
    if source_id:
        clauses.append("m.source_id = ?")
        params.append(source_id)
    if session_id:
        clauses.append("m.session_id = ?")
        params.append(session_id)

    where_sql = f"WHERE {' AND '.join(clauses)}"
    rows = conn.execute(
        f"""
        SELECT m.*, s.title AS source_title, s.source_type AS source_type
        FROM memories m
        JOIN sources s ON s.id = m.source_id
        {where_sql}
        ORDER BY m.memory_date DESC, m.created_at DESC
        """,
        params,
    ).fetchall()
    return [_row_to_memory(r) for r in rows]


def review_memory(
    conn: sqlite3.Connection,
    memory_id: str,
    payload: MemoryReviewRequest,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> Optional[MemoryOut]:
    existing = conn.execute(
        "SELECT * FROM memories WHERE id = ? AND owner_account_id = ?",
        (memory_id, account_id),
    ).fetchone()
    if not existing:
        return None

    now = _now_iso()
    content = payload.content.strip() if payload.content is not None else existing["content"]
    category = payload.category if payload.category is not None else existing["category"]

    conn.execute(
        """
        UPDATE memories
        SET status = ?, content = ?, category = ?, reviewed_at = ?
        WHERE id = ? AND owner_account_id = ?
        """,
        (payload.status, content, category, now, memory_id, account_id),
    )

    row = conn.execute(
        """
        SELECT m.*, s.title AS source_title, s.source_type AS source_type
        FROM memories m
        JOIN sources s ON s.id = m.source_id
        WHERE m.id = ? AND m.owner_account_id = ?
        """,
        (memory_id, account_id),
    ).fetchone()
    return _row_to_memory(row)


def retrieve_person_context(
    conn: sqlite3.Connection,
    person_id: str,
    query: Optional[str] = None,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> Optional[ContextRetrievalResponse]:
    person = get_person(conn, person_id, account_id)
    if not person:
        return None

    memories = list_memories(conn, account_id=account_id, person_id=person_id, status="approved")
    sources = list_sources(conn, account_id=account_id, person_id=person_id)

    category_priority = {
        "commitment": 6,
        "followup": 6,
        "decision": 5,
        "personal_fact": 5,
        "professional_info": 5,
        "fact": 4,
        "skill": 3,
        "preference": 3,
        "discussion": 2,
    }

    q_tokens = set(re.findall(r"\w+", query.lower())) if query and query.strip() else set()

    def rank_memory(mem: MemoryOut) -> tuple[int, int, str]:
        overlap = 0
        if q_tokens:
            m_tokens = set(
                re.findall(r"\w+", f"{mem.content} {mem.category} {mem.source_title or ''}".lower())
            )
            overlap = len(q_tokens & m_tokens)
        prio = category_priority.get(mem.category, 1)
        if mem.category in ("commitment", "followup") and not mem.completed:
            prio += 1
        return (overlap, prio, mem.memory_date)

    memories = sorted(memories, key=rank_memory, reverse=True)

    if not memories:
        summary = f"No approved memories recorded yet for {person.full_name}."
    else:
        counts: dict[str, int] = {}
        for m in memories:
            counts[m.category] = counts.get(m.category, 0) + 1
        parts = [f"{v} {k}{'s' if v != 1 else ''}" for k, v in counts.items()]
        summary = (
            f"Retrieved {len(memories)} approved memories for {person.full_name} "
            f"({', '.join(parts)}) across {len(sources)} source(s)."
        )

    return ContextRetrievalResponse(
        person=person,
        query=query,
        memories=memories,
        sources=sources,
        summary=summary,
    )


def set_memory_completed(
    conn: sqlite3.Connection,
    memory_id: str,
    payload: MemoryCompleteRequest,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> Optional[MemoryOut]:
    existing = conn.execute(
        "SELECT id FROM memories WHERE id = ? AND owner_account_id = ?",
        (memory_id, account_id),
    ).fetchone()
    if not existing:
        return None
    conn.execute(
        "UPDATE memories SET completed = ? WHERE id = ? AND owner_account_id = ?",
        (1 if payload.completed else 0, memory_id, account_id),
    )
    row = conn.execute(
        """
        SELECT m.*, s.title AS source_title, s.source_type AS source_type
        FROM memories m
        JOIN sources s ON s.id = m.source_id
        WHERE m.id = ? AND m.owner_account_id = ?
        """,
        (memory_id, account_id),
    ).fetchone()
    return _row_to_memory(row)


def get_person_timeline(
    conn: sqlite3.Connection,
    person_id: str,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> Optional[dict[str, object]]:
    person = get_person(conn, person_id, account_id)
    if not person:
        return None
    sources = list_sources(conn, account_id=account_id, person_id=person_id)
    sessions = list_sessions(conn, account_id=account_id, person_id=person_id)
    memories = list_memories(conn, account_id=account_id, person_id=person_id, status="approved")
    return {
        "person": person,
        "sources": sources,
        "sessions": sessions,
        "memories": memories,
    }


def search_workspace(
    conn: sqlite3.Connection,
    query: str,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
    person_id: Optional[str] = None,
    category: Optional[str] = None,
) -> dict[str, object]:
    q = f"%{query.strip()}%"
    p_rows = conn.execute(
        "SELECT id, full_name, role, organization FROM persons WHERE owner_account_id = ? AND (full_name LIKE ? OR role LIKE ? OR organization LIKE ?)",
        (account_id, q, q, q),
    ).fetchall()

    mem_clauses = ["m.owner_account_id = ?", "m.status = 'approved'", "m.content LIKE ?"]
    mem_params: list[str] = [account_id, q]
    if person_id:
        mem_clauses.append("m.person_id = ?")
        mem_params.append(person_id)
    if category:
        mem_clauses.append("m.category = ?")
        mem_params.append(category)

    m_rows = conn.execute(
        f"""
        SELECT m.*, s.title AS source_title, s.source_type AS source_type
        FROM memories m
        JOIN sources s ON s.id = m.source_id
        WHERE {' AND '.join(mem_clauses)}
        ORDER BY m.memory_date DESC
        LIMIT 50
        """,
        mem_params,
    ).fetchall()

    src_clauses = ["owner_account_id = ?", "(title LIKE ? OR raw_content LIKE ? OR COALESCE(filename, '') LIKE ?)"]
    src_params: list[str] = [account_id, q, q, q]
    if person_id:
        src_clauses.append("person_id = ?")
        src_params.append(person_id)
    s_rows = conn.execute(
        f"SELECT * FROM sources WHERE {' AND '.join(src_clauses)} ORDER BY interaction_date DESC LIMIT 30",
        src_params,
    ).fetchall()

    ses_clauses = ["owner_account_id = ?", "final_transcript LIKE ?"]
    ses_params: list[str] = [account_id, q]
    if person_id:
        ses_clauses.append("person_id = ?")
        ses_params.append(person_id)
    ses_rows = conn.execute(
        f"SELECT * FROM sessions WHERE {' AND '.join(ses_clauses)} ORDER BY started_at DESC LIMIT 30",
        ses_params,
    ).fetchall()

    return {
        "query": query,
        "persons": [dict(r) for r in p_rows],
        "memories": [_row_to_memory(r) for r in m_rows],
        "sources": [_row_to_source(r) for r in s_rows],
        "sessions": [_row_to_session(r) for r in ses_rows],
    }
