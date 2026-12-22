# Déploiement (100 % gratuit)

| Brique | Service | Rôle |
|---|---|---|
| Base vectorielle | Qdrant Cloud (free, 1 Go RAM / 4 Go disque) | collections `papers`, `chunks`, `meta` |
| LLM | Groq (gratuit, limité en débit) | réponses, TL;DR, tuteur, correction |
| API | Hugging Face Spaces (Docker, CPU gratuit) | FastAPI, embeddings + reranker locaux |
| Frontend | Vercel (Hobby) | Next.js, mode Apprendre statique |
| Ingestion | GitHub Actions | tous les jours à 06:00 UTC |

L'ordre ci-dessous compte : la base doit être remplie avant d'ouvrir l'app.

---

## 1. Qdrant Cloud

1. Dans le cluster existant (ou un nouveau cluster *Free*), récupère l'URL et une clé API (*Data Access Control*).
2. **Supprime l'ancienne collection `ai_papers`** (ancien pipeline, embeddings incompatibles), pour libérer l'espace :
   ```bash
   curl -X DELETE "$QDRANT_URL/collections/ai_papers" -H "api-key: $QDRANT_API_KEY"
   ```
   ou depuis le dashboard : *Collections → ai_papers → Delete*.
3. Rien d'autre à créer : `papers`, `chunks` et `meta` sont créées au premier lancement d'ingestion.

Empreinte : vecteurs denses sur disque + copie int8 en RAM, payloads et index BM25 sur disque. Un an
d'actualité (15 papiers en texte intégral par jour) et les fondamentaux tiennent dans l'offre gratuite ;
la purge mensuelle retire l'actualité de plus de 12 mois (les papiers clés des notions sont conservés).

## 2. Remplissage initial (sur ta machine, GPU conseillé)

```bash
cp .env.example .env        # renseigne QDRANT_URL, QDRANT_API_KEY, GROQ_API_KEY
pip install -e ".[dev]"
make bootstrap
```

`make bootstrap` enchaîne :

| Commande | Contenu | Durée indicative (GPU) |
|---|---|---|
| `python -m ai_rag.ingest foundations` | ~80 papiers les plus cités par domaine (OpenAlex), texte intégral | 1 à 2 h |
| `python -m ai_rag.ingest notion-papers` | les papiers clés de chaque notion du curriculum | ~20 min |
| `python -m ai_rag.ingest backfill --days 90` | 90 jours de Daily Papers : résumés pour tous, texte intégral du top 5/jour | ~1 h |

Les jobs sont **idempotents** : relancer reprend là où ça s'est arrêté (les papiers déjà indexés sont
sautés). Chaque job affiche un rapport et échoue si plus de 20 % des papiers échouent.

## 3. GitHub Actions (ingestion quotidienne)

*Settings → Secrets and variables → Actions* :

| Nom | Type | Valeur |
|---|---|---|
| `QDRANT_URL` | secret | URL du cluster |
| `QDRANT_API_KEY` | secret | clé API Qdrant |
| `GROQ_API_KEY` | secret | clé Groq (TL;DR + lettre hebdo) |
| `HF_TOKEN` | secret | token Hugging Face *write* (déploiement du Space) |
| `HF_SPACE` | **variable** | `pseudo/nom-du-space` |

- `daily-ingest.yml` tourne chaque jour à 06:00 UTC (papiers de la veille, lettre hebdomadaire le
  premier run de la semaine) et le 1er du mois (purge). Lancement manuel : *Actions → Ingestion
  quotidienne → Run workflow* (choix du job, `--days`, `--date`).
- GitHub désactive les tâches planifiées d'un dépôt sans commit depuis 60 jours. Le job `keepalive` du
  même workflow réactive le cron à chaque exécution planifiée, ce qui remet ce compteur à zéro. S'il a
  quand même été désactivé (bandeau jaune dans *Actions*), clique sur *Enable workflow*.
- L'ancien secret `HF_TOKEN` servait aux embeddings via l'API d'inférence ; ils sont désormais locaux.
  Le même nom sert maintenant au déploiement du Space : remplace sa valeur par un token avec droit *write*.

## 4. API sur Hugging Face Spaces

1. *New Space* → SDK **Docker** → *Blank* → matériel **CPU basic (gratuit)**.
2. Dans le Space, *Settings → Variables and secrets* :
   - secrets : `GROQ_API_KEY`, `QDRANT_URL`, `QDRANT_API_KEY` ;
   - variable : `CORS_ORIGINS` = `https://<ton-app>.vercel.app` (plusieurs origines séparées par des virgules,
     ajoute `http://localhost:3000` pour développer contre la prod).
3. Renseigne `HF_TOKEN` et `HF_SPACE` côté GitHub (étape 3), puis lance *Actions → Déployer l'API sur
   Hugging Face Spaces → Run workflow* (ensuite automatique à chaque push sur `main` touchant le backend).
   Le workflow pousse uniquement `Dockerfile`, `pyproject.toml`, `src/`, `content/` et un README avec
   l'en-tête du Space.
4. Premier build : ~15 min (torch CPU + ~4,5 Go de modèles intégrés à l'image). Vérifie
   `https://<pseudo>-<space>.hf.space/health` → `{"status":"ok","papers":…,"chunks":…}`.

Le Space gratuit s'endort après ~48 h sans visite : le premier appel le réveille (30 à 60 s). Le frontend
affiche alors « le serveur se réveille » et réessaie ; le mode Apprendre, statique, reste utilisable.

## 5. Frontend sur Vercel

1. *Add New → Project* → importe le dépôt GitHub.
2. **Root Directory : `web`** (laisse cochée l'option qui inclut les fichiers hors du dossier racine :
   le build lit `../content`).
3. Variable d'environnement : `NEXT_PUBLIC_API_URL` = `https://<pseudo>-<space>.hf.space`.
4. Deploy. Reporte l'URL Vercel dans `CORS_ORIGINS` du Space (étape 4.2) si ce n'est pas fait.

Toute modification de `content/` (nouvelle notion) redéploie le frontend au prochain push.

## 6. Ancienne app Streamlit

L'app Streamlit et son workflow mensuel ont été retirés. Sur Streamlit Community Cloud, supprime l'app
(elle ne démarrera plus après le prochain déploiement) et remplace le lien du README par l'URL Vercel.

## 7. Générer de nouvelles notions (optionnel)

Les notions des domaines *agents* et *self-supervised* sont rédigées et relues. Pour les autres :

```bash
python -m ai_rag.learn.generate --domain transformers   # ou un id de notion, ou --missing
```

Le générateur produit des fiches `status: "draft"` (badge « généré automatiquement » dans l'app), validées
par le schéma ; relis-les, puis passe `status` à `"reviewed"`. Il ne remplace jamais une fiche relue.

## Dépannage

| Symptôme | Cause probable |
|---|---|
| Le frontend reste sur « le serveur se réveille » puis échoue | Space en erreur : regarde ses logs (*Logs → Container*) |
| Erreur CORS dans la console du navigateur | URL Vercel absente de `CORS_ORIGINS` |
| « Le modèle est très sollicité (limite de débit) » | quota Groq gratuit atteint : réessayer dans une minute |
| Réponses « les sources ne couvrent pas la question » partout | base vide : `/health` indique `chunks: 0`, relance l'étape 2 |
| Job quotidien rouge | rapport dans le résumé du run (*Summary*) : souvent arXiv HTML indisponible, relancer |
