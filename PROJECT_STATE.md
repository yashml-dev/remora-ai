# PROJECT_STATE.md — Remora AI

**Tagline:** Never lose the context.  
**Last Updated:** 2026-12-06

## Current Status
- **Active Stage:** Figma Frontend Integration (completed)
- **Overall Progress:** Full Figma Make design system integrated into the React/Vite/Tailwind frontend and wired to the live FastAPI + SQLite + OpenCV YuNet/SFace backend.

## Architecture Overview
- **Frontend (`frontend/`):** React 19 + Vite 6 + JavaScript + Tailwind CSS v4.
  - Design system from `remora-figma-export`: dark midnight-navy (`#080b12`), `DM Serif Display` + `Manrope` + `Geist Mono`, electric blue (`#3985ff`) & cyan (`#75d9ff`) accents, subtle grain texture, responsive topbar + mobile bottom nav.
  - Views:
    - `RecognizeView.jsx` (`Live`): Real mirrored webcam stream (`scaleX(-1)` display-only, unflipped frames to backend), automatic 2.5s recognition with in-flight guard and 2-consistent-match verification, floating `.context-card` wired to `GET /api/context/{person_id}`, manual fallback selector, photo upload fallback, and `TranscriptPanel` using Web Speech API / note capture wired to `POST /api/sources`.
    - `PeopleView.jsx` (`People`): SQLite-backed directory, consent toggling, 4-step enrollment modal wired to `POST /api/persons`, `PATCH /api/persons/{id}`, and `POST /api/identity/enroll/{id}`.
    - `IngestView.jsx` (`Ingest`): Notes/transcript text & `.txt`/`.md` upload wired to `POST /api/sources` and `POST /api/sources/upload`.
    - `ReviewView.jsx` (`Memories`): Pending/approved/rejected review, category filtering, inline edit, and `PATCH /api/memories/{id}/review`.
    - `ActivityView.jsx` (`Activity`): Traceable source & approved memory timeline from `GET /api/sources` and `GET /api/memories?status=approved`.
- **Backend (`backend/`):** Python 3.12.10 + FastAPI + Pydantic + SQLite (`data/remora.db`) + OpenCV YuNet & SFace (`backend/models/`). Unchanged.

## Dependencies
- **Python (`.venv`, Python 3.12.10):** `fastapi`, `uvicorn[standard]`, `pydantic`, `pydantic-settings`, `python-multipart`, `opencv-python`, `numpy`, `httpx`, `python-dotenv`, `pytest`.
- **Node.js (v26.14.0, npm 11.21.3):** `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `lucide-react`.

## Commands
- **Backend dev:** `.\.venv\Scripts\uvicorn.exe app.main:app --app-dir backend --reload --port 8000`
- **Frontend dev:** `cd frontend; npm run dev`
- **Frontend build:** `cd frontend; npm run build`

## Completed Work
- Integrated Figma design system (`index.css`, `index.html`, `favicon.png`, `FigmaIcon.jsx`, `App.jsx`, `WebcamCapture.jsx`, `RecognizeView.jsx`, `PeopleView.jsx`, `IngestView.jsx`, `ReviewView.jsx`, `ActivityView.jsx`) with real backend APIs.
- Replaced all Figma mock data, timed states, and static demo feed image with live webcam & SQLite/FastAPI integrations.

## Verification Results
- `npm run build` in `frontend/` passed (exit code 0, built in 1.56s).
- Backend APIs (`health`, `persons`, `identity`, `sources`, `memories`, `context`) preserved without modification.

## Errors / Blockers
- Live webcam streaming & Web Speech API behavior require testing in a local browser with camera/microphone permissions.
