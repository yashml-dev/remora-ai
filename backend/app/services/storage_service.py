from datetime import datetime, timezone
import hashlib
import io
import json
import mimetypes
from pathlib import Path
import re
import shutil
import sqlite3
import uuid
import zipfile
from typing import Optional

from pypdf import PdfReader

from app.core.config import settings
from app.core.database import DEFAULT_OWNER_ACCOUNT_ID, ensure_storage_dirs, init_db
from app.models.schemas import ArtifactCategory, ArtifactOut, BackupOut


MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MB
ALLOWED_DOCUMENT_EXTENSIONS = {".txt", ".md", ".pdf", ".json", ".csv"}

_CATEGORY_SUBDIR = {
    "document": "documents",
    "transcript": "transcripts",
    "attachment": "attachments",
    "export": "exports",
    "other": "other",
}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _safe_id(value: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "", value)
    if not cleaned:
        raise ValueError("Invalid identifier.")
    return cleaned


def _safe_filename(filename: Optional[str]) -> tuple[str, str]:
    base = Path(filename or "upload.txt").name
    base = re.sub(r"[^a-zA-Z0-9._-]", "_", base).strip("._") or "upload.txt"
    ext = Path(base).suffix.lower() or ".txt"
    return base, ext


def _row_to_artifact(row: sqlite3.Row) -> ArtifactOut:
    return ArtifactOut(
        id=row["id"],
        person_id=row["person_id"],
        source_id=row["source_id"],
        session_id=row["session_id"],
        category=row["category"],
        original_filename=row["original_filename"],
        extension=row["extension"],
        mime_type=row["mime_type"],
        file_size=row["file_size"],
        checksum_sha256=row["checksum_sha256"],
        processing_status=row["processing_status"],
        created_at=row["created_at"],
    )


def extract_text_from_bytes(raw_bytes: bytes, extension: str) -> str:
    if extension == ".pdf":
        reader = PdfReader(io.BytesIO(raw_bytes))
        pages = [page.extract_text() or "" for page in reader.pages]
        return "\n".join(pages).strip()
    return raw_bytes.decode("utf-8").strip()


