"""CLI : python -m ai_rag.ingest <job> [--date YYYY-MM-DD] [--days N]"""

from __future__ import annotations

import argparse
import logging
import os
import sys
from datetime import date

from ai_rag.config import settings
from ai_rag.index import hub
from ai_rag.index.hosted import hosted_index
from ai_rag.ingest import jobs

log = logging.getLogger(__name__)

JOBS = ["foundations", "notion-papers", "daily", "backfill", "digest", "prune"]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m ai_rag.ingest", description=__doc__)
    parser.add_argument("job", choices=JOBS)
    parser.add_argument("--date", type=date.fromisoformat, help="jour à ingérer (daily)")
    parser.add_argument("--days", type=int, help="profondeur du backfill (défaut 90)")
    args = parser.parse_args(argv)
    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
    )

    if not (settings.hf_dataset or settings.qdrant_url or settings.qdrant_path):
        print(
            "ERREUR : aucun index persistant configuré, tout serait perdu à la fin du job.\n"
            "Renseigne HF_DATASET (+ HF_TOKEN, QDRANT_BIN) dans .env, ou QDRANT_URL / QDRANT_PATH.",
            file=sys.stderr,
        )
        return 2

    # Avec HF_DATASET : index téléchargé, servi par Qdrant pendant le job, puis republié.
    with hosted_index(write=True):
        report = jobs.run(args.job, day=args.date, days=args.days)
    if settings.hf_dataset and settings.hf_space:
        try:
            hub.restart_space(settings.hf_space)  # le Space recharge l'index au démarrage
        except Exception as e:  # noqa: BLE001 — l'index est publié, le job a réussi
            log.warning("Redémarrage du Space %s impossible : %s", settings.hf_space, e)
    md = report.to_markdown()
    print(md)
    if path := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(path, "a", encoding="utf-8") as f:
            f.write(md)
    if report.failure_rate > settings.max_failure_rate:
        print(f"ÉCHEC : taux d'échec {report.failure_rate:.0%} > {settings.max_failure_rate:.0%}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
