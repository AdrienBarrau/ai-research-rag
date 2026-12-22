# Image Docker de l'API, pour un hébergeur Docker au choix (non utilisée par défaut : les Spaces Docker
# sont payants, le déploiement passe par un Space Gradio, voir `python -m ai_rag.deploy`).
# Port 7860, utilisateur non-root uid 1000, modèles pré-téléchargés dans l'image
# (aucun téléchargement au réveil du Space). L'index vectoriel est servi par un Qdrant local
# (binaire statique officiel), dont le stockage est récupéré au démarrage depuis le dataset
# Hugging Face HF_DATASET (voir docs/DEPLOY.md).
FROM python:3.11-slim

ARG QDRANT_VERSION=v1.21.0
ADD https://github.com/qdrant/qdrant/releases/download/${QDRANT_VERSION}/qdrant-x86_64-unknown-linux-musl.tar.gz /tmp/qdrant.tar.gz
RUN tar -xzf /tmp/qdrant.tar.gz -C /usr/local/bin qdrant \
    && rm /tmp/qdrant.tar.gz \
    && qdrant --version

RUN useradd -m -u 1000 user
USER user

ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    TOKENIZERS_PARALLELISM=false \
    HF_HUB_DISABLE_TELEMETRY=1 \
    HF_CACHE_DIR=/home/user/app/data/hf_cache \
    QDRANT_STORAGE=/home/user/app/data/qdrant-storage \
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
CMD ["python", "-m", "ai_rag.api"]
