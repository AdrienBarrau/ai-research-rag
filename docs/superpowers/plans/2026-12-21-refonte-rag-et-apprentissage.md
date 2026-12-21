# Refonte RAG + mode Apprendre — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer le RAG Streamlit par un pipeline d'ingestion/recherche fiable (sources de qualité, HTML arXiv, hybride + rerank, streaming) et ajouter un mode « Apprendre & réviser », servis par un frontend Next.js.

**Architecture:** Backend Python `src/ai_rag` (FastAPI, Qdrant, sentence-transformers, Groq SDK) organisé par responsabilité : `sources/` → `extraction/` → `index/` → `ingest/` pour écrire, `rag/` et `learn/` pour lire, `api/` pour exposer. Contenu pédagogique versionné dans `content/` (YAML + JSON), lu à la fois par le backend et, statiquement, par le frontend `web/` (Next.js App Router).

**Tech Stack:** Python ≥ 3.11, FastAPI, qdrant-client[fastembed], sentence-transformers (bge-m3, bge-reranker-v2-m3), groq, httpx, beautifulsoup4+lxml, pymupdf, pydantic v2, pyyaml, pytest. Next.js + TypeScript, Tailwind CSS, react-markdown + remark-math + rehype-katex + remark-gfm, ts-fsrs, lucide-react, vitest.

**Spec:** `docs/superpowers/specs/2026-12-21-refonte-rag-et-apprentissage-design.md`

## Global Constraints

- 100 % gratuit en production : Qdrant Cloud free, Groq, HF Spaces, Vercel, GitHub Actions.
- Embeddings toujours locaux (sentence-transformers) ; une erreur d'embedding lève une exception, jamais de vecteur nul.
- Collections Qdrant : `papers`, `chunks`, `meta` ; `chunks` = dense `bge-m3` 1024 cosinus on_disk + quantization int8 always_ram, sparse `bm25` modificateur IDF.
- IDs déterministes `uuid5(NAMESPACE_URL, f"{arxiv_id}|{section_idx}|{chunk_idx}")` pour les chunks, `uuid5(NAMESPACE_URL, arxiv_id)` pour les papiers (arxiv_id sans suffixe de version).
- Chunk ≈ 1 400 caractères, chevauchement ≈ 15 %, jamais à cheval sur deux sections ; en-tête d'embedding `"{titre} — {section}"`.
- Job d'ingestion en échec si > 20 % des papiers échouent ; résumé dans `GITHUB_STEP_SUMMARY` si défini.
- arXiv : ≤ 1 requête / 3 s ; User-Agent générique `ai-research-rag/1.0` (aucune donnée personnelle).
- Actualité : backfill 90 jours (résumés pour tous, texte intégral top 5/jour par votes), puis 15/jour.
- Réponses et UI en français ; citations `[n]`.
- Modèles LLM configurables par env : `LLM_MODEL` (fort), `LLM_FAST_MODEL` (rapide).
- Notions : statut `reviewed` (rédigées par Claude : domaines `agents`, `self-supervised`) ou `draft` (générées, badge « généré automatiquement »).

## Review Focus

1. Papier sans version HTML arXiv (vieux papiers, HTML en échec de conversion) → fallback PDF, l'ingestion continue.
2. Question hors corpus ou base vide → la réponse dit clairement que les sources ne couvrent pas la question, sans citations inventées ; la recherche live est tentée.
3. Backend HF Space endormi / injoignable → le frontend affiche « le serveur se réveille », réessaie, et le mode Apprendre (statique) reste pleinement utilisable.
4. Groq en limite de débit (429) → erreur SSE lisible côté UI, pas de flux tronqué silencieux.
5. Progression localStorage corrompue ou d'une ancienne version → réinitialisation propre plutôt qu'un écran blanc.

---

## File Structure

