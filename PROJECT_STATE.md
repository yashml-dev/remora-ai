# PROJECT_STATE.md — Remora AI

**Tagline:** Never lose the context.  
**Last Updated:** 2026-12-06

## Current Status
- **Active Stage:** Final Feature — User Registration, Security Code Authentication & Account Isolation (completed)
- **Overall Progress:** Full-stack Remora AI with multi-account registration/login (Argon2id + server-side session invalidation + one-time recovery code reset), strict `owner_account_id` workspace isolation, Figma-aligned dark midnight-navy interface, live camera recognition, 10-second contextual flashcard, editable live transcription, atomic 8-category memory extraction, human review, person-specific timeline, workspace search, commitments tracking, and centralized persistent storage (`REMORA_DATA_DIR`).

## Architecture Overview
- **Frontend (`frontend/`):** React 19 + Vite 6 + JavaScript + Tailwind CSS v4 (`DM Serif Display`, `Manrope`, `Geist Mono`).
  - `App.jsx`: Single-owner unlock screen (`api.authStatus()`, `api.login()`, `api.logout()`, `401` auto-lock).
  - `RecognizeView.jsx` + `WebcamCapture.jsx`: Mirrored live webcam preview (`scaleX(-1)` display-only, raw unflipped frames to backend), no visible blue bounding rectangle, 2.5s polling with in-flight guard, 2-consistent-match verification, 10-second flashcard per continuous detection event with frame-leave debounce, manual fallback selector, photo upload fallback, and `TranscriptPanel` with Web Speech API + manual notes, segment deduplication, editable review before saving, and `api.saveSession()`.
  - `PeopleView.jsx`: SQLite-backed directory with consent toggle, 4-step enrollment modal, and Person Timeline modal (`/api/persons/{id}/timeline`).
  - `IngestView.jsx`: Text/notes ingestion + `.txt`/`.md`/`.pdf`/`.json`/`.csv` upload wired to `POST /api/sources` and `POST /api/sources/upload`.
  - `ReviewView.jsx`: Pending/Approved/Rejected review across all 8+1 categories (`personal_fact`, `professional_info`, `skill`, `preference`, `fact`, `discussion`, `decision`, `commitment`, `followup`) with inline edit.
  - `ActivityView.jsx`: Traceable archive with Sources, Commitments & Follow-ups (with completion toggle), Sessions (reopenable transcripts), Artifacts (authenticated download), Workspace Search (`/api/search`), and SQLite + storage Backups/Restore with explicit confirmation.
- **Backend (`backend/`):** Python 3.12.10 + FastAPI + Pydantic + SQLite + OpenCV YuNet & SFace (`backend/models/`).
  - `auth_service.py` / `api/auth.py`: HMAC-SHA256 `HttpOnly`, `SameSite=Lax` cookie authentication (`require_owner` on all private routers).
  - `storage_service.py` / `api/storage.py`: Centralized `REMORA_DATA_DIR` (`data/remora.db`, `data/storage/persons/`, `data/storage/sessions/`, `data/temp/`, `data/backups/`).
  - `extractor_service.py`: Atomic 8-category extraction (`LocalRuleExtractor` default + replaceable `GeminiExtractor` / `OpenAICompatibleExtractor`).
  - `memory_service.py`: Source/session ingestion, deduplication, approval workflow, commitment completion, prioritized context retrieval, timeline, and SQLite search.

## Environment Variables (`.env`)
- `REMORA_DATA_DIR=./data`
- `REMORA_OWNER_PASSCODE` (owner unlock passcode; change from default before sharing)
- `REMORA_SESSION_SECRET` (HMAC signing secret)
- `FACE_MATCH_THRESHOLD=0.45`, `FACE_AMBIGUITY_MARGIN=0.06`
- `AI_PROVIDER=local` (`local`, `gemini`, `openai_compatible`)

## Local Run Commands
- **Backend:** `.\.venv\Scripts\uvicorn.exe app.main:app --app-dir backend --reload --port 8000`
- **Frontend:** `cd frontend; npm run dev`
- **Frontend build:** `cd frontend; npm run build`

## Verification Results
- `npm run build` in `frontend/` passed (`1.40s`).
- `init_db()` idempotency & account isolation migration verified on `data/remora.db` (`acc_default_owner` / `owner@remora.local` seeded; all existing records preserved).
- `verify_accounts.py` verified Argon2id registration, duplicate prevention, strict cross-account isolation across persons/memories/artifacts, server-side logout session invalidation, and recovery-code reset.

## Known Limitations
- Live physical webcam & browser Web Speech API require manual testing in a local browser with camera/microphone permissions; Web Speech API may send audio to the browser vendor's speech service (never stored locally as raw audio).
- Single-owner passcode authentication only (no multi-tenant accounts).
- ChromaDB / vector search and conversational voice Q&A are deferred for future iterations.
