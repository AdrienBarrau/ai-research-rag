# Déploiement (100 % gratuit, sans carte bancaire)

| Brique | Service | Rôle |
|---|---|---|
| Base vectorielle | Qdrant (binaire officiel) lancé par l'API et par l'ingestion | collections `papers`, `chunks`, `meta` |
| Stockage de l'index | dataset Hugging Face privé | une archive du dossier Qdrant, remplacée à chaque ingestion |
| LLM | Groq (gratuit, limité en débit) | réponses, TL;DR, tuteur, correction |
| API | Hugging Face Spaces (Gradio + ZeroGPU, gratuit) | FastAPI + Qdrant, embeddings et reranker sur CPU |
| Frontend | Vercel (Hobby) | Next.js, mode Apprendre statique |
| Ingestion | GitHub Actions | tous les jours à 06:00 UTC |

Comment l'index circule : le job d'ingestion télécharge l'archive depuis le dataset, lance Qdrant dessus,
ajoute les papiers du jour, republie l'archive (un seul commit gardé, le dépôt ne grossit pas), puis
redémarre le Space. Au démarrage, le Space télécharge la dernière archive et lance son propre Qdrant.
Aucun compte Qdrant Cloud n'est nécessaire.

L'ordre ci-dessous compte : l'index doit être rempli avant d'ouvrir l'app.

---

## 1. Hugging Face : token et noms

1. *Settings → Access Tokens → Create new token*, type **Write**. Ce token sert à publier l'index, à
   déployer le Space et à le redémarrer.
2. Choisis deux noms (rien à créer à la main) :
   - le dataset de l'index, par exemple `pseudo/carnet-ia-index` : il est créé, **privé**, à la première
     publication ;
   - le Space de l'API, par exemple `pseudo/carnet-ia-api` (créé à l'étape 4).

Taille : l'archive pèse de l'ordre de quelques centaines de Mo au départ et grossit avec l'actualité
(estimation : 1 à 2 Go après un an) ; la purge mensuelle retire l'actualité de plus de 12 mois (les papiers
clés des notions sont conservés). Un seul exemplaire est gardé dans le dataset.

## 2. Remplissage initial (sur ta machine, GPU conseillé)

1. Télécharge Qdrant **v1.21.0** (même version que le Space et GitHub Actions) :
   <https://github.com/qdrant/qdrant/releases/tag/v1.21.0>, fichier `qdrant-x86_64-pc-windows-msvc.zip`
   sous Windows (`qdrant-x86_64-unknown-linux-musl.tar.gz` sous Linux). Décompresse-le où tu veux.
2. Configure `.env` :
   ```bash
   cp .env.example .env
   # HF_DATASET=pseudo/carnet-ia-index
   # HF_TOKEN=hf_...                       (le token write de l'étape 1)
   # QDRANT_BIN=C:/outils/qdrant/qdrant.exe
   # GROQ_API_KEY=...                       (facultatif ici : TL;DR)
   pip install -e ".[dev]"
   ```
3. Lance les jobs **l'un après l'autre** (deux jobs en parallèle publieraient chacun leur version) :

| Commande | Contenu | Durée indicative (GPU) |
|---|---|---|
| `python -m ai_rag.ingest foundations` | ~80 papiers les plus cités par domaine (OpenAlex), texte intégral | 1 à 2 h |
| `python -m ai_rag.ingest notion-papers` | les papiers clés de chaque notion du curriculum | ~20 min |
| `python -m ai_rag.ingest backfill --days 90` | 90 jours de Daily Papers : résumés pour tous, texte intégral du top 5/jour | ~1 h |

(`make bootstrap` enchaîne les trois si tu as `make`.) Chaque job télécharge l'index, l'enrichit puis le
republie. Les jobs sont **idempotents** : relancer reprend là où ça s'est arrêté. Chaque job affiche un
rapport et échoue si plus de 20 % des papiers échouent ; un job qui plante ne publie rien.

## 3. GitHub Actions (ingestion quotidienne)

*Settings → Secrets and variables → Actions* :

| Nom | Type | Valeur |
|---|---|---|
| `HF_TOKEN` | secret | le token *write* de l'étape 1 |
| `GROQ_API_KEY` | secret | clé Groq (TL;DR + lettre hebdo) |
| `HF_DATASET` | **variable** | `pseudo/carnet-ia-index` |
| `HF_SPACE` | **variable** | `pseudo/carnet-ia-api` |

Les anciens secrets `QDRANT_URL` et `QDRANT_API_KEY` ne servent plus : tu peux les supprimer, ainsi que
le cluster Qdrant Cloud.

