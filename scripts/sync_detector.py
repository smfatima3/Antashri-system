"""Synchronize the browser detector's embedded English cues and scope patterns.

Run with Python 3.10 or newer after changing models/emotion_detector.py.
The site itself requires no generation step or access to Python.
"""

from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from models import emotion_detector as rules


def embedded_rules():
    cue_data = json.dumps(rules._CUES, indent=2, ensure_ascii=False)
    lines = ["const phrases = " + cue_data + ";"]
    for name in ("QUOTED", "CONTRAST", "CLAUSE", "SUBJECT", "NEGATIVE",
                 "REQUEST", "MODIFIER", "MILD"):
        pattern = getattr(rules, "_" + name).pattern
        flags = "g" if name in {"QUOTED", "SUBJECT"} else ""
        lines.append(f"const {name} = regex({json.dumps(pattern, ensure_ascii=False)}, '{flags}');")
    return "\n".join("  " + line for line in "\n".join(lines).splitlines()) + "\n"


if __name__ == "__main__":
    js = ROOT / "docs" / "detector.js"
    current = js.read_text(encoding="utf-8")
    start = current.index("\n", current.index("// START GENERATED RULES")) + 1
    end = current.index("  // END GENERATED RULES", start)
    synced = current[:start] + embedded_rules() + current[end:]
    if "--check" in sys.argv:
        if synced != current:
            raise SystemExit("Run python scripts/sync_detector.py to refresh the browser rules.")
    else:
        js.write_text(synced, encoding="utf-8", newline="\n")
