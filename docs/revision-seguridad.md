# Revisión de seguridad antes de entrega — 2026-12-16

**Veredicto: apto con pendientes** (los pendientes los comprueba Rafael en
su cuenta de Google; no hay fallas críticas ni altas).

Alcance: `apps-script/Codigo.gs` (Web App, ejecuta como Rafael, acceso
«cualquier usuario») y la PWA estática de `app/` en GitHub Pages. Una sola
persona usa la app; los datos son ideas de contenido y métricas propias
(sin datos personales de terceros ni de menores).

## Hallazgos

| Severidad | Hallazgo | Evidencia | Arreglo propuesto |
|---|---|---|---|
| Media | El token de la API vive en el teléfono (IndexedDB) sin vencimiento | Pedido de Rafael; una PWA sin servidor no tiene otro lugar | Aceptado como excepción. Si se pierde el celular: «Contenido → Cambiar token». Defensas: CSP sin scripts de terceros, botón «Olvidar token y datos» |
| Media | El bloqueo por intentos es global: quien conozca la URL `/exec` puede bloquear la API 15 minutos mandando tokens malos | `MAX_FALLOS` en `doPost`; probado: con 21 intentos malos hasta el token correcto recibe 429 | Aceptable: la URL no está en el repo y la app sigue funcionando sin conexión (la cola sube después). Si pasa, cambiar la implementación genera otra URL |
| Baja | La URL `/exec` y el token viajan juntos en cada petición | Es el diseño de Apps Script (no lee cabeceras) | Van en el cuerpo por HTTPS, nunca en la URL; `referrerPolicy: no-referrer` |

Corregido durante la revisión:
- Los errores inesperados de Google ya no se devuelven a la app (podían
  mostrar detalles internos): ahora dicen «Error interno» y el detalle va al
  registro de ejecuciones (`falla_` / `err.publico` en `Codigo.gs`).
- Se agregó `@OnlyCurrentDoc`: el script solo pide permiso sobre esta hoja,
  no sobre todas las hojas de Drive.

## Verificado (con prueba contra `Codigo.gs` real sobre hoja simulada)

- Sin token, con GET o con token malo → `{ok:false,error:401}` sin tocar la hoja.
- 22.º intento tras 21 fallos → 429.
- Cuerpo que no es JSON → 400; más de 200 operaciones → 413 (código).
- Enlace `javascript:alert(1)` → rechazado («debe empezar por https://»), en la API y en la app.
- Id `../x` → rechazado. Operación desconocida (`borrarTodo`) → rechazada.
- Campos no editables (`id`, `creada`) → ignorados (lista `EDITABLES`).
- `+SUM(A1)` se guarda con apóstrofo delante: queda como texto, no fórmula (`protegerTexto_`).
- `<img src=x onerror=…>` como idea → se muestra como texto; no se crea ningún elemento ni corre código (probado en el navegador).
- Sin `innerHTML`, `eval` ni `new Function` en `app/` (búsqueda en el código).
- Sin tokens ni URL `/exec` en el repositorio (búsqueda en el código).
- CSP: `script-src 'self'`, `connect-src` solo a `script.google.com` y `script.googleusercontent.com`.
- Sin dependencias de terceros (no aplica `npm audit`).

## No verificable desde aquí (pasos para Rafael)

1. **La hoja no está compartida**: en la hoja → botón **Compartir** → debe
   decir «Restringido» y solo tu cuenta.
2. **La implementación**: Apps Script → Implementar → Gestionar
   implementaciones → debe decir «Ejecutar como: tú» y «Cualquier usuario».
   Si hay implementaciones viejas que no usas, archívalas.
3. **Los enlaces de Drive** que pegues en `video_drive`: la app no cambia su
   permiso; si un video es privado, déjalo restringido a tu cuenta.

## No aplica

Recuperación de contraseña, verificación en el login y contraseñas (no hay
login ni contraseñas), metadatos de fotos (no se suben fotos a ningún
servidor), IA, retención de datos de terceros y Ley 1581 (solo datos
propios), suplantación por correo (no envía correos).
