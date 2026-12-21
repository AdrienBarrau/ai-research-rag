# Refonte : RAG de recherche IA + mode « Apprendre & réviser »

Date : 2026-12-21 — Statut : design approuvé par Adrien (« tu peux prendre des libertés, informe-moi de tes choix »).

## 1. Intention

L'app actuelle (Streamlit + Qdrant + Groq) donne de mauvaises réponses. Causes constatées dans le code et l'historique GitHub Actions :

- l'ingestion hebdo ne prend que les 50 papiers les plus récents (≈ 3 000 publiés/semaine en IA), sans filtre de qualité ;
- l'embedder HF renvoie silencieusement un vecteur nul en cas d'erreur → chunks irrécupérables, runs « verts » de 1–5 min suspects ;
- la base « papiers les plus cités » est triée par pertinence textuelle arXiv, pas par citations ;
- parsing PDF brut page par page (équations, en-têtes, bibliographie mélangés, chunks coupés aux pages) ;
- le pipeline n'utilise que la recherche dense : ni fallback live, ni reranker ; IDs de chunks dépendant de la position dans le lot → doublons.

Adrien veut : (1) un RAG nettement meilleur sur la recherche IA récente et fondatrice ; (2) à l'ouverture, le choix entre ce RAG et un outil pour **apprendre/réviser des notions d'IA** (agents, self-supervised learning, etc.) ; (3) un frontend vraiment agréable. Projet vitrine public, utilisé aussi personnellement. Contrainte héritée : **100 % gratuit en production**.

## 2. Objectifs / non-objectifs / anti-objectifs

**Objectifs**
- Réponses sourcées, précises, citations cliquables, capables de parler de la semaine en cours comme des papiers fondateurs.
- Ingestion quotidienne fiable : un échec se voit (job rouge + résumé), jamais de données corrompues silencieusement.
- Mode apprentissage de qualité « manuel de référence » : fiches, quiz, révision espacée, tuteur.
- UI soignée, rapide, en français, responsive, thème clair/sombre.

**Non-objectifs**
- Comptes utilisateurs / synchronisation multi-appareils (progression en localStorage).
- Upload de PDF par l'utilisateur.
- Couverture hors IA/ML.

**Anti-objectifs** (échec même si « ça marche »)
- Hallucinations présentées comme sourcées ; citations qui ne pointent pas vers le passage utilisé.
- Contenu pédagogique regénéré à chaque visite (qualité instable) ou faux mathématiquement.
- Une facture : tout doit tenir dans les offres gratuites.

## 3. Contraintes

- Qdrant Cloud free (≈ 1 Go RAM, ~4 Go disque) → vecteurs originaux sur disque + quantization int8 en RAM.
- LLM : Groq (gratuit, limites de débit) ; modèles configurables par variable d'env.
- Hébergement gratuit : frontend Vercel ; backend Hugging Face Spaces (Docker, 2 vCPU / 16 Go RAM, se met en veille après inactivité).
- GitHub Actions (CPU, 2 cœurs) pour l'ingestion quotidienne ; le gros bootstrap initial se lance en local (GPU RTX 4050 dispo).
- Semantic Scholar refuse les appels sans clé → OpenAlex pour les citations.

## 4. Approches envisagées

| Approche | Pour | Contre |
|---|---|---|
| A. Garder Streamlit, corriger le pipeline | peu de travail, hébergement déjà en place | plafond visuel bas, streaming/citations interactives/révision espacée pénibles |
| **B. Next.js (Vercel) + FastAPI (HF Spaces), pipeline refondu** — *choisie* | UI de qualité produit, streaming SSE, contenu pédagogique servi statiquement (marche même si le backend dort), toujours gratuit | deux déploiements, plus de code |
| C. Tout en Next.js (RAG en TypeScript) | un seul déploiement | réécrire le pipeline, perdre l'écosystème Python (bge-m3, reranker, parsing) |

B choisie : meilleur rapport qualité/coût, garde le savoir-faire Python existant.

## 5. Le design

### 5.1 Ingestion (le cœur de la qualité)

**Sources**
- **Fondations** — OpenAlex : pour chaque domaine de la taxonomie partagée (voir 5.3), requête ciblée filtrée `indexed_in:arxiv`, triée par `cited_by_count`. ~60–120 papiers par domaine, dédoublonnés. Texte intégral.
- **Actualité** — Hugging Face Daily Papers (sélection communautaire quotidienne, votes). Chaque jour : tous les papiers en *résumé* ; texte intégral pour les N premiers par votes (N=15 par défaut) ou votes ≥ seuil.
- **Papiers clés des notions** — chaque notion du mode apprentissage liste ses papiers fondateurs (arXiv IDs) ; ils sont toujours indexés en texte intégral.

