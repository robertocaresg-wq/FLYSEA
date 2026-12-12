# FLYSEA 2.9-rc1 · Estado de los 33 requisitos

Informe nuevo basado en la lista recibida. El historial Git, el espacio de trabajo, los resultados de Drive y la búsqueda de adjuntos en Gmail no aportaron 2.9-pre1, su ZIP, el informe anterior ni sus pruebas. No se pudieron cotejar especificaciones adicionales. Se conservó la aplicación 2.8 y se integraron los módulos nuevos.

| N.º | Función | Resultado y límite |
|---|---|---|
|1|Diseño|Inicio reorganizado en bloques plegables y accesos fotográficos. Revisión visual móvil parcial.|
|2|Modalidades|Comprobadas ambas rutas y menús en Chromium y WebKit.|
|3|Acceso|Formulario de enlace por correo y Google PKCE. Proveedor sin configurar. Nombre local sin autenticación.|
|4|Foto personal|Selector local opcional y avatar del proveedor. Falta validar en dispositivo y con cuenta real.|
|5|Bienvenida|Personalización local y por perfil. Cuenta simulada.|
|6|Sesión|SDK con persistencia y renovación. Prueba simulada, sin renovación real.|
|7|Galería|Miniaturas en Mis registros de cada modalidad. Verificación con fotos de prueba.|
|8|Detalle|Registro y ficha ampliada, descarga de original, opción de ocultar coordenadas.|
|9|EXIF|exifr 7.1.3 local. JPEG de prueba con fecha y hora en los dos motores.|
|10|Consentimiento|Fecha y hora se aplican al aceptar. Botón separado para GPS EXIF. Falta comprobar GPS EXIF físico y HEIC.|
|11|Identificación|CLIP local existente, elección manual. Falta medir precisión con peces reales.|
|12|Incertidumbre|Hasta tres alternativas, advertencia y catálogo preliminar diferenciado. Sin validación del modelo.|
|13|Ilustraciones|Enlace a guía ilustrada de TNC alojada por SERNAPESCA. Faltan láminas propias integradas por especie.|
|14|Actividad|Curvas, ampliación y contexto preventivo diario. Prueba funcional, sin validación biológica.|
|15|Vedas|Actualización parcial, incluidas nativas protegidas y Parrillar. No cubre todas las aguas ni cambios posteriores.|
|16|Fuentes|Enlaces y revisión de documentos oficiales seleccionados. Sin API jurídica en vivo.|
|17|Drive|Respaldo manual implementado con OAuth condicionado a configuración. Solo simulado.|
|18|Autorización|Reutiliza token válido en memoria. Renovación persistente pendiente.|
|19|Carpetas|Selección por propietario y usuario, excluye compartidas. Simulada.|
|20|Originales|Comparación byte a byte y restauración locales satisfactorias. Sin validación en Drive real.|
|21|Sincronización|Código de Supabase y pruebas simuladas. Sin sincronización real ni bidireccional en Drive.|
|22|Administración|Directorio y denegación simulados. Requiere backend y administrador.|
|23|Privacidad|Separación por UUID para cuentas, sesión y control de correo simulados. Sin auditoría real de RLS. Modo local compartido por navegador.|
|24|GPS|Simuladas ubicación permitida, denegación y corrección manual. Falta terreno.|
|25|Móvil|Pruebas en 320×568, 390×844, 844×390 y 1280×800. Falta revisión física completa.|
|26|Android|Manifest e iconos 192 y 512 presentes. Instalación física pendiente.|
|27|iPhone|Apple touch icon de 180 presente. Instalación física pendiente.|
|28|Sin conexión|Perfil y actividad probados en Chromium tras precarga. Mapas y proveedores requieren red.|
|29|Actualización|ZIP neutralizado, caché versionada, actualización al reanudar. Falta actualización de una instalación física antigua.|
|30|Pruebas|Batería local y simulaciones. Pendientes servicios reales, equipos y auditoría independiente.|
|31|Licencia|Cuatro estados, 30 días de aviso, hora civil de Santiago, PDF local y portal. No hay verificación oficial.|
|32|Alertas|Inicio con aviso de falta de verificación y fuentes. Estimación por destino con Open-Meteo. Sin ingestión oficial automática ni confirmación de seguridad.|
|33|Apariencia|Preferencia automática, clara y oscura local. Persistencia verificada. Algunos paneles conservan colores específicos.|

## Pruebas reproducibles

Ejecutar python3 check.py, node test_rules.js, node test_tides.js, node test_sync.js, node test_29.mjs y node test_drive.mjs. Ejecutar test_mobile.py y test_capture.py en Python con Playwright, primero Chromium y después ENGINE=webkit con BROWSER_PATH apuntando al ejecutable WebKit. Ejecutar también test_27.py, test_28.py y test_29.py (Pillow y Playwright, WEBKIT_PATH si se requiere). Los datos de GPS, identidad, mareas, pronóstico y archivos usados en las simulaciones son sintéticos. Las capturas de pruebas no representan un aviso ni licencia reales.

Ver [configuración, límites y reversión](CONFIGURACION-2.9.md).

### Comprobación adicional de 2.9-rc1

test_private.py confirmó foto de perfil y bienvenida tras recarga, apertura de mosca sin red y consentimiento del GPS EXIF con JPEG sintético en ambos motores. En Chromium se utilizó el modo offline. En WebKit el modo offline de Playwright devolvió error interno de navegación, por lo que se detuvo el servidor HTTP de prueba después de completar la precarga. test_29.py también verifica los bytes del adjunto de prueba antes y después de recargar. Se corrigió una colisión entre el método bytes() de File y el campo bytes de los objetos de IndexedDB. No se comprobó la instalación en un iPhone real.
