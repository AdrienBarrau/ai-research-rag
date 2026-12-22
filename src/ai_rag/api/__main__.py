"""Lanceur de l'API : python -m ai_rag.api (utilisé par le Space Hugging Face).

Avec HF_DATASET, l'index est téléchargé et servi par un Qdrant local avant le démarrage de l'API.
"""

from __future__ import annotations

import logging
import os

from ai_rag.index.hosted import hosted_index


def serve(port: int) -> None:
    import uvicorn

    from ai_rag.api.main import app

    uvicorn.run(app, host="0.0.0.0", port=port)


def main() -> None:
    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
    )
    with hosted_index(write=False):
        serve(int(os.environ.get("PORT", "7860")))


if __name__ == "__main__":
    main()
