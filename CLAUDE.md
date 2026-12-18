# Publiku — ideas, calendario y publicación (antes «Contenido»)

**Publiku by KONEKTU** («¡publica!» en esperanto). Nombre, carpeta y marca
decididos con Rafael el 2026-12-17. Marca: `marca/BRAND_BOOK.md` y
`marca/marca.html` (violeta `#5B3FD9`, tinta `#1B1530`, lima `#C6F25A`, Inter;
ícono «la P que reproduce» con punto lima).

**Rumbo (2026-12-17):** primero para uso de Rafael y después para vender;
primero PWA y luego tiendas. Fases: (1) nombre, carpeta y marca ✔; (2) app real
con la misma lógica: la app prepara todo y el último paso de publicar es manual;
(3) cuando funcione perfecto, permisos de las redes (API de Meta y TikTok).

**Carpeta:** `D:\Konektu\Proyecto Publiku` (antes `D:\Konektu\contenido-app`, que
quedó como unión/junction a esta carpeta para no romper rutas viejas; se puede
borrar con `cmd /c rmdir "D:\Konektu\contenido-app"` cuando nada la use). El
archivo de configuración del PC sigue en `D:\Konektu\Llaves\contenido-app.json`,
la carpeta de Drive sigue llamándose «Contenido app - Videos» y la skill sigue
siendo `/contenido` (nombres internos, no se cambiaron para no romper nada).

**Rediseño para la calle (2026-12-17, aprobado por Rafael con maqueta):**
menú **Ideas** (solo estado Idea, `inicio.js`) · **Producción** (títulos por
sección —Para grabar, Para editar, Para programar, Programado, Publicado 14 días—
con insignia que abre el selector de estado, `produccion.js` + `estados.js`) ·
**Calendario** · **Más** (Métricas y Ajustes). La idea se abre **para leer**
(`detalle.js`: gancho y guion grandes, botones Grabar y Publicar, plegables de
textos, video y notas); el formulario va detrás de «Editar» y «Listo»/← guardan
lo escrito aunque el campo no haya perdido el foco. **Modo grabar**
(`grabar.js`): pantalla completa, gancho + guion por pasos (una línea del guion
= un paso), tocar derecha/izquierda avanza/retrocede, A−/A+ (se recuerda),
Wake Lock, «Ya lo grabé» → Grabado. **Estados de Metricool**: «Programado en
Metricool» y «Publicado en Metricool» (hoja, API, app y herramienta:
`programar … --metricool`, `estado <id> "<estado>"`); la limpieza de Drive cuenta
los dos «Publicado» (si no hay fechas por red usa `planeada` o `actualizada`).
**Hoja actualizada el 2026-12-18**: Rafael pegó el `Codigo.gs` nuevo, ejecutó
`configurar` y publicó versión nueva de la Web App (misma URL). Comprobado sin
escribir datos: la API acepta «Programado en Metricool» y rechaza estados
inventados.

**Enlaces directos (2026-12-17):** `contenido.mjs` imprime `https://publiku.konektu.co/#/idea/<id>`
en `nueva`, `ver`, `editar` y `programar`; la skill `/contenido` (ahora también
`/publiku`) confirma con `ver` que cada idea quedó en la hoja y reporta los
enlaces. Si la app abre el enlace de una idea que aún no tiene, sincroniza y la
muestra sola en cuanto llega (`detalle.js`).

**Metricool (2026-12-17, otro chat):** existe la skill global `/metricool` que
sube las piezas aprobadas a Metricool con `autoPublish` (Monety360: TikTok,
Instagram y página de Facebook) y pide no usar `contenido.mjs video` para eso.
Pendiente decidir con Rafael cómo se reparten Publiku y Metricool.

## Historia: «Contenido» — app personal de ideas y publicación

App personal de Rafael (uso propio, una sola persona) para anotar ideas de
contenido, llevarlas por estados y publicarlas en Instagram, TikTok y
Facebook desde el celular. **Costo cero** por regla: nada de servicios de
pago, nada de Firebase Storage, nada de scraping ni de automatizar las apps
de las redes. Los videos nunca se suben a un servidor: se quedan en el
celular (o en Drive como enlace de referencia).

Creada el 2026-12-16. Repo `geregius/publiku` (antes `geregius/contenido-app`; **público**, porque
GitHub Pages gratis lo exige; el código no guarda ningún secreto).

