from typing import Literal, Optional
from pydantic import BaseModel, Field


MemoryCategory = Literal[
    "fact",
    "personal_fact",
    "professional_info",
    "skill",
    "preference",
    "discussion",
    "decision",
    "commitment",
    "followup",
]
MemoryStatus = Literal["pending", "approved", "rejected"]
SourceType = Literal["meeting_notes", "transcript", "introduction", "file_upload"]
ArtifactCategory = Literal["document", "transcript", "attachment", "export", "other"]


class PersonCreate(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=120)
    role: str = Field(default="", max_length=120)
    organization: str = Field(default="", max_length=120)
    notes: str = Field(default="", max_length=1000)
    consent_given: bool = Field(default=False)


class PersonUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    role: Optional[str] = Field(default=None, max_length=120)
    organization: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=1000)
    consent_given: Optional[bool] = None


class PersonOut(BaseModel):
    id: str
    full_name: str
    role: str
    organization: str
    notes: str
    consent_given: bool
    consent_timestamp: Optional[str] = None
    embedding_count: int = 0
    source_count: int = 0
    approved_memory_count: int = 0
    pending_memory_count: int = 0
    created_at: str
    updated_at: str


class FaceEnrollResponse(BaseModel):
    person_id: str
    embedding_id: str
    embedding_count: int
    detection_score: float
    message: str


class IdentityRecognizeResponse(BaseModel):
    status: Literal["matched", "ambiguous", "unknown", "no_face", "no_enrolled_faces"]
    matched: bool
    person: Optional[PersonOut] = None
    similarity: Optional[float] = None
    margin: Optional[float] = None
    reason: str
    bbox: Optional[list[int]] = None


class SourceCreate(BaseModel):
    person_id: str
    title: str = Field(..., min_length=1, max_length=200)
    source_type: SourceType = "meeting_notes"
    interaction_date: str = Field(..., min_length=4, max_length=32)
    raw_content: str = Field(..., min_length=1)
    auto_extract: bool = True


class SourceOut(BaseModel):
    id: str
    person_id: str
    title: str
    source_type: SourceType
    interaction_date: str
    raw_content: str
    filename: Optional[str] = None
    artifact_id: Optional[str] = None
    processing_status: str = "completed"
    created_at: str


class MemoryOut(BaseModel):
    id: str
    person_id: str
    source_id: str
    session_id: Optional[str] = None
    source_title: Optional[str] = None
    source_type: Optional[str] = None
    category: MemoryCategory
    content: str
    memory_date: str
    confidence: float
    status: MemoryStatus
    owner_actor: str = ""
    target_person: str = ""
    due_date: str = ""
    completed: bool = False
    created_at: str
    reviewed_at: Optional[str] = None


class MemoryReviewRequest(BaseModel):
    status: Literal["approved", "rejected"]
    content: Optional[str] = Field(default=None, min_length=1)
    category: Optional[MemoryCategory] = None


class MemoryCompleteRequest(BaseModel):
    completed: bool


class SourceIngestResponse(BaseModel):
    source: SourceOut
    extracted_memories: list[MemoryOut]
    extractor_provider: str
    artifact_id: Optional[str] = None


class ContextRetrievalResponse(BaseModel):
    person: PersonOut
    query: Optional[str] = None
    memories: list[MemoryOut]
    sources: list[SourceOut]
    summary: str


class ArtifactOut(BaseModel):
    id: str
    person_id: Optional[str] = None
    source_id: Optional[str] = None
    session_id: Optional[str] = None
    category: ArtifactCategory
    original_filename: str
    extension: str
    mime_type: str
    file_size: int
    checksum_sha256: str
    processing_status: str
    created_at: str


class SessionCreate(BaseModel):
    session_id: Optional[str] = None
    person_id: str
    title: Optional[str] = None
    session_type: str = "speech_transcription"
    started_at: str
    ended_at: Optional[str] = None
    provider_info: str = "browser-speech-api"
    original_transcript: str = ""
    final_transcript: str = Field(..., min_length=1)
    auto_extract: bool = True


class SessionOut(BaseModel):
    id: str
    person_id: str
    source_id: Optional[str] = None
    session_type: str
    started_at: str
    ended_at: Optional[str] = None
    status: str
    provider_info: str
    original_transcript: str
    final_transcript: str
    processing_status: str
    created_at: str


class SessionIngestResponse(BaseModel):
    session: SessionOut
    source: SourceOut
    artifact: ArtifactOut
    extracted_memories: list[MemoryOut]
    extractor_provider: str


class BackupOut(BaseModel):
    filename: str
    size_bytes: int
    created_at: str


class RestoreResponse(BaseModel):
    restored_from: str
    message: str