**Extraction** : version HTML d'arXiv (`arxiv.org/html/<id>`, LaTeXML) → sections structurées (titre de section, paragraphes, équations en LaTeX via `alttext`). Bibliographie, remerciements exclus. Fallback PDF (PyMuPDF) quand le HTML n'existe pas, découpé sans frontières de page.

**Chunking** : par section, ~1 400 caractères, chevauchement ~15 %, jamais à cheval sur deux sections. Chaque chunk est embeddé avec un en-tête contextuel `Titre du papier — Section` (stocké à part du texte affiché).

**Index (Qdrant)**
- collection `papers` : 1 point par papier (vecteur = embedding titre+résumé) ; payload : arxiv_id, titre, auteurs, date, catégories, citations, votes HF, domaines, `fulltext_indexed`, tldr_fr.
- collection `chunks` : vecteur dense `bge-m3` (1024, cosinus, on_disk + quantization int8) + vecteur sparse BM25 (fastembed `Qdrant/bm25`, modificateur IDF) ; payload : texte, arxiv_id, section, position, date, domaines.
- collection `meta` : digest hebdomadaire, état d'ingestion.
- IDs déterministes `uuid5(arxiv_id|section_idx|chunk_idx)` ; un papier déjà indexé (même version) est sauté.

**Robustesse** : embeddings calculés localement (sentence-transformers, batchés) — plus d'API HF à l'ingestion. Toute erreur d'embedding lève une exception. Le job échoue si > 20 % des papiers échouent ; résumé écrit dans `GITHUB_STEP_SUMMARY`. Cron **quotidien** + déclenchement manuel. Respect des limites arXiv (1 req/3 s, User-Agent générique).

### 5.2 Recherche et génération

