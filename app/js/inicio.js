// Inicio: tablero por estado, filtros y "+ Idea" rápido.
import { estado, ESTADOS, REDES, marcas, marcaPorId, encolar } from './estado.js';
import { h, colorSeguro, nuevoId, fechaCorta, abrirHoja, aviso } from './util.js';

const filtros = { marca: '', red: '', descartadas: false };

export function vistaInicio() {
  const el = h('div', { class: 'inicio' });
  let scrollTablero = 0;

  function pintar() {
    const tablero = el.querySelector('.tablero');
    if (tablero) scrollTablero = tablero.scrollLeft;
    const ideas = estado().datos.ideas.filter((i) =>
      (!filtros.marca || i.marca === filtros.marca) &&
      (!filtros.red || String(i.redes || '').split(',').includes(filtros.red)));

    const chipsMarca = [{ id: '', nombre: 'Todas' }, ...marcas()].map((m) =>
      h('button', {
        type: 'button', class: 'chip', 'aria-pressed': String(filtros.marca === m.id),
        onclick: () => { filtros.marca = m.id; pintar(); }
      }, m.id ? h('span', { class: 'punto', style: { '--c': colorSeguro(m.color) } }) : null, m.nombre));
    const chipsRed = [{ id: '', nombre: 'Todas las redes' }, ...REDES].map((r) =>
      h('button', {
        type: 'button', class: 'chip', 'aria-pressed': String(filtros.red === r.id),
        onclick: () => { filtros.red = r.id; pintar(); }
      }, r.id || r.nombre));

    const columnas = ESTADOS.filter((e) => e !== 'Descartado' || filtros.descartadas).map((e) => {
      const lista = ideas.filter((i) => i.estado === e)
        .sort((a, b) => String(a.planeada || '9').localeCompare(String(b.planeada || '9')) || String(b.creada).localeCompare(String(a.creada)));
      return h('section', { class: 'columna', 'aria-label': e },
        h('h2', {}, e, h('span', { class: 'cuenta' }, String(lista.length))),
        lista.length ? lista.map(tarjeta) : h('p', { class: 'vacio' }, 'Nada aquí'));
    });

    const nuevo = h('div', {},
      h('div', { class: 'filtros' }, chipsMarca),
      h('div', { class: 'filtros' }, chipsRed,
        h('button', {
          type: 'button', class: 'chip', 'aria-pressed': String(filtros.descartadas),
          onclick: () => { filtros.descartadas = !filtros.descartadas; pintar(); }
        }, 'Descartadas')),
      h('div', { class: 'tablero' }, columnas),
      h('button', { class: 'fab', type: 'button', onclick: () => abrirNuevaIdea() }, '+ Idea'));
    el.replaceChildren(nuevo);
    el.querySelector('.tablero').scrollLeft = scrollTablero;
  }

  pintar();
  return { el, refrescar: pintar };
}

function tarjeta(i) {
  const m = marcaPorId(i.marca);
  return h('a', { class: 'carta', href: '#/idea/' + encodeURIComponent(i.id) },
    h('span', { class: 'punto', style: { '--c': colorSeguro(m?.color) }, title: m?.nombre || i.marca }),
    h('span', { class: 'carta-texto' },
      h('strong', {}, i.titulo || i.linea || '(sin título)'),
      h('small', {}, [i.formato, i.redes ? String(i.redes).replaceAll(',', ' ') : '', i.planeada ? fechaCorta(i.planeada) : '']
        .filter(Boolean).join(' · '))));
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
