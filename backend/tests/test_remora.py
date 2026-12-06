import asyncio

import httpx
import numpy as np
import pytest

from app.core.config import settings
from app.core.database import get_db, init_db
from app.main import app
from app.services import identity_service
from app.services.person_service import ensure_demo_profile


@pytest.fixture(autouse=True)
def isolated_db(tmp_path, monkeypatch):
    db_file = tmp_path / "test_remora.db"
    monkeypatch.setattr(settings, "database_path", str(db_file))
    init_db(str(db_file))
    with get_db() as conn:
        ensure_demo_profile(conn)


def _req(method: str, url: str, **kwargs):
    async def _do():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.request(method, url, **kwargs)

    return asyncio.run(_do())


def test_health_and_demo_profile():
    resp = _req("GET", "/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["face_models_ready"] is True

    persons = _req("GET", "/api/persons").json()
    yash = next((p for p in persons if p["id"] == "per_yash_malviya"), None)
    assert yash is not None
    assert yash["full_name"] == "Yash Malviya"
    assert yash["role"] == "Founder"
    assert yash["organization"] == "Remora AI"
    # Never fabricate personal info or commitments
    assert yash["approved_memory_count"] == 0
    assert yash["pending_memory_count"] == 0


def test_consent_required_for_enrollment_and_revocation():
    created = _req(
        "POST",
        "/api/persons",
        json={
            "full_name": "Alex Rivera",
            "role": "Advisor",
            "organization": "Acme",
            "consent_given": False,
        },
    ).json()

    resp = _req(
        "POST",
        f"/api/identity/enroll/{created['id']}",
        files={"file": ("face.jpg", b"not-even-used-before-consent-check", "image/jpeg")},
    )
    assert resp.status_code == 403

    updated = _req(
        "PATCH", f"/api/persons/{created['id']}", json={"consent_given": True}
    ).json()
    assert updated["consent_given"] is True


def test_ingest_review_and_context_retrieval():
    transcript = (
        "My name is Yash Malviya and I am the Founder of Remora AI. "
        "We decided to keep all memory retrieval strictly person-scoped. "
        "I will share the hackathon architecture deck by Friday."
    )
    ingest_resp = _req(
        "POST",
        "/api/sources",
        json={
            "person_id": "per_yash_malviya",
            "title": "Yash Intro Transcript",
            "source_type": "introduction",
            "interaction_date": "2026-12-06",
            "raw_content": transcript,
            "auto_extract": True,
        },
    )
    assert ingest_resp.status_code == 201
    ingest_data = ingest_resp.json()
    extracted = ingest_data["extracted_memories"]
    assert len(extracted) == 3
    categories = {m["category"] for m in extracted}
    assert "fact" in categories
    assert "decision" in categories
    assert "commitment" in categories

    # Pending memories must NOT appear in context retrieval before approval
    ctx_before = _req("GET", "/api/context/per_yash_malviya").json()
    assert len(ctx_before["memories"]) == 0

    # Approve first two, reject third
    for mem in extracted[:2]:
        r = _req("PATCH", f"/api/memories/{mem['id']}/review", json={"status": "approved"})
        assert r.status_code == 200
    r_rej = _req(
        "PATCH", f"/api/memories/{extracted[2]['id']}/review", json={"status": "rejected"}
    )
    assert r_rej.status_code == 200

    ctx_after = _req(
        "GET", "/api/context/per_yash_malviya", params={"query": "Founder"}
    ).json()
    assert len(ctx_after["memories"]) == 2
    assert ctx_after["memories"][0]["source_title"] == "Yash Intro Transcript"
    assert ctx_after["memories"][0]["memory_date"] == "2026-12-06"


def test_ambiguous_and_unknown_face_rejected(monkeypatch):
    p2 = _req(
        "POST",
        "/api/persons",
        json={"full_name": "Jordan Lee", "consent_given": True},
    ).json()

    vec1 = np.zeros(128, dtype=np.float32)
    vec1[0] = 1.0
    vec2 = np.zeros(128, dtype=np.float32)
    vec2[0] = 0.99
    vec2[1] = float(np.sqrt(1 - 0.99**2))

    with get_db() as conn:
        conn.execute(
            "INSERT INTO face_embeddings (id, person_id, embedding_blob, embedding_dim, source_label, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            ("emb_1", "per_yash_malviya", vec1.tobytes(), 128, "test", "2026-12-06T00:00:00Z"),
        )
        conn.execute(
            "INSERT INTO face_embeddings (id, person_id, embedding_blob, embedding_dim, source_label, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            ("emb_2", p2["id"], vec2.tobytes(), 128, "test", "2026-12-06T00:00:00Z"),
        )

    monkeypatch.setattr(
        identity_service._engine,
        "decode_image",
        lambda b: np.zeros((100, 100, 3), dtype=np.uint8),
    )

    monkeypatch.setattr(
        identity_service._engine,
        "extract_faces",
        lambda img: [(vec1, 0.95, [10, 10, 50, 50])],
    )
    amb = _req(
        "POST",
        "/api/identity/recognize",
        files={"file": ("q.jpg", b"fake", "image/jpeg")},
    ).json()
    assert amb["matched"] is False
    assert amb["status"] == "ambiguous"
    assert amb["person"] is None

    vec_unknown = np.zeros(128, dtype=np.float32)
    vec_unknown[5] = 1.0
    monkeypatch.setattr(
        identity_service._engine,
        "extract_faces",
        lambda img: [(vec_unknown, 0.95, [10, 10, 50, 50])],
    )
    unk = _req(
        "POST",
        "/api/identity/recognize",
        files={"file": ("q.jpg", b"fake", "image/jpeg")},
    ).json()
    assert unk["matched"] is False
    assert unk["status"] == "unknown"
    assert unk["person"] is None
