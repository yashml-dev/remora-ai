# Remora AI — HacktoSkills Submission Package

## 1. Project Summary
**Problem:** In fast-paced meetings, networking events, and daily collaborations, people forget key details about who they met, what was decided, and what commitments were made—or rely on intrusive, unreviewed AI bots that record everything indiscriminately.  
**Solution:** **Remora AI** (*Never Lose the Context.*) is a privacy-first, person-centric AI memory assistant. It identifies consenting, enrolled individuals, links documents, notes, and transcripts to specific profiles, extracts atomic facts/decisions/commitments, and requires explicit human approval before any memory becomes retrievable context.

---

## 2. Features: Implemented vs. Future Plans

### Implemented in Current Release
- Multi-account registration, Argon2id security-code login, one-time recovery-code reset, and strict account-level isolation.
- Consent-gated face enrollment & recognition (OpenCV YuNet + SFace ONNX) with unknown and ambiguous match rejection.
- React 19 + Vite + Tailwind workspace (WeMeet-inspired landing page, sidebar command centre, live mirrored webcam recognition with 10-second event flashcard, and editable Web Speech API transcription sessions).
- Streamlit Community Cloud companion app with isolated per-user `requests.Session()` state.
- Atomic memory extraction (`personal_fact`, `professional_info`, `skill`, `preference`, `discussion`, `decision`, `commitment`, `followup`) and human Pending/Approved/Rejected review.
- PDF/TXT/MD/JSON/CSV document upload, centralized `REMORA_DATA_DIR` storage, person timelines, workspace search, and commitment completion tracking.

### Future Plans (Not Yet Implemented)
- Persistent managed cloud database (PostgreSQL) & object storage (S3/R2) for production hosting.
- Conversational voice Q&A over approved memories.
- Calendar / meeting platform integrations (e.g., Google Meet) and real-time translation.

---

## 3. System Architecture

```mermaid
flowchart LR
    U[User Browser] --> R[React 19 + Vite UI]
    U --> S[Streamlit Community Cloud]
    R -->|HttpOnly Cookie / REST| F[FastAPI Backend on Render]
    S -->|Per-user requests.Session| F
    F --> A[Auth Service: Argon2id + HMAC Sessions]
    F --> V[Identity Service: OpenCV YuNet + SFace ONNX]
    F --> E[Extractor Service: Local / Replaceable LLM]
    F --> DB[(SQLite + REMORA_DATA_DIR Storage)]
```

---

## 4. Presentation Outline
1. **The Context Gap:** Why meeting notes and contact apps fail when you meet someone face-to-face.
2. **Privacy-First by Design:** Explicit consent before face enrollment, zero raw audio/video retention, strict unknown/ambiguous rejection, and human-in-the-loop memory approval.
3. **Live Workflow:** Enroll → Ingest Document/Transcript → Review Pending Memories → Recognize & Recall Context.
4. **Architecture & Isolation:** FastAPI + SQLite + OpenCV YuNet/SFace serving both a React workspace and a Streamlit Cloud demo.

---

## 5. Demo Sequence (9 Steps)
1. Open Remora AI (React or Streamlit Community Cloud).
2. Register a new account (and save the one-time recovery code) or log in.
3. Create a person profile with explicit consent and enroll a face sample.
4. Upload a `.pdf` or `.txt` document (or paste notes) for that person.
5. Inspect the extracted candidate memories in **Pending** status.
6. Approve selected memories and reject irrelevant ones in **Memory Library**.
7. Open **Overview** / **Person Timeline** / **Search** to verify only approved memories appear.
8. Run **Identity Recognition** (live camera or snapshot) to verify the enrolled person recalls approved context while unknown/ambiguous faces are withheld.
9. Sign in with a second account to demonstrate complete cross-account isolation.

---

## 6. Submission Links (Fill Before Submitting)
- **GitHub Repository URL:** `https://github.com/yashml-dev/remora-ai`
- **Backend Health URL:** `https://remora-ai-backend.onrender.com/api/health`
- **Live Streamlit Demo URL:** `<YOUR_EXISTING_STREAMLIT_APP_URL>`
- **GenX Code:** `<YOUR_GENX_CODE>`
