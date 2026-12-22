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
