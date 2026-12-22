"""API servie depuis un Space Gradio (matériel ZeroGPU, gratuit).

Le Space doit être une app Gradio : on monte une petite page d'état sur « / » et notre API FastAPI
garde ses routes (/health, /search/stream, /learn/…). Les modèles tournent sur CPU ; l'index est
récupéré depuis le dataset HF_DATASET et servi par un Qdrant local.
"""

from __future__ import annotations

import logging
import os
from collections.abc import Callable
from pathlib import Path

from ai_rag.config import settings

log = logging.getLogger(__name__)

try:  # ZeroGPU exige au moins une fonction @spaces.GPU au démarrage ; sans effet ailleurs.
    import spaces

    @spaces.GPU(duration=10)
    def gpu_probe() -> str:
        return "ok"

except Exception:  # noqa: BLE001 — hors Space : pas de module spaces
    pass


def apply_space_defaults() -> None:
    """Réglages propres au Space, sauf si une variable d'environnement les fixe déjà."""
    if "TORCH_DEVICE" not in os.environ:
        settings.torch_device = "cpu"  # le GPU ZeroGPU n'est réel que dans @spaces.GPU
    if "RERANK_CANDIDATES" not in os.environ:
        settings.rerank_candidates = 24  # cross-encoder sur CPU : borne la latence


def build_app(services_factory: Callable | None = None):
    import gradio as gr

    from ai_rag.api.deps import default_services
    from ai_rag.api.main import create_app

    app = create_app(services_factory or default_services)

    def status() -> str:
        try:
            c = app.state.services.store.counts()
            return f"Index : **{c.get('papers', 0)}** papiers, **{c.get('chunks', 0)}** passages."
        except Exception:  # noqa: BLE001
            return "Index en cours de chargement…"

    with gr.Blocks(title="Carnet IA — API") as demo:
        gr.Markdown(
            "# Carnet IA — API\n"
            "Ce Space sert l'API du site Carnet IA (recherche sourcée dans les papiers d'IA, "
            "tuteur et correction du mode Apprendre). Santé : [`/health`](/health)."
        )
        info = gr.Markdown()
        demo.load(status, outputs=info)
    # ssr_mode=False : sinon (GRADIO_SSR_MODE=true sur les Spaces) Gradio lance un serveur Node
    # qui prend le port 7860 avant uvicorn → « address already in use ».
    return gr.mount_gradio_app(app, demo, path="/", ssr_mode=False)


def main() -> None:
    import uvicorn

    from ai_rag.index.hosted import hosted_index
    from ai_rag.index.server import QDRANT_VERSION, ensure_qdrant

    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
    )
    apply_space_defaults()
    if settings.hf_dataset:
        settings.qdrant_bin = ensure_qdrant(QDRANT_VERSION, Path("data/bin"))
    with hosted_index(write=False):
        uvicorn.run(build_app(), host="0.0.0.0", port=int(os.environ.get("PORT", "7860")))
