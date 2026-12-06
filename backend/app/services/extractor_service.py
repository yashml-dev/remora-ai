from dataclasses import dataclass
import json
import re
from typing import Protocol

import httpx

from app.core.config import settings
from app.models.schemas import MemoryCategory


@dataclass
class ExtractedItem:
    category: MemoryCategory
    content: str
    confidence: float
    owner_actor: str = ""
    target_person: str = ""
    due_date: str = ""


class MemoryExtractor(Protocol):
    provider_name: str

    def extract(self, text: str, person_name: str) -> list[ExtractedItem]:
        ...


class LocalRuleExtractor:
    """Deterministic, zero-hallucination atomic memory extractor for notes, resumes & transcripts."""

    provider_name = "local-deterministic"

    _HEADING_ONLY = {
        "summary",
        "professional summary",
        "profile",
        "about",
        "about me",
        "experience",
        "work experience",
        "education",
        "skills",
        "technical skills",
        "core competencies",
        "projects",
        "key projects",
        "certifications",
        "achievements",
        "awards",
        "contact",
        "contact information",
        "interests",
        "languages",
        "references",
        "objective",
        "overview",
        "agenda",
        "notes",
        "transcript",
    }

    _COMMITMENT_PATTERNS = (
        r"\b(i will|i'll|we will|we'll|will send|will share|will deliver|will prepare|will build|will ship|will provide)\b",
        r"\b(commit|committed|promise|promised)\b",
    )
    _FOLLOWUP_PATTERNS = (
        r"\b(follow-up|follow up|action item|next step|todo|to-do|need to|should schedule|will schedule|will check in|revisit)\b",
    )
    _DECISION_PATTERNS = (
        r"\b(decided|agreed|approved|finalized|confirmed|settled on|chose|chosen|going with|locked in)\b",
    )
    _PREFERENCE_PATTERNS = (
        r"\b(prefer|prefers|preferred|likes|dislikes|favorite|favourite|interested in|enjoys)\b",
    )
    _SKILL_PATTERNS = (
        r"\b(skills?|proficient in|expertise in|experienced in|technologies|tech stack|frameworks?|languages?:|tools?:)\b",
        r"\b(python|javascript|typescript|react|fastapi|sqlite|opencv|docker|sql|node\.js|tailwind|pytorch|tensorflow)\b",
    )
    _PROFESSIONAL_PATTERNS = (
        r"\b(founder|co-founder|ceo|cto|engineer|developer|designer|manager|advisor|intern|analyst|architect)\b",
        r"\b(works at|working at|worked at|employed at|b\.tech|bachelor|master|m\.tech|b\.sc|m\.sc|university|college|institute|degree|graduated)\b",
    )
    _PERSONAL_PATTERNS = (
        r"\b(my name is|born in|lives in|based in|located in|from [A-Z][a-z]+|phone|mobile|email|linkedin|github)\b",
        r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}",
        r"\+?\d[\d\s\-()]{7,}\d",
    )
    _DUE_DATE_PATTERN = re.compile(
        r"\b(by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|next week|end of week|eod|eow)|\d{4}-\d{2}-\d{2})\b",
        re.IGNORECASE,
    )

    @classmethod
    def _is_heading(cls, line: str) -> bool:
        stripped = re.sub(r"[:\-–—•*#]+$", "", line).strip().lower()
        if stripped in cls._HEADING_ONLY:
            return True
        words = stripped.split()
        # Short all-caps lines without punctuation are usually section headers
        if len(words) <= 3 and line.isupper() and "@" not in line and not any(c.isdigit() for c in line):
            return True
        return False

    @staticmethod
    def _split_atomic_chunks(text: str) -> list[str]:
        chunks: list[str] = []
        # First split by newlines, then by pipe/bullet separators, then sentence boundaries
        for line in re.split(r"[\r\n]+", text.strip()):
            line = line.strip().lstrip("-*•# ").strip()
            if not line:
                continue
            # Split pipe-delimited contact/header rows into atomic parts
            if "|" in line:
                parts = [p.strip() for p in line.split("|") if p.strip()]
                chunks.extend(parts)
                continue
            # Split sentence boundaries
            for sent in re.split(r"(?<=[.!?])\s+", line):
                s = sent.strip()
                if s:
                    chunks.append(s)
        return chunks

    def extract(self, text: str, person_name: str) -> list[ExtractedItem]:
        chunks = self._split_atomic_chunks(text)
        items: list[ExtractedItem] = []
        seen: set[str] = set()

        for chunk in chunks:
            cleaned = chunk.strip().lstrip("-*• ").strip()
            if len(cleaned) < 6 or self._is_heading(cleaned):
                continue

            lower = cleaned.lower()
            if lower in {"hi", "hello", "hey", "thanks", "thank you", "bye", "goodbye"}:
                continue

            # Expand explicit "Skills: Python, React, FastAPI" into clean skill record
            norm_key = re.sub(r"\s+", " ", lower)
            if norm_key in seen:
                continue
            seen.add(norm_key)

            category: MemoryCategory = "discussion"
            confidence = 0.76
            owner_actor = ""
            due_date = ""

            if any(re.search(pat, lower) for pat in self._COMMITMENT_PATTERNS):
                category = "commitment"
                confidence = 0.89
                owner_actor = person_name
                m_due = self._DUE_DATE_PATTERN.search(cleaned)
                if m_due:
                    due_date = m_due.group(1)
            elif any(re.search(pat, lower) for pat in self._FOLLOWUP_PATTERNS):
                category = "followup"
                confidence = 0.87
                owner_actor = person_name
                m_due = self._DUE_DATE_PATTERN.search(cleaned)
                if m_due:
                    due_date = m_due.group(1)
            elif any(re.search(pat, lower) for pat in self._DECISION_PATTERNS):
                category = "decision"
                confidence = 0.86
            elif any(re.search(pat, lower) for pat in self._PREFERENCE_PATTERNS):
                category = "preference"
                confidence = 0.84
            elif any(re.search(pat, lower) for pat in self._PERSONAL_PATTERNS):
                category = "personal_fact"
                confidence = 0.85
            elif any(re.search(pat, lower) for pat in self._SKILL_PATTERNS):
                category = "skill"
                confidence = 0.83
            elif any(re.search(pat, lower) for pat in self._PROFESSIONAL_PATTERNS):
                category = "professional_info"
                confidence = 0.84
            elif len(cleaned.split()) < 4:
                # Skip stray 2-3 word fragments that are not facts/skills/contacts
                continue

            items.append(
                ExtractedItem(
                    category=category,
                    content=cleaned,
                    confidence=confidence,
                    owner_actor=owner_actor,
                    target_person=person_name if category in ("commitment", "followup") else "",
                    due_date=due_date,
                )
            )

        return items[:35]


