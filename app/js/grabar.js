// Modo grabar: pantalla completa, fondo oscuro, letra grande. El gancho y
// el guion paso a paso; la pantalla no se apaga mientras está abierto.
import { ideaPorId, encolar, ESTADOS } from './estado.js';
import { h, aviso } from './util.js';

const CLAVE_TAMANO = 'publiku.tamanoGrabar';

function pasosDe(idea) {
  const pasos = [];
  if (String(idea.gancho || '').trim()) pasos.push({ etiqueta: 'Gancho', texto: idea.gancho.trim() });
  const lineas = String(idea.guion || '').split(/\r?\n/)
    .map((l) => l.replace(/^\s*(\d+[.)-]|[-•*])\s*/, '').trim())
    .filter(Boolean);
  lineas.forEach((texto) => pasos.push({ etiqueta: 'Guion', texto }));
  if (!pasos.length) pasos.push({ etiqueta: 'Idea', texto: idea.linea || idea.titulo || 'Sin guion todavía.' });
  return pasos;
}

export function abrirGrabar(id) {
  const idea = ideaPorId(id);
  if (!idea) return;
  const pasos = pasosDe(idea);
  let n = 0;
  let tamano = Number(localStorage.getItem(CLAVE_TAMANO)) || 30;
  let candado = null;

  const pedirPantalla = async () => {
    try { candado = await navigator.wakeLock?.request('screen'); } catch { candado = null; }
  };
  const alVolver = () => { if (document.visibilityState === 'visible') pedirPantalla(); };
  pedirPantalla();
  document.addEventListener('visibilitychange', alVolver);

  const etiqueta = h('p', { class: 'tp-etiqueta' });
  const texto = h('p', { class: 'tp-texto' });
  const siguiente = h('p', { class: 'tp-siguiente' });
  const anterior = h('button', { type: 'button', class: 'tp-btn', onclick: () => mover(-1) }, '‹ Anterior');
  const proximo = h('button', { type: 'button', class: 'tp-btn', onclick: () => mover(1) }, 'Siguiente ›');

  function pintar() {
    const p = pasos[n];
    const deGuion = pasos.filter((x) => x.etiqueta === 'Guion');
    etiqueta.textContent = p.etiqueta === 'Guion'
      ? `Paso ${deGuion.indexOf(p) + 1} de ${deGuion.length}`
      : p.etiqueta;
    texto.textContent = p.texto;
    texto.style.setProperty('font-size', tamano + 'px');
    siguiente.textContent = pasos[n + 1] ? 'Después: ' + pasos[n + 1].texto : '';
    anterior.disabled = n === 0;
    proximo.disabled = n === pasos.length - 1;
  }
  function mover(d) { n = Math.max(0, Math.min(pasos.length - 1, n + d)); pintar(); }
  function cambiarTamano(d) {
    tamano = Math.max(20, Math.min(56, tamano + d));
    localStorage.setItem(CLAVE_TAMANO, String(tamano));
    pintar();
  }
  function cerrar() {
    document.removeEventListener('visibilitychange', alVolver);
    candado?.release?.();
    capa.remove();
    document.body.classList.remove('con-grabar');
  }

  const capa = h('div', { class: 'teleprompter', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Modo grabar' },
    h('div', { class: 'tp-cab' },
      h('button', { type: 'button', class: 'tp-mini', onclick: cerrar }, '✕ Salir'),
      h('span', { class: 'tp-titulo' }, idea.titulo || ''),
      h('span', {},
        h('button', { type: 'button', class: 'tp-mini', 'aria-label': 'Letra más pequeña', onclick: () => cambiarTamano(-4) }, 'A−'),
        h('button', { type: 'button', class: 'tp-mini', 'aria-label': 'Letra más grande', onclick: () => cambiarTamano(4) }, 'A+'))),
    // Tocar la mitad derecha avanza; la izquierda retrocede.
    h('div', {
      class: 'tp-cuerpo', onclick: (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mover(e.clientX > r.left + r.width / 2 ? 1 : -1);
      }
    }, etiqueta, texto, siguiente),
    h('div', { class: 'tp-pie' },
      h('div', { class: 'dos' }, anterior, proximo),
      h('button', {
        type: 'button', class: 'btn grande lima', onclick: async () => {
          const actual = ideaPorId(id)?.estado || 'Idea';
          if (ESTADOS.indexOf(actual) < ESTADOS.indexOf('Grabado')) {
            await encolar({ op: 'guardarIdea', id, campos: { estado: 'Grabado' } });
            aviso('Grabado. Pasa a «Para editar».');
          } else {
            aviso('Listo.');
          }
          cerrar();
        }
      }, 'Ya lo grabé')));

  document.body.append(capa);
  document.body.classList.add('con-grabar');
  pintar();
}