## Stack (decidido con Rafael el 2026-12-16)

| Pieza | Qué es |
|---|---|
| Datos | Hoja de Google Sheets en el Drive de Rafael (pestañas Marcas, Ideas, Metricas) |
| API | Google Apps Script ligado a la hoja, publicado como Web App: **Ejecutar como: yo · Acceso: cualquier usuario**. Archivo `apps-script/Codigo.gs` |
| App | PWA en HTML, CSS y JavaScript con módulos, **sin framework ni compilación**, en `app/` |
| Hosting | GitHub Pages con Actions (`.github/workflows/pages.yml` publica `app/`). Dirección: **https://publiku.konektu.co** (desde 2026-12-17; dominio personalizado de Pages, HTTPS obligatorio). La vieja `geregius.github.io/contenido-app` ya no existe |
| Subdominio | `publiku.konektu.co`, CNAME `publiku` → `geregius.github.io` en Spaceship (creado por Claude desde el Chrome de Rafael, con su autorización, 2026-12-17) |

Por qué no Firebase: la fase 2 (métricas diarias y publicación automática)
necesita tareas programadas; en Apps Script son gratis y en Firebase
exigirían Blaze + Cloud Scheduler, cuyo nivel gratuito ya está agotado.
Además Rafael quiere ver y editar las ideas en una hoja.

## Cómo funciona

- **Una sola acción en la API: `sync`.** La app manda `{token, accion:'sync', ops:[…]}`
  por POST con `Content-Type: text/plain` (evita la consulta previa de CORS,
  que Apps Script no atiende). La API aplica las operaciones en orden, bajo
  `LockService`, y devuelve todos los datos. Operaciones: `guardarIdea`
  (crea o actualiza; solo campos de la lista `EDITABLES`), `marcarPublicada`
  (fecha y enlace por red; si todas las redes de la idea tienen fecha, pasa a
  Publicado) y `guardarMetrica` (inserta o actualiza por `id_idea + red + fecha`).
- **Apps Script siempre responde HTTP 200**: el código va en el cuerpo
  (`{ok:false, error:401}` sin token válido; 429 tras 20 intentos fallidos
  en 15 minutos; 400 o 413 para peticiones malas).
- **Primero el teléfono**: todo se escribe en IndexedDB y en una cola; la cola
  sube cuando hay señal (al abrir, al volver a la app, al recuperar
  conexión o tocando la insignia de sincronización). Sirve para anotar sin
  señal manejando Uber.
- **Nunca usar `getLastRow()` ni `appendRow()` para saber dónde escribir**: en
  Sheets real cuentan las filas que solo tienen formato o listas desplegables
  (las columnas tienen validación hasta la fila 1000). Se usa `escribirFila_`
  (primera fila con la columna A vacía) y `leerFilas_(…).length` para saber si
  una pestaña está vacía. Pasó el 2026-12-17: no se cargaron los ejemplos.
  La hoja simulada ya imita ese comportamiento.
- **Ids** los crea la app (`I-aammdd-xxxxx`), así una idea anotada sin señal
  ya tiene id.
- **Fechas** como texto `aaaa-mm-dd hh:mm` en hora de Colombia; las
  columnas de Ideas están en formato texto para que Sheets no las convierta.
- **Publicar**: elegir red (se copia el copy + hashtags dentro del toque) →
  escoger video o fotos → `navigator.share({files})` → al volver, «¿Lo
  publicaste?». Plan B si el navegador no puede compartir archivos: botones
  que abren cada red. Hacen falta dos toques porque el navegador solo abre el
  menú de compartir justo después de un toque y escoger el archivo no cuenta.
- Los textos de la hoja entran al DOM siempre como texto (`h()` en
  `app/js/util.js`); nunca `innerHTML`.

## Estructura

```
apps-script/Codigo.gs        API + menú «Contenido» + configurar() que arma la hoja
apps-script/appsscript.json  zona horaria America/Bogota
app/index.html               cascarón, CSP, manifiesto
app/js/main.js               rutas, conexión (primera vez), ajustes, sincronización
app/js/estado.js             datos locales, cola, aplicarLocal (espejo de la API)
app/js/api.js                llamada a la Web App y validación de la dirección
app/js/almacen.js            IndexedDB
app/js/inicio.js             tablero por estado, filtros, «+ Idea»
app/js/detalle.js            detalle editable, copiar copys
app/js/publicar.js           flujo de publicar
app/js/calendario.js         semana por día y marca
app/js/metricas.js           formulario y lo mejor y lo peor del mes
app/sw.js                    service worker (red primero, copia si no responde en 3 s)
herramientas/servidor-local.mjs  sirve app/ y corre Codigo.gs REAL sobre una hoja simulada
docs/instalacion.md          pasos para crear la hoja y publicar la Web App
docs/pruebas.md              lista de pruebas en Android y iPhone
docs/revision-seguridad.md   reporte de la revisión de seguridad
```

