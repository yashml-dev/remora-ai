from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth, identity, memories, persons, storage
from app.core.config import settings
from app.core.database import get_db, init_db
from app.services.person_service import ensure_demo_profile


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    with get_db() as conn:
        ensure_demo_profile(conn)
    yield


app = FastAPI(
    title="Remora AI",
    description="Person-centric AI memory assistant — Never lose the context.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(persons.router)
app.include_router(identity.router)
app.include_router(memories.router)
app.include_router(storage.router)


@app.get("/api/health")
def health_check() -> dict[str, object]:
    return {
        "status": "ok",
        "app": "Remora AI",
        "ai_provider": settings.ai_provider,
        "auth_required": True,
        "face_models_ready": (
            settings.yunet_model_path.exists() and settings.sface_model_path.exists()
        ),
    }
