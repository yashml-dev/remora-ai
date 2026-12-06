from typing import Literal, Optional
from pydantic import BaseModel, Field


MemoryCategory = Literal["fact", "discussion", "decision", "commitment"]
MemoryStatus = Literal["pending", "approved", "rejected"]
SourceType = Literal["meeting_notes", "transcript", "introduction", "file_upload"]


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


class IdentityMatchCandidate(BaseModel):
    person_id: str
    full_name: str
    similarity: float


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
    created_at: str


class MemoryOut(BaseModel):
    id: str
    person_id: str
    source_id: str
    source_title: Optional[str] = None
    source_type: Optional[str] = None
    category: MemoryCategory
    content: str
    memory_date: str
    confidence: float
    status: MemoryStatus
    created_at: str
    reviewed_at: Optional[str] = None


class MemoryReviewRequest(BaseModel):
    status: Literal["approved", "rejected"]
    content: Optional[str] = Field(default=None, min_length=1)
    category: Optional[MemoryCategory] = None


class SourceIngestResponse(BaseModel):
    source: SourceOut
    extracted_memories: list[MemoryOut]
    extractor_provider: str


class ContextRetrievalResponse(BaseModel):
    person: PersonOut
    query: Optional[str] = None
    memories: list[MemoryOut]
    sources: list[SourceOut]
    summary: str
