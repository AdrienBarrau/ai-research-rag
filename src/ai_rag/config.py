"""Configuration centralisée (variables d'environnement / .env)."""

from __future__ import annotations

from pathlib import Path
from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=PROJECT_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # LLM (Groq)
    groq_api_key: str = ""
    llm_model: str = "qwen/qwen3.8-27b"
    llm_fast_model: str = "llama-3.1-8b-instant"
    # Une notion complète (fiche + cartes + QCM + questions) dépasse 4 000 tokens de JSON.
    generate_max_tokens: int = 8000

    # Qdrant : serveur si qdrant_url, sinon dossier local (qdrant_path) ou mémoire
    qdrant_url: str = ""
    qdrant_api_key: str = ""
    qdrant_path: str = ""

    # Index hébergé gratuitement : un serveur Qdrant lancé par l'application, dont le dossier de
    # stockage est archivé dans un dataset Hugging Face (hf_dataset = "pseudo/nom").
    hf_dataset: str = ""
    hf_token: str = ""
    hf_space: str = ""  # Space à redémarrer après chaque ingestion (recharge l'index)
    qdrant_bin: str = "qdrant"
    qdrant_storage: str = "data/qdrant-storage"

    # Modèles locaux ; "auto" = GPU si disponible. Le Space ZeroGPU force "cpu" (le GPU n'y est
    # réel que dans les fonctions @spaces.GPU appelées par Gradio).
    torch_device: str = "auto"
    # Modèles locaux
    dense_model: str = "BAAI/bge-m3"
    sparse_model: str = "Qdrant/bm25"
    reranker_model: str = "BAAI/bge-reranker-v2-m3"

    # Chunking
    chunk_chars: int = 1400
    chunk_overlap: int = 210

    # Ingestion
    # Texte intégral pour tous les papiers du jour (un résumé seul nourrit mal le RAG).
    daily_fulltext_top: int = 100
    backfill_fulltext_top: int = 100
    foundations_per_domain: int = 200  # papiers les plus cités par domaine (OpenAlex)
    max_failure_rate: float = 0.2

    # Recherche
    live_threshold: float = 0.2
    rerank_candidates: int = 40  # à baisser sur CPU (HF Spaces) : coût du cross-encoder

    # Chemins / API
    content_dir: Path = PROJECT_ROOT / "content"
    hf_cache_dir: Path = PROJECT_ROOT / "data" / "hf_cache"
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:3000"]

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, v: object) -> object:
        if isinstance(v, str):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v


settings = Settings()
