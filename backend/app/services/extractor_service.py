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


class MemoryExtractor(Protocol):
    provider_name: str

    def extract(self, text: str, person_name: str) -> list[ExtractedItem]:
        ...


class LocalRuleExtractor:
    """Deterministic, zero-hallucination sentence classifier for notes & transcripts."""

    provider_name = "local-deterministic"

    _COMMITMENT_PATTERNS = (
        r"\b(i will|i'll|we will|we'll|will send|will share|will follow up|will deliver|will prepare|will build|will schedule)\b",
        r"\b(commit|committed|promise|promised|action item|follow-up|follow up|by tomorrow|by next week|by friday|by monday)\b",
    )
    _DECISION_PATTERNS = (
        r"\b(decided|agreed|approved|finalized|confirmed|settled on|chose|chosen|going with|locked in)\b",
    )
    _FACT_PATTERNS = (
        r"\b(founder|co-founder|ceo|cto|engineer|designer|works at|working on|based in|from |graduated|specializes|focuses on|prefers|built|created|leads)\b",
        r"\b(my name is|i am |i'm |role is)\b",
    )

    def extract(self, text: str, person_name: str) -> list[ExtractedItem]:
        # Split by newlines or sentence boundaries while preserving meaningful clauses
        raw_chunks = re.split(r"[\r\n]+|(?<=[.!?])\s+", text.strip())
        items: list[ExtractedItem] = []
        seen: set[str] = set()

        for chunk in raw_chunks:
            cleaned = chunk.strip().lstrip("-*• ").strip()
            if len(cleaned) < 12:
                continue
            # Skip pure greetings or filler
            lower = cleaned.lower()
            if lower in {"hi", "hello", "hey", "thanks", "thank you", "bye", "goodbye"}:
                continue

            norm_key = re.sub(r"\s+", " ", lower)
            if norm_key in seen:
                continue
            seen.add(norm_key)

            category: MemoryCategory = "discussion"
            confidence = 0.78

            if any(re.search(pat, lower) for pat in self._COMMITMENT_PATTERNS):
                category = "commitment"
                confidence = 0.88
            elif any(re.search(pat, lower) for pat in self._DECISION_PATTERNS):
                category = "decision"
                confidence = 0.86
            elif any(re.search(pat, lower) for pat in self._FACT_PATTERNS):
                category = "fact"
                confidence = 0.84

            items.append(ExtractedItem(category=category, content=cleaned, confidence=confidence))

        return items[:25]


def _parse_llm_json(raw_text: str) -> list[ExtractedItem]:
    match = re.search(r"\[.*\]", raw_text, re.DOTALL)
    if not match:
        return []
    data = json.loads(match.group(0))
    valid_categories = {"fact", "discussion", "decision", "commitment"}
    results: list[ExtractedItem] = []
    for entry in data:
        if not isinstance(entry, dict):
            continue
        cat = str(entry.get("category", "discussion")).lower().strip()
        content = str(entry.get("content", "")).strip()
        if cat not in valid_categories or len(content) < 6:
            continue
        conf = float(entry.get("confidence", 0.85))
        conf = max(0.0, min(1.0, conf))
        results.append(ExtractedItem(category=cat, content=content, confidence=conf))  # type: ignore[arg-type]
    return results


def _build_prompt(text: str, person_name: str) -> str:
    return (
        f"You are extracting structured memories about {person_name} from the following text.\n"
        "Rules:\n"
        "1. ONLY extract facts, discussions, decisions, and commitments explicitly stated in the text.\n"
        "2. NEVER invent, infer, or fabricate missing details.\n"
        "3. Return ONLY a JSON array of objects with keys: "
        '"category" (one of: "fact", "discussion", "decision", "commitment"), '
        '"content" (concise statement), "confidence" (0.0 to 1.0).\n\n'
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
