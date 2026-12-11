"""El servicio existente de Render extrae este archivo sobre public/."""
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from pathlib import Path
root = Path("public")
with ZipFile("FLYSEA-web-0.9.zip", "w") as archive:
    for path in sorted(root.rglob("*")):
        if path.is_file():
            archive.writestr(ZipInfo(path.relative_to(root).as_posix()), path.read_bytes(), ZIP_DEFLATED)