1. **Compréhension de la requête** (modèle rapide, JSON) : 1–3 requêtes de recherche en anglais, filtre temporel éventuel (« cette semaine », « depuis 2024 »), domaine éventuel.
2. **Recherche hybride** dans `chunks` : dense + BM25, fusion RRF via `query_points` (prefetch), ~40 candidats, filtres Qdrant (date, domaine).
3. **Reranking** : `BAAI/bge-reranker-v2-m3` (cross-encoder multilingue) → top 8, au plus 3 chunks par papier.
4. **Fallback live** : si le meilleur score reranké est sous un seuil, recherche des *résumés* via l'API de recherche HF Papers/arXiv, ajoutés au contexte (sans téléchargement de PDF), signalés « hors base ».
5. **Génération** (Groq, streaming SSE) : réponse en français, chaque affirmation citée `[n]`, refus explicite si le contexte ne suffit pas. Événements SSE : `sources` (d'abord), `token`, `done`.
6. Deux modes dans l'UI : **Rapide** (pas de reranker, k réduit) / **Approfondi** (défaut).

**Quoi de neuf** : endpoint listant les papiers de la semaine (votes HF) avec TL;DR en français généré à l'ingestion, + digest hebdo (synthèse des tendances) généré par l'Action et stocké dans `meta`.

### 5.3 Mode « Apprendre & réviser »

**Taxonomie** (fichier versionné `content/curriculum.yaml`, partagée avec l'ingestion) : ~15 domaines × 5–10 notions, ordonnées par prérequis. Domaines : Fondamentaux du deep learning, Optimisation & entraînement, Transformers & attention, LLM (pré-entraînement, scaling), Fine-tuning & alignement (SFT, RLHF, DPO), Agents & outils, RAG & recherche d'information, Self-supervised learning, Vision, Modèles génératifs (diffusion, flow matching, VAE, GAN), Reinforcement learning, Multimodal, Efficacité (quantization, distillation, MoE), Interprétabilité & évaluation, Graph & séquences (GNN, SSM/Mamba).

**Contenu par notion** (JSON versionné `content/notions/<id>.json`, généré une fois puis relu — jamais à la volée) :
- **Fiche** : intuition → formalisme (LaTeX) → exemple concret/pseudo-code → pièges et idées reçues → liens avec d'autres notions → papiers fondateurs (cliquables, ouvrent une question dans le mode Recherche).
- **Flashcards** (8–12) pour la révision espacée.
- **Quiz** : 5 QCM avec explication de chaque réponse + 2 questions ouvertes avec grille de correction.

**Production du contenu** : script `generate_notion` = RAG sur les papiers clés de la notion + modèle Groq le plus fort + validation de schéma (pydantic). Le contenu des domaines **Agents** et **Self-supervised learning** est rédigé avec le plus grand soin pour fixer le niveau de qualité et sert d'exemples (few-shot) au générateur pour les autres domaines.

**Expérience**
- Carte des domaines (grille, anneau de maîtrise par domaine) → page domaine (notions dans l'ordre des prérequis, état : nouvelle / en cours / maîtrisée).
- Page notion : fiche (lecture) → quiz → cartes ajoutées à la file de révision.
- **Révision du jour** : file unique toutes notions confondues, algorithme FSRS (`ts-fsrs`), auto-évaluation Encore / Difficile / Bien / Facile.
- **Questions ouvertes** corrigées par le LLM avec la grille (endpoint `/learn/grade`).
- **Tuteur** : chat contextualisé sur la notion (fiche + RAG sur ses papiers), option « mode socratique » (il pose des questions au lieu de donner la réponse).
- Progression en localStorage, export/import JSON.

### 5.4 Frontend

Next.js (App Router, TypeScript), Tailwind, composants maison sobres ; Markdown + KaTeX pour les maths ; thème clair/sombre ; typographie éditoriale (serif pour les titres, sans-serif pour le texte). Pages : `/` (choix des deux modes + aperçu « Quoi de neuf »), `/recherche` (chat streaming, panneau de sources, citations survolables, filtres période/domaine), `/apprendre`, `/apprendre/[domaine]`, `/apprendre/[domaine]/[notion]`, `/reviser`. Le contenu pédagogique est lu au build depuis `content/` (statique) ; seuls chat, correction et tuteur appellent le backend. État « backend en réveil » géré proprement (HF Spaces dort).

### 5.5 Backend / déploiement

- FastAPI (`src/ai_rag/api`) : `POST /search/stream` (SSE), `GET /papers/recent`, `GET /digest`, `POST /learn/grade`, `POST /learn/tutor/stream`, `GET /health`.
- Dockerfile pour HF Spaces (modèles pré-téléchargés au build).
- L'app Streamlit est retirée (un seul frontend à maintenir).
- Dépendances unifiées dans `pyproject.toml` (fin du décalage requirements/pyproject, suppression de Chroma).

## 6. Décisions prises par Claude (Adrien a délégué ces choix)

- **Rédaction du contenu** : Claude rédige et relit lui-même les domaines Agents et Self-supervised learning (statut `reviewed`). Les autres domaines sont produits par le générateur (statut `draft`), affichés avec un badge discret « généré automatiquement » jusqu'à relecture ; changer le statut = éditer le JSON. Le livrable comprend : la taxonomie complète, les deux domaines rédigés, le générateur.
- **Périmètre d'exécution** : pas de clés Groq/Qdrant sur la machine de développement → le livrable est le code testé (Qdrant en mémoire, LLM simulé), un runbook de déploiement pas à pas, et un essai à blanc local. Ce qui touche aux comptes d'Adrien (vider/reconstruire la collection Qdrant Cloud existante, créer le Space HF et le projet Vercel, secrets GitHub) est fait par Adrien en suivant le runbook. Nouvelles collections (`papers`, `chunks`, `meta`) : l'ancienne `ai_papers` n'est pas touchée par le code ; le runbook explique comment la supprimer.
- **Profondeur de l'actualité au lancement** : backfill de 90 jours de HF Daily Papers (résumés pour tous, texte intégral pour les 5 premiers par votes de chaque jour), puis 15/jour en régime normal. Budget estimé < 50 % du free tier avec quantization ; pas de purge au lancement, un script `prune` (suppression des chunks d'actualité > 12 mois hors papiers clés) est fourni.

## 7. Laissé au builder

Valeurs exactes des seuils (fallback, votes), prompts, découpage précis en composants, palette, choix fins des librairies UI, nombre exact de notions par domaine.

## 8. Tests

Pytest : parsing HTML (fixture réelle), chunking, IDs déterministes, fusion/filtrage avec Qdrant en mémoire, pipeline avec LLM simulé, validation du schéma des notions. Frontend : typecheck, lint, build, tests unitaires de la logique de révision.
