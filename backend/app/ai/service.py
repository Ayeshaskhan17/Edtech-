from __future__ import annotations
import asyncio
import logging
import os
from typing import TypeVar
from pydantic import BaseModel, ValidationError
from fastapi import HTTPException

logger = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)

class GeminiService:
    def __init__(self, api_key: str | None = None, model: str | None = None, client=None):
        self.api_key = api_key if api_key is not None else os.getenv("GEMINI_API_KEY", "")
        self.model = model if model is not None else os.getenv("GEMINI_MODEL", "")
        if not self.api_key.strip() or not self.model.strip():
            raise RuntimeError("GEMINI_API_KEY and GEMINI_MODEL must be configured for AI features.")
        self._client = client

    def _get_client(self):
        if self._client is None:
            from google import genai
            self._client = genai.Client(api_key=self.api_key)
        return self._client

    async def generate(self, prompt: str, data: dict, response_type: type[T]) -> T:
        client = self._get_client()
        try:
            response = await asyncio.wait_for(client.aio.models.generate_content(
                model=self.model, contents=f"{prompt}\n\nDATA:\n{data}",
                config={
                    "system_instruction": "You are EduLink's careful education assistant. " + prompt,
                    "response_mime_type": "application/json",
                    "response_schema": response_type.model_json_schema(),
                    "temperature": 0.2,
                },
            ), timeout=35)
            parsed = getattr(response, "parsed", None)
            if isinstance(parsed, response_type):
                return parsed
            if isinstance(parsed, dict):
                return response_type.model_validate(parsed)
            text = getattr(response, "text", None)
            if not text:
                raise ValueError("empty response")
            return response_type.model_validate_json(text)
        except asyncio.TimeoutError as exc:
            raise HTTPException(504, "AI request timed out. Please try again.") from exc
        except HTTPException:
            raise
        except ValidationError as exc:
            logger.warning("Gemini returned an invalid structured result")
            raise HTTPException(502, "AI returned an invalid response. Please retry.") from exc
        except Exception as exc:
            status = getattr(exc, "status_code", None) or getattr(exc, "code", None)
            logger.warning("Gemini request failed (%s)", type(exc).__name__)
            if status == 429:
                raise HTTPException(429, "AI is busy. Please wait and try again.") from exc
            raise HTTPException(502, "AI service is temporarily unavailable.") from exc
