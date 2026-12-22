"""Index hébergé gratuitement : stockage Qdrant archivé dans un dataset Hugging Face."""

from __future__ import annotations

import io
import tarfile
from pathlib import Path

import pytest
from huggingface_hub.errors import EntryNotFoundError, RepositoryNotFoundError

from ai_rag.config import settings
from ai_rag.index import hosted, hub


def _tree(root: Path) -> dict[str, str]:
    return {
        p.relative_to(root).as_posix(): p.read_text(encoding="utf-8")
        for p in sorted(root.rglob("*"))
        if p.is_file()
    }


def _storage(root: Path) -> Path:
    (root / "collections" / "chunks" / "0").mkdir(parents=True)
    (root / "collections" / "chunks" / "0" / "segment.dat").write_text("vecteurs", "utf-8")
    (root / "raft_state.json").write_text("{}", "utf-8")
    return root


def test_pack_unpack_roundtrip(tmp_path: Path) -> None:
    src = _storage(tmp_path / "src")
    archive = hub.pack(src, tmp_path / "a.tar.gz")
    dest = tmp_path / "dest"
    (dest / "old").mkdir(parents=True)
    (dest / "old" / "stale.txt").write_text("périmé", "utf-8")
    hub.unpack(archive, dest)
    assert _tree(dest) == _tree(src)  # l'ancien contenu a disparu


def test_unpack_refuses_paths_outside_storage(tmp_path: Path) -> None:
    archive = tmp_path / "evil.tar.gz"
    with tarfile.open(archive, "w:gz") as tar:
        data = b"x"
        info = tarfile.TarInfo("../evil.txt")
        info.size = len(data)
        tar.addfile(info, io.BytesIO(data))
    with pytest.raises(tarfile.TarError):
        hub.unpack(archive, tmp_path / "dest")
    assert not (tmp_path / "evil.txt").exists()


class FakeApi:
    """HfApi minimal : un dépôt = un dossier."""

    def __init__(self, root: Path, exists: bool = True) -> None:
        self.root, self.exists, self.calls = root, exists, []

    def hf_hub_download(self, repo_id, filename, repo_type, local_dir, token=None):
        if not self.exists:
            err = RepositoryNotFoundError.__new__(RepositoryNotFoundError)
            Exception.__init__(err, "absent")
            raise err
        src = self.root / filename
        if not src.exists():
            raise EntryNotFoundError("absent")
        dest = Path(local_dir) / filename
        dest.write_bytes(src.read_bytes())
        return str(dest)

    def create_repo(self, repo_id, repo_type, private, exist_ok, token=None):
        self.calls.append(("create_repo", repo_id, repo_type, private, exist_ok))

    def upload_file(
        self, path_or_fileobj, path_in_repo, repo_id, repo_type, commit_message, token=None
    ):
        self.calls.append(("upload_file", path_in_repo, repo_type))
        (self.root / path_in_repo).write_bytes(Path(path_or_fileobj).read_bytes())

    def super_squash_history(self, repo_id, repo_type, commit_message=None, token=None):
        self.calls.append(("squash", repo_id, repo_type))

    def restart_space(self, repo_id, token=None):
        self.calls.append(("restart_space", repo_id))


def test_push_then_pull(tmp_path: Path) -> None:
    api = FakeApi(tmp_path / "remote")
    api.root.mkdir()
    src = _storage(tmp_path / "src")
    hub.push("me/index", src, api=api)
    assert ("create_repo", "me/index", "dataset", True, True) in api.calls
    assert ("squash", "me/index", "dataset") in api.calls  # l'historique ne grossit pas
    dest = tmp_path / "dest"
    assert hub.pull("me/index", dest, api=api) is True
    assert _tree(dest) == _tree(src)


@pytest.mark.parametrize("exists", [True, False])
def test_pull_without_archive_starts_empty(tmp_path: Path, exists: bool) -> None:
    api = FakeApi(tmp_path / "remote", exists=exists)
    api.root.mkdir()
    assert hub.pull("me/index", tmp_path / "dest", api=api) is False


# ------------------------------------------------------------ orchestration
class FakeServer:
    instances: list[FakeServer] = []

    def __init__(self, binary: str, storage: Path) -> None:
        self.binary, self.storage, self.started, self.stopped = binary, storage, False, False
        FakeServer.instances.append(self)

    def start(self) -> str:
        self.started = True
        return "http://127.0.0.1:6399"

    def stop(self) -> None:
        self.stopped = True


@pytest.fixture()
def fake_hub(monkeypatch, tmp_path):
    calls: list[tuple] = []
    monkeypatch.setattr(
        hub, "pull", lambda repo, storage, **k: calls.append(("pull", repo)) or True
    )
    monkeypatch.setattr(hub, "push", lambda repo, storage, **k: calls.append(("push", repo)))
    monkeypatch.setattr(hosted, "QdrantServer", FakeServer)
    monkeypatch.setattr(settings, "qdrant_storage", str(tmp_path / "storage"))
    monkeypatch.setattr(settings, "qdrant_url", "")
    FakeServer.instances.clear()
    return calls


def test_hosted_index_is_a_noop_without_dataset(fake_hub, monkeypatch) -> None:
    monkeypatch.setattr(settings, "hf_dataset", "")
    with hosted.hosted_index(write=True):
        assert settings.qdrant_url == ""
    assert fake_hub == [] and FakeServer.instances == []


def test_hosted_index_pulls_serves_and_pushes(fake_hub, monkeypatch) -> None:
    monkeypatch.setattr(settings, "hf_dataset", "me/index")
    with hosted.hosted_index(write=True):
        assert settings.qdrant_url == "http://127.0.0.1:6399"
        assert fake_hub == [("pull", "me/index")]
    server = FakeServer.instances[0]
    assert server.started and server.stopped
    assert fake_hub == [("pull", "me/index"), ("push", "me/index")]
    assert settings.qdrant_url == ""


def test_hosted_index_never_pushes_after_an_error(fake_hub, monkeypatch) -> None:
    monkeypatch.setattr(settings, "hf_dataset", "me/index")
    with pytest.raises(RuntimeError), hosted.hosted_index(write=True):
        raise RuntimeError("job planté")
    assert ("push", "me/index") not in fake_hub
    assert FakeServer.instances[0].stopped


def test_hosted_index_read_only_never_pushes(fake_hub, monkeypatch) -> None:
    monkeypatch.setattr(settings, "hf_dataset", "me/index")
    with hosted.hosted_index(write=False):
        pass
    assert fake_hub == [("pull", "me/index")]


def test_relative_binary_path_is_resolved_before_launch(tmp_path: Path, monkeypatch) -> None:
    # QDRANT_BIN=data/bin/qdrant.exe : Qdrant est lancé avec cwd=data/, le chemin doit rester valide.
    from ai_rag.index import server as server_mod
    from ai_rag.index.server import QdrantServer

    (tmp_path / "data" / "bin").mkdir(parents=True)
    (tmp_path / "data" / "bin" / "qdrant").write_bytes(b"")
    monkeypatch.chdir(tmp_path)
    launched: list[str] = []

    def fake_popen(args, **kw):
        launched.append(args[0])
        raise OSError("stop")

    monkeypatch.setattr(server_mod.subprocess, "Popen", fake_popen)
    with pytest.raises(OSError):
        QdrantServer("data/bin/qdrant", Path("data/qdrant-storage")).start()
    assert Path(launched[0]).is_absolute() and Path(launched[0]).is_file()
