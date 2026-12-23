# Carnet IA — recherche & apprentissage en IA

Trois modes dans une même app :

- **Explorer la recherche** : pose une question, obtiens une réponse en français dont chaque affirmation
  renvoie au passage d'article qui la justifie `[1]`. Le corpus réunit les papiers fondateurs les plus cités
  de 15 domaines et l'actualité quotidienne (Hugging Face Daily Papers) : les plus suivis sont lus en **texte intégral**, les autres restent
  cherchables par leur résumé.
- **Apprendre & réviser** : 15 domaines, 96 notions reliées par leurs prérequis. Chaque fiche
  propose l'intuition, le formalisme, un exemple et les pièges, puis des flashcards, un QCM, des questions
  ouvertes corrigées par IA et un tuteur (mode socratique possible). La répétition espacée (FSRS) fait
  revenir chaque carte au bon moment.
- **Passer à la pratique** : des guides pas à pas (`content/guides/`, un YAML par guide), chaque étape avec sa
  vérification « ça marche si… » et son dépannage. Deux parcours : *Mode d'emploi des IA* (LLM local avec
  Ollama, documents, scripts, n8n, dictée, agent) et *Débuter en robotique* (robot à ~70 € piloté en Wi-Fi,
  cerveau LLM, internet, RL en simulation puis en vrai). Les guides sont validés par `web/lib/guides.test.ts`.

100 % gratuit en production, sans carte bancaire : Groq, Hugging Face (Space Gradio ZeroGPU + dataset),
Vercel, GitHub Actions. L'index Qdrant tourne dans le Space ; son stockage est archivé dans un dataset Hugging Face.

## Comment ça marche

```
Sources                    Extraction              Index Qdrant                 Réponse
───────                    ──────────              ────────────                 ───────
OpenAlex (les + cités) ─┐  HTML arXiv (sections,   dense bge-m3 (int8)  ┐       planification (LLM)
HF Daily Papers (votes) ┼─▶ maths, sans biblio) ──▶ + BM25 creux        ├─RRF─▶ reranking bge-reranker-v2-m3
papiers clés des notions┘  ↳ repli PDF             chunks par section   ┘       ≤ 3 passages / papier
                                                                                ↳ recherche live si trop faible
                                                                                → streaming SSE, citations [n]
```

- **Ingestion quotidienne** (GitHub Actions, 06:00 UTC) : les papiers de la veille classés par votes, texte
  intégral de tous les papiers du jour, TL;DR en français, lettre hebdomadaire. Purge mensuelle de l'actualité > 12 mois.
- **Recherche hybride** dense + BM25 fusionnée (RRF), puis reranking par cross-encoder. Filtres par période
  et par domaine. Deux modes : *Rapide* (sans LLM pour la recherche) et *Approfondi* (reformulation,
  reranking, complément en direct sur arXiv si la base ne couvre pas la question).
- **Index sans service payant** : un serveur Qdrant (binaire officiel) est lancé par l'API et par le job
  d'ingestion. Le job récupère l'index depuis un dataset Hugging Face privé, l'enrichit, le republie, puis
  redémarre le Space qui recharge la nouvelle version.
- **Embeddings toujours locaux** (sentence-transformers) : une erreur lève une exception, jamais de
  vecteur nul indexé.

## Stack

| | |
|---|---|
| Backend | Python 3.11+, FastAPI (SSE), Qdrant, sentence-transformers, fastembed, Groq, BeautifulSoup, PyMuPDF |
| Frontend | Next.js 16 (App Router), React 19, Tailwind CSS 4, react-markdown + KaTeX, ts-fsrs |
| Contenu | `content/curriculum.yaml` (domaines, notions, papiers clés), `content/notions/*.json` (fiches) |
| Tests | pytest + respx (backend), vitest (frontend) |

## Démarrer en local

```bash
git clone https://github.com/AdrienBarrau/ai-research-rag.git
cd ai-research-rag
python -m venv .venv && source .venv/bin/activate   # Windows : .\.venv\Scripts\Activate.ps1
make install                                          # pip install -e ".[dev]" + npm install
cp .env.example .env                                  # clés (optionnelles en local)
```

Sans aucune clé, avec le backend factice (réponses de démonstration) :

```bash
make api-fake   # http://localhost:8000
make web        # http://localhost:3000
```

Avec une vraie base locale :

```bash
export QDRANT_PATH=data/qdrant
python -m ai_rag.ingest daily                  # papiers d'hier
python -m ai_rag.ingest notion-papers          # papiers clés des notions
make api && make web
```

Tests et lint : `make test`, `make lint`.

## Structure

```
src/ai_rag/
  sources/      OpenAlex, HF Daily Papers, API arXiv
  extraction/   HTML arXiv → sections, repli PDF, découpage en chunks
  index/        embeddings (dense + BM25), store Qdrant, serveur local et archive HF
  ingest/       jobs : foundations, notion-papers, daily, backfill, digest, prune
  rag/          planification, reranking, recherche live, prompt et citations
  learn/        schéma des notions, correction, tuteur, générateur
  api/          FastAPI (+ backend factice)
content/        curriculum et fiches
web/            frontend Next.js
```

## Déploiement

Voir [docs/DEPLOY.md](docs/DEPLOY.md) : dataset et Space Hugging Face, remplissage initial, secrets
GitHub, Vercel.
