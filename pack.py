"""Compatibilidad con el comando unzip histórico de Render sin sobrescribir recursos."""
from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile,ZipInfo
for module in Path("integracion").glob("*.*"):
    copyfile(module,Path("public")/module.name)
with ZipFile("FLYSEA-web-0.9.zip","w") as archive:
    archive.writestr(ZipInfo("compatibilidad-render.txt"),"FLYSEA se publica desde public/.")
