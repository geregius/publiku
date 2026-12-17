# Instalación (una sola vez, unos 10 minutos)

## 1. Crear la hoja y pegar el script

1. Abre https://sheets.new con tu cuenta de Google y ponle de nombre **Contenido**.
2. Menú **Extensiones → Apps Script**. Se abre el editor.
3. Borra lo que trae `Código.gs` y pega todo el contenido de
   `apps-script/Codigo.gs` de este proyecto. Guarda (Ctrl+S).
4. Rueda de **Configuración del proyecto** (a la izquierda) → **Zona horaria**:
   `(GMT-05:00) Bogotá`.

## 2. Armar las pestañas

1. En el editor, arriba, elige la función **`configurar`** y toca **Ejecutar**.
2. Google pide permisos: **Revisar permisos** → tu cuenta → «Google no ha
   verificado esta app» → **Configuración avanzada** → **Ir a Contenido
   (no seguro)** → **Permitir**. Es normal: el script es tuyo y solo pide
   acceso a **esta** hoja.
3. Vuelve a la hoja: aparecen **Marcas**, **Ideas** (con 4 ejemplos) y
   **Metricas**. Borra la pestaña vacía «Hoja 1» si quieres.
4. Llena en **Marcas** los usuarios de Instagram, TikTok y Facebook de cada
   marca, y cambia los colores si quieres (formato `#RRGGBB`).
5. Recarga la hoja: aparece el menú **Contenido**. Con **Contenido → Ver token
   de la app** ves el token. No lo compartas.

## 3. Publicar la Web App

1. En el editor: **Implementar → Nueva implementación**.
2. Rueda junto a «Seleccionar tipo» → **Aplicación web**.
3. Descripción: `API Contenido`. **Ejecutar como: Yo**. **Quién tiene
   acceso: Cualquier usuario**. (Es necesario para que el celular llame sin
   iniciar sesión; lo que protege los datos es el token.)
4. **Implementar** → copia la **URL de la aplicación web** (termina en `/exec`).

## 4. Conectar el celular

1. Abre https://geregius.github.io/contenido-app/ en **Chrome (Android)** o
   **Safari (iPhone)**.
2. Pega la URL `/exec` y el token → **Conectar**.
3. Instálala:
   - Android: menú ⋮ → **Instalar app** (o «Agregar a la pantalla principal»).
   - iPhone: botón **Compartir** → **Agregar a inicio**.
4. Ábrela desde el ícono. Si anotas una idea sin señal, se sube sola después.

## Si algo cambia

- **Cambiar de celular o perderlo**: en la hoja, **Contenido → Cambiar token**.
  El celular viejo queda desconectado.
- **Actualizar el script** (cuando Claude cambie `Codigo.gs`): pega el
  código nuevo, guarda y ve a **Implementar → Gestionar implementaciones →
  lápiz → Versión: Nueva versión → Implementar**. Así la URL `/exec` no cambia.
- **«Demasiados intentos»**: tras 20 intentos con token equivocado la API se
  bloquea 15 minutos. Espera y revisa el token en Ajustes.

## 5. Conectar el computador (para que los proyectos anoten ideas y entreguen videos)

1. Instala **Google Drive para escritorio** (https://www.google.com/drive/download/)
   e inicia sesión con tu cuenta. Aparece una unidad (por ejemplo `G:`) con «Mi unidad».
2. Pega el `Codigo.gs` nuevo en el editor, guarda y ejecuta **`configurar`**
   (ya no recarga los ejemplos). Acepta el permiso nuevo de Drive. Crea la
   carpeta «Contenido app - Videos» y la tarea diaria.
3. **Implementar → Gestionar implementaciones → lápiz → Versión: Nueva
   versión → Implementar** (la URL `/exec` no cambia).
4. En PowerShell:
   `node "D:\Konektu\Proyecto Publiku\herramientas\contenido.mjs" conectar`
   y pega la URL `/exec` y el token cuando los pida. Guarda todo en
   `D:\Konektu\Llaves\contenido-app.json`.
