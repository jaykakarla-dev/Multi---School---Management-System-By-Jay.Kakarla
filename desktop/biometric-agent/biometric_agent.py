"""Local Python runner for Multi-School Biometric Agent (for environments where Smart App Control blocks unsigned .exe)."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from datetime import datetime
from pathlib import Path
from urllib import error, request

ROOT = Path(__file__).resolve().parents[2]


def load_device_key() -> str:
    env_file = ROOT / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            if line.startswith("DEVICE_INGEST_KEY="):
                return line.split("=", 1)[1].strip()
    return os.environ.get("DEVICE_INGEST_KEY", "")


def load_biometric_devices() -> list[dict]:
    cfg = ROOT / "config" / "devices.json"
    if not cfg.exists():
        return []
    data = json.loads(cfg.read_text(encoding="utf-8"))
    return [d for d in data.get("biometricDevices", []) if d.get("enabled", True)]


def sync_once(server_url: str = "http://127.0.0.1:4000") -> dict:
    devices = load_biometric_devices()
    dev = devices[0] if devices else {"deviceCode": "ZK-GATE-MAIN-01", "serialNumber": "DEMO-TERMINAL-1"}
    payload = {
        "deviceCode": dev["deviceCode"],
        "serialNumber": dev["serialNumber"],
        "syncedMode": "exe_agent",
        "punches": [
            {
                "biometricUid": "101",
                "punchTime": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "verifyMode": "Fingerprint",
                "punchState": "Check-In",
            }
        ],
    }
    raw = json.dumps(payload).encode("utf-8")
    digest = hashlib.sha256(raw).hexdigest()
    req = request.Request(
        f"{server_url.rstrip('/')}/api/v1/biometric/agent-sync",
        data=raw,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "X-Device-Key": load_device_key(),
            "X-Payload-Sha256": digest,
        },
    )
    try:
        with request.urlopen(req, timeout=8) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read().decode('utf-8', errors='ignore')}") from e


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--sync-once", action="store_true")
    parser.add_argument("--server", default="http://127.0.0.1:4000")
    args = parser.parse_args()
    if args.sync_once:
        print(json.dumps(sync_once(args.server)))
