# FLYSEA 2.3.1

Sitio estático en español para pesca en mar y con mosca. La fuente publicada es
`public/`. Se extrajo de las páginas 2.3 incluidas en FLYSEA-web-0.9.zip.
Los ZIP y mejoras-legacy.js son históricos. El flujo inspect-web regenera el ZIP
antiguo y no compila el sitio actual. Android es una aplicación WebView de prueba
independiente. Su manifiesto solo concede acceso a Internet, por lo que las
pruebas de GPS en el navegador no certifican el APK.

## Verificación

Con Python 3.10+ y Node.js instalados, ejecutar desde la raíz

```sh
python3 check.py
python3 -m pip install playwright
python3 -m playwright install chromium
python3 test_mobile.py
python3 -m http.server 8000 --directory public
```

Abrir http://localhost:8000. Las pruebas usan perfiles temporales, GPS y
Open-Meteo simulados y bloquean las teselas externas. Para verificar en un
teléfono real, abrir por HTTPS, permitir la ubicación, comprobar el mapa y
contrastar fecha y sector del pronóstico. El nivel del mar es un modelo,
no una tabla de mareas oficial. La identificación de especies es manual y
la normativa debe verificarse en las fuentes oficiales.

## Publicación en Render

Para conservar el origen, actualizar el sitio estático existente con la rama
verificada. Usar la raíz del repositorio, comando de construcción
`python3 check.py` y directorio de publicación `public`. Aplicar los encabezados
de render.yaml. No hace falta servidor, base de datos ni secretos. Para una
instalación nueva se puede usar el Blueprint render.yaml. Verificar las rutas
/, /mar.html, /mosca.html y /sw.js antes de anunciar la actualización.

Los datos se guardan en localStorage bajo flysea-points, flysea-routes y
flysea-flies. Se mantienen las claves y el formato anterior. No hay copia
central. Antes de cambiar de dominio, dispositivo o navegador, exportar el
JSON en «Respaldo e importación» desde el origen anterior. Guardarlo en
privado porque puede contener coordenadas y fotografías. Importarlo en el
nuevo origen y comparar los registros. La importación omite puntos y rutas
ya presentes con serialización idéntica y conserva las moscas por ID.
No borrar datos del sitio para actualizar.
