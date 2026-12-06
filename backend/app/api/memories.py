from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status

from app.core.database import get_db
from app.models.schemas import (
    ContextRetrievalResponse,
    MemoryCompleteRequest,
    MemoryOut,
    MemoryReviewRequest,
    SourceCreate,
    SourceIngestResponse,
    SourceOut,
    SourceType,
)
from app.services import memory_service
from app.services.auth_service import require_owner

router = APIRouter(prefix="/api", tags=["memories"])


@router.get("/sources", response_model=list[SourceOut])
def list_sources(
    person_id: Optional[str] = Query(default=None),
    account_id: str = Depends(require_owner),
) -> list[SourceOut]:
    with get_db() as conn:
        return memory_service.list_sources(conn, account_id=account_id, person_id=person_id)


@router.post("/sources", response_model=SourceIngestResponse, status_code=status.HTTP_201_CREATED)
def ingest_source(
    payload: SourceCreate,
    account_id: str = Depends(require_owner),
) -> SourceIngestResponse:
    try:
        with get_db() as conn:
            return memory_service.ingest_source(conn, payload, account_id=account_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/sources/upload", response_model=SourceIngestResponse, status_code=status.HTTP_201_CREATED)
async def upload_source_file(
    person_id: str = Form(...),
    title: str = Form(...),
    source_type: SourceType = Form("file_upload"),
    interaction_date: str = Form(...),
    auto_extract: bool = Form(True),
    file: UploadFile = File(...),
    account_id: str = Depends(require_owner),
) -> SourceIngestResponse:
    raw_bytes = await file.read()
    try:
        with get_db() as conn:
            return memory_service.ingest_uploaded_document(
                conn,
                account_id=account_id,
                person_id=person_id,
                title=title,
                source_type=source_type,
                interaction_date=interaction_date,
                auto_extract=auto_extract,
                raw_bytes=raw_bytes,
                original_filename=file.filename,
                content_type=file.content_type,
            )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/memories", response_model=list[MemoryOut])
def list_memories(
    person_id: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    account_id: str = Depends(require_owner),
) -> list[MemoryOut]:
    with get_db() as conn:
        return memory_service.list_memories(
            conn, account_id=account_id, person_id=person_id, status=status_filter
        )


@router.patch("/memories/{memory_id}/review", response_model=MemoryOut)
def review_memory(
    memory_id: str,
    payload: MemoryReviewRequest,
    account_id: str = Depends(require_owner),
) -> MemoryOut:
    with get_db() as conn:
        updated = memory_service.review_memory(conn, memory_id, payload, account_id=account_id)
    if not updated:
        raise HTTPException(status_code=404, detail="Memory not found.")
    return updated


@router.get("/context/{person_id}", response_model=ContextRetrievalResponse)
def retrieve_context(
    person_id: str,
    query: Optional[str] = Query(default=None),
    account_id: str = Depends(require_owner),
) -> ContextRetrievalResponse:
    with get_db() as conn:
        result = memory_service.retrieve_person_context(
            conn, person_id, query=query, account_id=account_id
        )
    if not result:
        raise HTTPException(status_code=404, detail="Person not found.")
    return result


@router.patch("/memories/{memory_id}/complete", response_model=MemoryOut)
def complete_memory(
    memory_id: str,
    payload: MemoryCompleteRequest,
    account_id: str = Depends(require_owner),
) -> MemoryOut:
    with get_db() as conn:
        updated = memory_service.set_memory_completed(
            conn, memory_id, payload, account_id=account_id
        )
    if not updated:
        raise HTTPException(status_code=404, detail="Memory not found.")
    return updated


@router.get("/persons/{person_id}/timeline")
def person_timeline(
    person_id: str,
    account_id: str = Depends(require_owner),
) -> dict[str, object]:
    with get_db() as conn:
        timeline = memory_service.get_person_timeline(conn, person_id, account_id=account_id)
    if not timeline:
        raise HTTPException(status_code=404, detail="Person not found.")
    return timeline


@router.get("/search")
def search_workspace(
    q: str = Query(..., min_length=1),
    person_id: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    account_id: str = Depends(require_owner),
) -> dict[str, object]:
    with get_db() as conn:
        return memory_service.search_workspace(
            conn, q, account_id=account_id, person_id=person_id, category=category
        )
