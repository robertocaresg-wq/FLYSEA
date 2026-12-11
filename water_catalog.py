"""python water_catalog.py CL.zip — Extracto de GeoNames, CC BY 4.0."""
import json
import sys
from pathlib import Path
from zipfile import ZipFile

features={"BCH":"Playa","BCHS":"Playa","STMM":"Desembocadura","ESTY":"Desembocadura",
          "LK":"Lago","LKS":"Lago","LGN":"Laguna","LGNS":"Laguna","STM":"Río","STMI":"Río"}
records=[]
with ZipFile(sys.argv[1]) as source:
    for row in source.read("CL.txt").decode().splitlines():
        data=row.split("\t")
        code,name=data[7],data[1]
        if code not in features:
            continue
        kind=features[code]
        if kind=="Lago" and "laguna" in name.lower():
            kind="Laguna"
        if kind=="Río":
            if name.startswith("Estero "):
                kind="Estero"
            elif not name.startswith("Río "):
                continue
        records.append([name,kind,float(data[4]),float(data[5])])
Path("public/aguas.json").write_text(json.dumps(records,ensure_ascii=False,separators=(",",":")))
print(len(records))
