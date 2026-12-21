.PHONY: install test lint api api-fake web ingest-daily

install:
	pip install -e ".[dev]"
	cd web && npm install

test:
	pytest -q
	cd web && npm test

lint:
	ruff check src tests

api:
	uvicorn ai_rag.api.main:app --reload --port 8000

api-fake:
	AI_RAG_FAKE=1 uvicorn ai_rag.api.main:app --reload --port 8000

web:
	cd web && npm run dev

ingest-daily:
	python -m ai_rag.ingest daily
