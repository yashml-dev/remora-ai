from fastapi import APIRouter, Depends, HTTPException, status

from app.core.database import get_db
from app.models.schemas import PersonCreate, PersonOut, PersonUpdate
from app.services import person_service
from app.services.auth_service import require_owner

router = APIRouter(prefix="/api/persons", tags=["persons"], dependencies=[Depends(require_owner)])


@router.get("", response_model=list[PersonOut])
def list_persons() -> list[PersonOut]:
    with get_db() as conn:
        return person_service.list_persons(conn)


@router.post("", response_model=PersonOut, status_code=status.HTTP_201_CREATED)
def create_person(payload: PersonCreate) -> PersonOut:
    with get_db() as conn:
        return person_service.create_person(conn, payload)


@router.get("/{person_id}", response_model=PersonOut)
def get_person(person_id: str) -> PersonOut:
    with get_db() as conn:
        person = person_service.get_person(conn, person_id)
    if not person:
        raise HTTPException(status_code=404, detail="Person not found.")
    return person


@router.patch("/{person_id}", response_model=PersonOut)
def update_person(person_id: str, payload: PersonUpdate) -> PersonOut:
    with get_db() as conn:
        person = person_service.update_person(conn, person_id, payload)
    if not person:
        raise HTTPException(status_code=404, detail="Person not found.")
    return person


@router.delete("/{person_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_person(person_id: str) -> None:
    with get_db() as conn:
        deleted = person_service.delete_person(conn, person_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Person not found.")
