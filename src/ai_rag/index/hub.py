"""Archive du stockage Qdrant dans un dataset Hugging Face (gratuit, privé)."""

from __future__ import annotations

import logging
import shutil
import tarfile
import tempfile
from pathlib import Path
from typing import Any

from huggingface_hub.errors import EntryNotFoundError, RepositoryNotFoundError

from ai_rag.config import settings

log = logging.getLogger(__name__)

ARCHIVE = "qdrant-storage.tar.gz"


def _api(api: Any | None) -> Any:
    if api is not None:
        return api
    from huggingface_hub import HfApi

    return HfApi(token=settings.hf_token or None)


def pack(storage: Path, dest: Path) -> Path:
    with tarfile.open(dest, "w:gz", compresslevel=1) as tar:
        for child in sorted(Path(storage).iterdir()):
            tar.add(child, arcname=child.name)
    return dest


def unpack(archive: Path, storage: Path) -> None:
    """Remplace `storage` par le contenu de l'archive ; une archive invalide ne touche à rien."""
    storage = Path(storage)
    tmp = storage.with_name(storage.name + ".incoming")
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    try:
        with tarfile.open(archive, "r:*") as tar:
            tar.extractall(tmp, filter="data")  # refuse les chemins hors du dossier
    except BaseException:
        shutil.rmtree(tmp, ignore_errors=True)
        raise
    shutil.rmtree(storage, ignore_errors=True)
    tmp.rename(storage)


def pull(repo: str, storage: Path, api: Any | None = None) -> bool:
    """Télécharge et installe l'index ; False s'il n'existe pas encore (premier lancement)."""
    api = _api(api)
    with tempfile.TemporaryDirectory() as d:
        try:
            path = api.hf_hub_download(
                repo_id=repo, filename=ARCHIVE, repo_type="dataset", local_dir=d
            )
        except (RepositoryNotFoundError, EntryNotFoundError):
            log.warning("Aucun index dans le dataset %s : départ d'une base vide.", repo)
            return False
        unpack(Path(path), storage)
    log.info("Index récupéré depuis le dataset %s", repo)
    return True


def push(
    repo: str, storage: Path, api: Any | None = None, message: str = "Index mis à jour"
) -> None:
    api = _api(api)
    api.create_repo(repo_id=repo, repo_type="dataset", private=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        archive = pack(Path(storage), Path(d) / ARCHIVE)
        api.upload_file(
            path_or_fileobj=str(archive),
            path_in_repo=ARCHIVE,
            repo_id=repo,
            repo_type="dataset",
            commit_message=message,
        )
    # Un seul commit gardé : le dépôt ne grossit pas d'une archive par jour.
    api.super_squash_history(repo_id=repo, repo_type="dataset", commit_message=message)
    log.info("Index publié dans le dataset %s", repo)


def restart_space(space: str, api: Any | None = None) -> None:
    _api(api).restart_space(repo_id=space)
