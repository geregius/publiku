// Métricas: formulario rápido por publicación y lo mejor y lo peor del
// mes por marca. Por ahora se llenan a mano; la pestaña Metricas está
// lista para que un Apps Script las traiga solo (fase 2).
import { estado, REDES, redPorId, marcas, ideaPorId, encolar } from './estado.js';
import { h, colorSeguro, diaTexto, numero, aviso } from './util.js';

const CAMPOS = [
  ['vistas', 'Vistas'], ['likes', 'Likes'], ['comentarios', 'Comentarios'],
  ['compartidos', 'Compartidos'], ['guardados', 'Guardados']
];
const s = { mes: diaTexto().slice(0, 7), marca: '' };

export function vistaMetricas() {
  const ranking = h('div', { class: 'pila' });
  const el = h('div', { class: 'pagina pila' }, formulario(), ranking);

  function pintarRanking() {
    const mes = h('input', { type: 'month', value: s.mes, onchange: (e) => { s.mes = e.target.value || s.mes; pintarRanking(); } });
    const chips = h('div', { class: 'filtros' }, [{ id: '', nombre: 'Todas' }, ...marcas()].map((m) => h('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(s.marca === m.id),
      onclick: () => { s.marca = m.id; pintarRanking(); }
    }, m.id ? h('span', { class: 'punto', style: { '--c': colorSeguro(m.color) } }) : null, m.nombre)));

    // Última medición de cada publicación (idea + red) dentro del mes.
    const ultimas = new Map();
    for (const m of estado().datos.metricas) {
      if (String(m.fecha).slice(0, 7) !== s.mes) continue;
      const clave = m.id_idea + '|' + m.red;
      if (!ultimas.has(clave) || String(m.fecha) > String(ultimas.get(clave).fecha)) ultimas.set(clave, m);
    }
    const filas = [...ultimas.values()].map((m) => {
      const idea = ideaPorId(m.id_idea);
      const inter = ['likes', 'comentarios', 'compartidos', 'guardados'].reduce((t, k) => t + (Number(m[k]) || 0), 0);
      return { ...m, idea, marca: idea?.marca, tasa: m.vistas ? inter / m.vistas : null };
    });

    const secciones = marcas().filter((m) => !s.marca || m.id === s.marca).map((m) => {
      const propias = filas.filter((f) => f.marca === m.id).sort((a, b) => (Number(b.vistas) || 0) - (Number(a.vistas) || 0));
      const cuerpo = !propias.length
        ? [h('p', { class: 'vacio' }, 'Sin métricas este mes')]
        : [
            h('p', { class: 'etiqueta' }, 'Lo mejor'),
            tabla(propias.slice(0, 3)),
            propias.length > 3 ? [h('p', { class: 'etiqueta' }, 'Lo peor'), tabla(propias.slice(-3).reverse())] : null
          ];
      return h('section', { class: 'tarjeta pila' },
        h('h2', {}, h('span', { class: 'punto', style: { '--c': colorSeguro(m.color) } }), m.nombre,
          h('span', { class: 'cuenta' }, `${propias.length} publ.`)),
        cuerpo);
    });

    ranking.replaceChildren(
      h('div', { class: 'tarjeta pila' }, h('label', {}, 'Mes', mes), chips),
      ...secciones);
  }

  pintarRanking();
  return { el, refrescar: pintarRanking };
}

function tabla(filas) {
  return h('table', { class: 'tabla' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Publicación'), h('th', {}, 'Vistas'), h('th', {}, 'Interacción'))),
    h('tbody', {}, filas.map((f) => h('tr', {},
      h('td', {}, h('a', { href: '#/idea/' + encodeURIComponent(f.id_idea) }, f.idea?.titulo || f.idea?.linea || f.id_idea), ' ',
        h('small', {}, redPorId(f.red)?.id || f.red)),
      h('td', { class: 'num' }, numero(f.vistas)),
      h('td', { class: 'num' }, f.tasa == null ? '—' : (f.tasa * 100).toFixed(1) + ' %')))));
}

function formulario() {
  const ideas = () => {
    const todas = estado().datos.ideas.filter((i) => i.estado !== 'Descartado');
    const fechaPub = (i) => REDES.map((r) => String(i['pub_' + r.k] || '')).sort().pop() || '';
    return todas.sort((a, b) => fechaPub(b).localeCompare(fechaPub(a)) || String(b.creada).localeCompare(String(a.creada)));
  };
  const selIdea = h('select', { onchange: () => pintarRedes() },
    ideas().map((i) => h('option', { value: i.id }, (i.titulo || i.linea || i.id).slice(0, 60))));
  const selRed = h('select');
  function pintarRedes() {
    const i = ideaPorId(selIdea.value);
    const lista = String(i?.redes || '').split(',').filter(Boolean);
    const publicadas = REDES.filter((r) => i?.['pub_' + r.k]);
    const opciones = (publicadas.length ? publicadas : REDES.filter((r) => !lista.length || lista.includes(r.id)));
    selRed.replaceChildren(...opciones.map((r) => h('option', { value: r.id }, r.nombre)));
  }
  pintarRedes();
  const fecha = h('input', { type: 'date', value: diaTexto(), max: diaTexto() });
  const nums = Object.fromEntries(CAMPOS.map(([k]) => [k, h('input', { type: 'number', inputmode: 'numeric', min: 0, step: 1, placeholder: '0' })]));
  const error = h('p', { class: 'error', hidden: true });

  return h('form', {
    class: 'tarjeta pila',
    onsubmit: async (e) => {
      e.preventDefault();
      error.hidden = true;
      if (!selIdea.value) { error.textContent = 'No hay ideas para medir.'; error.hidden = false; return; }
      const valores = {};
      for (const [k, etiqueta] of CAMPOS) {
        const v = nums[k].value.trim();
        if (v !== '' && (!/^\d+$/.test(v))) { error.textContent = `${etiqueta}: escribe un número entero.`; error.hidden = false; return; }
        valores[k] = v;
      }
      if (CAMPOS.every(([k]) => valores[k] === '')) { error.textContent = 'Escribe al menos un número.'; error.hidden = false; return; }
      await encolar({ op: 'guardarMetrica', id_idea: selIdea.value, red: selRed.value, fecha: fecha.value || diaTexto(), ...valores });
      for (const k of Object.keys(nums)) nums[k].value = '';
      aviso('Métricas guardadas');
    }
  },
  h('h2', {}, 'Registrar métricas'),
  h('label', {}, 'Publicación', selIdea),
  h('div', { class: 'dos' }, h('label', {}, 'Red', selRed), h('label', {}, 'Fecha', fecha)),
  h('div', { class: 'tres' }, CAMPOS.map(([k, etiqueta]) => h('label', {}, etiqueta, nums[k]))),
  error,
  h('button', { class: 'btn grande primario', type: 'submit' }, 'Guardar'));
}
