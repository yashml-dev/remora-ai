from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, Query, UploadFile, status

from app.core.database import get_db
from app.models.schemas import (
    ContextRetrievalResponse,
    MemoryOut,
    MemoryReviewRequest,
    SourceCreate,
    SourceIngestResponse,
    SourceOut,
    SourceType,
)
from app.services import memory_service

router = APIRouter(prefix="/api", tags=["memories"])


@router.get("/sources", response_model=list[SourceOut])
def list_sources(person_id: Optional[str] = Query(default=None)) -> list[SourceOut]:
    with get_db() as conn:
        return memory_service.list_sources(conn, person_id=person_id)


@router.post("/sources", response_model=SourceIngestResponse, status_code=status.HTTP_201_CREATED)
def ingest_source(payload: SourceCreate) -> SourceIngestResponse:
    try:
        with get_db() as conn:
            return memory_service.ingest_source(conn, payload)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/sources/upload", response_model=SourceIngestResponse, status_code=status.HTTP_201_CREATED)
async def upload_source_file(
    person_id: str = Form(...),
    title: str = Form(...),
    source_type: SourceType = Form("transcript"),
    interaction_date: str = Form(...),
    auto_extract: bool = Form(True),
    file: UploadFile = File(...),
) -> SourceIngestResponse:
    raw_bytes = await file.read()
    try:
        text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=400, detail="Only UTF-8 text or markdown transcripts are supported.") from exc

    if not text.strip():
        raise HTTPException(status_code=400, detail="Uploaded transcript file is empty.")

    payload = SourceCreate(
        person_id=person_id,
        title=title,
        source_type=source_type,
        interaction_date=interaction_date,
        raw_content=text,
        auto_extract=auto_extract,
    )
    try:
        with get_db() as conn:
            return memory_service.ingest_source(conn, payload, filename=file.filename)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/memories", response_model=list[MemoryOut])
def list_memories(
    person_id: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
) -> list[MemoryOut]:
    with get_db() as conn:
        return memory_service.list_memories(conn, person_id=person_id, status=status_filter)


@router.patch("/memories/{memory_id}/review", response_model=MemoryOut)
def review_memory(memory_id: str, payload: MemoryReviewRequest) -> MemoryOut:
    with get_db() as conn:
        updated = memory_service.review_memory(conn, memory_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Memory not found.")
    return updated


@router.get("/context/{person_id}", response_model=ContextRetrievalResponse)
def retrieve_context(
    person_id: str,
    query: Optional[str] = Query(default=None),
) -> ContextRetrievalResponse:
    with get_db() as conn:
        result = memory_service.retrieve_person_context(conn, person_id, query=query)
    if not result:
        raise HTTPException(status_code=404, detail="Person not found.")
    return result
