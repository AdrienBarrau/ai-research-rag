.PHONY: install test lint api api-hosted api-fake web ingest-daily bootstrap docker-build

install:
	pip install -e ".[dev]"
	cd web && npm install

test:
	pytest -q
	cd web && npm test

lint:
	ruff check src tests
	cd web && npm run lint

api:
	uvicorn ai_rag.api.main:app --reload --port 8000

# Comme en production : index téléchargé depuis HF_DATASET et servi par QDRANT_BIN.
api-hosted:
	PORT=8000 python -m ai_rag.api

api-fake:
	AI_RAG_FAKE=1 uvicorn ai_rag.api.main:app --reload --port 8000

web:
	cd web && npm run dev

ingest-daily:
	python -m ai_rag.ingest daily

# Remplissage initial de la base (à lancer une fois, de préférence avec un GPU).
bootstrap:
	python -m ai_rag.ingest foundations
	python -m ai_rag.ingest notion-papers
	python -m ai_rag.ingest backfill --days 90

docker-build:
	docker build -t ai-research-rag-api .
