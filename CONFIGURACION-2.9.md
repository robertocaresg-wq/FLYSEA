# FLYSEA 2.9-rc1 · Revisión

Este documento se creó para esta revisión. No se recuperó el archivo pre1. La rama mejoras/fuentes-y-validacion ya contenía main (96810dc) y mejoras/web-render (bc5a34b). Solo se publica en https://flysea-revision.onrender.com.

## Publicación y reversión

Render srv-dcenl5cs728c738qtbo0 es un sitio estático, con publicación automática por commit, raíz del repositorio y destino public. Su comando heredado descomprime FLYSEA-web-0.9.zip y copia integracion. Se conserva el nombre del archivo por compatibilidad. Ahora solo contiene compatibilidad-render.txt. El ZIP 0.8 no interviene. El comando recomendado al editar el panel es `python3 check.py` con destino public. La integración de Render disponible no permite editar el comando. Para modificar los módulos, editar integracion, ejecutar `python3 pack.py && python3 check.py` y confirmar también las copias de public. Eliminar el HTML de demostración evita dos aplicaciones. Cambiar el nombre de caché de sw.js con cada publicación.

Respaldo anterior a esta integración en [33f4060](https://github.com/robertocaresg-wq/FLYSEA/tree/33f40603234ef9930f5393a00a547f903ab4dbe0). Se creó además un git bundle --all y se comprobó con git bundle verify. Se respalda código, no se copian datos de pescadores. Para revertir, en una copia limpia de mejoras/fuentes-y-validacion, revertir los commits de revisión del más reciente al más antiguo mediante git revert. Comprobar con python3 check.py y publicar solo esa rama. Si se vuelve a 33f4060 también se restaura la extracción del ZIP anterior. Comprobar la versión después de cerrar y abrir la aplicación. No borrar almacenamiento del navegador. Exportar desde Mi perfil antes de migrar. Las copias JSON incluyen originales y GPS privados. El PDF, el avatar y las preferencias locales no están en esa exportación.

## Acceso y privacidad

En revisión, config.js carece de configuración de identidad. El nombre local no autentica ni separa personas que usan el mismo navegador. No guardar documentos reales en dispositivos compartidos. Datos de prueba únicamente. Producción y revisión tienen orígenes distintos. Una instalación de producción no ve el almacenamiento de revisión ni se actualiza a esta rama.

Para habilitar pruebas remotas se necesita un proyecto de prueba sin facturación, independiente de producción. Las políticas de supabase.sql y upgrade-2.8.sql requieren comprobación en esa instancia antes de admitir usuarios. Sustituir las instrucciones de producción de CONFIGURACION.md por el origen de revisión y la devolución /perfil.html. Habilitar correo por enlace y Google con PKCE. Solo URL, clave publicable de Supabase y Google OAuth Web Client ID (googleClientId) en config.js. Mantener secretos en el proveedor. Verificar dos usuarios, RLS y administrador con cuentas desechables. No ejecutar borrados de prueba sobre usuarios reales.

Drive requiere Google Identity Services, Drive API y el origen de revisión autorizado. La copia manual desde Mi perfil usa drive.file y exige correo verificado coincidente. Crea JSON independientes con originales y coordenadas en carpeta propia no compartida. El token se mantiene en memoria durante la página. No hay renovación en servidor, sincronización bidireccional de Drive ni comprobación real de cuotas. El servicio de sincronización de la bitácora es Supabase. No se migraron ni borraron datos reales.

## Seguridad y normativa

Consultas del 12 de diciembre de 2026. Los siete portales respondieron HTTP 200. Esto no verifica avisos individuales. Se contrastaron medidas seleccionadas con [SERNAPESCA 2026–27](https://www.sernapesca.cl/app/uploads/2026/11/medidas_de_administracion_de_pesca_recreativa_en_chile_2026-2027_v20261104.pdf) y [Res. 443/2025, pág. 3](https://www.subpesca.cl/portal/615/articles-124805_documento.pdf). La talla de 40 cm corresponde a pesca recreativa en la resolución específica. No usar el catálogo preliminar como dictamen legal. Los umbrales de viento, lluvia y oleaje son preventivos propios. La fecha de consulta no es la fecha de emisión del modelo. Sin cobertura oficial automática de emergencias, crecidas y cierres.
