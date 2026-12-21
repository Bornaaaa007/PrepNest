"""Write docs/openapi.json from the live app. Run from backend/:  python ../scripts/export_openapi.py"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path.cwd()))
from app.main import app  # noqa: E402

out = pathlib.Path(__file__).resolve().parent.parent / "docs" / "openapi.json"
out.write_text(json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print("wrote", out)
