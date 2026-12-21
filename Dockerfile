# API FastAPI pour Hugging Face Spaces (SDK Docker, CPU gratuit).
# Port 7860, utilisateur non-root uid 1000, modèles pré-téléchargés dans l'image
# (aucun téléchargement au réveil du Space).
FROM python:3.11-slim

RUN useradd -m -u 1000 user
USER user

ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    TOKENIZERS_PARALLELISM=false \
    HF_HUB_DISABLE_TELEMETRY=1 \
    HF_CACHE_DIR=/home/user/app/data/hf_cache \
    RERANK_CANDIDATES=24

WORKDIR /home/user/app

# Torch CPU d'abord (évite les ~2 Go de roues CUDA), puis le projet en mode éditable
# pour que content/ soit trouvé à côté de src/.
COPY --chown=user pyproject.toml ./
COPY --chown=user src ./src
RUN pip install --user torch --index-url https://download.pytorch.org/whl/cpu \
    && pip install --user -e .

# Modèles : bge-m3 (dense), BM25 (sparse), bge-reranker-v2-m3.
RUN python -c "from ai_rag.index.embedding import get_dense, get_sparse; from ai_rag.rag.reranker import get_reranker; get_dense(); get_sparse(); get_reranker()"

COPY --chown=user content ./content

EXPOSE 7860
CMD ["uvicorn", "ai_rag.api.main:app", "--host", "0.0.0.0", "--port", "7860"]
