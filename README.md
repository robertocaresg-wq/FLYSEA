# FLYSEA 2.8
[Activar Google y sincronización en el plan gratuito](CONFIGURACION.md)



Sitio estático en español para pesca en mar y con mosca. La fuente publicada es
`public/`. El sitio existente de Render descomprime FLYSEA-web-0.9.zip
sobre ese directorio. El nombre del ZIP es por compatibilidad. Tras editar
public/ ejecuta `python3 pack.py`, verifica con `python3 check.py` e incluye
el ZIP en el mismo commit. No usar el flujo histórico inspect-web para
generar el sitio. Android es una aplicación WebView de prueba
independiente. Su manifiesto solo concede acceso a Internet, por lo que las
pruebas de GPS en el navegador no certifican el APK.

## Verificación

Con Python 3.10+ y Node.js instalados, ejecutar desde la raíz

```sh
python3 check.py
python3 -m pip install playwright
python3 -m playwright install chromium webkit
node test_tides.js
python3 test_mobile.py
ENGINE=webkit python3 test_mobile.py
python3 -m http.server 8000 --directory public
```

Abrir http://localhost:8000. Las pruebas usan perfiles temporales, GPS y
Open-Meteo simulados y bloquean las teselas externas. Para verificar en un
teléfono real, abrir por HTTPS, permitir la ubicación, comprobar el mapa y
contrastar fecha y sector del pronóstico. El nivel del mar es un modelo,
no una tabla de mareas oficial. La identificación de especies es manual y
la normativa debe verificarse en las fuentes oficiales.

## Publicación en Render

El servicio https://flysea.onrender.com se actualiza desde main. Mantener el
mismo origen para que la bitácora siga disponible. Para nuevas instalaciones,
el Blueprint permite servir los archivos sin descomprimirlos. Usar la raíz del repositorio, comando de construcción
`python3 check.py` y directorio de publicación `public`. Aplicar los encabezados
de render.yaml. No hace falta servidor, base de datos ni secretos. Para una
instalación nueva se puede usar el Blueprint render.yaml. Verificar las rutas
/, /mar.html, /mosca.html y /sw.js antes de anunciar la actualización.

Los datos se guardan en localStorage bajo flysea-points, flysea-routes y
flysea-flies. Se mantienen las claves y el formato anterior. En modo local no hay copia
central. Antes de cambiar de dominio, dispositivo o navegador, exportar el
JSON en «Respaldo e importación» desde el origen anterior. Guardarlo en
privado porque puede contener coordenadas y fotografías. Importarlo en el
nuevo origen y comparar los registros. La importación omite puntos y rutas
ya presentes con serialización idéntica y conserva las moscas por ID.
No borrar datos del sitio para actualizar.


## Condiciones de mar

El GPS se compara en el navegador con 36 puertos y sectores continentales e
insulares del catálogo chileno. La región es la del sector seleccionado. Se
envían a Open-Meteo las coordenadas del sector. El modelo atmosférico y el
marino pueden usar celdas distintas. Se alinean por hora local. Sin una
serie, las celdas faltantes muestran un guion. Los extremos son máximos y
mínimos locales entre muestras horarias contiguas, con intervalos si hay empate. El nivel
del modelo incluye efectos distintos de la marea astronómica. No usar para
navegación ni como reemplazo de las tablas oficiales del SHOA.

Las aplicaciones web instaladas conservan el identificador y el alcance del
manifiesto. Reabrir con conexión para recibir los archivos actualizados.
La versión web no puede conceder permisos al APK de prueba existente.

## Gráficos 2.5

El semicírculo expresa el nivel de la hora actual dentro del rango del día,
en metros respecto del nivel medio del mar. La tendencia compara la muestra
horaria con la siguiente. Las curvas suavizan el trazado entre muestras
contiguas y el cursor muestra valores horarios del modelo. El eje representa
el día civil del sector. Para consultar otra hora, desliza, toca o usa las
flechas del teclado. La ampliación ocupa la ventana en navegadores sin API de
pantalla completa.

La cuenta regresiva termina al comienzo de la franja prevista. Se omite
cuando faltan muestras intermedias o la hora del extremo es ambigua por un
cambio de huso. No se calcula un coeficiente de marea. Los colores violeta
y fucsia identifican respectivamente máximos y mínimos. Las horas de pique
son una estimación de FLYSEA.

## Capturas 2.6

La hora corresponde al dispositivo al seleccionar la imagen. Corregir la fecha, hora y posición para fotos antiguas. La dirección aproximada se consulta en Nominatim de OpenStreetMap y el modelo superficial marino en Open-Meteo con coordenadas redondeadas a tres decimales. Revisar los datos sugeridos antes de confirmar. No se deducen límites legales de los puntos cartográficos.

El archivo aguas.json contiene una selección adaptada de [GeoNames Chile](https://download.geonames.org/export/dump/CL.zip), descarga del 11 de diciembre de 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Para regenerar ejecutar `python3 water_catalog.py CL.zip`. El punto más cercano dentro de 10 km es orientativo. Se propone en el campo hasta 3 km si el ambiente es compatible. Una referencia de río puede estar situada en su desembocadura.

El análisis opcional usa Transformers.js 2.17.2 y [CLIP cuantizado](https://huggingface.co/Xenova/clip-vit-base-patch32) en el navegador. Se descargan los archivos del modelo y del motor, sin enviar la imagen. El porcentaje compara las etiquetas del catálogo de cada modalidad. No mide precisión real ni identifica todas las especies. Validar manualmente los rasgos. La descarga y la memoria pueden superar la capacidad de dispositivos antiguos.

La bitácora mantiene sus claves locales. IndexedDB guarda los bytes del original y de la copia JPEG sin coordenadas. El selector para compartir solo cambia esa copia. El original y los respaldos JSON pueden contener coordenadas y metadatos. Guardarlos en privado. El almacenamiento local depende del espacio disponible y, sin cuenta, queda solo en ese navegador.

Las reglas de capture.js son una selección revisada a 11/12/2026. Consultar las fuentes enlazadas de Sernapesca para merluza común, cuencas Toltén e Imperial y casos de Magallanes, y [Subpesca 443/2025](https://www.subpesca.cl/portal/615/articles-124805_documento.pdf) para límites marinos. La cobertura no es nacional para todas las especies. No se verifica en tiempo real la autorización de retención, las áreas protegidas ni las modificaciones posteriores. Actualizar las reglas y sus pruebas al cambiar las disposiciones.

Pruebas adicionales con `node test_rules.js`, `python3 test_capture.py` y `ENGINE=webkit python3 test_capture.py`. Los ensayos automatizados usan una imagen del sitio como archivo de prueba. El análisis de una fotografía real requiere conexión y se comprueba por separado.
