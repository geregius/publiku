// Detalle de una idea. Se abre para LEER (gancho y guion grandes, Grabar y
// Publicar a la mano); el formulario completo queda detrás de «Editar».
import { FORMATOS, REDES, marcas, ideaPorId, encolar, sincronizar, esProgramado, estado } from './estado.js';
import { h, colorSeguro, copiar, aviso, fechaCorta } from './util.js';
import { abrirPublicar } from './publicar.js';
import { abrirGrabar } from './grabar.js';
import { insignia } from './produccion.js';

export function vistaDetalle(id) {
  const idea = ideaPorId(id);
  if (!idea) {
    // Puede ser una idea recién creada desde el computador que aún no llega:
    // se sincroniza y, en cuanto aparece, se muestra sola.
    sincronizar();
    return {
      el: h('div', { class: 'pagina pila' },
        h('p', {}, 'Buscando la idea en la hoja…'),
        h('p', { class: 'nota' }, 'Si no aparece en unos segundos, toca la insignia de arriba para sincronizar.'),
        h('a', { class: 'btn', href: '#/' }, 'Volver a las ideas')),
      refrescar: () => { if (ideaPorId(id)) window.dispatchEvent(new HashChangeEvent('hashchange')); }
    };
  }

  // Tras cada sincronización llegan objetos nuevos: siempre leer el actual.
  const I = () => ideaPorId(id) || idea;
  const guardarCampo = (campo, valor) => {
    if (String(I()[campo] ?? '') === String(valor)) return;
    encolar({ op: 'guardarIdea', id, campos: { [campo]: valor } });
  };

  let modo = 'lectura';
  const pendientes = new Map();
  const cont = h('div', { class: 'pagina pila detalle' });
  const pintar = () => {
    cont.replaceChildren(...(modo === 'lectura'
      ? lectura(id, I, () => { modo = 'edicion'; pintar(); window.scrollTo(0, 0); })
      : edicion(id, I, guardarCampo, pendientes, () => {
          // Guarda todo lo escrito, aunque el campo no haya perdido el foco.
          for (const [campo, valor] of pendientes) guardarCampo(campo, valor);
          pendientes.clear();
          modo = 'lectura'; pintar(); window.scrollTo(0, 0);
        })));
  };
  pintar();
  return { el: cont, refrescar: () => { if (modo === 'lectura') pintar(); } };
}

function lectura(id, I, alEditar) {
  const i = I();
  const m = marcas().find((x) => x.id === i.marca);
  const volver = (i.estado || 'Idea') === 'Idea' ? '#/' : '#/produccion';
  const redes = REDES.filter((r) => String(i.redes || '').split(',').includes(r.id));
  const conHashtags = (t) => [String(t || '').trim(), String(i.hashtags || '').trim()].filter(Boolean).join('\n\n');
  const bloqueCopy = (r) => {
    const t = String(i['copy_' + r.k] || '').trim();
    return h('div', { class: 'copy' },
      h('div', { class: 'etiqueta-fila' }, h('strong', {}, r.nombre),
        h('button', { type: 'button', class: 'btn chico', onclick: async () => aviso((await copiar(conHashtags(t))) ? 'Copiado con hashtags' : 'No se pudo copiar') }, 'Copiar')),
      h('p', { class: t ? 'texto-largo' : 'nota' }, t || 'Sin copy todavía.'));
  };
  const publicado = redes.filter((r) => i['pub_' + r.k]);
  return [
    h('div', { class: 'detalle-cab' },
      h('a', { href: volver, class: 'btn-icono', 'aria-label': 'Volver' }, '←'),
      h('span', { class: 'punto', style: { '--c': colorSeguro(m?.color) } }),
      h('span', { class: 'nota cab-marca' }, m?.nombre || i.marca),
      insignia(i, true)),
    h('h2', { class: 'titulo-idea' }, i.titulo || i.linea || '(sin título)'),
    h('p', { class: 'nota' }, [i.proyecto, i.serie, i.formato, redes.map((r) => r.nombre).join(' · '),
      esProgramado(i.estado) && i.planeada ? fechaCorta(i.planeada) : ''].filter(Boolean).join(' · ')),
    h('div', { class: 'dos' },
      h('button', { type: 'button', class: 'btn grande primario', onclick: () => abrirGrabar(id) }, '● Grabar'),
      h('button', {
        type: 'button', class: 'btn grande lima', onclick: () => {
          try { abrirPublicar(I()); } catch (err) { aviso('No se pudo abrir Publicar: ' + (err && err.message || err), 9000); }
        }
      }, 'Publicar')),
    i.gancho ? h('section', { class: 'lectura' }, h('p', { class: 'etiqueta' }, 'Gancho'), h('p', { class: 'gancho' }, i.gancho)) : null,
    h('section', { class: 'lectura' }, h('p', { class: 'etiqueta' }, 'Guion'),
      i.guion ? h('p', { class: 'guion' }, i.guion)
        : h('p', { class: 'nota' }, i.linea ? `Idea: ${i.linea}` : 'Sin guion todavía.', ' ',
            h('button', { type: 'button', class: 'enlace', onclick: alEditar }, 'Escribirlo'))),
    h('details', { class: 'plegable' }, h('summary', {}, 'Textos para publicar'),
      redes.map(bloqueCopy),
      h('div', { class: 'copy' }, h('div', { class: 'etiqueta-fila' }, h('strong', {}, 'Hashtags'),
        h('button', { type: 'button', class: 'btn chico', onclick: async () => aviso((await copiar(String(i.hashtags || ''))) ? 'Copiado' : 'No se pudo copiar') }, 'Copiar')),
        h('p', { class: i.hashtags ? 'texto-largo' : 'nota' }, i.hashtags || 'Sin hashtags.'))),
    h('details', { class: 'plegable' }, h('summary', {}, 'Video y publicación'),
      /^https:\/\//i.test(String(i.video_drive || '')) ? h('a', { class: 'btn', href: i.video_drive, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir el video en Drive') : h('p', { class: 'nota' }, 'Sin video enlazado.'),
      redes.map((r) => h('p', { class: i['pub_' + r.k] ? 'ok' : 'nota' }, `${r.nombre}: ${i['pub_' + r.k] ? 'publicado ' + fechaCorta(i['pub_' + r.k]) : 'sin publicar'}`)),
      publicado.length ? null : null),
    i.notas ? h('details', { class: 'plegable' }, h('summary', {}, 'Notas'), h('p', { class: 'texto-largo' }, i.notas)) : null,
    h('button', { type: 'button', class: 'btn grande', onclick: alEditar }, 'Editar')
  ].filter(Boolean);
}

