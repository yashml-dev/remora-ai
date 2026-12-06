from datetime import datetime, timezone
import sqlite3
import uuid
from typing import Optional

import cv2
import numpy as np

from app.core.config import settings
from app.core.database import DEFAULT_OWNER_ACCOUNT_ID
from app.models.schemas import FaceEnrollResponse, IdentityRecognizeResponse
from app.services.person_service import get_person


class IdentityEngine:
    """OpenCV YuNet + SFace face detection and embedding engine."""

    def __init__(self) -> None:
        self._detector: Optional[cv2.FaceDetectorYN] = None
        self._recognizer: Optional[cv2.FaceRecognizerSF] = None

    def _ensure_models(self) -> None:
        yunet_path = settings.yunet_model_path
        sface_path = settings.sface_model_path
        if not yunet_path.exists() or not sface_path.exists():
            raise RuntimeError(
                "Face models not found. Expected YuNet and SFace ONNX files in backend/models/."
            )
        if self._detector is None:
            self._detector = cv2.FaceDetectorYN.create(
                str(yunet_path),
                "",
                (320, 320),
                score_threshold=settings.face_detection_score_threshold,
                nms_threshold=0.3,
                top_k=10,
            )
        if self._recognizer is None:
            self._recognizer = cv2.FaceRecognizerSF.create(str(sface_path), "")

    @staticmethod
    def decode_image(image_bytes: bytes) -> np.ndarray:
        arr = np.frombuffer(image_bytes, dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None or img.size == 0:
            raise ValueError("Invalid or unreadable image file.")
        return img

    def extract_faces(self, img: np.ndarray) -> list[tuple[np.ndarray, float, list[int]]]:
        """Returns list of (128D normalized embedding, detection_score, [x, y, w, h])."""
        self._ensure_models()
        assert self._detector is not None and self._recognizer is not None

        h, w = img.shape[:2]
        self._detector.setInputSize((w, h))
        _, faces = self._detector.detect(img)
        if faces is None or len(faces) == 0:
            return []

        results: list[tuple[np.ndarray, float, list[int]]] = []
        for face in faces:
            score = float(face[-1])
            aligned = self._recognizer.alignCrop(img, face)
            feature = self._recognizer.feature(aligned)
            # L2-normalize for cosine similarity
            norm = float(np.linalg.norm(feature))
            if norm > 0:
                feature = feature / norm
            bbox = [int(face[0]), int(face[1]), int(face[2]), int(face[3])]
            results.append((feature.astype(np.float32).flatten(), score, bbox))
        return results


_engine = IdentityEngine()


def enroll_face(
    conn: sqlite3.Connection,
    person_id: str,
    image_bytes: bytes,
    source_label: str = "webcam",
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> FaceEnrollResponse:
    person = get_person(conn, person_id, account_id)
    if not person:
        raise LookupError("Person not found.")
    if not person.consent_given:
        raise PermissionError("Explicit consent is required before enrolling a face.")

    img = _engine.decode_image(image_bytes)
    faces = _engine.extract_faces(img)
    if len(faces) == 0:
        raise ValueError("No face detected. Ensure good lighting and face the camera clearly.")
    if len(faces) > 1:
        raise ValueError("Multiple faces detected. Only the consenting person should be in frame during enrollment.")

    embedding, score, _ = faces[0]
    emb_id = f"emb_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc).isoformat()
    conn.execute(
        """
        INSERT INTO face_embeddings (id, person_id, embedding_blob, embedding_dim, source_label, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (emb_id, person_id, embedding.tobytes(), int(embedding.shape[0]), source_label, now),
    )

    emb_count = conn.execute(
        "SELECT COUNT(*) FROM face_embeddings WHERE person_id = ?", (person_id,)
    ).fetchone()[0]

    return FaceEnrollResponse(
        person_id=person_id,
        embedding_id=emb_id,
        embedding_count=emb_count,
        detection_score=round(score, 4),
        message=f"Enrolled face sample #{emb_count} for {person.full_name}.",
    )


def recognize_face(
    conn: sqlite3.Connection,
    image_bytes: bytes,
    account_id: str = DEFAULT_OWNER_ACCOUNT_ID,
) -> IdentityRecognizeResponse:
    img = _engine.decode_image(image_bytes)
    faces = _engine.extract_faces(img)
    if len(faces) == 0:
        return IdentityRecognizeResponse(
            status="no_face",
            matched=False,
            reason="No face detected in frame.",
        )

    # Use the highest-confidence detected face
    faces.sort(key=lambda item: item[1], reverse=True)
    query_emb, _, bbox = faces[0]

    rows = conn.execute(
        """
        SELECT fe.person_id, fe.embedding_blob, fe.embedding_dim
        FROM face_embeddings fe
        JOIN persons p ON p.id = fe.person_id
        WHERE p.consent_given = 1 AND p.owner_account_id = ?
        """,
        (account_id,),
    ).fetchall()

    if not rows:
        return IdentityRecognizeResponse(
            status="no_enrolled_faces",
            matched=False,
            reason="No consenting enrolled faces found in the database.",
            bbox=bbox,
        )

    # Aggregate best similarity per person_id
    best_per_person: dict[str, float] = {}
    for row in rows:
        emb = np.frombuffer(row["embedding_blob"], dtype=np.float32)
        if emb.shape[0] != query_emb.shape[0]:
            continue
        sim = float(np.dot(query_emb, emb))
        pid = row["person_id"]
        if pid not in best_per_person or sim > best_per_person[pid]:
            best_per_person[pid] = sim

    if not best_per_person:
        return IdentityRecognizeResponse(
            status="no_enrolled_faces",
            matched=False,
            reason="No compatible face embeddings available.",
            bbox=bbox,
        )

    ranked = sorted(best_per_person.items(), key=lambda x: x[1], reverse=True)
    top_pid, top_sim = ranked[0]
    second_sim = ranked[1][1] if len(ranked) > 1 else -1.0
    margin = top_sim - second_sim if len(ranked) > 1 else 1.0

    if top_sim < settings.face_match_threshold:
        return IdentityRecognizeResponse(
            status="unknown",
            matched=False,
            similarity=round(top_sim, 4),
            reason=(
                f"Identity not verified (similarity {top_sim:.2f} below threshold "
                f"{settings.face_match_threshold:.2f}). Private context withheld."
            ),
            bbox=bbox,
        )

    if len(ranked) > 1 and margin < settings.face_ambiguity_margin:
        return IdentityRecognizeResponse(
            status="ambiguous",
            matched=False,
            similarity=round(top_sim, 4),
            margin=round(margin, 4),
            reason=(
                f"Ambiguous identity match (margin {margin:.2f} below {settings.face_ambiguity_margin:.2f}). "
                "Private context withheld."
            ),
            bbox=bbox,
        )

    person = get_person(conn, top_pid, account_id)
    if not person or not person.consent_given:
        return IdentityRecognizeResponse(
            status="unknown",
            matched=False,
            reason="Matched profile is unavailable or lacks consent.",
            bbox=bbox,
        )

    return IdentityRecognizeResponse(
        status="matched",
        matched=True,
        person=person,
        similarity=round(top_sim, 4),
        margin=round(margin, 4) if len(ranked) > 1 else None,
        reason=f"Verified identity: {person.full_name} (similarity {top_sim:.2f}).",
        bbox=bbox,
    )
