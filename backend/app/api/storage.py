from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse

from app.core.database import DEFAULT_OWNER_ACCOUNT_ID, get_db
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

router = APIRouter(prefix="/api", tags=["storage"])


@router.post("/sessions", response_model=SessionIngestResponse, status_code=status.HTTP_201_CREATED)
def save_session(
    payload: SessionCreate,
    account_id: str = Depends(require_owner),
) -> SessionIngestResponse:
    try:
        with get_db() as conn:
            return memory_service.create_and_ingest_session(conn, payload, account_id=account_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except FileExistsError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/sessions", response_model=list[SessionOut])
def list_sessions(
    person_id: Optional[str] = Query(default=None),
    account_id: str = Depends(require_owner),
) -> list[SessionOut]:
    with get_db() as conn:
        return memory_service.list_sessions(conn, account_id=account_id, person_id=person_id)


@router.get("/sessions/{session_id}", response_model=SessionOut)
def get_session(
    session_id: str,
    account_id: str = Depends(require_owner),
) -> SessionOut:
    with get_db() as conn:
        session = memory_service.get_session(conn, session_id, account_id=account_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")
    return session


@router.get("/sessions/{session_id}/memories", response_model=list[MemoryOut])
def list_session_memories(
    session_id: str,
    account_id: str = Depends(require_owner),
) -> list[MemoryOut]:
    with get_db() as conn:
        return memory_service.list_memories(conn, account_id=account_id, session_id=session_id)


@router.get("/sources/{source_id}/memories", response_model=list[MemoryOut])
def list_source_memories(
    source_id: str,
    account_id: str = Depends(require_owner),
) -> list[MemoryOut]:
    with get_db() as conn:
        return memory_service.list_memories(conn, account_id=account_id, source_id=source_id)


@router.get("/artifacts", response_model=list[ArtifactOut])
def list_artifacts(
    person_id: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    account_id: str = Depends(require_owner),
) -> list[ArtifactOut]:
    with get_db() as conn:
        return storage_service.list_artifacts(
            conn, owner_account_id=account_id, person_id=person_id, category=category
        )


@router.get("/artifacts/{artifact_id}/content")
def download_artifact(
    artifact_id: str,
    account_id: str = Depends(require_owner),
) -> FileResponse:
    try:
        with get_db() as conn:
            artifact, file_path = storage_service.resolve_artifact_file(
                conn, artifact_id, owner_account_id=account_id
            )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    return FileResponse(
        path=str(file_path),
        media_type=artifact.mime_type,
        filename=artifact.original_filename,
    )


def _require_primary_owner(account_id: str) -> None:
    if account_id != DEFAULT_OWNER_ACCOUNT_ID:
        raise HTTPException(
            status_code=403,
            detail="Full database backup and restore is restricted to the primary workspace owner.",
        )


@router.post("/storage/backup", response_model=BackupOut, status_code=status.HTTP_201_CREATED)
def create_backup(account_id: str = Depends(require_owner)) -> BackupOut:
    _require_primary_owner(account_id)
    return storage_service.create_backup()


@router.get("/storage/backups", response_model=list[BackupOut])
def list_backups(account_id: str = Depends(require_owner)) -> list[BackupOut]:
    _require_primary_owner(account_id)
    return storage_service.list_backups()


@router.post("/storage/restore/{backup_name}", response_model=RestoreResponse)
def restore_backup(backup_name: str, account_id: str = Depends(require_owner)) -> RestoreResponse:
    _require_primary_owner(account_id)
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
