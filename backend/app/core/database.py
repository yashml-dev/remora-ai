import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Generator

from argon2 import PasswordHasher

from app.core.config import settings

DEFAULT_OWNER_ACCOUNT_ID = "acc_default_owner"
DEFAULT_OWNER_EMAIL = "owner@remora.local"
_ph = PasswordHasher()


TABLES_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    security_code_hash TEXT NOT NULL,
    recovery_code_hash TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_sessions (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS persons (
    id TEXT PRIMARY KEY,
    owner_account_id TEXT NOT NULL DEFAULT 'acc_default_owner',
    full_name TEXT NOT NULL,
    role TEXT DEFAULT '',
    organization TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    consent_given INTEGER NOT NULL DEFAULT 0,
    consent_timestamp TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS face_embeddings (
    id TEXT PRIMARY KEY,
    person_id TEXT NOT NULL,
    embedding_blob BLOB NOT NULL,
    embedding_dim INTEGER NOT NULL,
    source_label TEXT DEFAULT 'webcam',
    created_at TEXT NOT NULL,
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sources (
    id TEXT PRIMARY KEY,
    owner_account_id TEXT NOT NULL DEFAULT 'acc_default_owner',
    person_id TEXT NOT NULL,
    title TEXT NOT NULL,
    source_type TEXT NOT NULL,
    interaction_date TEXT NOT NULL,
    raw_content TEXT NOT NULL,
    filename TEXT,
    artifact_id TEXT,
    processing_status TEXT NOT NULL DEFAULT 'completed',
    created_at TEXT NOT NULL,
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    owner_account_id TEXT NOT NULL DEFAULT 'acc_default_owner',
    person_id TEXT NOT NULL,
    source_id TEXT,
    session_type TEXT NOT NULL DEFAULT 'speech_transcription',
    started_at TEXT NOT NULL,
    ended_at TEXT,
    status TEXT NOT NULL DEFAULT 'saved',
    provider_info TEXT DEFAULT '',
    original_transcript TEXT DEFAULT '',
    final_transcript TEXT DEFAULT '',
    processing_status TEXT NOT NULL DEFAULT 'completed',
    created_at TEXT NOT NULL,
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
    FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS artifacts (
    id TEXT PRIMARY KEY,
    owner_account_id TEXT NOT NULL DEFAULT 'acc_default_owner',
    person_id TEXT,
    source_id TEXT,
    session_id TEXT,
    category TEXT NOT NULL CHECK (category IN ('document', 'transcript', 'attachment', 'export', 'other')),
    original_filename TEXT NOT NULL,
    stored_filename TEXT NOT NULL,
    relative_path TEXT NOT NULL UNIQUE,
    extension TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    checksum_sha256 TEXT NOT NULL,
    processing_status TEXT NOT NULL DEFAULT 'stored',
    created_at TEXT NOT NULL,
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE SET NULL,
    FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE SET NULL,
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS memories (
    id TEXT PRIMARY KEY,
    owner_account_id TEXT NOT NULL DEFAULT 'acc_default_owner',
    person_id TEXT NOT NULL,
    source_id TEXT NOT NULL,
    session_id TEXT,
    category TEXT NOT NULL CHECK (category IN (
        'fact', 'personal_fact', 'professional_info', 'skill',
        'preference', 'discussion', 'decision', 'commitment', 'followup'
    )),
    content TEXT NOT NULL,
    memory_date TEXT NOT NULL,
    confidence REAL NOT NULL DEFAULT 1.0,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    owner_actor TEXT DEFAULT '',
    target_person TEXT DEFAULT '',
    due_date TEXT DEFAULT '',
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    reviewed_at TEXT,
    FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE,
    FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE,
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE SET NULL
);
"""

INDEXES_SQL = """
CREATE INDEX IF NOT EXISTS idx_auth_sessions_account ON auth_sessions(account_id);
CREATE INDEX IF NOT EXISTS idx_persons_owner ON persons(owner_account_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_person ON face_embeddings(person_id);
CREATE INDEX IF NOT EXISTS idx_sources_owner_person ON sources(owner_account_id, person_id);
CREATE INDEX IF NOT EXISTS idx_sessions_owner_person ON sessions(owner_account_id, person_id);
CREATE INDEX IF NOT EXISTS idx_artifacts_owner_person ON artifacts(owner_account_id, person_id, category);
CREATE INDEX IF NOT EXISTS idx_memories_owner_person_status ON memories(owner_account_id, person_id, status);
CREATE INDEX IF NOT EXISTS idx_memories_source ON memories(source_id);
CREATE INDEX IF NOT EXISTS idx_memories_session ON memories(session_id);
CREATE INDEX IF NOT EXISTS idx_memories_category ON memories(category);
"""


def _ensure_migrations(conn: sqlite3.Connection) -> None:
    """Safely migrate existing tables without losing data."""
    for tbl in ("persons", "sources", "sessions", "artifacts", "memories"):
        cols = {r[1] for r in conn.execute(f"PRAGMA table_info({tbl})").fetchall()}
        if "owner_account_id" not in cols:
            conn.execute(
                f"ALTER TABLE {tbl} ADD COLUMN owner_account_id TEXT NOT NULL DEFAULT '{DEFAULT_OWNER_ACCOUNT_ID}'"
            )

    src_cols = {r[1] for r in conn.execute("PRAGMA table_info(sources)").fetchall()}
    if "artifact_id" not in src_cols:
        conn.execute("ALTER TABLE sources ADD COLUMN artifact_id TEXT")
    if "processing_status" not in src_cols:
        conn.execute("ALTER TABLE sources ADD COLUMN processing_status TEXT NOT NULL DEFAULT 'completed'")

    mem_cols = {r[1] for r in conn.execute("PRAGMA table_info(memories)").fetchall()}
    if "session_id" not in mem_cols:
        conn.execute("ALTER TABLE memories ADD COLUMN session_id TEXT")
    if "owner_actor" not in mem_cols:
        conn.execute("ALTER TABLE memories ADD COLUMN owner_actor TEXT DEFAULT ''")
    if "target_person" not in mem_cols:
        conn.execute("ALTER TABLE memories ADD COLUMN target_person TEXT DEFAULT ''")
    if "due_date" not in mem_cols:
        conn.execute("ALTER TABLE memories ADD COLUMN due_date TEXT DEFAULT ''")
    if "completed" not in mem_cols:
        conn.execute("ALTER TABLE memories ADD COLUMN completed INTEGER NOT NULL DEFAULT 0")

    # Seed default owner account so pre-existing records belong to it
    existing_owner = conn.execute(
        "SELECT id FROM accounts WHERE id = ?", (DEFAULT_OWNER_ACCOUNT_ID,)
    ).fetchone()
    if not existing_owner:
        now = datetime.now(timezone.utc).isoformat()
        conn.execute(
            """
            INSERT INTO accounts (id, full_name, email, security_code_hash, recovery_code_hash, created_at, updated_at)
            VALUES (?, 'Workspace Owner', ?, ?, '', ?, ?)
            """,
            (
                DEFAULT_OWNER_ACCOUNT_ID,
                DEFAULT_OWNER_EMAIL,
                _ph.hash(settings.remora_owner_passcode),
                now,
                now,
            ),
        )


def ensure_storage_dirs() -> None:
    for d in (
        settings.data_root,
        settings.storage_dir / "persons",
        settings.storage_dir / "sessions",
        settings.storage_dir / "system",
        settings.temp_dir,
        settings.backups_dir,
    ):
        d.mkdir(parents=True, exist_ok=True)


def init_db(db_path: str | None = None) -> None:
    ensure_storage_dirs()
    path = Path(db_path) if db_path else settings.db_file
    path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(path) as conn:
        conn.executescript(TABLES_SQL)
        _ensure_migrations(conn)
        conn.executescript(INDEXES_SQL)
        conn.commit()


@contextmanager
def get_db(db_path: str | None = None) -> Generator[sqlite3.Connection, None, None]:
    path = Path(db_path) if db_path else settings.db_file
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