## Proyecto y serie (2026-12-18)

Pedido de Rafael: ver el contenido **por proyecto** (la marca `konektu` agrupa
Konektu, Citu, Prospecta y los demás) y por serie.

- Dos columnas nuevas en Ideas, opcionales y de texto libre (máx. 60
  caracteres): **`proyecto`** y **`serie`**. Van **al final** de
  `COLUMNAS.Ideas` (después de `actualizada`) para que «Configurar hoja» las
  agregue sin mover las existentes. Están en `EDITABLES`.
- **App:** un solo filtro compartido por Ideas, Producción y Calendario
  (`filtro` y `barraFiltros` en `app/js/inicio.js`): fila de marcas y, debajo,
  fila de proyectos (solo los que existan en esa marca) y fila de series del
  proyecto elegido. Con un proyecto elegido, Producción ordena por fecha
  planeada. Cada renglón muestra proyecto y serie; el formulario de edición
  los pide con sugerencias de los ya usados.
- **Herramienta:** `nueva` y `editar` aceptan `proyecto` y `serie`;
  `ideas --proyecto x --serie y` filtra (sin distinguir mayúsculas). Si `nueva`
  no recibe proyecto, usa `--proyecto` o el nombre de la carpeta desde donde se
  anota (sin «Proyecto »).
- **Activo en la hoja real desde el 2026-12-18:** Rafael pegó el código, corrió `configurar` y publicó la versión nueva; las 39 ideas que había quedaron con proyecto (las 17 del calendario de Konektu, además con serie; la del piloto, en Citu).
- **Cómo se activó** (por si hay que repetirlo): pegar el
  `apps-script/Codigo.gs` nuevo, menú Publiku → Configurar hoja (agrega las
  columnas) e Implementar → Gestionar implementaciones → Nueva versión. Antes de
  eso la API descarta los dos campos sin avisar.

## Conexión con los demás proyectos (2026-12-17)

Pedido de Rafael: que todos sus proyectos anoten y programen ideas y
entreguen los videos editados a la app y a Drive, y que los videos se borren
de Drive después de publicados. Decisión: **una herramienta común + una regla
en el `CLAUDE.md` global**, no prompts por chat ni copias por proyecto.

- **`herramientas/contenido.mjs`**: CLI que usa la misma API (`sync`) que el
  celular. Comandos `conectar`, `marcas`, `ideas`, `ver`, `semana`, `nueva`,
  `editar`, `programar`, `video`, `enlazar`. Configuración (URL, token,
  carpeta) en `D:\Konektu\Llaves\contenido-app.json`, fuera de todo repo
  (`CONTENIDO_CONFIG` la cambia para pruebas). `nueva` usa las redes de la
  marca (las que tienen usuario en Marcas), agrega «Origen: <proyecto>» en
  notas y pasa a Programado si trae fecha. Avisa si la marca ya tiene otra
  pieza ese día.
- **Videos**: `video <id> <archivo>` copia a `<Mi unidad>\Contenido app - Videos\<id>__<texto>.mp4`
  (Google Drive para escritorio lo sube) y pregunta cada 20 s (máx. 8 min)
  con la operación `enlazarVideos` hasta que Drive lo tenga; entonces
  `video_drive` = enlace y la idea pasa a Editado si estaba antes.
- **Limpieza**: activador diario `tareaDiaria` (3 a. m., lo instala
  `configurar`; gratis) → `enlazarVideos_` + `limpiarVideos_`: manda a la
  papelera los archivos **de esa carpeta** cuya idea está Publicado hace
  `DIAS_ANTES_DE_BORRAR` = 2 días o más, vacía `video_drive` y lo anota en
  notas. La papelera de Drive los borra del todo a los 30 días. También desde
  el menú «Contenido → Enlazar videos y limpiar Drive ahora».