def _parse_llm_json(raw_text: str) -> list[ExtractedItem]:
    match = re.search(r"\[.*\]", raw_text, re.DOTALL)
    if not match:
        return []
    data = json.loads(match.group(0))
    valid_categories = {
        "personal_fact",
        "professional_info",
        "skill",
        "preference",
        "discussion",
        "decision",
        "commitment",
        "followup",
    }
    results: list[ExtractedItem] = []
    for entry in data:
        if not isinstance(entry, dict):
            continue
        cat = str(entry.get("category", "discussion")).lower().strip()
        content = str(entry.get("content", "")).strip()
        if cat not in valid_categories or len(content) < 6:
            continue
        conf = max(0.0, min(1.0, float(entry.get("confidence", 0.85))))
        results.append(
            ExtractedItem(
                category=cat,  # type: ignore[arg-type]
                content=content,
                confidence=conf,
                owner_actor=str(entry.get("owner_actor", "") or ""),
                target_person=str(entry.get("target_person", "") or ""),
                due_date=str(entry.get("due_date", "") or ""),
            )
        )
    return results


def _build_prompt(text: str, person_name: str) -> str:
    return (
        f"You are extracting atomic, structured memories about {person_name} from the following text.\n"
        "Rules:\n"
        "1. ONLY extract facts, skills, preferences, discussions, decisions, commitments, and follow-ups explicitly stated in the text.\n"
        "2. Split dense lines (e.g. name, location, email, phone) into separate atomic items.\n"
        "3. Skip meaningless section headings.\n"
        "4. NEVER invent missing facts, commitments, or deadlines.\n"
        "5. Return ONLY a JSON array of objects with keys: "
        '"category" (one of: "personal_fact", "professional_info", "skill", "preference", "discussion", "decision", "commitment", "followup"), '
        '"content" (concise atomic statement), "confidence" (0.0 to 1.0), "due_date" (optional explicit deadline or "").\n\n'
        f"Text:\n{text}"
    )


class GeminiExtractor:
    provider_name = "gemini"

    def extract(self, text: str, person_name: str) -> list[ExtractedItem]:
        if not settings.gemini_api_key:
            raise RuntimeError("GEMINI_API_KEY is not configured.")
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.gemini_model}:generateContent?key={settings.gemini_api_key}"
        )
        payload = {
            "contents": [{"parts": [{"text": _build_prompt(text, person_name)}]}],
            "generationConfig": {"temperature": 0.1},
        }
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
        return _parse_llm_json(raw_text)


class OpenAICompatibleExtractor:
    provider_name = "openai_compatible"

    def extract(self, text: str, person_name: str) -> list[ExtractedItem]:
        url = f"{settings.llm_base_url.rstrip('/')}/chat/completions"
        headers = {"Content-Type": "application/json"}
        if settings.llm_api_key:
            headers["Authorization"] = f"Bearer {settings.llm_api_key}"
        payload = {
            "model": settings.llm_model,
            "temperature": 0.1,
            "messages": [{"role": "user", "content": _build_prompt(text, person_name)}],
        }
        with httpx.Client(timeout=25.0) as client:
            resp = client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
        raw_text = data["choices"][0]["message"]["content"]
        return _parse_llm_json(raw_text)


def extract_memories_from_text(text: str, person_name: str) -> tuple[list[ExtractedItem], str]:
    provider = settings.ai_provider.lower().strip()
    local = LocalRuleExtractor()

    if provider == "gemini" and settings.gemini_api_key:
        try:
            items = GeminiExtractor().extract(text, person_name)
            if items:
                return items, GeminiExtractor.provider_name
        except Exception:
            pass
    elif provider == "openai_compatible":
        try:
            items = OpenAICompatibleExtractor().extract(text, person_name)
            if items:
                return items, OpenAICompatibleExtractor.provider_name
        except Exception:
            pass

    return local.extract(text, person_name), local.provider_name
