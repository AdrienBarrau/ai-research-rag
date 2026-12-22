from pathlib import Path

import yaml

WF = Path(__file__).parents[1] / ".github" / "workflows" / "daily-ingest.yml"


def test_daily_ingest_keeps_itself_enabled() -> None:
    """GitHub désactive un cron après 60 jours sans activité : le workflow se réactive lui-même."""
    wf = yaml.safe_load(WF.read_text(encoding="utf-8"))
    job = wf["jobs"]["keepalive"]
    assert job["permissions"] == {"actions": "write"}
    assert "schedule" in job["if"]
    script = "\n".join(s.get("run", "") for s in job["steps"])
    assert "actions/workflows/daily-ingest.yml/enable" in script


def test_daily_ingest_uses_the_hosted_index() -> None:
    wf = yaml.safe_load(WF.read_text(encoding="utf-8"))
    env = wf["jobs"]["ingest"]["env"]
    assert env["HF_DATASET"] == "${{ vars.HF_DATASET }}"
    assert env["HF_TOKEN"] == "${{ secrets.HF_TOKEN }}"
    assert "QDRANT_URL" not in env and "QDRANT_API_KEY" not in env
    # le contexte `runner` n'existe pas au niveau du job (seulement dans les steps)
    assert not any("runner." in str(v) for v in env.values())


def test_space_sync_builds_the_gradio_space() -> None:
    wf = yaml.safe_load((WF.parent / "sync-hf-space.yml").read_text(encoding="utf-8"))
    script = "\n".join(s.get("run", "") for s in wf["jobs"]["sync"]["steps"])
    assert "python -m ai_rag.deploy space" in script
    assert "sdk: docker" not in script
