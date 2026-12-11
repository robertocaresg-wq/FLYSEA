"""Comprueba los archivos estáticos antes de publicar."""
from pathlib import Path
import json
import re
import subprocess

root = Path("public")
for name in ("index.html", "mar.html", "mosca.html"):
    html = (root / name).read_text()
    for asset in re.findall(r'(?:src|href)="([^"]+)"', html):
        if not asset.startswith(("https:", "#")) and not (root / asset.split("?")[0]).is_file():
            raise FileNotFoundError(asset)
for icon in json.loads((root / "manifest.webmanifest").read_text())["icons"]:
    (root / icon["src"]).stat()
for i in range(8):
    (root / f"land-{i}.jpg").stat()
for script in root.rglob("*.js"):
    subprocess.run(["node", "--check", script], check=True)

from zipfile import ZipFile
with ZipFile("FLYSEA-web-0.9.zip") as archive:
    files = {p.relative_to(root).as_posix(): p for p in root.rglob("*") if p.is_file()}
    if set(archive.namelist()) != set(files):
        raise ValueError("Ejecuta python3 pack.py para sincronizar el ZIP de Render")
    for name, path in files.items():
        if archive.read(name) != path.read_bytes():
            raise ValueError(f"{name} no coincide con el ZIP de Render")