- **Permisos**: el script ahora usa DriveApp y ScriptApp, así que pide acceso
  a Drive (más amplio que solo la hoja). Solo toca la carpeta de videos.
- **Ejemplos**: se cargan una sola vez (propiedad `EJEMPLOS_CARGADOS`);
  `configurar` ya se puede volver a correr sin recargarlos.
- **Skill global `/contenido`** (`~/.claude/skills/contenido/SKILL.md`, 2026-12-17, pedido de Rafael: «una sola skill que yo le diga lo que debe usar y haga todo»): marca por proyecto, busca el último video en `D:\Konektu\Videos\<Proyecto>`, arma la idea desde `share-copy.txt`, revisa los textos con las reglas de la marca, programa en la próxima fecha libre y entrega el video.
- **Regla global**: sección «App Contenido» en `~/.claude/CLAUDE.md` (marcas
  por proyecto: los proyectos sin marca propia van como `konektu`). Las skills
  `monety-contenido`, `konektu-video` y `que-subo-hoy` tienen el paso de anotar
  la idea y entregar el video.

## Probar en local

`node herramientas/servidor-local.mjs` → http://localhost:5080 (el 5060 lo
bloquean los navegadores). En la app: dirección `http://localhost:5080/api`
y el token que imprime la consola (o fijarlo con la variable `TOKEN`).
`/__hoja` muestra la hoja simulada y `/__tarea-diaria` corre la tarea diaria.
El Drive simulado es una carpeta local (`CARPETA_DRIVE`, por defecto
`herramientas/.drive-local`, ignorada por git). Para probar la herramienta:
`CONTENIDO_CONFIG=<tmp>/cfg.json CONTENIDO_TOKEN=<token> node herramientas/contenido.mjs conectar --url http://localhost:5080/api --carpeta <carpeta>`. Desde Claude Code: launch `contenido-app`.

## Al cambiar código

- **Subir la versión** en `index.html` (`?v=`), en `sw.js` (`CACHE` y la
  lista `ARCHIVOS`) y en `VERSION` de `main.js`. El service worker toma la red
  primero, pero sin cambiar `CACHE` el celular puede quedarse con la copia vieja
  sin conexión.
- Si se agrega un archivo JS, sumarlo a `ARCHIVOS` en `sw.js`.
- Si cambia la API, cambiar también `aplicarLocal` en `estado.js` (es su espejo).
- **Apps Script no se actualiza con git**: después de editar `Codigo.gs` hay
  que pegarlo en el editor y hacer Implementar → Gestionar implementaciones →
  editar → Versión nueva (así la dirección `/exec` no cambia).

## Excepción de seguridad aceptada (2026-12-16)

La regla global dice «sin tokens en localStorage». Aquí el token de la API
vive en IndexedDB del teléfono porque una PWA sin servidor propio no tiene
otro lugar y Rafael lo pidió así. Defensas: CSP estricta sin scripts de
terceros, `referrer` desactivado, token de 256 bits que nunca va en la URL,
límite de intentos, botón «Olvidar token y datos», menú «Cambiar token» en
la hoja, y la dirección + token se escriben en el celular (el repo no los
tiene). Rafael aprobó el plan con esta excepción el 2026-12-16.

## Revisión de seguridad del inicio de sesión

**2026-12-16** (no hay login de usuarios; el «acceso» es el token):

1. Permisos en el servidor: **cumple**. `doPost` valida el token antes de tocar la hoja (`apps-script/Codigo.gs`, `doPost`); sin él responde 401. Probado.
2. Códigos y enlaces de verificación: **no aplica** (no hay).
3. Tokens en el cliente: **excepción aceptada** (ver arriba). Token en IndexedDB, nunca en el código ni en la URL.
4. Límite de intentos: **cumple**. 20 fallos en 15 min bloquean la API (`MAX_FALLOS`, CacheService). Probado: el intento 22 devuelve 429.
5. Contraseñas: **no aplica** (no hay contraseñas; el token es aleatorio de 256 bits).

Reporte completo de `revision-seguridad-entrega`: `docs/revision-seguridad.md`.

## Fase 2 (documentada, NO construida)

Pedido de Rafael para más adelante:

