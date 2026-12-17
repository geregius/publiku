// Llamada a la Web App de Apps Script. El token va en el cuerpo (Apps
// Script no lee cabeceras) y nunca en la dirección. Content-Type
// text/plain evita la consulta previa de CORS, que Apps Script no atiende.

const MENSAJES = {
  400: 'La hoja no entendió la petición.',
  401: 'El token no coincide. Revísalo en Ajustes.',
  413: 'Demasiados cambios juntos. Intenta de nuevo.',
  429: 'Demasiados intentos con token equivocado. Espera 15 minutos.',
  500: 'La hoja no está configurada.'
};

export class ErrorApi extends Error {
  constructor(mensaje, codigo) {
    super(mensaje);
    this.codigo = codigo;
  }
}

export function direccionValida(texto) {
  try {
    const u = new URL(texto);
    if (u.protocol === 'https:' && u.hostname === 'script.google.com' &&
        /^\/(a\/[^/]+\/)?macros\/s\/[\w-]+\/exec$/.test(u.pathname) && !u.search) return true;
    // Solo para el servidor de pruebas en el mismo computador.
    if (u.origin === location.origin && ['localhost', '127.0.0.1'].includes(u.hostname) && u.pathname === '/api') return true;
  } catch { /* no es URL */ }
  return false;
}

export async function sincronizarConHoja({ url, token }, ops) {
  if (!direccionValida(url)) throw new ErrorApi('La dirección de la hoja no es válida.', 0);
  let resp;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token, accion: 'sync', ops }),
      redirect: 'follow',
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer'
    });
  } catch {
    throw new ErrorApi('Sin conexión con la hoja.', 0);
  }
  let j;
  try {
    j = await resp.json();
  } catch {
    throw new ErrorApi('La hoja respondió algo inesperado. Revisa la dirección y que esté publicada para «Cualquier usuario».', resp.status);
  }
  if (!j.ok) throw new ErrorApi(j.mensaje || MENSAJES[j.error] || 'Error en la hoja.', j.error);
  return j;
}
