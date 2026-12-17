// Estado de la app: primero se escribe en el teléfono (al instante,
// también sin señal) y una cola envía los cambios a la hoja.
import { leer, guardar, borrarTodo } from './almacen.js';
import { sincronizarConHoja } from './api.js';
import { ahoraTexto } from './util.js';

export const ESTADOS = ['Idea', 'Guion', 'Grabado', 'Editado', 'Programado', 'Programado en Metricool',
  'Publicado', 'Publicado en Metricool', 'Descartado'];
export const esProgramado = (e) => e === 'Programado' || e === 'Programado en Metricool';
export const esPublicado = (e) => e === 'Publicado' || e === 'Publicado en Metricool';
/** Texto corto para las insignias. */
export function etiquetaEstado(e) {
  return { 'Programado en Metricool': 'En Metricool', 'Publicado en Metricool': 'Publicado · Metricool', Programado: 'A mano', Publicado: 'Publicado' }[e] || e || 'Idea';
}
/** Clase de color de la insignia. */
export function claseEstado(e) {
  if (e === 'Idea') return 'e-idea';
  if (e === 'Guion') return 'e-guion';
  if (e === 'Grabado' || e === 'Editado') return 'e-grabado';
  if (esProgramado(e)) return 'e-programado';
  if (esPublicado(e)) return 'e-publicado';
  return 'e-descartado';
}
export const FORMATOS = ['Carro 20 s', 'Carrusel', 'Historia', 'Reel'];
export const REDES = [
  { id: 'IG', k: 'ig', nombre: 'Instagram', abrir: 'https://www.instagram.com/' },
  { id: 'TT', k: 'tt', nombre: 'TikTok', abrir: 'https://www.tiktok.com/upload' },
  { id: 'FB', k: 'fb', nombre: 'Facebook', abrir: 'https://www.facebook.com/' }
];
export const redPorId = (id) => REDES.find((r) => r.id === id);

// Por si la primera sincronización aún no ha llegado.
const MARCAS_BASE = [
  { id: 'personal', nombre: 'Rafael Balaguera', color: '#5A6070', activa: true },
  { id: 'konektu', nombre: 'KONEKTU', color: '#1D9E75', activa: true },
  { id: 'monety360', nombre: 'Monety360', color: '#1E3A8A', activa: true },
  { id: 'honestidad', nombre: 'Momentos de Honestidad', color: '#534AB7', activa: true }
];

const st = {
  config: null,
  datos: { marcas: [], ideas: [], metricas: [] },
  cola: [],
  ultimaSync: null,
  sincronizando: false,
  error: null,
  errorCodigo: null
};
const oyentes = new Set();

export const estado = () => st;
export const suscribir = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
const avisar = () => oyentes.forEach((fn) => fn(st));

export async function iniciar() {
  st.config = (await leer('config')) || null;
  st.datos = (await leer('datos')) || st.datos;
  st.cola = (await leer('cola')) || [];
  st.ultimaSync = (await leer('ultimaSync')) || null;
}

async function persistir() {
  await guardar('datos', st.datos);
  await guardar('cola', st.cola);
  await guardar('ultimaSync', st.ultimaSync);
}

export async function conectar(config) {
  const r = await sincronizarConHoja(config, []);
  st.config = config;
  st.datos = r.datos;
  st.ultimaSync = Date.now();
  st.error = null;
  st.errorCodigo = null;
  await guardar('config', config);
  await persistir();
  navigator.storage?.persist?.();
  avisar();
}

export async function olvidar() {
  await borrarTodo();
  st.config = null;
  st.datos = { marcas: [], ideas: [], metricas: [] };
  st.cola = [];
  st.ultimaSync = null;
  avisar();
}

export function marcas() {
  const m = st.datos.marcas.length ? st.datos.marcas : MARCAS_BASE;
  return m.filter((x) => x.activa !== false);
}
export const marcaPorId = (id) => (st.datos.marcas.length ? st.datos.marcas : MARCAS_BASE).find((m) => m.id === id);
export const ideaPorId = (id) => st.datos.ideas.find((i) => i.id === id);

export async function encolar(op) {
  aplicarLocal(op);
  st.cola.push(op);
  await persistir();
  avisar();
  sincronizar();
}

/** Misma lógica que la hoja, para ver el cambio al instante. */
function aplicarLocal(op) {
  const ahora = ahoraTexto();
  if (op.op === 'guardarIdea') {
    let idea = ideaPorId(op.id);
    if (!idea) {
      idea = { id: op.id, creada: ahora, estado: 'Idea', redes: 'IG,TT,FB' };
      st.datos.ideas.push(idea);
    }
    Object.assign(idea, op.campos, { actualizada: ahora });
  } else if (op.op === 'marcarPublicada') {
    const idea = ideaPorId(op.id);
    if (!idea) return;
    const k = op.red.toLowerCase();
    idea['pub_' + k] = op.fecha || ahora;
    if (op.url) idea['url_' + k] = op.url;
    const redes = String(idea.redes || '').split(',').filter(Boolean);
    if (redes.length && redes.every((r) => idea['pub_' + r.toLowerCase()]) && !esPublicado(idea.estado)) idea.estado = 'Publicado';
    idea.actualizada = ahora;
  } else if (op.op === 'guardarMetrica') {
    const m = st.datos.metricas;
    const i = m.findIndex((x) => x.id_idea === op.id_idea && x.red === op.red && x.fecha === op.fecha);
    const fila = { id_idea: op.id_idea, red: op.red, fecha: op.fecha, fuente: 'manual', registrada: ahora };
    for (const n of ['vistas', 'likes', 'comentarios', 'compartidos', 'guardados']) {
      if (op[n] !== '' && op[n] != null) fila[n] = Number(op[n]);
      else if (i < 0) fila[n] = null;
    }
    if (i < 0) m.push(fila);
    else Object.assign(m[i], fila);
  }
}

let otraVez = false;
export async function sincronizar() {
  if (!st.config) return;
  if (st.sincronizando) { otraVez = true; return; }
  st.sincronizando = true;
  avisar();
  const enviadas = st.cola.slice(0, 200);
  try {
    const r = await sincronizarConHoja(st.config, enviadas);
    st.cola = st.cola.slice(enviadas.length);
    st.datos = r.datos;
    st.cola.forEach(aplicarLocal); // lo que llegó mientras tanto sigue visible
    st.ultimaSync = Date.now();
    const fallidas = (r.resultados || []).filter((x) => !x.ok);
    st.error = fallidas.length ? `${fallidas.length} cambio(s) no se guardaron: ${fallidas[0].mensaje}` : null;
    st.errorCodigo = null;
  } catch (e) {
    st.error = e.message;
    st.errorCodigo = e.codigo;
  } finally {
    st.sincronizando = false;
    await persistir();
    avisar();
  }
  if (otraVez || (st.cola.length && !st.error)) {
    otraVez = false;
    sincronizar();
  }
}
