import os
from typing import Any, Optional
import requests
import streamlit as st


class RemoraAPIError(Exception):
    def __init__(self, message: str, status_code: Optional[int] = None) -> None:
        super().__init__(message)
        self.status_code = status_code

    @property
    def is_unauthorized(self) -> bool:
        return self.status_code == 401


def get_backend_url() -> str:
    try:
        if "BACKEND_URL" in st.secrets:
            return str(st.secrets["BACKEND_URL"]).strip().rstrip("/")
    except Exception:
        pass
    return os.environ.get("REMORA_BACKEND_URL", "http://127.0.0.1:8000").strip().rstrip("/")


def get_http_session() -> requests.Session:
    if "http_session" not in st.session_state:
        st.session_state["http_session"] = requests.Session()
    return st.session_state["http_session"]


def clear_auth_session() -> None:
    st.session_state["authenticated"] = False
    st.session_state["account"] = None
    if "http_session" in st.session_state:
        st.session_state["http_session"] = requests.Session()


def _request(method: str, path: str, timeout: int = 25, **kwargs: Any) -> Any:
    url = f"{get_backend_url()}{path}"
    session = get_http_session()
    try:
        resp = session.request(method, url, timeout=timeout, **kwargs)
    except requests.Timeout as exc:
        raise RemoraAPIError(
            "Request timed out. If the Render free backend was sleeping, wait 15–30 seconds and retry."
        ) from exc
    except requests.ConnectionError as exc:
        raise RemoraAPIError(
            "Unable to connect to the Remora backend. Verify BACKEND_URL or wait for cold start."
        ) from exc
    except requests.RequestException as exc:
        raise RemoraAPIError(f"Network error: {exc}") from exc

    if resp.status_code == 401:
        if not path.startswith("/api/auth/"):
            clear_auth_session()
        detail = "Authentication required or session expired."
        try:
            detail = resp.json().get("detail", detail)
        except Exception:
            pass
        raise RemoraAPIError(detail, status_code=401)

    if not resp.ok:
        detail = f"Backend error ({resp.status_code})"
        try:
            data = resp.json()
            if isinstance(data, dict) and data.get("detail"):
                detail = str(data["detail"])
        except Exception:
            pass
        raise RemoraAPIError(detail, status_code=resp.status_code)

    if resp.status_code == 204 or not resp.content:
        return None
    try:
        return resp.json()
    except ValueError as exc:
        raise RemoraAPIError("Backend returned an invalid JSON response.", status_code=resp.status_code) from exc


def health() -> dict[str, Any]:
    return _request("GET", "/api/health", timeout=20)


def auth_status() -> dict[str, Any]:
    return _request("GET", "/api/auth/status", timeout=15)


def login(email: str, security_code: str) -> dict[str, Any]:
    return _request(
        "POST",
        "/api/auth/login",
        json={"email": email.strip(), "security_code": security_code},
    )


def register(full_name: str, email: str, security_code: str, confirm_security_code: str) -> dict[str, Any]:
    return _request(
        "POST",
        "/api/auth/register",
        json={
            "full_name": full_name.strip(),
            "email": email.strip(),
            "security_code": security_code,
            "confirm_security_code": confirm_security_code,
        },
    )


def forgot_reset(
    email: str, recovery_code: str, new_security_code: str, confirm_security_code: str
) -> dict[str, Any]:
    return _request(
        "POST",
        "/api/auth/forgot-reset",
        json={
            "email": email.strip(),
            "recovery_code": recovery_code.strip(),
            "new_security_code": new_security_code,
            "confirm_security_code": confirm_security_code,
        },
    )


def logout() -> None:
    try:
        _request("POST", "/api/auth/logout", timeout=10)
    finally:
        clear_auth_session()


def list_persons() -> list[dict[str, Any]]:
    return _request("GET", "/api/persons")


def create_person(payload: dict[str, Any]) -> dict[str, Any]:
    return _request("POST", "/api/persons", json=payload)


def update_person(person_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    return _request("PATCH", f"/api/persons/{person_id}", json=payload)


def delete_person(person_id: str) -> None:
    _request("DELETE", f"/api/persons/{person_id}")


def enroll_face(person_id: str, image_bytes: bytes, filename: str = "snapshot.jpg") -> dict[str, Any]:
    return _request(
        "POST",
        f"/api/identity/enroll/{person_id}",
        files={"file": (filename, image_bytes, "image/jpeg")},
        data={"source_label": "streamlit_snapshot"},
        timeout=30,
    )


def recognize_face(image_bytes: bytes, filename: str = "snapshot.jpg") -> dict[str, Any]:
    return _request(
        "POST",
        "/api/identity/recognize",
        files={"file": (filename, image_bytes, "image/jpeg")},
        timeout=30,
    )


def retrieve_context(person_id: str, query: str = "") -> dict[str, Any]:
    params = {"query": query.strip()} if query.strip() else None
    return _request("GET", f"/api/context/{person_id}", params=params)


def list_memories(person_id: Optional[str] = None, status: Optional[str] = None) -> list[dict[str, Any]]:
    params: dict[str, str] = {}
    if person_id:
        params["person_id"] = person_id
    if status:
        params["status"] = status
    return _request("GET", "/api/memories", params=params or None)


def review_memory(memory_id: str, status: str) -> dict[str, Any]:
    return _request("PATCH", f"/api/memories/{memory_id}/review", json={"status": status})


def complete_memory(memory_id: str, completed: bool) -> dict[str, Any]:
    return _request("PATCH", f"/api/memories/{memory_id}/complete", json={"completed": completed})


def search_workspace(query: str, person_id: Optional[str] = None) -> dict[str, Any]:
    params: dict[str, str] = {"q": query.strip()}
    if person_id:
        params["person_id"] = person_id
    return _request("GET", "/api/search", params=params)


def list_sources(person_id: Optional[str] = None) -> list[dict[str, Any]]:
    params = {"person_id": person_id} if person_id else None
    return _request("GET", "/api/sources", params=params)


def ingest_source(payload: dict[str, Any]) -> dict[str, Any]:
    return _request("POST", "/api/sources", json=payload)


def upload_source_file(
    person_id: str,
    title: str,
    source_type: str,
    interaction_date: str,
    file_bytes: bytes,
    filename: str,
    mime_type: str,
) -> dict[str, Any]:
    return _request(
        "POST",
        "/api/sources/upload",
        data={
            "person_id": person_id,
            "title": title,
            "source_type": source_type,
            "interaction_date": interaction_date,
            "auto_extract": "true",
        },
        files={"file": (filename, file_bytes, mime_type or "application/octet-stream")},
        timeout=35,
    )


def list_sessions(person_id: Optional[str] = None) -> list[dict[str, Any]]:
    params = {"person_id": person_id} if person_id else None
    return _request("GET", "/api/sessions", params=params)


def get_session(session_id: str) -> dict[str, Any]:
    return _request("GET", f"/api/sessions/{session_id}")


def list_session_memories(session_id: str) -> list[dict[str, Any]]:
    return _request("GET", f"/api/sessions/{session_id}/memories")
