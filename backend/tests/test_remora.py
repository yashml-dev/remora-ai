import asyncio
import numpy as np
import pytest
import httpx

from app.core.config import settings, Settings
from app.core.database import get_db, init_db
from app.main import app
from app.services import identity_service
from app.services.person_service import ensure_demo_profile


@pytest.fixture(autouse=True)
def isolated_env(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "remora_data_dir", str(tmp_path))
    monkeypatch.setattr(settings, "database_path", "")
    init_db()
    with get_db() as conn:
        ensure_demo_profile(conn)


def _run(coro):
    return asyncio.run(coro)


async def _register_and_login(client: httpx.AsyncClient, name: str, email: str, code: str = "TestPass123"):
    resp = await client.post(
        "/api/auth/register",
        json={
            "full_name": name,
            "email": email,
            "security_code": code,
            "confirm_security_code": code,
        },
    )
    assert resp.status_code == 201
    return resp.json()


def test_health_and_unauthenticated_rejection():
    async def scenario():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            health = await client.get("/api/health")
            assert health.status_code == 200
            data = health.json()
            assert data["status"] == "ok"
            assert data["face_models_ready"] is True

            assert (await client.get("/api/persons")).status_code == 401
            # Legacy default passcode must NOT bypass Bearer auth
            assert (
                await client.get(
                    "/api/persons",
                    headers={"Authorization": f"Bearer {settings.remora_owner_passcode}"},
                )
            ).status_code == 401

    _run(scenario())


def test_production_secret_validation():
    with pytest.raises(ValueError):
        Settings(app_env="production", remora_session_secret="")
    with pytest.raises(ValueError):
        Settings(app_env="production", remora_session_secret="change-me-in-prod")
    ok = Settings(app_env="production", remora_session_secret="a-very-strong-production-secret-32chars")
    assert ok.app_env == "production"


def test_registration_login_logout_and_recovery():
    async def scenario():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            reg = await _register_and_login(client, "Alice Mercer", "alice@example.com", "AlicePass123")
            recovery_code = reg["recovery_code"]
            assert recovery_code.startswith("remora-rec-")

            # Duplicate email rejected
            dup = await client.post(
                "/api/auth/register",
                json={
                    "full_name": "Alice Dup",
                    "email": "alice@example.com",
                    "security_code": "OtherPass123",
                    "confirm_security_code": "OtherPass123",
                },
            )
            assert dup.status_code == 409

            # Invalid credentials rejected
            assert (
                await client.post(
                    "/api/auth/login",
                    json={"email": "alice@example.com", "security_code": "WrongPass123"},
                )
            ).status_code == 401

            # Logout invalidates server-side session
            saved_cookies = dict(client.cookies)
            await client.post("/api/auth/logout")
            assert (await client.get("/api/auth/status")).json()["authenticated"] is False
            assert (await client.get("/api/persons", cookies=saved_cookies)).status_code == 401

            # Recovery reset invalidates old password & rotates recovery code
            res_reset = await client.post(
                "/api/auth/forgot-reset",
                json={
                    "email": "alice@example.com",
                    "recovery_code": recovery_code,
                    "new_security_code": "NewAlicePass123",
                    "confirm_security_code": "NewAlicePass123",
                },
            )
            assert res_reset.status_code == 200
            assert (
                await client.post(
                    "/api/auth/login",
                    json={"email": "alice@example.com", "security_code": "AlicePass123"},
                )
            ).status_code == 401
            assert (
                await client.post(
                    "/api/auth/login",
                    json={"email": "alice@example.com", "security_code": "NewAlicePass123"},
                )
            ).status_code == 200

    _run(scenario())


def test_consent_required_for_enrollment_and_revocation():
    async def scenario():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            await _register_and_login(client, "Test Owner", "owner1@example.com")
            created = (
                await client.post(
                    "/api/persons",
                    json={
                        "full_name": "Alex Rivera",
                        "role": "Advisor",
                        "organization": "Acme",
                        "consent_given": False,
                    },
                )
            ).json()

            resp = await client.post(
                f"/api/identity/enroll/{created['id']}",
                files={"file": ("face.jpg", b"not-used-before-consent", "image/jpeg")},
            )
            assert resp.status_code == 403

            updated = (
                await client.patch(
                    f"/api/persons/{created['id']}",
                    json={"consent_given": True},
                )
            ).json()
            assert updated["consent_given"] is True

    _run(scenario())