```
pyproject.toml                    deps unifiées (suppression langchain/chroma/streamlit)
src/ai_rag/
  config.py                       Settings (pydantic-settings)
  models.py                       PaperMeta, Section, Chunk, ScoredChunk
  curriculum.py                   chargement content/curriculum.yaml
  llm.py                          wrapper Groq : complete / complete_json / stream
  sources/arxiv_api.py            métadonnées arXiv par IDs + recherche
  sources/hf_daily.py             HF Daily Papers par date + recherche
  sources/openalex.py             top papiers arXiv les plus cités
  extraction/arxiv_html.py        HTML arXiv → sections
  extraction/pdf.py               PDF → sections (fallback)
  extraction/chunker.py           sections → chunks
  index/embedding.py              DenseEmbedder, SparseEmbedder
  index/store.py                  Store (Qdrant)
  ingest/pipeline.py              ingest_papers + IngestReport
  ingest/jobs.py                  foundations / daily / backfill / notion_papers / digest / prune
  ingest/__main__.py              CLI `python -m ai_rag.ingest <job>`
  rag/planner.py                  QueryPlan
  rag/reranker.py                 Reranker
  rag/live.py                     recherche live (résumés)
  rag/answer.py                   prompt + citations
  rag/pipeline.py                 ResearchPipeline (retrieve + stream)
  learn/schema.py                 NotionContent (pydantic)
  learn/content.py                chargement des notions
  learn/grade.py                  correction des questions ouvertes
  learn/tutor.py                  tuteur (stream)
  learn/generate.py               générateur de notions (CLI)
  api/main.py, api/sse.py         FastAPI
tests/                            pytest (fixtures dans tests/fixtures/)
content/curriculum.yaml, content/notions/*.json
web/                              Next.js
Dockerfile, .github/workflows/daily-ingest.yml, docs/DEPLOY.md, README.md
```

