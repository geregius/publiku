// Calendario: ideas con fecha planeada en la semana, por día y marca.
import { estado, marcaPorId, etiquetaEstado } from './estado.js';
import { barraFiltros, pasaFiltro } from './inicio.js';
import { h, colorSeguro, aFecha, hora, nombreDia, rangoSemana, diaTexto } from './util.js';

const s = { base: new Date() };

export function vistaCalendario() {
  const el = h('div', { class: 'pagina pila' });

  function pintar() {
    const { inicio, texto } = rangoSemana(s.base);
    const hoy = diaTexto();
    const ideas = estado().datos.ideas.filter((i) => i.planeada && i.estado !== 'Descartado' && pasaFiltro(i));

    const dias = Array.from({ length: 7 }, (_, n) => {
      const d = new Date(inicio);
      d.setDate(d.getDate() + n);
      const clave = diaTexto(d);
      const delDia = ideas.filter((i) => String(i.planeada).slice(0, 10) === clave)
        .sort((a, b) => String(a.planeada).localeCompare(String(b.planeada)));
      return h('section', { class: 'dia' + (clave === hoy ? ' hoy' : '') },
        h('h2', {}, nombreDia(d), clave === hoy ? h('span', { class: 'chip-hoy' }, 'Hoy') : null),
        delDia.length ? delDia.map((i) => {
          const m = marcaPorId(i.marca);
          const f = aFecha(i.planeada);
          const conHora = /\d{2}:\d{2}$/.test(String(i.planeada));
          return h('a', { class: 'carta', href: '#/idea/' + encodeURIComponent(i.id) },
            h('span', { class: 'punto', style: { '--c': colorSeguro(m?.color) } }),
            h('span', { class: 'carta-texto' },
              h('strong', {}, i.titulo || i.linea || '(sin título)'),
              h('small', {}, [conHora ? hora(f) : 'Sin hora', m?.nombre, i.serie || i.proyecto, String(i.redes || '').replaceAll(',', ' '), etiquetaEstado(i.estado)].filter(Boolean).join(' · '))));
        }) : h('p', { class: 'vacio' }, 'Nada programado'));
    });

    const mover = (n) => { s.base = new Date(s.base); s.base.setDate(s.base.getDate() + n * 7); pintar(); };
    el.replaceChildren(
      h('div', { class: 'semana-nav' },
        h('button', { type: 'button', class: 'btn-icono', 'aria-label': 'Semana anterior', onclick: () => mover(-1) }, '‹'),
        h('strong', {}, texto),
        h('button', { type: 'button', class: 'btn-icono', 'aria-label': 'Semana siguiente', onclick: () => mover(1) }, '›'),
        h('button', { type: 'button', class: 'btn chico', onclick: () => { s.base = new Date(); pintar(); } }, 'Hoy')),
      ...barraFiltros(pintar),
      ...dias);
  }

  pintar();
  return { el, refrescar: pintar };
}
