#!/usr/bin/env python3
"""Atualiza o status do Poupancudo no PC do Umberto.

Uso: update_status.py "Texto do status" ["detalhe opcional"] [working|idle]
Escreve status.json local e envia para C:\\Users\\Umberto\\muse-notifications\\status.json
pelo remote-pc-mcp (upload_file.py). O balao da extensao le de la em ate 3s.
Sem o 3o argumento: idle se o texto comeca com "Pronto", senao working.
"""
import datetime
import json
import subprocess
import sys

PC_PATH = "C:\\Users\\Umberto\\muse-notifications\\status.json"
TMP_PATH = "/tmp/muse_status.json"


def main():
    if len(sys.argv) < 2:
        print("Uso: update_status.py \"Texto do status\" [\"detalhe\"] [working|idle]")
        sys.exit(1)
    status = sys.argv[1]
    detail = sys.argv[2] if len(sys.argv) > 2 else ""
    if len(sys.argv) > 3 and sys.argv[3] in ("working", "idle"):
        state = sys.argv[3]
    else:
        state = "idle" if status.startswith("Pronto") else "working"
    now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3)))
    payload = {
        "status": status,
        "detail": detail,
        "state": state,
        "updated_at": now.isoformat(),
    }
    with open(TMP_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False)
    p = subprocess.run(
        ["python3", "workspace/work/remote-pc-mcp/upload_file.py", TMP_PATH, PC_PATH],
        capture_output=True, text=True, cwd="/home/hatch")
    print(p.stdout.strip())
    if p.stderr:
        print("STDERR:", p.stderr[:500], file=sys.stderr)


if __name__ == "__main__":
    main()
