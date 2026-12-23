# Guides pratiques — design (court)

**Demande :** deux sections pratiques en plus de la recherche et des fiches.
1. *Mode d'emploi des IA* : bien utiliser les IA actuelles, les installer gratuitement sur son PC pour automatiser de vraies tâches.
2. *Débuter en robotique* : acheter un petit robot (budget ~100 €), le piloter avec un LLM qui tourne sur le PC et peut aller sur internet, lui apprendre des choses par RL.

**Pourquoi :** passer de la théorie (les fiches) à la pratique, au quotidien et sur un objet concret.

## Approches

| Approche | Pour | Contre |
|---|---|---|
| **A. 3e mode « Guides » (contenu séparé)** — retenue | format adapté (étapes, vérifications, dépannage), aucun impact sur le curriculum, l'ingestion ou les 15 domaines | une nouvelle route et un nouveau type de contenu |
| B. Deux domaines de plus dans le curriculum | réutilise tout | le gabarit fiche (formalisme, papiers arXiv, QCM) colle mal ; casse la contrainte 15 domaines et l'ingestion des key papers |
| C. Pages Markdown libres | rapide | pas de progression, pas de structure, pas de validation |

## Décisions

- Contenu dans `content/guides/` : `tracks.yaml` (parcours ordonnés) + un JSON par guide.
- Un guide = objectif, durée, coût, niveau, date de vérification, « ce qu'il te faut », étapes numérotées (Markdown + « ça marche si… »), dépannage, à retenir, notions liées (ids du curriculum), liens.
- Routes : `/guides`, `/guides/[parcours]`, `/guides/[parcours]/[guide]` ; 3e carte sur l'accueil ; entrée « Guides » dans le menu.
- Progression des étapes cochées en localStorage (clé séparée de la progression FSRS).
- Bouton « copier » sur les blocs de code des guides.
- Matériel : **ELEGOO Smart Robot Car V4.0 (avec caméra)**, ~70 € (eu.elegoo.com, vérifié le 23/12/2026). LLM sur le PC (Ollama, `qwen3.5:4b` : vision + outils, tient dans 6 Go de VRAM). Pilotage Wi-Fi en JSON sur TCP 192.168.4.1:100 (protocole du projet communautaire MIT `elegoo-robot-car4`).
- Les guides sont honnêtes sur l'incertain (protocole d'usine non documenté officiellement → plan B : flasher les sketches du projet communautaire).
- Validation : tests vitest sur le contenu (schéma, ids, notions liées valides, ordre des parcours).

## Hors champ

Quiz/flashcards dans les guides, suivi serveur, achats affiliés, robots > 100 €.
