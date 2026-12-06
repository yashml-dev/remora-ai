# PROJECT_STATE.md — Remora AI

**Tagline:** Never lose the context.  
**Last Updated:** 2026-12-06

## Current Status
- **Active Stage:** 1. Project Scaffolding (in progress)
- **Overall Progress:** Initializing repository structure, Python backend environment, and React/Vite/Tailwind frontend.

## Architecture Overview
- **Frontend (`frontend/`):** React + Vite + JavaScript + Tailwind CSS.
  - Premium futuristic minimalism (white/off-white, soft icy-blue gradients, deep navy typography, subtle glassmorphism, restrained cyan/mint accents).
- **Backend (`backend/`):** Python 3.12.10 + FastAPI + Pydantic.
  - Modular layers:
    - `backend/app/core/`: Config (env vars), database connection, logging.
    - `backend/app/models/`: Pydantic schemas and SQLite models.
    - `backend/app/services/identity.py`: OpenCV YuNet face detection + SFace embedding recognition with strict consent & confidence/ambiguity rejection.
    - `backend/app/services/extractor.py`: Replaceable memory extraction (LLM via env vars or deterministic local fallback).
    - `backend/app/services/retrieval.py`: Person-scoped memory retrieval (SQLite + optional ChromaDB semantic search).
    - `backend/app/api/`: Modular FastAPI routers (`persons`, `identity`, `sources`, `memories`, `context`, `health`).
- **Storage:** SQLite (`data/remora.db`) + optional ChromaDB (`chroma_db/`).

## Dependencies
- **Python (`.venv`, Python 3.12.10):** `fastapi`, `uvicorn[standard]`, `pydantic`, `pydantic-settings`, `python-multipart`, `opencv-python`, `numpy`, `httpx`, `python-dotenv`, `pytest` (plus `chromadb` if compatible).
- **Node.js (v26.14.0, npm 11.21.3):** `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `lucide-react`.

## Commands
- **Backend dev:** `.\.venv\Scripts\uvicorn.exe app.main:app --app-dir backend --reload --port 8000`
- **Frontend dev:** `cd frontend; npm run dev`
- **Backend tests:** `.\.venv\Scripts\pytest.exe backend/tests`

## Completed Work
- Inspected workspace (`.venv` Python 3.12.10, Node v26.14.0, clean git repo).

## Errors / Blockers
- None.

## Pending Tasks
1. Project scaffolding (backend + frontend + `.env.example`).
2. Person registration and database (SQLite schema, consent enforcement, Yash Malviya seed/demo flow).
3. Webcam identity recognition (OpenCV YuNet + SFace, enrollment, strict match/ambiguity thresholds).
4. Notes and transcript ingestion (text/file upload, source preservation).
5. Memory extraction and approval (structured facts/discussions/decisions/commitments + review workflow).
6. Context retrieval (person-scoped retrieval with dates & sources).
7. Frontend integration (complete UI workflow).
8. Testing and deployment readiness.
