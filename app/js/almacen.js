// Almacén local (IndexedDB): datos de la hoja, cola de cambios sin
// enviar y la conexión (dirección + token). Todo queda en este teléfono.
const BD = 'contenido';
const TABLA = 'kv';
let abierta;

function abrir() {
  abierta ??= new Promise((ok, mal) => {
    const r = indexedDB.open(BD, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(TABLA);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => mal(r.error);
  });
  return abierta;
}

async function tx(modo, fn) {
  const bd = await abrir();
  return new Promise((ok, mal) => {
    const t = bd.transaction(TABLA, modo);
    const r = fn(t.objectStore(TABLA));
    t.oncomplete = () => ok(r?.result);
    t.onerror = () => mal(t.error);
  });
}

export const leer = (k) => tx('readonly', (s) => s.get(k));
export const guardar = (k, v) => tx('readwrite', (s) => s.put(v, k));
export const borrarTodo = () => tx('readwrite', (s) => s.clear());