Supprimés : `src/ai_rag/{ui,ingestion,embeddings,vectorstore}`, `src/ai_rag/rag/{generator,hybrid_retriever,live_arxiv,presets,retriever}.py`, `src/scripts/`, `src/tests/`, `scripts/`, `requirements.txt` (remplacé par un `requirements.txt` d'une ligne `-e .` pour HF/Actions), `docker-compose.yml`, `.github/workflows/monthly-ingest.yml`.

---

### Task 1: Socle — dépendances, config, modèles, nettoyage

**Files:** Modify `pyproject.toml`, `src/ai_rag/config.py`, `Makefile`, `.gitignore` · Create `src/ai_rag/models.py`, `tests/conftest.py`, `tests/test_models.py` · Delete la liste « Supprimés » ci-dessus.

**Interfaces — Produces:**
- `settings: Settings` avec : `groq_api_key`, `llm_model="qwen/qwen3.8-27b"`, `llm_fast_model="llama-3.1-8b-instant"`, `qdrant_url=""`, `qdrant_api_key=""`, `qdrant_path=""` (mode local si url vide), `dense_model="BAAI/bge-m3"`, `sparse_model="Qdrant/bm25"`, `reranker_model="BAAI/bge-reranker-v2-m3"`, `chunk_chars=1400`, `chunk_overlap=210`, `daily_fulltext_top=15`, `backfill_fulltext_top=5`, `live_threshold=0.2`, `content_dir=PROJECT_ROOT/"content"`, `cors_origins: list[str]=["http://localhost:3000"]`, `hf_cache_dir`.
- `models.py` (pydantic) : `PaperMeta(arxiv_id, title, authors: list[str], abstract, published: date, categories: list[str], citations: int|None, upvotes: int|None, domains: list[str], pdf_url, source: Literal["foundation","daily","notion","live"])` avec `canonical_id(raw: str) -> str` (retire `vN` et préfixe d'URL) ; `Section(title: str, text: str)` ; `Chunk(id, arxiv_id, section_idx, chunk_idx, section, text, embed_text)` ; `ScoredChunk(chunk: Chunk, paper: PaperMeta, score: float, live: bool=False)`.

- [ ] Step 1 : tests `test_canonical_id` (`"2312.00752v2"`→`"2312.00752"`, `"http://arxiv.org/abs/1810.04805v1"`→`"1810.04805"`, `"hep-th/9901001v1"`→`"hep-th/9901001"`) et `test_settings_local_mode` (url vide → `settings.qdrant_url == ""`).
- [ ] Step 2 : `pytest tests/test_models.py -v` → FAIL (import).
- [ ] Step 3 : écrire pyproject (deps de la Tech Stack, `[dev]`: pytest, respx, ruff), config, models ; supprimer l'ancien code ; `pip install -e ".[dev]"`.
- [ ] Step 4 : `pytest -v` → PASS.
- [ ] Step 5 : commit `refactor: socle (deps, config, modèles) et retrait de l'ancien pipeline`.

### Task 2: Taxonomie partagée

**Files:** Create `content/curriculum.yaml`, `src/ai_rag/curriculum.py`, `tests/test_curriculum.py`.

**Interfaces — Produces:** `Domain(id, title, tagline, icon, openalex_query, notions: list[NotionRef])`, `NotionRef(id, title, summary, prerequisites: list[str], key_papers: list[str])`, `load_curriculum(path: Path|None=None) -> list[Domain]`, `all_key_papers() -> dict[str, list[str]]` (arxiv_id → domain ids).

Format YAML : liste `domains`, chaque notion avec `id` global unique (kebab-case), `prerequisites` = ids de notions. 15 domaines du spec §5.3, 5–10 notions chacun, ids de domaines `agents` et `self-supervised` obligatoires.

- [ ] Step 1 : tests — ids de notions uniques ; chaque prérequis existe ; pas de cycle (tri topologique) ; 15 domaines ; chaque `key_papers` match `^\d{4}\.\d{4,5}$` ; `agents` et `self-supervised` présents.
- [ ] Step 2 : FAIL. Step 3 : rédiger YAML + loader (cache `functools.lru_cache`). Step 4 : PASS. Step 5 : commit `feat: taxonomie des notions IA`.

### Task 3: Sources (arXiv, HF Daily Papers, OpenAlex)

**Files:** Create `src/ai_rag/sources/{__init__,arxiv_api,hf_daily,openalex,http}.py`, `tests/test_sources.py`, `tests/fixtures/{hf_daily.json,openalex.json,arxiv_atom.xml}` (réponses réelles enregistrées une fois).

**Interfaces — Produces:**
- `http.client() -> httpx.Client` (User-Agent global, timeout 30 s, retries 3 sur 429/5xx avec backoff).
- `arxiv_api.fetch_by_ids(ids: list[str]) -> list[PaperMeta]` (API Atom, lots de 100, pause 3 s) ; `arxiv_api.search(query: str, max_results: int) -> list[PaperMeta]`.
- `hf_daily.fetch_day(day: date) -> list[PaperMeta]` (upvotes rempli, trié décroissant) ; `hf_daily.search(query: str, limit: int=5) -> list[PaperMeta]`.
- `openalex.top_cited(query: str, n: int, since_year: int=2012) -> list[tuple[str, int]]` (arxiv_id, citations) — filtre `indexed_in:arxiv`, `sort=cited_by_count:desc`, `title_and_abstract.search`, id extrait des `locations[].landing_page_url` arxiv.

- [ ] Step 1 : tests avec `respx` sur les fixtures : `fetch_day` renvoie des PaperMeta avec `upvotes` trié décroissant et `source="daily"` ; `top_cited` renvoie des ids canoniques sans doublon et ignore les works sans lien arXiv ; `fetch_by_ids` parse titre/auteurs/date/catégories ; retry : un 429 puis 200 → succès.
- [ ] Step 2 : FAIL. Step 3 : implémenter. Step 4 : PASS. Step 5 : commit `feat: sources arXiv, HF Daily Papers, OpenAlex`.

### Task 4: Extraction et chunking

**Files:** Create `src/ai_rag/extraction/{__init__,arxiv_html,pdf,chunker}.py`, `tests/test_extraction.py`, `tests/fixtures/arxiv_mamba.html` (page réelle 2312.00752, tronquée à ~3 sections + biblio).

**Interfaces — Produces:**
- `arxiv_html.fetch_html(arxiv_id: str) -> str|None` (None si 404 ou page sans `ltx_document`).
- `arxiv_html.parse_sections(html: str) -> list[Section]` : section 0 = « Abstract » ; titres `h2/h3/h4.ltx_title` (numérotation `ltx_tag` retirée) ; `<math alttext>` → `$alttext$` ; `ltx_equation` → `$$alttext$$` ; figures/tables → leur caption seule ; exclut `ltx_bibliography`, acknowledgements, `nav`, footnotes de page.
- `pdf.extract_sections(pdf_bytes: bytes) -> list[Section]` : texte PyMuPDF concaténé, en-têtes répétés supprimés, coupé avant « References », découpe par titres numérotés détectés (`^\d+(\.\d+)*\s+[A-Z]`) sinon une seule section « Body ».
- `chunker.chunk_paper(meta: PaperMeta, sections: list[Section]) -> list[Chunk]` : découpe sur paragraphes puis phrases, ~`chunk_chars`, chevauchement `chunk_overlap`, IDs déterministes (Global Constraints).
- `extract(meta: PaperMeta) -> list[Section]` dans `extraction/__init__.py` : HTML puis PDF ; lève `ExtractionError` si les deux échouent.

- [ ] Step 1 : tests — sur la fixture : premières sections `["Abstract", "Introduction", ...]`, aucun texte de bibliographie, `$` présent pour les maths ; chunker : aucun chunk > 1,3 × chunk_chars, aucun chunk ne mélange deux sections, mêmes IDs sur deux appels, `embed_text` commence par `"{title} — {section}"` ; `extract` tombe sur le PDF quand `fetch_html` renvoie None (mock) ; Review Focus 1 : PDF minimal généré avec PyMuPDF → au moins une section non vide.
- [ ] Step 2 : FAIL. Step 3 : implémenter (bs4 + lxml). Step 4 : PASS. Step 5 : commit `feat: extraction HTML arXiv, fallback PDF, chunking par section`.

### Task 5: Embeddings et store Qdrant

**Files:** Create `src/ai_rag/index/{__init__,embedding,store}.py`, `tests/test_store.py`.

**Interfaces — Produces:**
- `DenseEmbedder(model_name)` : `.embed(texts: list[str]) -> list[list[float]]` (batch, normalisé, GPU si dispo), `.embed_query(text) -> list[float]` ; singleton `get_dense()`.
- `SparseEmbedder` : `.embed(texts) -> list[SparseVector]`, `.embed_query(text) -> SparseVector` ; singleton `get_sparse()`.
- `Store(client: QdrantClient|None=None, dim=1024)` : `ensure_collections()`, `has_paper(arxiv_id) -> bool`, `upsert_paper(meta, vector, fulltext: bool)`, `upsert_chunks(chunks, meta, dense, sparse)`, `hybrid_search(dense_q: list[list[float]], sparse_q: list[SparseVector], limit=40, since: date|None=None, domains: list[str]|None=None) -> list[ScoredChunk]` (prefetch par requête × 2 vecteurs, fusion RRF), `recent_papers(days: int, limit: int) -> list[PaperMeta]` (trié upvotes), `get_meta(key) -> dict|None`, `set_meta(key, value: dict)`, `delete_old_news(before: date, keep: set[str]) -> int`. Payload chunk : champs Chunk + `published` (ISO, indexé datetime) + `domains` (keyword) + métadonnées papier minimales.
- `get_store() -> Store` : client cloud si `qdrant_url`, sinon local `qdrant_path` ou `:memory:`.

- [ ] Step 1 : tests avec `QdrantClient(":memory:")` et un faux embedder déterministe (dim 8) : upsert puis `has_paper` ; deux upserts des mêmes chunks → count inchangé ; `hybrid_search` remonte le chunk dont le texte contient le mot rare de la requête ; filtre `since` exclut les papiers plus anciens ; filtre `domains` ; `set_meta`/`get_meta` aller-retour ; `delete_old_news` garde les ids de `keep` ; un embedder qui lève → l'exception remonte (pas de vecteur nul).
- [ ] Step 2 : FAIL. Step 3 : implémenter. Step 4 : PASS. Step 5 : commit `feat: store Qdrant hybride (dense + BM25, RRF)`.

### Task 6: LLM, ingestion, jobs, CLI

**Files:** Create `src/ai_rag/llm.py`, `src/ai_rag/ingest/{__init__,pipeline,jobs,__main__}.py`, `tests/test_ingest.py`, `tests/fakes.py` (FakeLLM, FakeEmbedders partagés).

**Interfaces — Produces:**
- `llm.LLM` : `complete(messages, model=None, max_tokens=1200) -> str`, `complete_json(messages, model=None) -> dict` (mode JSON Groq + `json.loads`, 1 retry), `stream(messages, model=None) -> Iterator[str]` ; `LLMError` (message lisible, inclut le cas 429) ; `get_llm()`.
- `ingest.pipeline.ingest_papers(papers: list[PaperMeta], fulltext_ids: set[str], store: Store) -> IngestReport` : saute les papiers déjà en base (sauf si promu en texte intégral), indexe le résumé dans `papers` pour tous, extrait/chunke/embedde ceux de `fulltext_ids` ; `IngestReport(attempted, indexed, skipped, failed: list[tuple[str, str]])`, `.failure_rate`, `.to_markdown()`.
- `jobs` : `foundations(per_domain=80)`, `notion_papers()`, `daily(day: date)`, `backfill(days=90)`, `digest(week_end: date)` (TL;DR FR par papier au fil de `daily`, synthèse hebdo dans `meta["digest:latest"]` = `{week, summary_md, papers: [...]}`), `prune(months=12)`. Chaque job renvoie un IngestReport ; `daily` remplit `tldr_fr` via `LLM_FAST_MODEL`, en continuant sans TL;DR si le LLM échoue.
- CLI : `python -m ai_rag.ingest {foundations,notion-papers,daily,backfill,digest,prune} [--date YYYY-MM-DD] [--days N]` ; code de sortie 1 si `failure_rate > 0.2` ; écrit `to_markdown()` dans `$GITHUB_STEP_SUMMARY`.

- [ ] Step 1 : tests (fakes + store mémoire + extraction mockée) : 10 papiers dont 3 en texte intégral → 10 points `papers`, chunks seulement pour les 3 ; ré-exécution → `skipped == 10` ; extraction qui échoue pour 3/10 → `failure_rate 0.3`, CLI exit 1 ; `daily` met `fulltext` sur le top `daily_fulltext_top` par votes ; TL;DR absent si FakeLLM lève, papier quand même indexé.
- [ ] Step 2 : FAIL. Step 3 : implémenter. Step 4 : PASS. Step 5 : commit `feat: pipeline d'ingestion, jobs et CLI`.

### Task 7: Recherche (planner, hybride, rerank, live) et réponse

**Files:** Create `src/ai_rag/rag/{__init__,planner,reranker,live,answer,pipeline}.py`, `tests/test_rag.py`.

**Interfaces — Produces:**
- `planner.plan(question: str, llm) -> QueryPlan(queries: list[str], since: date|None, domains: list[str])` : 1–3 requêtes anglaises ; `since` converti depuis `"week"|"month"|"year"|"YYYY"` ; domaines restreints aux ids du curriculum ; repli `QueryPlan([question], None, [])` si JSON invalide.
- `reranker.Reranker.rerank(query: str, items: list[ScoredChunk], top_k: int) -> list[ScoredChunk]` (CrossEncoder, scores sigmoïde 0–1) ; `get_reranker()`.
- `live.live_search(query: str, k: int=4) -> list[ScoredChunk]` : `hf_daily.search` puis `arxiv_api.search`, chunks = résumés, `live=True`.
- `answer.build_messages(question: str, sources: list[ScoredChunk], history: list[dict]) -> list[dict]` : système FR (citer `[n]`, refuser si insuffisant, préciser date/métrique pour SOTA, signaler les sources « hors base ») ; `answer.NO_SOURCES_MESSAGE`.
- `pipeline.ResearchPipeline(store, llm, reranker|None)` : `retrieve(question, mode: Literal["fast","deep"]="deep", since=None, domains=None) -> list[ScoredChunk]` (fast : 1 requête, pas de rerank, top 6 ; deep : planner, 40 candidats, rerank top 8, ≤ 3 chunks/papier, live si meilleur score < `live_threshold` ou résultat vide) ; `stream(question, mode, history, since, domains) -> Iterator[dict]` émettant `{"type":"sources","items":[...]}`, `{"type":"token","text":...}`, `{"type":"done"}` ou `{"type":"error","message":...}`.

- [ ] Step 1 : tests (fakes) : planner avec JSON `{"queries":["a","b"],"since":"week"}` → `since == today-7j` ; JSON cassé → repli ; deep limite à 3 chunks par papier ; base vide + live mocké vide → `stream` émet `sources` vide puis texte `NO_SOURCES_MESSAGE` sans appel LLM (Review Focus 2) ; LLM levant `LLMError` 429 → événement `error` lisible (Review Focus 4) ; l'événement `sources` précède le premier `token`.
- [ ] Step 2 : FAIL. Step 3 : implémenter. Step 4 : PASS. Step 5 : commit `feat: recherche hybride, rerank, fallback live, réponse en streaming`.

### Task 8: Backend Apprendre (schéma, contenu, correction, tuteur, générateur)

**Files:** Create `src/ai_rag/learn/{__init__,schema,content,grade,tutor,generate}.py`, `tests/test_learn.py`.

**Interfaces — Produces:**
- `schema.NotionContent` : `id, domain, title, status: Literal["reviewed","draft"], level: Literal["intro","intermediaire","avance"], minutes: int, summary, sections: Sheet(intuition_md, formalism_md, example_md, pitfalls: list[str], connections: list[ConnectionRef(id, why)], papers: list[PaperRef(arxiv_id, title, year, why)])`, `flashcards: list[Flashcard(front_md, back_md)]` (8–12), `quiz: list[MCQ(question_md, choices: list[str] (4), answer: int, explanation_md)]` (5), `open_questions: list[OpenQuestion(question_md, rubric: list[str], model_answer_md)]` (2).
- `content.load_notion(id) -> NotionContent|None`, `content.list_notions() -> list[NotionContent]`.
- `grade.grade(notion_id, question_idx, answer: str, llm) -> Grade(score: int 0–4, verdict_md, missing: list[str])`.
- `tutor.stream(notion_id, messages: list[dict], socratic: bool, pipeline, llm) -> Iterator[dict]` (mêmes événements que Task 7 ; contexte = fiche + retrieve restreint aux `key_papers` via filtre arxiv_id).
- `generate` CLI : `python -m ai_rag.learn.generate <notion-id>|--domain <id>|--missing [--force]` ; prompt = fiche de référence (une notion `reviewed`) en few-shot + passages RAG des papiers clés ; validation `NotionContent`, statut forcé `draft`, n'écrase jamais un `reviewed`.
- `Store.hybrid_search` gagne `arxiv_ids: list[str]|None` (filtre).

- [ ] Step 1 : tests : JSON exemple valide ↔ `NotionContent` ; quiz avec 3 choix → ValidationError ; `grade` borne le score à 0–4 et renvoie la grille manquante (FakeLLM) ; générateur refuse d'écraser un `reviewed` ; générateur sortie invalide → 1 retry puis erreur, aucun fichier écrit.
- [ ] Step 2 : FAIL. Step 3 : implémenter. Step 4 : PASS. Step 5 : commit `feat: backend apprentissage (schéma, correction, tuteur, générateur)`.

### Task 9: API FastAPI

**Files:** Rewrite `src/ai_rag/api/main.py`, create `src/ai_rag/api/sse.py`, delete `src/ai_rag/api/schemas.py` (schémas dans main), `tests/test_api.py`.

**Interfaces — Produces (HTTP):** `GET /health` → `{status, papers, chunks}` ; `POST /search/stream {question, mode, history, since?, domains?}` → `text/event-stream` (`data: <json>\n\n`) ; `GET /papers/recent?days=7&limit=30` ; `GET /digest` (404 si absent) ; `POST /learn/grade {notion_id, question_idx, answer}` ; `POST /learn/tutor/stream {notion_id, messages, socratic}`. CORS depuis `settings.cors_origins`. Modèles chargés au démarrage (lifespan), dépendances injectables pour les tests.

- [ ] Step 1 : tests `TestClient` avec pipeline/LLM factices : SSE contient `sources` puis `token` puis `done` ; question de 2 caractères → 422 ; `/learn/grade` notion inconnue → 404 ; CORS header présent pour l'origine configurée.
- [ ] Step 2 : FAIL. Step 3 : implémenter. Step 4 : PASS. Step 5 : commit `feat: API FastAPI (SSE recherche, actualités, apprentissage)`.

### Task 10: Contenu rédigé — domaines Agents et Self-supervised learning

**Files:** Create `content/notions/<id>.json` pour chaque notion des domaines `agents` et `self-supervised` ; `tests/test_content.py`.

Qualité « manuel de référence » : formules exactes (InfoNCE, objectifs BYOL/DINO, MAE, ReAct…), papiers fondateurs réels avec ids arXiv vérifiés, pièges concrets, exemples. Statut `reviewed`.

- [ ] Step 1 : test — chaque notion des deux domaines a un fichier, valide `NotionContent`, `status == "reviewed"`, ids de `connections` existants dans le curriculum, `papers[].arxiv_id` ⊂ `key_papers` du curriculum ∪ ids bien formés.
- [ ] Step 2 : FAIL. Step 3 : rédiger. Step 4 : PASS. Step 5 : commit `content: notions Agents et Self-supervised learning`.

### Task 11: Frontend — socle, design system, accueil

**Files:** Create `web/` (Next.js App Router, TS, Tailwind), `web/lib/{api.ts,content.ts,types.ts}`, `web/components/{ThemeToggle,Header,Markdown,ModeCard}.tsx`, `web/app/{layout,page}.tsx`, `web/app/globals.css`.

**Interfaces — Produces:**
- `types.ts` : miroirs TS de `Domain`, `NotionRef`, `NotionContent`, `Source` (`{n, arxiv_id, title, section, text, published, url, live, score}`), `StreamEvent`.
- `content.ts` (server-only) : `getCurriculum(): Domain[]`, `getNotion(id): NotionContent|null` — lit `../content` au build.
- `api.ts` : `API_URL` (`NEXT_PUBLIC_API_URL`), `streamSSE(path, body, onEvent, signal)` avec gestion « serveur en réveil » (retries 3 × backoff jusqu'à ~60 s, callback `onWaking`) ; `getJSON<T>(path)`.
- `Markdown` : react-markdown + remark-gfm + remark-math + rehype-katex, prop `onCite?(n)` qui rend `[n]` en pastille cliquable.
- Accueil : deux grandes cartes (Explorer la recherche / Apprendre & réviser) + bandeau « Cette semaine » (3 papiers de `/papers/recent`, masqué si backend indisponible) + compteur « cartes à réviser aujourd'hui ».
- Identité visuelle : fond papier chaud clair / encre profonde sombre, accent unique, serif pour les titres (Fraunces), sans-serif pour le texte (Inter), mono pour le code (JetBrains Mono) via `next/font`.

- [ ] Step 1 : `npm run build` et `npm run lint` passent ; vitest `api.test.ts` : le parseur SSE découpe correctement des événements coupés entre deux paquets ; `streamSSE` appelle `onWaking` sur 503 puis réussit.
- [ ] Step 2 : commit `feat(web): socle Next.js, design system, accueil`.

### Task 12: Frontend — Recherche

**Files:** Create `web/app/recherche/page.tsx`, `web/components/research/{Chat,Message,SourcesPanel,SourceCard,Filters,WakingBanner}.tsx`.

Comportement : conversation (historique 6 derniers tours envoyé), réponse en streaming, sources affichées dès l'événement `sources`, clic/survol sur `[n]` met en évidence la carte source (titre, section, extrait, date, badge « hors base » si live, liens arXiv/PDF) ; filtres période (Tout / Cette semaine / Ce mois / Cette année) et domaine ; bascule Rapide/Approfondi ; suggestions de questions sur l'écran vide ; bouton stop ; erreurs SSE affichées dans le fil (Review Focus 4) ; `?q=` pré-remplit et lance (utilisé par les liens « papiers fondateurs »).

- [ ] Step 1 : vitest sur la fonction pure `linkCitations(text, sources)` (citations hors plage laissées en texte brut) ; `npm run build` passe ; vérification manuelle avec backend factice (`AI_RAG_FAKE=1`, Task 14).
- [ ] Step 2 : commit `feat(web): page Recherche (streaming, citations, filtres)`.

### Task 13: Frontend — Apprendre (domaines, notion, quiz, tuteur)

**Files:** Create `web/app/apprendre/page.tsx`, `web/app/apprendre/[domaine]/page.tsx`, `web/app/apprendre/[domaine]/[notion]/page.tsx` (`generateStaticParams`), `web/components/learn/{DomainCard,NotionList,Sheet,Quiz,OpenQuestion,Tutor,MasteryRing,DraftBadge}.tsx`, `web/lib/progress.ts`.

**Interfaces — Produces:** `progress.ts` : `ProgressV1 { version: 1, notions: Record<id, {read: boolean, quizBest: number|null, updatedAt}>, cards: Record<cardId, FSRSCard>, log: ReviewLog[] }`, `loadProgress(): ProgressV1` (JSON invalide ou version ≠ 1 → état vide, Review Focus 5), `saveProgress(p)`, `masteryOf(notionId, p): 0..1`, `exportProgress(): string`, `importProgress(json): boolean`. `cardId = "${notionId}#${index}"`.

Notions sans fichier JSON : affichées « bientôt disponible » (non cliquables). Notion `draft` : `DraftBadge`. Fin de quiz → bouton « Ajouter les cartes à mes révisions ». Questions ouvertes → `/learn/grade`. Tuteur → panneau latéral `/learn/tutor/stream`, interrupteur socratique.

- [ ] Step 1 : vitest `progress.test.ts` : JSON corrompu → état vide ; version 0 → état vide ; aller-retour export/import ; `masteryOf` = 0 pour notion inconnue. `npm run build` génère les pages statiques des notions.
- [ ] Step 2 : commit `feat(web): mode Apprendre (carte, fiches, quiz, tuteur)`.

### Task 14: Frontend — Réviser (FSRS) + backend factice

**Files:** Create `web/app/reviser/page.tsx`, `web/components/learn/ReviewCard.tsx`, `web/lib/review.ts`, `src/ai_rag/api/fake.py` (activé par `AI_RAG_FAKE=1` : pipeline/LLM factices qui streament une réponse citée, pour démo et dev sans clés).

**Interfaces — Produces:** `review.ts` : `dueCards(p, now): {cardId, notionId, index}[]` (triées par échéance), `addNotionCards(p, notionId, count): ProgressV1`, `rateCard(p, cardId, rating: 1|2|3|4, now): ProgressV1` (ts-fsrs `fsrs().next`).

Écran : carte recto → « Afficher » → verso + 4 boutons (Encore / Difficile / Bien / Facile, raccourcis 1–4, espace pour retourner) ; fin de session : récapitulatif et prochaine échéance.

- [ ] Step 1 : vitest `review.test.ts` : nouvelle carte due immédiatement ; après « Bien » elle n'est plus due maintenant ; « Encore » la rend due dans < 1 jour ; `addNotionCards` idempotent.
- [ ] Step 2 : commit `feat(web): révision espacée FSRS et backend factice`.

### Task 15: Déploiement, workflow, docs

**Files:** Rewrite `Dockerfile` (HF Spaces : port 7860, user non-root uid 1000, modèles bge-m3/reranker/bm25 pré-téléchargés), create `.github/workflows/daily-ingest.yml` (cron `0 6 * * *` + `workflow_dispatch` avec input `job`/`days`, cache pip + HF, `python -m ai_rag.ingest daily`), `docs/DEPLOY.md` (runbook : Qdrant — suppression de `ai_papers` ; bootstrap local `foundations`, `notion-papers`, `backfill --days 90` ; secrets GitHub ; Space HF ; Vercel `NEXT_PUBLIC_API_URL` ; `CORS_ORIGINS`), `README.md`, `.env.example`, `Makefile`.

- [ ] Step 1 : `docker build` si Docker dispo (sinon noté), `python -m ai_rag.ingest --help` OK, YAML du workflow valide (`python -c "import yaml; yaml.safe_load(open(...))"`).
- [ ] Step 2 : commit `chore: déploiement HF Spaces, ingestion quotidienne, runbook`.

### Task 16: Essai à blanc de bout en bout + générateur sur un domaine

- [ ] Step 1 : Qdrant local (`QDRANT_PATH=data/qdrant`), vrais embeddings GPU : `python -m ai_rag.ingest daily --date <hier>` limité + `notion-papers` d'un domaine → rapport sans échec > 20 %.
- [ ] Step 2 : requête réelle `retrieve()` (sans LLM) sur « What is InfoNCE? » → les chunks de CPC/SimCLR remontent en tête ; noter le résultat.
- [ ] Step 3 : `AI_RAG_FAKE=1 uvicorn` + `npm run dev` → parcours manuel des 4 pages, captures si possible.
- [ ] Step 4 : `pytest -v`, `npm run test`, `npm run build` verts ; commit des ajustements.
