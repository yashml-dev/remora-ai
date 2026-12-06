# Remora AI

**Never Lose the Context.**

Remora AI is a person-centric AI memory assistant that recognizes consenting, previously enrolled people and retrieves reviewed, source-backed context from past interactions.

- **GitHub Repository:** https://github.com/yashml-dev/remora-ai
- **Deployed Backend (Render):** https://remora-ai-backend.onrender.com (`/api/health`)

---

## Key Features

- **Multi-Account Authentication & Isolation:** Email + security-code registration/login, Argon2id hashing, one-time recovery codes, `HttpOnly` signed sessions, server-side logout invalidation, and strict per-account workspace isolation.
- **Consent-First Identity Recognition:** OpenCV YuNet face detection and SFace 128-D embeddings (`backend/models/`). Enforces explicit consent before enrollment, deletes embeddings on consent revocation, and rejects unknown or ambiguous matches without exposing private context.
- **Document & Note Ingestion:** Upload `.txt`, `.md`, `.pdf`, `.json`, or `.csv` files or paste notes/transcripts with full provenance (`sources` and `artifacts` under `REMORA_DATA_DIR`).
- **Atomic Memory Extraction & Human Review:** Extracts candidate `personal_fact`, `professional_info`, `skill`, `preference`, `discussion`, `decision`, `commitment`, and `followup` items into `pending` status. Only explicitly approved memories enter contextual retrieval.
- **Search, Timeline & Commitments:** Person-specific chronological timelines, SQLite workspace search, commitment completion tracking, and live speech transcription sessions (React).
- **Dual Interfaces:**
  - **React 19 + Vite + Tailwind CSS (`frontend/`):** Full workspace with WeMeet-inspired landing page, live webcam recognition (10-second event flashcard), and speech-to-text sessions.
  - **Streamlit Companion (`streamlit_app.py`):** Public demo frontend with per-user `requests.Session()` state, snapshot recognition, memory review, document upload, and session history.

---

## Technology Stack

- **Backend:** Python 3.12, FastAPI, Pydantic, SQLite, OpenCV (`opencv-python-headless`, YuNet + SFace ONNX), `argon2-cffi`, `pypdf`
- **Frontend (React):** React 19, Vite, JavaScript, Tailwind CSS v4
- **Frontend (Streamlit):** Streamlit, `requests`
- **Hosting:** Render Free Web Service (FastAPI backend) + Streamlit Community Cloud (public demo frontend)

---

## Local Development

### 1. Backend
```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --port 8000
```

### 2. React Frontend
```powershell
cd frontend
npm install
npm run dev
```

### 3. Streamlit Companion App
```powershell
.\.venv\Scripts\streamlit.exe run streamlit_app.py
```

### Environment Variables (`.env.example`)
- `APP_ENV`: `development` or `production` (production requires `REMORA_SESSION_SECRET` ≥ 16 chars)
- `REMORA_DATA_DIR`: `./data` (local) or `/tmp/remora_data` (Render free tier)
- `REMORA_SESSION_SECRET`: Strong random HMAC signing secret
- `AI_PROVIDER`: `local` (deterministic, zero-hallucination default), `gemini`, or `openai_compatible`
- `CORS_ORIGINS`: Comma-separated allowed origins

---

## Hosting Limitations (Free Tier)
On Render Free Web Services, the local filesystem is **ephemeral** and the service spins down after inactivity (causing 30–50s cold starts). SQLite records, uploaded documents, and enrolled embeddings on Render Free are temporary demo data and reset on restarts or redeploys. Do not use sensitive real-world data in public free-tier demos. For production persistence, migrate SQLite and file storage to managed PostgreSQL and object storage.
