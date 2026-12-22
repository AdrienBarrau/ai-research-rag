"""Prépare le dossier du Space Hugging Face (SDK Gradio, matériel ZeroGPU gratuit).

    PYTHONPATH=src python -m ai_rag.deploy space <dossier>

Bibliothèque standard uniquement : tourne dans GitHub Actions sans installer le projet.
"""

from __future__ import annotations

import shutil
import sys
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TORCH_VERSION = "2.13.0"  # ZeroGPU accepte PyTorch 2.8 → 2.13
GRADIO_VERSION = "6.34.0"

APP_PY = '''"""Point d'entrée du Space (généré par ai_rag.deploy, ne pas modifier ici)."""

import spaces  # noqa: F401 — ZeroGPU : à importer avant torch

import sys

sys.path.insert(0, "src")

from ai_rag.space_app import main  # noqa: E402

main()
'''


def space_requirements(pyproject: Path = ROOT / "pyproject.toml") -> str:
    deps = tomllib.loads(pyproject.read_text(encoding="utf-8"))["project"]["dependencies"]
    # gradio et spaces sont fournis par le Space ; le projet est chargé depuis src/ par app.py.
    return "\n".join([f"torch=={TORCH_VERSION}", *deps]) + "\n"


def space_readme() -> str:
    return f"""---
title: Carnet IA API
emoji: 📚
colorFrom: yellow
colorTo: red
sdk: gradio
sdk_version: {GRADIO_VERSION}
python_version: "3.12"
app_file: app.py
pinned: false
---

API de Carnet IA (recherche sourcée + mode Apprendre), utilisée par le site web.
Déployée automatiquement depuis GitHub : ne pas modifier ici.
"""


def build_space(out: Path) -> Path:
    out = Path(out)
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    ignore = shutil.ignore_patterns("__pycache__", "*.pyc", "*.egg-info")
    shutil.copytree(ROOT / "src", out / "src", ignore=ignore)
    shutil.copytree(ROOT / "content", out / "content", ignore=ignore)
    (out / "app.py").write_text(APP_PY, encoding="utf-8")
    (out / "requirements.txt").write_text(space_requirements(), encoding="utf-8")
    (out / "README.md").write_text(space_readme(), encoding="utf-8")
    return out


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] != "space":
        sys.exit("usage : python -m ai_rag.deploy space <dossier>")
    print(build_space(Path(sys.argv[2])))