def persist_person_artifact(
    conn: sqlite3.Connection,
    *,
    person_id: str,
    raw_bytes: bytes,
    original_filename: Optional[str],
    content_type: Optional[str],
    category: ArtifactCategory = "document",
    source_id: Optional[str] = None,
    session_id: Optional[str] = None,
    processing_status: str = "stored",
    owner_account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> ArtifactOut:
    ensure_storage_dirs()
    if len(raw_bytes) == 0:
        raise ValueError("Uploaded file is empty.")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise ValueError("Uploaded file exceeds 15 MB limit.")

    safe_pid = _safe_id(person_id)
    orig_name, ext = _safe_filename(original_filename)
    if category == "document" and ext not in ALLOWED_DOCUMENT_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_DOCUMENT_EXTENSIONS))}."
        )

    art_id = f"art_{uuid.uuid4().hex[:12]}"
    stored_name = f"{art_id}_{orig_name}"
    subdir = _CATEGORY_SUBDIR.get(category, "other")

    rel_path = Path("persons") / safe_pid / subdir / stored_name
    dest_path = (settings.storage_dir / rel_path).resolve()
    if not str(dest_path).startswith(str(settings.storage_dir.resolve())):
        raise ValueError("Invalid storage path.")

    temp_path = settings.temp_dir / f"tmp_{uuid.uuid4().hex}_{orig_name}"
    try:
        temp_path.write_bytes(raw_bytes)
        checksum = hashlib.sha256(raw_bytes).hexdigest()
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(temp_path), str(dest_path))
    finally:
        if temp_path.exists():
            temp_path.unlink(missing_ok=True)

    mime = content_type or mimetypes.guess_type(orig_name)[0] or "application/octet-stream"
    now = _now_iso()
    conn.execute(
        """
        INSERT INTO artifacts (
            id, owner_account_id, person_id, source_id, session_id, category,
            original_filename, stored_filename, relative_path,
            extension, mime_type, file_size, checksum_sha256, processing_status, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            art_id,
            owner_account_id,
            person_id,
            source_id,
            session_id,
            category,
            orig_name,
            stored_name,
            rel_path.as_posix(),
            ext,
            mime,
            len(raw_bytes),
            checksum,
            processing_status,
            now,
        ),
    )
    row = conn.execute("SELECT * FROM artifacts WHERE id = ?", (art_id,)).fetchone()
    return _row_to_artifact(row)


def persist_session_files(
    conn: sqlite3.Connection,
    *,
    session_id: str,
    person_id: str,
    source_id: str,
    transcript_text: str,
    metadata: dict[str, object],
    owner_account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> ArtifactOut:
    ensure_storage_dirs()
    safe_sid = _safe_id(session_id)
    session_dir = (settings.storage_dir / "sessions" / safe_sid).resolve()
    if not str(session_dir).startswith(str(settings.storage_dir.resolve())):
        raise ValueError("Invalid session storage path.")

    session_dir.mkdir(parents=True, exist_ok=True)
    transcript_bytes = transcript_text.encode("utf-8")
    meta_bytes = json.dumps(metadata, indent=2).encode("utf-8")

    temp_tr = settings.temp_dir / f"tmp_{uuid.uuid4().hex}_transcript.txt"
    temp_meta = settings.temp_dir / f"tmp_{uuid.uuid4().hex}_meta.json"
    try:
        temp_tr.write_bytes(transcript_bytes)
        temp_meta.write_bytes(meta_bytes)
        shutil.move(str(temp_tr), str(session_dir / "transcript.txt"))
        shutil.move(str(temp_meta), str(session_dir / "session_metadata.json"))
    finally:
        temp_tr.unlink(missing_ok=True)
        temp_meta.unlink(missing_ok=True)

    art_id = f"art_{uuid.uuid4().hex[:12]}"
    rel_path = (Path("sessions") / safe_sid / "transcript.txt").as_posix()
    checksum = hashlib.sha256(transcript_bytes).hexdigest()
    now = _now_iso()
    conn.execute(
        """
        INSERT INTO artifacts (
            id, owner_account_id, person_id, source_id, session_id, category,
            original_filename, stored_filename, relative_path,
            extension, mime_type, file_size, checksum_sha256, processing_status, created_at
        )
        VALUES (?, ?, ?, ?, ?, 'transcript', 'transcript.txt', 'transcript.txt', ?, '.txt', 'text/plain', ?, ?, 'stored', ?)
        """,
        (art_id, owner_account_id, person_id, source_id, session_id, rel_path, len(transcript_bytes), checksum, now),
    )
    row = conn.execute("SELECT * FROM artifacts WHERE id = ?", (art_id,)).fetchone()
    return _row_to_artifact(row)


def list_artifacts(
    conn: sqlite3.Connection,
    owner_account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
    person_id: Optional[str] = None,
    category: Optional[str] = None,
) -> list[ArtifactOut]:
    clauses: list[str] = ["owner_account_id = ?"]
    params: list[str] = [owner_account_id]
    if person_id:
        clauses.append("person_id = ?")
        params.append(person_id)
    if category:
        clauses.append("category = ?")
        params.append(category)
    where_sql = f"WHERE {' AND '.join(clauses)}"
    rows = conn.execute(
        f"SELECT * FROM artifacts {where_sql} ORDER BY created_at DESC",
        params,
    ).fetchall()
    return [_row_to_artifact(r) for r in rows]


def resolve_artifact_file(
    conn: sqlite3.Connection,
    artifact_id: str,
    owner_account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> tuple[ArtifactOut, Path]:
    row = conn.execute(
        "SELECT * FROM artifacts WHERE id = ? AND owner_account_id = ?",
        (artifact_id, owner_account_id),
    ).fetchone()
    if not row:
        raise LookupError("Artifact not found.")
    file_path = (settings.storage_dir / row["relative_path"]).resolve()
    if not str(file_path).startswith(str(settings.storage_dir.resolve())) or not file_path.exists():
        raise FileNotFoundError("Stored artifact file is missing on disk.")
    return _row_to_artifact(row), file_path


def create_backup() -> BackupOut:
    ensure_storage_dirs()
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup_name = f"remora_backup_{stamp}_{uuid.uuid4().hex[:6]}.zip"
    backup_path = settings.backups_dir / backup_name
    temp_db = settings.temp_dir / f"backup_db_{uuid.uuid4().hex}.db"

    try:
        if settings.db_file.exists():
            with sqlite3.connect(settings.db_file) as src_conn, sqlite3.connect(temp_db) as dst_conn:
                src_conn.backup(dst_conn)

        with zipfile.ZipFile(backup_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            if temp_db.exists():
                zf.write(temp_db, arcname="remora.db")
            if settings.storage_dir.exists():
                for item in settings.storage_dir.rglob("*"):
                    if item.is_file():
                        arc = Path("storage") / item.relative_to(settings.storage_dir)
                        zf.write(item, arcname=arc.as_posix())
    finally:
        temp_db.unlink(missing_ok=True)

    return BackupOut(
        filename=backup_name,
        size_bytes=backup_path.stat().st_size,
        created_at=_now_iso(),
    )


def list_backups() -> list[BackupOut]:
    ensure_storage_dirs()
    items: list[BackupOut] = []
    for p in sorted(settings.backups_dir.glob("*.zip"), key=lambda x: x.stat().st_mtime, reverse=True):
        stat = p.stat()
        items.append(
            BackupOut(
                filename=p.name,
                size_bytes=stat.st_size,
                created_at=datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
            )
        )
    return items


def restore_backup(backup_name: str) -> None:
    ensure_storage_dirs()
    safe_name = Path(backup_name).name
    backup_path = (settings.backups_dir / safe_name).resolve()
    if not str(backup_path).startswith(str(settings.backups_dir.resolve())) or not backup_path.exists():
        raise LookupError("Backup archive not found.")

    extract_dir = settings.temp_dir / f"restore_{uuid.uuid4().hex}"
    extract_dir.mkdir(parents=True, exist_ok=True)
    try:
        with zipfile.ZipFile(backup_path, "r") as zf:
            for member in zf.infolist():
                target = (extract_dir / member.filename).resolve()
                if not str(target).startswith(str(extract_dir.resolve())):
                    raise ValueError("Unsafe path in backup archive.")
            zf.extractall(extract_dir)

        restored_db = extract_dir / "remora.db"
        if restored_db.exists():
            shutil.copy2(restored_db, settings.db_file)

        restored_storage = extract_dir / "storage"
        if restored_storage.exists():
            if settings.storage_dir.exists():
                shutil.rmtree(settings.storage_dir)
            shutil.copytree(restored_storage, settings.storage_dir)
        init_db()
    finally:
        shutil.rmtree(extract_dir, ignore_errors=True)
