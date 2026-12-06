from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse

from app.core.database import get_db
from app.models.schemas import (
    ArtifactOut,
    BackupOut,
    MemoryOut,
    RestoreResponse,
    SessionCreate,
    SessionIngestResponse,
    SessionOut,
)
from app.services import memory_service, storage_service
from app.services.auth_service import require_owner

router = APIRouter(prefix="/api", tags=["storage"], dependencies=[Depends(require_owner)])


@router.post("/sessions", response_model=SessionIngestResponse, status_code=status.HTTP_201_CREATED)
def save_session(payload: SessionCreate) -> SessionIngestResponse:
    try:
        with get_db() as conn:
            return memory_service.create_and_ingest_session(conn, payload)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except FileExistsError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/sessions", response_model=list[SessionOut])
def list_sessions(person_id: Optional[str] = Query(default=None)) -> list[SessionOut]:
    with get_db() as conn:
        return memory_service.list_sessions(conn, person_id=person_id)


@router.get("/sessions/{session_id}", response_model=SessionOut)
def get_session(session_id: str) -> SessionOut:
    with get_db() as conn:
        session = memory_service.get_session(conn, session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")
    return session


@router.get("/sessions/{session_id}/memories", response_model=list[MemoryOut])
def list_session_memories(session_id: str) -> list[MemoryOut]:
    with get_db() as conn:
        return memory_service.list_memories(conn, session_id=session_id)


@router.get("/sources/{source_id}/memories", response_model=list[MemoryOut])
def list_source_memories(source_id: str) -> list[MemoryOut]:
    with get_db() as conn:
        return memory_service.list_memories(conn, source_id=source_id)


@router.get("/artifacts", response_model=list[ArtifactOut])
def list_artifacts(
    person_id: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
) -> list[ArtifactOut]:
    with get_db() as conn:
        return storage_service.list_artifacts(conn, person_id=person_id, category=category)


@router.get("/artifacts/{artifact_id}/content")
def download_artifact(artifact_id: str) -> FileResponse:
    try:
        with get_db() as conn:
            artifact, file_path = storage_service.resolve_artifact_file(conn, artifact_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    return FileResponse(
        path=str(file_path),
        media_type=artifact.mime_type,
        filename=artifact.original_filename,
    )


@router.post("/storage/backup", response_model=BackupOut, status_code=status.HTTP_201_CREATED)
def create_backup() -> BackupOut:
    return storage_service.create_backup()


@router.get("/storage/backups", response_model=list[BackupOut])
def list_backups() -> list[BackupOut]:
    return storage_service.list_backups()


@router.post("/storage/restore/{backup_name}", response_model=RestoreResponse)
def restore_backup(backup_name: str) -> RestoreResponse:
    try:
        storage_service.restore_backup(backup_name)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return RestoreResponse(
        restored_from=backup_name,
        message=f"Restored SQLite database and persistent storage from {backup_name}.",
    )
