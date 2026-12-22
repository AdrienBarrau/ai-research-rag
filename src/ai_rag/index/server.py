"""Serveur Qdrant local (binaire officiel) lancé et arrêté par l'application."""

from __future__ import annotations

import logging
import os
import subprocess
import time
from pathlib import Path

import httpx

log = logging.getLogger(__name__)


class QdrantServer:
    def __init__(self, binary: str, storage: Path, port: int = 6333) -> None:
        self.binary, self.storage, self.port = binary, Path(storage), port
        self.proc: subprocess.Popen | None = None

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.port}"

    def start(self, timeout: float = 120.0) -> str:
        self.storage.mkdir(parents=True, exist_ok=True)
        home = self.storage.resolve().parent
        env = os.environ | {
            "QDRANT__STORAGE__STORAGE_PATH": str(self.storage.resolve()),
            "QDRANT__STORAGE__SNAPSHOTS_PATH": str(home / f"{self.storage.name}-snapshots"),
            "QDRANT__SERVICE__HOST": "127.0.0.1",
            "QDRANT__SERVICE__HTTP_PORT": str(self.port),
            "QDRANT__SERVICE__GRPC_PORT": str(self.port + 1),
            "QDRANT__TELEMETRY_DISABLED": "true",
            "QDRANT__SERVICE__ENABLE_STATIC_CONTENT": "false",
            "QDRANT__LOG_LEVEL": "WARN",
        }
        # cwd : Qdrant y écrit un fichier .qdrant-initialized, on le garde hors du stockage.
        self.proc = subprocess.Popen([self.binary], env=env, cwd=home)
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if self.proc.poll() is not None:
                raise RuntimeError(
                    f"Qdrant s'est arrêté au démarrage (code {self.proc.returncode})"
                )
            try:
                if httpx.get(f"{self.url}/readyz", timeout=2).status_code == 200:
                    log.info("Qdrant prêt sur %s (stockage %s)", self.url, self.storage)
                    return self.url
            except httpx.TransportError:
                pass
            time.sleep(0.3)
        self.stop()
        raise RuntimeError(f"Qdrant n'a pas démarré en {timeout:.0f} s")

    def stop(self, timeout: float = 60.0) -> None:
        if self.proc is None or self.proc.poll() is not None:
            return
        self.proc.terminate()  # SIGTERM : Qdrant termine ses écritures puis s'arrête
        try:
            self.proc.wait(timeout)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            self.proc.wait()