1. **Métricas automáticas diarias.** Un activador por tiempo de Apps Script
   (gratis) que cada día llame a la API de Meta (Instagram Graph API:
   insights de cada medio; Facebook Pages API) y a la API de TikTok (Display
   API, `video/query` con `view_count`, `like_count`, `comment_count`,
   `share_count`) y escriba en `Metricas` con `fuente = 'api'`, usando la misma
   clave `id_idea + red + fecha` que ya usa `guardarMetrica` (actualiza, no
   duplica). Para enlazar cada publicación con su idea sirven las columnas
   `url_ig`, `url_tt`, `url_fb` (de ahí sale el id del medio).
   Requisitos: cuenta de Instagram profesional vinculada a una página de
   Facebook, app en Meta for Developers con token de larga duración (60 días;
   renovarlo con el mismo activador), app en TikTok for Developers con Login
   Kit y Display API (el token de usuario se renueva con refresh token).
   Tokens en Propiedades del script, nunca en la hoja.
2. **Publicación automática en Instagram y Facebook** por la Graph API
   (Content Publishing: contenedor de medio + `media_publish`) desde la hoja.
   **Límite**: la API exige que el video esté en una **URL pública**; los
   videos hoy se quedan en el celular. Habría que decidir con Rafael dónde
   alojarlos gratis (p. ej. un enlace público temporal de Drive) antes de
   construirla. TikTok tiene su propia Content Posting API, con revisión de
   la app por parte de TikTok.

## Estado

- 2026-12-16: etapas 1 a 4 construidas y probadas en local (Chrome con
  simulación de celular, modo claro y oscuro): conexión, tablero, «+ Idea»,
  cola sin señal, detalle, estados, copiar, publicar (plan B, porque el
  navegador de prueba no comparte archivos), calendario y métricas. Revisión
  de seguridad hecha (apto con pendientes; ver reporte). Publicada en GitHub Pages.
- 2026-12-17: **instalada y conectada en el iPhone de Rafael**, guiado paso a
  paso. Hoja «Contenido» creada en su Drive (privada), script pegado con el
  arreglo de `escribirFila_`, Web App publicada (Ejecutar como: él · Cualquier
  usuario; la URL `/exec` responde 401 sin token), app instalada con «Agregar a
  inicio» y primera idea real guardada en la fila 2. Rafael borró las 4 ideas
  de ejemplo a propósito: **no volver a ejecutar `configurar`** salvo que él lo
  pida (recargaría los ejemplos). En iPhone la app instalada no comparte datos
  con Safari: hubo que conectar dos veces (normal).
- **Facebook por marca (2026-12-17):** Personal publica en su **perfil**
  (`@rafael.balaguera.2025`); KONEKTU y Monety360 tienen **página** (falta que
  Rafael anote el nombre en `fb_usuario`); Momentos de Honestidad **no tiene
  Facebook** (solo TikTok). Para publicar en una página se elige **Meta Business
  Suite** en el menú de compartir. Propuesto y aún no pedido: que el plan B
  de Facebook abra Business Suite para las marcas con página.
- 2026-12-17: **conexión con los proyectos en marcha en el Google real.**
  Script nuevo pegado y `configurar` ejecutado (permiso de Drive aceptado,
  carpeta «Contenido app - Videos» y tarea diaria creadas), dos versiones
  nuevas de la Web App (misma URL). Google Drive para escritorio instalado en
  `G:\Mi unidad`. Computador conectado con `contenido.mjs conectar` (lee URL y
  token del portapapeles porque la consola de Rafael no deja pegar). Prueba
  real: desde el proyecto Konektu se anotó `I-261216-g7dbk` «Regalo de Navidad:
  tu página web en 3 días» (IG y TT, 2026-12-17 19:00) y se entregó su video;
  se subió y quedó enlazado.
- **Token**: Rafael lo mostró en una captura del registro de ejecución y
  decidió **no cambiarlo**; pidió que nunca se le muestre ni se le dé a nadie,
  ni a él. Claude borró la captura. Nunca leer la ventana de PowerShell donde
  él lo escribe ni imprimir `contenido-app.json`.
- **Pendiente**: pruebas 3 y 6 a 14 de `docs/pruebas.md` en el iPhone
  (sobre todo compartir un video real, que solo se puede probar en el celular)
  y en Android si lo usa.
- Ideas de ejemplo: 4 (una por marca; el pedido decía 3 y una por marca, y
  son cuatro marcas). Tienen la nota «Ejemplo: bórrala cuando quieras».
- Usuarios de redes: solo KONEKTU tiene `@konektu.co` (IG y TikTok); los
  demás los llena Rafael en la pestaña Marcas. Colores propuestos, editables.
