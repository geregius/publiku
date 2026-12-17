// Utilidades sin dependencias. Todo el texto entra al DOM como texto
// (nunca innerHTML con datos), para que nada de la hoja ejecute código.

const PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'selected', 'multiple']);

export function h(tag, props, ...hijos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (PROPS.has(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of hijos.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

export function colorSeguro(c) {
  return /^#[0-9a-f]{6}$/i.test(String(c || '')) ? c : '#5A6070';
}

export function nuevoId() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const al = new Uint8Array(5);
  crypto.getRandomValues(al);
  const sufijo = Array.from(al, (b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
  return `I-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${sufijo}`;
}

const p2 = (n) => String(n).padStart(2, '0');

/** Fecha local como "aaaa-mm-dd hh:mm" (el formato de la hoja). */
export function ahoraTexto(d = new Date()) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

export function diaTexto(d = new Date()) {
  return ahoraTexto(d).slice(0, 10);
}

/** "aaaa-mm-dd hh:mm" → Date local (o null). */
export function aFecha(t) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(String(t || ''));
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
}

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function hora(d) {
  let h = d.getHours();
  const m = p2(d.getMinutes());
  const suf = h < 12 ? 'a. m.' : 'p. m.';
  h = h % 12 || 12;
  return `${h}:${m} ${suf}`;
}

export function fechaCorta(t) {
  const d = aFecha(t);
  if (!d) return '';
  const conHora = /\d{2}:\d{2}$/.test(String(t));
  return `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}${conHora ? ' · ' + hora(d) : ''}`;
}

export function nombreDia(d) {
  return `${DIAS[d.getDay()][0].toUpperCase()}${DIAS[d.getDay()].slice(1)} ${d.getDate()} ${MESES[d.getMonth()]}`;
}

export function rangoSemana(d) {
  const inicio = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  inicio.setDate(inicio.getDate() - ((inicio.getDay() + 6) % 7));
  const fin = new Date(inicio);
  fin.setDate(fin.getDate() + 6);
  return { inicio, fin, texto: `${inicio.getDate()} ${MESES[inicio.getMonth()]} – ${fin.getDate()} ${MESES[fin.getMonth()]}` };
}

export function numero(n) {
  return n == null || n === '' ? '—' : Number(n).toLocaleString('es-CO');
}

let temporizador;
export function aviso(texto, ms = 2600) {
  const t = document.getElementById('toast');
  t.textContent = texto;
  t.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { t.hidden = true; }, ms);
}

/** Copia al portapapeles. Debe llamarse dentro de un toque del usuario. */
export async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // Plan B para navegadores viejos.
    const ta = h('textarea', { value: texto, readonly: true, class: 'oculto-copia' });
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

const hojasAbiertas = new Set();
export function cerrarHojas() {
  for (const cerrar of [...hojasAbiertas]) cerrar();
}

/** Hoja inferior (bottom sheet). Devuelve { cerrar, cuerpo }. */
export function abrirHoja(titulo, alCerrar) {
  const capa = document.getElementById('capa');
  const cuerpo = h('div', { class: 'hoja-cuerpo' });
  const cerrar = () => {
    hojasAbiertas.delete(cerrar);
    fondo.remove();
    document.body.classList.remove('con-hoja');
    alCerrar?.();
  };
  const fondo = h('div', { class: 'fondo', onclick: (e) => { if (e.target === fondo) cerrar(); } },
    h('section', { class: 'hoja', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
      h('div', { class: 'hoja-cab' }, h('h2', {}, titulo),
        h('button', { class: 'btn-icono', type: 'button', 'aria-label': 'Cerrar', onclick: cerrar }, '✕')),
      cuerpo));
  capa.append(fondo);
  hojasAbiertas.add(cerrar);
  document.body.classList.add('con-hoja');
  return { cerrar, cuerpo };
}
