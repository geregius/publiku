// Publicar: 1) elegir red → se copia el copy con hashtags, 2) escoger el
// video de la galería, 3) menú de compartir del teléfono (Web Share API),
// 4) al volver: "¿Lo publicaste?". Plan B si no se pueden compartir archivos.
import { REDES, encolar, ideaPorId } from './estado.js';
import { h, copiar, abrirHoja, aviso } from './util.js';

export function abrirPublicar(ideaInicial, alTerminar) {
  const id = ideaInicial.id;
  const idea = () => ideaPorId(id) || ideaInicial;
  const redesIdea = () => {
    const r = String(idea().redes || '').split(',').filter(Boolean);
    return REDES.filter((x) => !r.length || r.includes(x.id));
  };

  const s = { red: null, copiado: null, texto: '', archivos: [], paso: 'red', salio: false };
  const alVolver = () => {
    if (document.visibilityState === 'visible' && s.salio && s.paso !== 'pregunta') {
      s.paso = 'pregunta';
      pintar();
    }
  };
  document.addEventListener('visibilitychange', alVolver);
  const { cerrar, cuerpo } = abrirHoja('Publicar', () => {
    document.removeEventListener('visibilitychange', alVolver);
    alTerminar?.();
  });

  function textoDe(red) {
    const i = idea();
    return [String(i['copy_' + red.k] || '').trim(), String(i.hashtags || '').trim()].filter(Boolean).join('\n\n');
  }

  async function elegirRed(red) {
    s.red = red;
    s.texto = textoDe(red);
    s.copiado = s.texto ? await copiar(s.texto) : false; // dentro del toque
    s.paso = 'video';
    pintar();
  }

  function pintar() {
    const partes = [];

    // a. Red
    partes.push(h('p', { class: 'paso' }, 'a. Elige la red'),
      h('div', { class: 'redes-grid' }, redesIdea().map((r) => {
        const hecha = idea()['pub_' + r.k];
        return h('button', {
          type: 'button', class: 'btn grande', 'aria-pressed': String(s.red?.id === r.id),
          onclick: () => elegirRed(r)
        }, r.nombre, hecha ? h('small', { class: 'ok' }, ' ✓ publicada') : null);
      })));

    if (s.red) {
      // b. Copy copiado
      if (!s.texto) {
        partes.push(h('p', { class: 'aviso-suave' }, `Esta idea no tiene copy de ${s.red.nombre} ni hashtags. Escríbelos en el detalle o publica sin texto.`));
      } else if (s.copiado) {
        partes.push(h('p', { class: 'confirmado' }, `✓ b. Copy de ${s.red.nombre} y hashtags copiados`),
          h('p', { class: 'vista-copy' }, s.texto.length > 140 ? s.texto.slice(0, 140) + '…' : s.texto));
      } else {
        const ta = h('textarea', { rows: 4, readonly: true, value: s.texto });
        partes.push(h('p', { class: 'aviso-suave' }, 'No pude copiar solo. Mantén presionado el texto y cópialo:'), ta);
      }
      partes.push(h('button', {
        type: 'button', class: 'btn chico', onclick: async () => aviso((await copiar(s.texto)) ? 'Copiado otra vez' : 'No se pudo copiar')
      }, 'Copiar otra vez'));
    }

    if (s.paso === 'video' || s.paso === 'compartir') {
      // c. Video
      const entrada = h('input', {
        type: 'file', accept: 'video/*,image/*', multiple: true, class: 'oculto',
        onchange: (e) => { s.archivos = [...e.target.files]; s.paso = s.archivos.length ? 'compartir' : 'video'; pintar(); }
      });
      const drive = String(idea().video_drive || '');
      partes.push(h('p', { class: 'paso' }, 'c. Escoge el video (o las fotos del carrusel)'),
        h('label', { class: 'btn grande' }, s.archivos.length ? cambiarTexto() : 'Escoger de la galería', entrada),
        /^https:\/\//i.test(drive) ? h('a', { class: 'btn chico', href: drive, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir el video en Drive para descargarlo') : null);
    }

    if (s.paso === 'compartir') {
      // d. Compartir
      const puede = !!(navigator.canShare && navigator.canShare({ files: s.archivos }));
      if (puede) {
        partes.push(h('p', { class: 'paso' }, `d. Comparte y elige ${s.red.nombre}. Allá pega el copy y publica.`),
          h('button', {
            type: 'button', class: 'btn grande primario', onclick: async () => {
              try {
                s.salio = true;
                await navigator.share({ files: s.archivos });
                s.paso = 'pregunta';
                pintar();
              } catch (e) {
                if (e.name === 'AbortError') { s.salio = false; return; }
                s.paso = 'planb';
                pintar();
              }
            }
          }, 'Compartir'));
      } else {
        s.paso = 'planb';
      }
    }

    if (s.red && s.paso !== 'pregunta') {
      // f. Plan B: abrir la red directo
      partes.push(h('details', { open: s.paso === 'planb' },
        h('summary', {}, s.paso === 'planb' ? 'Este navegador no deja compartir el video' : '¿No puedes compartir el video?'),
        h('p', {}, `El copy ya está copiado. Abre ${s.red.nombre}, sube el video desde allá y pega el texto.`),
        h('a', {
          class: 'btn grande', href: s.red.abrir, target: '_blank', rel: 'noopener noreferrer',
          onclick: () => { s.salio = true; }
        }, `Abrir ${s.red.nombre}`),
        h('button', { type: 'button', class: 'btn', onclick: () => { s.paso = 'pregunta'; pintar(); } }, 'Ya volví')));
    }

    if (s.paso === 'pregunta') {
      // e. ¿Lo publicaste?
      const enlace = h('input', { type: 'url', inputmode: 'url', placeholder: 'Pega el enlace (opcional)' });
      const error = h('p', { class: 'error', hidden: true });
      partes.push(h('div', { class: 'tarjeta pila pregunta' },
        h('h3', {}, `¿Lo publicaste en ${s.red.nombre}?`),
        enlace, error,
        h('div', { class: 'dos' },
          h('button', {
            type: 'button', class: 'btn grande primario', onclick: async () => {
              const url = enlace.value.trim();
              if (url && !/^https:\/\//i.test(url)) { error.textContent = 'El enlace debe empezar por https://'; error.hidden = false; return; }
              await encolar({ op: 'marcarPublicada', id, red: s.red.id, ...(url ? { url } : {}) });
              const faltan = redesIdea().filter((r) => !idea()['pub_' + r.k]);
              if (!faltan.length) { aviso('¡Publicada en todas sus redes!'); cerrar(); return; }
              aviso(`Guardado. Falta: ${faltan.map((r) => r.nombre).join(', ')}`);
              Object.assign(s, { red: null, copiado: null, texto: '', paso: 'red', salio: false });
              pintar();
            }
          }, 'Sí'),
          h('button', { type: 'button', class: 'btn grande', onclick: () => cerrar() }, 'Todavía no'))));
    }

    cuerpo.replaceChildren(...partes.filter(Boolean));
  }

  function cambiarTexto() {
    const n = s.archivos.length;
    const mb = s.archivos.reduce((t, f) => t + f.size, 0) / 1048576;
    return `${n === 1 ? s.archivos[0].name : n + ' archivos'} · ${mb.toFixed(1)} MB (cambiar)`;
  }

  pintar();
}
