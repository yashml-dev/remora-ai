from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.core.database import get_db
from app.models.schemas import FaceEnrollResponse, IdentityRecognizeResponse
from app.services import identity_service
from app.services.auth_service import require_owner

router = APIRouter(prefix="/api/identity", tags=["identity"])


@router.post("/enroll/{person_id}", response_model=FaceEnrollResponse)
async def enroll_face(
    person_id: str,
    file: UploadFile = File(...),
    source_label: str = Form("webcam"),
    account_id: str = Depends(require_owner),
) -> FaceEnrollResponse:
    image_bytes = await file.read()
    try:
        with get_db() as conn:
            return identity_service.enroll_face(conn, person_id, image_bytes, source_label, account_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/recognize", response_model=IdentityRecognizeResponse)
async def recognize_face(
    file: UploadFile = File(...),
    account_id: str = Depends(require_owner),
) -> IdentityRecognizeResponse:
    image_bytes = await file.read()
    try:
        with get_db() as conn:
            return identity_service.recognize_face(conn, image_bytes, account_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