function edicion(id, I, guardarCampo, pendientes, alTerminar) {
  const idea = I();
  // Tras cada sincronización llegan objetos nuevos: siempre leer el actual.

  const texto = (campo, etiqueta, opciones = {}) => {
    const props = {
      value: idea[campo] ?? '', maxlength: 5000,
      onchange: (e) => { pendientes.delete(campo); guardarCampo(campo, e.target.value.trim()); },
      oninput: (e) => pendientes.set(campo, e.target.value.trim()),
      ...opciones.props
    };
    const control = opciones.area ? h('textarea', { rows: opciones.filas || 3, ...props }) : h('input', { type: 'text', ...props });
    const cab = opciones.copiar
      ? h('span', { class: 'etiqueta-fila' }, etiqueta,
          h('span', { class: 'cuenta-car' }, `${String(control.value).length} car.`),
          h('button', {
            type: 'button', class: 'btn chico', onclick: async () => {
              const t = opciones.copiar(control.value);
              aviso((await copiar(t)) ? 'Copiado' : 'No se pudo copiar');
            }
          }, 'Copiar'))
      : etiqueta;
    if (opciones.copiar) control.addEventListener('input', () => { cab.querySelector('.cuenta-car').textContent = `${control.value.length} car.`; });
    return h('label', {}, cab, control);
  };

  const conHashtags = (t) => [t.trim(), String(document.getElementById('hashtags')?.value || idea.hashtags || '').trim()].filter(Boolean).join('\n\n');

  // Sugerencias con lo que ya se ha usado, para no escribir el mismo proyecto de dos maneras.
  const sugerencias = (idLista, campo) => h('datalist', { id: idLista },
    [...new Set(estado().datos.ideas.map((x) => String(x[campo] || '').trim()).filter(Boolean))].sort().map((v) => h('option', { value: v })));

  const marca = h('select', { onchange: (e) => { guardarCampo('marca', e.target.value); pintarCabecera(); } },
    marcas().map((m) => h('option', { value: m.id, selected: m.id === idea.marca }, m.nombre)));
  const formato = h('select', { onchange: (e) => guardarCampo('formato', e.target.value) },
    h('option', { value: '' }, '—'),
    FORMATOS.map((f) => h('option', { value: f, selected: f === idea.formato }, f)));

  const redesActuales = () => String(I().redes || '').split(',').filter(Boolean);
  const chipsRedes = h('div', { class: 'filtros' });
  const pintarRedes = () => chipsRedes.replaceChildren(...REDES.map((r) => h('button', {
    type: 'button', class: 'chip', 'aria-pressed': String(redesActuales().includes(r.id)),
    onclick: () => {
      const actuales = redesActuales();
      const nuevas = actuales.includes(r.id) ? actuales.filter((x) => x !== r.id) : [...actuales, r.id];
      guardarCampo('redes', REDES.map((x) => x.id).filter((x) => nuevas.includes(x)).join(','));
      pintarRedes();
      pintarPublicaciones();
    }
  }, r.nombre)));
  pintarRedes();

  const planeada = h('input', {
    type: 'datetime-local', value: String(idea.planeada || '').replace(' ', 'T').slice(0, 16),
    onchange: (e) => guardarCampo('planeada', e.target.value ? e.target.value.replace('T', ' ') : '')
  });

  const video = h('input', {
    type: 'url', inputmode: 'url', placeholder: 'https://drive.google.com/…', value: idea.video_drive || '',
    onchange: (e) => {
      const v = e.target.value.trim();
      if (v && !/^https:\/\//i.test(v)) { aviso('El enlace debe empezar por https://'); return; }
      guardarCampo('video_drive', v);
    }
  });

  const publicaciones = h('div', { class: 'pila' });
  function pintarPublicaciones() {
    const redes = redesActuales();
    publicaciones.replaceChildren(...(redes.length ? REDES.filter((r) => redes.includes(r.id)).map((r) => {
      const fecha = I()['pub_' + r.k];
      const url = I()['url_' + r.k];
      return h('div', { class: 'pub-fila' },
        h('strong', {}, r.nombre),
        h('span', { class: fecha ? 'ok' : 'nota' }, fecha ? 'Publicado ' + fechaCorta(fecha) : 'Sin publicar'),
        h('input', {
          type: 'url', inputmode: 'url', placeholder: 'Enlace de la publicación', value: url || '',
          'aria-label': 'Enlace en ' + r.nombre,
          onchange: (e) => {
            const v = e.target.value.trim();
            if (v && !/^https:\/\//i.test(v)) { aviso('El enlace debe empezar por https://'); return; }
            guardarCampo('url_' + r.k, v);
          }
        }),
        url && /^https:\/\//i.test(url) ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'btn chico' }, 'Abrir') : null,
        fecha ? h('button', {
          type: 'button', class: 'btn chico', onclick: () => {
            if (!confirm(`¿Quitar la fecha de publicación en ${r.nombre}?`)) return;
            guardarCampo('pub_' + r.k, '');
            pintarPublicaciones();
          }
        }, 'Quitar fecha') : null);
    }) : [h('p', { class: 'nota' }, 'Elige al menos una red.')]));
  }
  pintarPublicaciones();

  const cabecera = h('div', { class: 'detalle-cab' });
  function pintarCabecera() {
    const m = marcas().find((x) => x.id === I().marca);
    cabecera.replaceChildren(
      h('button', { type: 'button', class: 'btn-icono', 'aria-label': 'Terminar de editar', onclick: alTerminar }, '←'),
      h('span', { class: 'punto', style: { '--c': colorSeguro(m?.color) } }),
      h('span', { class: 'nota' }, `${m?.nombre || I().marca} · ${id}`));
  }
  pintarCabecera();

  return [
    cabecera,
    h('section', { class: 'tarjeta pila' },
      texto('titulo', 'Título', { props: { maxlength: 200 } }),
      texto('linea', 'La idea en una línea', { area: true, filas: 2 }),
      h('div', { class: 'dos' },
        texto('proyecto', 'Proyecto', { props: { maxlength: 60, list: 'lista-proyectos', placeholder: 'Konektu, Citu…', autocomplete: 'off' } }),
        texto('serie', 'Serie', { props: { maxlength: 60, list: 'lista-series', placeholder: 'Opcional', autocomplete: 'off' } })),
      sugerencias('lista-proyectos', 'proyecto'), sugerencias('lista-series', 'serie'),
      texto('gancho', 'Gancho', { area: true, filas: 2 }),
      texto('guion', 'Guion', { area: true, filas: 6 }),
      h('div', { class: 'dos' }, h('label', {}, 'Marca', marca), h('label', {}, 'Formato', formato)),
      h('div', {}, h('span', { class: 'etiqueta' }, 'Redes'), chipsRedes),
      h('label', {}, 'Fecha y hora planeadas', planeada)),
    h('section', { class: 'tarjeta pila' },
      h('h2', {}, 'Textos para publicar'),
      texto('copy_ig', 'Copy de Instagram', { area: true, filas: 4, copiar: conHashtags }),
      texto('copy_tt', 'Copy de TikTok', { area: true, filas: 3, copiar: conHashtags }),
      texto('copy_fb', 'Copy de Facebook', { area: true, filas: 4, copiar: conHashtags }),
      texto('hashtags', 'Hashtags', { area: true, filas: 2, props: { id: 'hashtags' }, copiar: (t) => t.trim() }),
      h('p', { class: 'nota' }, '«Copiar» en cada copy incluye los hashtags.')),
    h('section', { class: 'tarjeta pila' },
      h('h2', {}, 'Video y publicaciones'),
      h('label', {}, 'Enlace del video en Drive (opcional)', video),
      publicaciones),
    h('section', { class: 'tarjeta pila' },
      texto('notas', 'Notas', { area: true, filas: 3 })),
    h('button', { type: 'button', class: 'btn grande primario', onclick: alTerminar }, 'Listo')];

}
