// Ideas: solo lo anotado (estado «Idea»), en una lista simple, y «+ Idea».
import { estado, marcas, marcaPorId, encolar } from './estado.js';
import { h, colorSeguro, nuevoId, abrirHoja, aviso, fechaCorta } from './util.js';

// Un solo filtro para Ideas, Producción y Calendario: lo que eliges en una pestaña sigue en las otras.
export const filtro = { marca: '', proyecto: '', serie: '' };

const distintos = (lista, campo) => [...new Set(lista.map((i) => String(i[campo] || '').trim()).filter(Boolean))]
  .sort((a, b) => a.localeCompare(b, 'es'));

export function pasaFiltro(i) {
  return (!filtro.marca || i.marca === filtro.marca) &&
    (!filtro.proyecto || String(i.proyecto || '').trim() === filtro.proyecto) &&
    (!filtro.serie || String(i.serie || '').trim() === filtro.serie);
}

function chipsTexto(etiqueta, todos, valores, actual, alElegir) {
  return h('div', { class: 'filtros', role: 'group', 'aria-label': etiqueta }, [['', todos], ...valores.map((v) => [v, v])].map(([valor, texto]) => h('button', {
    type: 'button', class: 'chip chip-sec', 'aria-pressed': String(actual === valor), onclick: () => alElegir(valor)
  }, texto)));
}

/** Marca, y debajo proyecto y serie cuando las ideas los traen. */
export function barraFiltros(pintar) {
  const ideas = estado().datos.ideas.filter((i) => i.estado !== 'Descartado' && (!filtro.marca || i.marca === filtro.marca));
  const proyectos = distintos(ideas, 'proyecto');
  if (filtro.proyecto && !proyectos.includes(filtro.proyecto)) { filtro.proyecto = ''; filtro.serie = ''; }
  const series = filtro.proyecto ? distintos(ideas.filter((i) => String(i.proyecto || '').trim() === filtro.proyecto), 'serie') : [];
  if (filtro.serie && !series.includes(filtro.serie)) filtro.serie = '';
  return [
    chipsMarcas(filtro.marca, (id) => { filtro.marca = id; filtro.proyecto = ''; filtro.serie = ''; pintar(); }),
    proyectos.length ? chipsTexto('Proyecto', 'Todos los proyectos', proyectos, filtro.proyecto, (v) => { filtro.proyecto = v; filtro.serie = ''; pintar(); }) : null,
    series.length ? chipsTexto('Serie', 'Todas las series', series, filtro.serie, (v) => { filtro.serie = v; pintar(); }) : null
  ].filter(Boolean);
}

export function chipsMarcas(actual, alElegir) {
  return h('div', { class: 'filtros' }, [{ id: '', nombre: 'Todas' }, ...marcas()].map((m) => h('button', {
    type: 'button', class: 'chip', 'aria-pressed': String(actual === m.id), onclick: () => alElegir(m.id)
  }, m.id ? h('span', { class: 'punto', style: { '--c': colorSeguro(m.color) } }) : null, m.nombre)));
}

export function renglon(i, extra, subtitulo) {
  const m = marcaPorId(i.marca);
  return h('a', { class: 'renglon', href: '#/idea/' + encodeURIComponent(i.id) },
    h('span', { class: 'punto', style: { '--c': colorSeguro(m?.color) }, title: m?.nombre || i.marca }),
    h('span', { class: 'renglon-texto' }, i.titulo || i.linea || '(sin título)', pie(i, subtitulo)),
    extra || null);
}

/** Segunda línea del renglón: lo que pase la vista, más proyecto y serie (los que no estén ya filtrados). */
function pie(i, subtitulo) {
  const t = [subtitulo, filtro.proyecto ? '' : i.proyecto, filtro.serie ? '' : i.serie].map((x) => String(x || '').trim()).filter(Boolean).join(' · ');
  return t ? h('small', {}, t) : null;
}

export function vistaInicio() {
  const el = h('div', { class: 'pagina-lista' });
  function pintar() {
    const ideas = estado().datos.ideas
      .filter((i) => (i.estado || 'Idea') === 'Idea' && pasaFiltro(i))
      .sort((a, b) => String(b.creada).localeCompare(String(a.creada)));
    el.replaceChildren(
      ...barraFiltros(pintar),
      h('p', { class: 'resumen' }, ideas.length === 1 ? '1 idea por desarrollar' : `${ideas.length} ideas por desarrollar`),
      ideas.length
        ? h('div', { class: 'lista' }, ideas.map((i) => renglon(i, h('small', { class: 'renglon-dato' }, fechaCorta(i.creada).split(' · ')[0]))))
        : h('div', { class: 'vacio-grande' }, h('p', {}, 'Sin ideas sueltas.'), h('p', { class: 'nota' }, 'Anota la próxima con «+ Idea».')),
      h('button', { class: 'fab', type: 'button', onclick: () => abrirNuevaIdea() }, '+ Idea'));
  }
  pintar();
  return { el, refrescar: pintar };
}

const CLAVE_MARCA = 'contenido.ultimaMarca';

export function abrirNuevaIdea() {
  let marca = localStorage.getItem(CLAVE_MARCA) || marcas()[0]?.id;
  const { cerrar, cuerpo } = abrirHoja('Nueva idea');
  const texto = h('textarea', {
    rows: 3, maxlength: 500, enterkeyhint: 'done', class: 'texto-grande',
    placeholder: 'La idea en una línea (usa el micrófono del teclado)'
  });
  const error = h('p', { class: 'error', hidden: true });
  const botones = marcas().map((m) => h('button', {
    type: 'button', class: 'marca-btn', 'aria-pressed': String(m.id === marca),
    style: { '--c': colorSeguro(m.color) },
    onclick: (e) => {
      marca = m.id;
      for (const b of botones) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    }
  }, h('span', { class: 'punto' }), m.nombre));

  async function guardarIdea(otra) {
    const linea = texto.value.trim();
    if (!marca) { error.textContent = 'Escoge una marca.'; error.hidden = false; return; }
    if (!linea) { error.textContent = 'Escribe la idea.'; error.hidden = false; texto.focus(); return; }
    localStorage.setItem(CLAVE_MARCA, marca);
    await encolar({ op: 'guardarIdea', id: nuevoId(), campos: { marca, linea, titulo: linea.slice(0, 80) } });
    aviso('Idea guardada');
    if (otra) { texto.value = ''; texto.focus(); } else cerrar();
  }
  texto.addEventListener('input', () => { error.hidden = true; });
  texto.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); guardarIdea(false); } });

  cuerpo.append(
    h('div', { class: 'marcas-grid' }, botones),
    texto, error,
    h('button', { class: 'btn grande primario', type: 'button', onclick: () => guardarIdea(false) }, 'Guardar'),
    h('button', { class: 'btn', type: 'button', onclick: () => guardarIdea(true) }, 'Guardar y anotar otra'),
    h('p', { class: 'nota' }, 'Sin señal también se guarda: sube sola cuando vuelva.'));
  texto.focus();
}
