// Producción: todos los títulos en curso con su estado. Tocar la insignia
// cambia el estado; tocar el título abre la idea.
import { estado, esProgramado, esPublicado, etiquetaEstado, claseEstado } from './estado.js';
import { h, fechaCorta, aFecha } from './util.js';
import { barraFiltros, pasaFiltro, filtro, renglon } from './inicio.js';
import { abrirSelectorEstado } from './estados.js';

const SECCIONES = [
  { titulo: 'Para grabar', es: (e) => e === 'Guion' },
  { titulo: 'Para editar', es: (e) => e === 'Grabado' },
  { titulo: 'Para programar', es: (e) => e === 'Editado' },
  { titulo: 'Programado', es: esProgramado, orden: 'fecha' },
  { titulo: 'Publicado (últimos 14 días)', es: esPublicado, reciente: true }
];

export function vistaProduccion() {
  const el = h('div', { class: 'pagina-lista' });
  function pintar() {
    const hace14 = Date.now() - 14 * 86400000;
    const ideas = estado().datos.ideas.filter(pasaFiltro);
    // Dentro de un proyecto se lee como calendario: por fecha planeada.
    const porFecha = Boolean(filtro.proyecto);
    const secciones = SECCIONES.map((s) => {
      let lista = ideas.filter((i) => s.es(i.estado));
      if (s.reciente) lista = lista.filter((i) => (aFecha(i.actualizada)?.getTime() || 0) >= hace14);
      lista.sort((a, b) => (s.orden === 'fecha' || (porFecha && !s.reciente))
        ? String(a.planeada || '9').localeCompare(String(b.planeada || '9'))
        : String(b.actualizada || '').localeCompare(String(a.actualizada || '')));
      if (!lista.length) return null;
      return h('section', { class: 'seccion' },
        h('h2', {}, s.titulo, h('span', { class: 'cuenta' }, String(lista.length))),
        h('div', { class: 'lista' }, lista.map((i) => renglon(i, insignia(i), i.planeada && !s.reciente ? fechaCorta(i.planeada) : (esProgramado(i.estado) ? 'Sin fecha' : '')))));
    }).filter(Boolean);
    el.replaceChildren(
      ...barraFiltros(pintar),
      ...(secciones.length ? secciones : [h('div', { class: 'vacio-grande' }, h('p', {}, 'Nada en producción.'), h('p', { class: 'nota' }, 'Abre una idea en «Ideas» y pásala a Guion.'))]));
  }
  pintar();
  return { el, refrescar: pintar };
}

export function insignia(i, completo = false) {
  return h('button', {
    type: 'button', class: 'insignia ' + claseEstado(i.estado), 'aria-label': `Estado: ${i.estado}. Cambiar`,
    onclick: (e) => { e.preventDefault(); e.stopPropagation(); abrirSelectorEstado(i.id); }
  }, completo ? (i.estado === 'Programado' ? 'Programado a mano' : i.estado === 'Publicado' ? 'Publicado a mano' : (i.estado || 'Idea')) : etiquetaEstado(i.estado));
}
