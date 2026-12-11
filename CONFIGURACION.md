# FLYSEA 2.8 · Activar Google y sincronización

La instalación sin claves funciona en modo local. Firebase Auth y Firestore ofrecen cuotas gratuitas, pero Cloud Storage for Firebase exige Blaze para mantener acceso a los archivos. Se eligió Supabase Free por Google OAuth, PostgreSQL con políticas por usuario y un bucket privado en el mismo proyecto. No se necesita tarjeta para esta configuración. No aceptar cambios de plan. Revisar las cuotas vigentes y la posible pausa por inactividad.

## Configuración del propietario

1. En https://supabase.com/dashboard crea una organización Free y un proyecto exclusivo para FLYSEA. Guarda la contraseña de administración de la base en tu gestor privado. Los pescadores solo usarán Google.
2. En SQL Editor abre New query, pega el contenido completo de [supabase.sql](supabase.sql) y ejecútalo una sola vez. Ejecuta a continuación [upgrade-2.8.sql](upgrade-2.8.sql) una sola vez. Comprueba en Storage que flysea sea privado y en Table Editor que journals tenga RLS activo. Usa un proyecto nuevo para evitar políticas anteriores que concedan acceso adicional.
3. En Authentication → URL Configuration fija Site URL en https://flysea.onrender.com y agrega https://flysea.onrender.com/perfil.html en Redirect URLs. En Providers desactiva correo y contraseña, teléfono, anónimos y cualquier otro acceso. Abre Google y copia la URL de callback que aparece allí.
4. En https://console.cloud.google.com crea o selecciona un proyecto sin facturación. En Google Auth Platform → Branding configura nombre FLYSEA, correo de soporte y contacto. En Audience elige External y añade dos cuentas de prueba. En Data Access usa solo openid, email y profile. En Clients crea un cliente OAuth de tipo Web application. Agrega https://flysea.onrender.com como origen JavaScript y la URL de callback de Supabase como URI de redirección autorizada.
5. En Supabase → Authentication → Providers → Google pega Client ID y Client Secret de Google, habilita el proveedor y guarda. El secreto nunca se guarda en GitHub ni se comparte por chat.
6. En Supabase → Connect o Project Settings → API Keys copia Project URL y Publishable key (sb_publishable_…). En [public/config.js](public/config.js) rellena url y key solo con esos dos valores públicos. No uses service_role ni una clave secreta. Ejecuta python3 pack.py y python3 check.py. Sube config.js y FLYSEA-web-0.9.zip juntos a main para el despliegue automático existente.
7. En dos navegadores entra con la misma cuenta de prueba. Importa dos veces una captura local con foto, marca un favorito y pulsa Sincronizar. Abre Mi perfil en el segundo equipo y verifica foto, ubicación y ausencia de duplicados. En el segundo navegador cierra sesión y entra con la otra cuenta. Comprueba que sus datos estén vacíos. Prueba exportar y eliminar solo con usuarios de prueba. Cuando esté verificado, en Google Auth Platform → Audience publica la aplicación y completa las verificaciones de marca o privacidad que solicite Google.

## Uso y límites

Al abrir Mi perfil con cuenta se sincroniza automáticamente. Vuelve a esa pantalla tras registrar cambios y antes de cambiar de teléfono. Si hay un conflicto de revisión, vuelve a sincronizar. Los datos sin cuenta permanecen separados hasta elegir Importar registros locales. Los respaldos antiguos se cargan desde Respaldo e importación. La eliminación de la cuenta borra sus archivos, su usuario de Supabase y su bitácora. Las copias sin cuenta, exportaciones y cachés de otros dispositivos se gestionan en cada dispositivo. El navegador conserva datos sin cifrado adicional. Cierra sesión en equipos compartidos. La cuota local incluye una copia de referencia para combinar cambios. Las fotos originales se guardan por separado y están sujetas al límite por archivo de Storage.

El índice de actividad es heurístico. Usa Astronomy Engine 2.1.19, pasos lunares de ±60 minutos, salida y puesta de ±30 minutos, fase y proximidad al amanecer y atardecer. Clasifica el máximo del día con umbrales de 60, 70 y 80 sobre 100. No representa una probabilidad. El GPS busca el sector más próximo del catálogo chileno. El huso se aproxima en el extremo sur. Los rangos ambientales de Open-Meteo dependen de la cobertura y del horizonte del proveedor. El nivel marino modelado incluye marea y otras variaciones. La radiación sirve como referencia de luz. El caudal de cuenca no es una medición del punto. No utilizar para navegación o seguridad.

Para pruebas adicionales ejecuta node test_sync.js, python3 test_27.py y node test_rls.mjs con @electric-sql/pglite instalado. La última prueba emula las tablas y funciones de Supabase sobre PostgreSQL local. No valida el servicio externo.

## Actualización desde 2.7 y administrador de FLYSEA 2.8

Si ya instalaste la base de 2.7, conserva los datos y ejecuta únicamente [upgrade-2.8.sql](upgrade-2.8.sql) en SQL Editor. En una instalación nueva sigue los pasos de arriba. La aplicación sigue en modo local si faltan los valores públicos de configuración.

1. Entra en FLYSEA mediante Google con la cuenta del administrador. Completa el nombre solicitado y comprueba el correo en Supabase → Authentication → Users. Copia el User UID de esa cuenta verificada.
2. En SQL Editor reemplaza el marcador con el UUID comprobado y ejecuta como propietario del proyecto.

```sql
insert into flysea_private.administrators(owner)
values ('UUID_DEL_ADMINISTRADOR'::uuid) on conflict do nothing;
```

3. Recarga Mi perfil y abre Administración. Comprueba también con otra cuenta que /admin.html rechace la consulta. El último acceso corresponde al último inicio de sesión registrado por Supabase. El estado se calcula a partir de la confirmación y suspensión. El total incluye cuentas pendientes y suspendidas y excluye las eliminadas. La página se vacía al ocultarse y vuelve a comprobar permisos cada minuto mientras está abierta.
4. Para revocar el permiso usa SQL Editor con el mismo UUID.

```sql
delete from flysea_private.administrators where owner='UUID_DEL_ADMINISTRADOR'::uuid;
```

Mantén flysea_private fuera de los esquemas expuestos por la API. Ninguna cuenta recibe permisos administrativos automáticamente. El panel no consulta bitácoras ni archivos. El nombre se asocia al UUID y se elimina al borrar la cuenta. Los datos locales anteriores siguen requiriendo una importación explícita para evitar atribuir registros de otro pescador en dispositivos compartidos.

Pruebas de esta versión con python3 test_28.py y node test_rls.mjs. El navegador usa respuestas simuladas y la prueba SQL utiliza tablas de autenticación de prueba. Repite las verificaciones en el proyecto real antes de habilitarlo para el público.
