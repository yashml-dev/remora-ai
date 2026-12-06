# PROJECT_STATE.md — Remora AI

**Tagline:** Never lose the context.  
**Last Updated:** 2026-12-06

## Current Status
- **Active Stage:** Stage 1 (Revised Architecture) — Automatic Recognition & Camera-First UI (completed)
- **Overall Progress:** Backend (SQLite, YuNet + SFace recognition, source ingestion, extraction, review, context retrieval) and camera-first React/Tailwind frontend implemented and building cleanly.

## Architecture Overview
- **Frontend (`frontend/`):** React + Vite + JavaScript + Tailwind CSS.
  - Camera-first dark midnight-navy/black workspace (`RecognizeView`) with subtle grain texture, electric-blue/cyan accents, horizontally mirrored live preview (`scaleX(-1)` on display only), mirrored bounding-box overlay, automatic recognition loop (~2.5s interval with in-flight guard and 2-consistent-match verification), and floating translucent glassmorphic context card.
  - Preserves `PeopleView`, `IngestView`, and `ReviewView` with high-contrast frosted cards.
- **Backend (`backend/`):** Python 3.12.10 + FastAPI + Pydantic.
  - `backend/app/core/`: Config (env vars), SQLite database (`data/remora.db`).
  - `backend/app/models/`: Pydantic schemas (`schemas.py`).
  - `backend/app/services/`: `person_service.py`, `identity_service.py` (OpenCV YuNet + SFace), `extractor_service.py`, `memory_service.py`.
  - `backend/app/api/`: `persons.py`, `identity.py`, `memories.py`, plus `/api/health` in `main.py`.
- **Storage:** SQLite (`data/remora.db`) as single source of truth. ChromaDB deferred/not installed.

## Dependencies
- **Python (`.venv`, Python 3.12.10):** `fastapi`, `uvicorn[standard]`, `pydantic`, `pydantic-settings`, `python-multipart`, `opencv-python`, `numpy`, `httpx`, `python-dotenv`, `pytest`.
- **Node.js (v26.14.0, npm 11.21.3):** `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `lucide-react`.

## Commands
- **Backend dev:** `.\.venv\Scripts\uvicorn.exe app.main:app --app-dir backend --reload --port 8000`
- **Frontend dev:** `cd frontend; npm run dev`
- **Frontend build:** `cd frontend; npm run build`

## Completed Work
- Backend SQLite schema, person registration with consent & Yash Malviya seed profile, YuNet + SFace face enrollment/recognition, source ingestion, memory extraction & approval workflow, and person-scoped context retrieval.
- **Stage 1 (Camera-First UI & Automatic Recognition):**
  - Updated `frontend/src/index.css` and `frontend/src/App.jsx` with dark midnight-navy/black futuristic minimalism, grain texture, and electric-blue/cyan accents.
  - Updated `frontend/src/components/WebcamCapture.jsx` with horizontal mirror flip (`scaleX(-1)` display-only, raw unflipped frame sent to backend), mirrored bounding-box overlay, and automatic 2.5s frame capture with an in-flight request guard.
  - Updated `frontend/src/components/RecognizeView.jsx` with camera-first hero layout, 2-consistent-match verification, immediate context hiding on uncertain/ambiguous/no-face states, floating glassmorphic contextual flashcard (name, role, up to 3 approved memories with dates/sources, approved commitments), and manual/upload fallbacks.

## Verification Results
- `npm run build` in `frontend/` passed (exit code 0).
- Code-level checks verified:
  - Camera start/stop lifecycle and cleanup on unmount.
  - `inFlightRef` prevents overlapping `/api/identity/recognize` requests.
  - Verified identity requires 2 consistent matches before calling `/api/context/{person_id}` and rendering the floating card; unknown/ambiguous/no-face clears context.
  - Manual profile selection and image upload fallbacks preserved; `People`, `Notes & Transcripts`, and `Review Memories` tabs preserved.

## Errors / Blockers
- None. Live browser webcam E2E verification requires a physical/virtual camera in the user's browser session.

## Pending Tasks
- Stage 2: Live speech-to-text during explicitly started sessions + human approval flow.