def test_ingest_review_and_context_retrieval():
    async def scenario():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            await _register_and_login(client, "Test Owner", "owner2@example.com")
            person = (
                await client.post(
                    "/api/persons",
                    json={
                        "full_name": "Yash Malviya",
                        "role": "Founder",
                        "organization": "Remora AI",
                        "consent_given": True,
                    },
                )
            ).json()
            pid = person["id"]

            transcript = (
                "My name is Yash Malviya and I am the Founder of Remora AI. "
                "We decided to keep all memory retrieval strictly person-scoped. "
                "I will share the hackathon architecture deck by Friday."
            )
            ingest_resp = await client.post(
                "/api/sources",
                json={
                    "person_id": pid,
                    "title": "Yash Intro Transcript",
                    "source_type": "introduction",
                    "interaction_date": "2026-12-06",
                    "raw_content": transcript,
                    "auto_extract": True,
                },
            )
            assert ingest_resp.status_code == 201
            extracted = ingest_resp.json()["extracted_memories"]
            assert len(extracted) >= 3

            # Pending memories must NOT appear before approval
            ctx_before = (await client.get(f"/api/context/{pid}")).json()
            assert len(ctx_before["memories"]) == 0

            for mem in extracted[:2]:
                r = await client.patch(
                    f"/api/memories/{mem['id']}/review", json={"status": "approved"}
                )
                assert r.status_code == 200
            r_rej = await client.patch(
                f"/api/memories/{extracted[2]['id']}/review", json={"status": "rejected"}
            )
            assert r_rej.status_code == 200

            ctx_after = (
                await client.get(f"/api/context/{pid}", params={"query": "Founder"})
            ).json()
            assert len(ctx_after["memories"]) == 2
            assert ctx_after["memories"][0]["source_title"] == "Yash Intro Transcript"

    _run(scenario())


def test_ambiguous_and_unknown_face_rejected(monkeypatch):
    async def scenario():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            reg = await _register_and_login(client, "Vision Tester", "vision@example.com")
            acc_id = reg["account"]["id"]

            p1 = (await client.post("/api/persons", json={"full_name": "Person One", "consent_given": True})).json()
            p2 = (await client.post("/api/persons", json={"full_name": "Person Two", "consent_given": True})).json()

            vec1 = np.zeros(128, dtype=np.float32)
            vec1[0] = 1.0
            vec2 = np.zeros(128, dtype=np.float32)
            vec2[0] = 0.99
            vec2[1] = float(np.sqrt(1 - 0.99**2))

            with get_db() as conn:
                conn.execute(
                    "INSERT INTO face_embeddings (id, person_id, embedding_blob, embedding_dim, source_label, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    ("emb_1", p1["id"], vec1.tobytes(), 128, "test", "2026-12-06T00:00:00Z"),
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
            amb = (
                await client.post(
                    "/api/identity/recognize",
                    files={"file": ("q.jpg", b"fake", "image/jpeg")},
                )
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
            unk = (
                await client.post(
                    "/api/identity/recognize",
                    files={"file": ("q.jpg", b"fake", "image/jpeg")},
                )
            ).json()
            assert unk["matched"] is False
            assert unk["status"] == "unknown"
            assert unk["person"] is None

            # Also verify another account cannot see acc_id's embeddings
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as other:
                await _register_and_login(other, "Other User", "other@example.com")
                monkeypatch.setattr(
                    identity_service._engine,
                    "extract_faces",
                    lambda img: [(vec1, 0.95, [10, 10, 50, 50])],
                )
                no_emb = (
                    await other.post(
                        "/api/identity/recognize",
                        files={"file": ("q.jpg", b"fake", "image/jpeg")},
                    )
                ).json()
                assert no_emb["matched"] is False
                assert no_emb["status"] == "no_enrolled_faces"

    _run(scenario())


def test_cross_account_isolation():
    async def scenario():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as c_a, httpx.AsyncClient(
            transport=transport, base_url="http://test"
        ) as c_b:
            await _register_and_login(c_a, "Alice", "alice_iso@example.com")
            await _register_and_login(c_b, "Bob", "bob_iso@example.com")

            p_a = (await c_a.post("/api/persons", json={"full_name": "Alice Contact", "consent_given": True})).json()
            up_a = (
                await c_a.post(
                    "/api/sources/upload",
                    data={
                        "person_id": p_a["id"],
                        "title": "Alice Doc",
                        "source_type": "meeting_notes",
                        "interaction_date": "2026-12-06",
                        "auto_extract": "true",
                    },
                    files={"file": ("note.txt", b"I will send Alice's roadmap by Friday.", "text/plain")},
                )
            ).json()

            assert len((await c_b.get("/api/persons")).json()) == 0
            assert (await c_b.get(f"/api/persons/{p_a['id']}")).status_code == 404
            assert (await c_b.get(f"/api/context/{p_a['id']}")).status_code == 404
            assert (await c_b.get(f"/api/artifacts/{up_a['artifact_id']}/content")).status_code == 404
            assert (await c_b.post("/api/storage/backup")).status_code == 403

    _run(scenario())