- `daily-ingest.yml` tourne chaque jour à 06:00 UTC (papiers de la veille, lettre hebdomadaire le
  premier run de la semaine) et le 1er du mois (purge). Lancement manuel : *Actions → Ingestion
  quotidienne → Run workflow* (choix du job, `--days`, `--date`). Les runs ne se chevauchent jamais.
- Après chaque ingestion réussie, le Space est redémarré pour charger le nouvel index : l'API est
  indisponible une à deux minutes vers 06:30 UTC (le frontend affiche « le serveur se réveille » et
  réessaie).
- GitHub désactive les tâches planifiées d'un dépôt sans commit depuis 60 jours. Le job `keepalive` du
  même workflow réactive le cron à chaque exécution planifiée, ce qui remet ce compteur à zéro. S'il a
  quand même été désactivé (bandeau jaune dans *Actions*), clique sur *Enable workflow*.

## 4. API sur Hugging Face Spaces (Gradio + ZeroGPU, gratuit)

Les Spaces Docker sont payants depuis juillet 2026 ; un compte gratuit (e-mail vérifié, plus de 30 jours)
peut héberger 2 Spaces **Gradio** sur matériel **ZeroGPU**. L'API y tourne telle quelle : une page d'état
Gradio sur `/`, et les routes de l'API (`/health`, `/search/stream`, `/learn/…`) à côté. Les modèles
tournent sur le CPU du Space (le GPU ZeroGPU n'est réel que dans les fonctions Gradio `@spaces.GPU`).

1. *New Space* → nom choisi à l'étape 1 → SDK **Gradio** (modèle *Blank*) → matériel **ZeroGPU** →
   visibilité **Public** (le site doit pouvoir appeler l'API ; l'index reste dans le dataset privé).
2. Dans le Space, *Settings → Variables and secrets* :
   - secrets : `HF_TOKEN` (le même token, pour lire le dataset privé), `GROQ_API_KEY` ;
   - variables : `HF_DATASET` = `pseudo/carnet-ia-index`, `CORS_ORIGINS` = `https://<ton-app>.vercel.app`
     (plusieurs origines séparées par des virgules ; ajoute `http://localhost:3000` pour développer contre
     la prod).
3. Lance *Actions → Déployer l'API sur Hugging Face Spaces → Run workflow* (ensuite automatique à chaque
   push sur `main` touchant le backend). Le workflow génère le dépôt du Space avec
   `python -m ai_rag.deploy space` (`app.py`, `requirements.txt` avec torch figé pour ZeroGPU, README avec
   l'en-tête Gradio, `src/`, `content/`) et le pousse en remplaçant le contenu du Space.
4. Premier démarrage : installation des dépendances (~10 min), puis à chaque démarrage téléchargement de
   Qdrant, de l'index et des modèles (~4,5 Go, quelques minutes). Vérifie
   `https://<pseudo>-<space>.hf.space/health` → `{"status":"ok","papers":…,"chunks":…}`.

Le Space s'endort après une période sans visite : le premier appel le réveille (plusieurs minutes, le temps
de recharger modèles et index). Le frontend affiche alors « le serveur se réveille » et réessaie ; le mode
Apprendre, statique, reste utilisable.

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
| Le frontend reste sur « le serveur se réveille » puis échoue | Space en erreur : regarde ses logs (*Logs → Build* puis *Container*) |
| Le Space échoue au build sur `torch` | ZeroGPU n'accepte que PyTorch 2.8 → 2.13 : ajuste `TORCH_VERSION` dans `src/ai_rag/deploy.py` |
| Erreur CORS dans la console du navigateur | URL Vercel absente de `CORS_ORIGINS` |
| « Le modèle est très sollicité (limite de débit) » | quota Groq gratuit atteint : réessayer dans une minute |
| Réponses « les sources ne couvrent pas la question » partout | base vide : `/health` indique `chunks: 0`. Si les logs du Space disent « Aucun index dans le dataset », vérifie `HF_DATASET` et `HF_TOKEN` dans le Space, puis l'étape 2 |
| Le Space ou le job : « Qdrant s'est arrêté au démarrage » | archive illisible par cette version de Qdrant. La version est figée (`v1.21.0`) dans `src/ai_rag/index/server.py`, `daily-ingest.yml`, le Dockerfile et l'étape 2 : change-la partout à la fois. En dernier recours, supprime `qdrant-storage.tar.gz` du dataset et refais l'étape 2 |
| Job quotidien rouge | rapport dans le résumé du run (*Summary*) : souvent arXiv HTML indisponible, relancer |
