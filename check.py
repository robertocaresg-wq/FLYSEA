"""Comprueba los archivos estáticos antes de publicar."""
from pathlib import Path
import json
import re
import subprocess

root = Path("public")
for name in ("index.html", "mar.html", "mosca.html"):
    html = (root / name).read_text()
    for asset in re.findall(r'(?:src|href)="([^"]+)"', html):
        if not asset.startswith(("https:", "#")) and not (root / asset).is_file():
            raise FileNotFoundError(asset)
for icon in json.loads((root / "manifest.webmanifest").read_text())["icons"]:
    (root / icon["src"]).stat()
for i in range(8):
    (root / f"land-{i}.jpg").stat()
for script in root.rglob("*.js"):
    subprocess.run(["node", "--check", script], check=True)
