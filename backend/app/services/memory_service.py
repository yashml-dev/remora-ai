from datetime import datetime, timezone
import re
import sqlite3
import uuid
from typing import Optional

from app.models.schemas import (
    ContextRetrievalResponse,
    MemoryOut,
    MemoryReviewRequest,
    SourceCreate,
    SourceIngestResponse,
    SourceOut,
)
from app.services.extractor_service import extract_memories_from_text
from app.services.person_service import get_person


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _row_to_source(row: sqlite3.Row) -> SourceOut:
    return SourceOut(
        id=row["id"],
        person_id=row["person_id"],
        title=row["title"],
        source_type=row["source_type"],
        interaction_date=row["interaction_date"],
        raw_content=row["raw_content"],
        filename=row["filename"],
        created_at=row["created_at"],
    )


def _row_to_memory(row: sqlite3.Row) -> MemoryOut:
    return MemoryOut(
        id=row["id"],
        person_id=row["person_id"],
        source_id=row["source_id"],
        source_title=row["source_title"] if "source_title" in row.keys() else None,
        source_type=row["source_type"] if "source_type" in row.keys() else None,
        category=row["category"],
        content=row["content"],
        memory_date=row["memory_date"],
        confidence=row["confidence"],
        status=row["status"],
        created_at=row["created_at"],
        reviewed_at=row["reviewed_at"],
    )


def ingest_source(
    conn: sqlite3.Connection,
    payload: SourceCreate,
    filename: Optional[str] = None,
) -> SourceIngestResponse:
    person = get_person(conn, payload.person_id)
    if not person:
        raise LookupError("Person not found.")

    src_id = f"src_{uuid.uuid4().hex[:12]}"
    now = _now_iso()
    conn.execute(
        """
        INSERT INTO sources (id, person_id, title, source_type, interaction_date, raw_content, filename, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            src_id,
            payload.person_id,
            payload.title.strip(),
            payload.source_type,
            payload.interaction_date.strip(),
            payload.raw_content.strip(),
            filename,
            now,
        ),
    )

    source = _row_to_source(
        conn.execute("SELECT * FROM sources WHERE id = ?", (src_id,)).fetchone()
    )

    extracted_memories: list[MemoryOut] = []
    provider = "none"

    if payload.auto_extract:
        items, provider = extract_memories_from_text(payload.raw_content, person.full_name)
        for item in items:
            mem_id = f"mem_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT INTO memories (id, person_id, source_id, category, content, memory_date, confidence, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
                """,
                (
                    mem_id,
                    payload.person_id,
                    src_id,
                    item.category,
                    item.content,
                    payload.interaction_date.strip(),
                    item.confidence,
                    now,
                ),
            )
        rows = conn.execute(
            """
            SELECT m.*, s.title AS source_title, s.source_type AS source_type
            FROM memories m
            JOIN sources s ON s.id = m.source_id
            WHERE m.source_id = ?
            ORDER BY m.created_at ASC
            """,
            (src_id,),
        ).fetchall()
        extracted_memories = [_row_to_memory(r) for r in rows]

    return SourceIngestResponse(
        source=source,
        extracted_memories=extracted_memories,
        extractor_provider=provider,
    )


def list_sources(conn: sqlite3.Connection, person_id: Optional[str] = None) -> list[SourceOut]:
    if person_id:
        rows = conn.execute(
            "SELECT * FROM sources WHERE person_id = ? ORDER BY interaction_date DESC, created_at DESC",
            (person_id,),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM sources ORDER BY interaction_date DESC, created_at DESC"
        ).fetchall()
    return [_row_to_source(r) for r in rows]


def list_memories(
    conn: sqlite3.Connection,
    person_id: Optional[str] = None,
    status: Optional[str] = None,
) -> list[MemoryOut]:
    clauses: list[str] = []
    params: list[str] = []
    if person_id:
        clauses.append("m.person_id = ?")
        params.append(person_id)
    if status:
        clauses.append("m.status = ?")
        params.append(status)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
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
) -> Optional[MemoryOut]:
    existing = conn.execute("SELECT * FROM memories WHERE id = ?", (memory_id,)).fetchone()
    if not existing:
        return None

    now = _now_iso()
    content = payload.content.strip() if payload.content is not None else existing["content"]
    category = payload.category if payload.category is not None else existing["category"]

    conn.execute(
        """
        UPDATE memories
        SET status = ?, content = ?, category = ?, reviewed_at = ?
        WHERE id = ?
        """,
        (payload.status, content, category, now, memory_id),
    )

    row = conn.execute(
        """
        SELECT m.*, s.title AS source_title, s.source_type AS source_type
        FROM memories m
        JOIN sources s ON s.id = m.source_id
        WHERE m.id = ?
        """,
        (memory_id,),
    ).fetchone()
    return _row_to_memory(row)


def retrieve_person_context(
    conn: sqlite3.Connection,
    person_id: str,
    query: Optional[str] = None,
) -> Optional[ContextRetrievalResponse]:
    person = get_person(conn, person_id)
    if not person:
        return None

    # Only approved memories are exposed during context retrieval
    memories = list_memories(conn, person_id=person_id, status="approved")
    sources = list_sources(conn, person_id=person_id)

    if query and query.strip():
        q_tokens = set(re.findall(r"\w+", query.lower()))
        if q_tokens:
            def score(mem: MemoryOut) -> tuple[int, str]:
                m_tokens = set(re.findall(r"\w+", f"{mem.content} {mem.category} {mem.source_title or ''}".lower()))
                overlap = len(q_tokens & m_tokens)
                return (overlap, mem.memory_date)

            memories = sorted(memories, key=score, reverse=True)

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
