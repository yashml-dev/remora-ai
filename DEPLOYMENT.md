# Remora AI — Deployment Guide (GitHub + Render Free + Streamlit Community Cloud)

**Tagline:** Never lose the context.

> **Important Free-Tier Hosting Constraint:**  
> Render Free Web Services spin down after ~15 minutes of inactivity and use an **ephemeral local filesystem**. SQLite records, uploaded documents, and face embeddings stored under `REMORA_DATA_DIR` will reset whenever the Render instance restarts or redeploys. Treat this deployment as a live **demo environment** and do not store sensitive production secrets or permanent personal data.

---

## 1. GitHub Preparation

Ensure sensitive files are never committed (already listed in `.gitignore`):
- `.env`
- `.streamlit/secrets.toml`
- `data/`, `*.db`, `*.sqlite3`
- `remora-figma-export/` (optional reference folder; not needed for deployment)

Verify that both OpenCV ONNX models are tracked in Git:
- `backend/models/face_detection_yunet_2023mar.onnx`
- `backend/models/face_recognition_sface_2021dec.onnx`

---

## 2. Deploy FastAPI Backend on Render (Free Web Service)

You can deploy via **Blueprint** (`render.yaml`) or manually in the Render Dashboard:

- **Repository:** Your GitHub `remora-ai` repository
- **Root Directory:** `backend`
- **Runtime:** `Python 3`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Health Check Path:** `/api/health`

### Required Render Environment Variables
| Key | Value / Notes |
| --- | --- |
| `APP_ENV` | `production` |
| `REMORA_SESSION_SECRET` | Strong random secret (at least 16+ characters; auto-generated in `render.yaml`). **Required in production** — the app fails startup if missing or left as a placeholder. |
| `REMORA_DATA_DIR` | `/tmp/remora_data` |
| `AI_PROVIDER` | `local` (or `gemini` with `GEMINI_API_KEY`) |
| `CORS_ORIGINS` | Your Streamlit app URL (e.g. `https://remora-ai.streamlit.app`) |

### Verify Backend Health
```bash
curl https://<your-render-service>.onrender.com/api/health
```
Expected JSON:
```json
{"status":"ok","app":"Remora AI","ai_provider":"local","auth_required":true,"face_models_ready":true}
```

---

## 3. Deploy Streamlit Companion Frontend on Streamlit Community Cloud

1. Go to [share.streamlit.io](https://share.streamlit.io) and click **New app**.
2. Select your GitHub repository and branch (`main`).
3. Set **Main file path** to `streamlit_app.py`.
4. Open **Advanced settings → Secrets** and add:
   ```toml
   BACKEND_URL = "https://<your-render-service>.onrender.com"
   ```
5. Click **Deploy**.

Root `requirements.txt` installs only `streamlit` and `requests`, keeping the frontend lightweight and independent of backend dependencies.

---

## 4. Troubleshooting

### Render Cold Starts
- Free Render services sleep after inactivity. The first request after sleep can take **30–50 seconds**.
- `remora_client.py` uses a 25–35s timeout and displays a clear retry message if a cold start times out. Refresh or retry after 15–30 seconds.

### Authentication Issues
- Streamlit maintains an isolated `requests.Session()` per user in `st.session_state["http_session"]`, preserving the `HttpOnly` `remora_session` cookie across page interactions.
- If `REMORA_SESSION_SECRET` changes or the backend restarts on Render's ephemeral disk, existing sessions are invalidated (`401`) and Streamlit automatically prompts you to sign in again.
- On ephemeral storage, you will need to re-create your account after a Render spin-down/redeploy.

---

## 5. Deploying Future Updates
1. Commit and push changes to `main` on GitHub.
2. Render and Streamlit Community Cloud automatically rebuild and redeploy from `main`.
3. Never commit `.env` or `.streamlit/secrets.toml`.
