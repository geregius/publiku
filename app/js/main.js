import { iniciar, estado, suscribir, sincronizar, conectar, olvidar } from './estado.js';
import { direccionValida } from './api.js';
import { h, aviso, cerrarHojas } from './util.js';
import { vistaInicio, abrirNuevaIdea } from './inicio.js';
import { vistaProduccion } from './produccion.js';
import { vistaDetalle } from './detalle.js';
import { vistaCalendario } from './calendario.js';
import { vistaMetricas } from './metricas.js';

const VERSION = '2026-12-17e';
const $vista = document.getElementById('vista');
const $titulo = document.getElementById('titulo');
const $sync = document.getElementById('sync');
const $aviso = document.getElementById('aviso');
const $nav = document.getElementById('nav');

let actual = null; // { ruta, refrescar? }

function ruta() {
  const partes = location.hash.replace(/^#\/?/, '').split('/');
  return { nombre: partes[0] || 'inicio', param: decodeURIComponent(partes[1] || '') };
}

function pintar() {
  const st = estado();
  if (!st.config) {
    mostrar('Conectar', vistaConexion(), 'conexion');
    return;
  }
  const r = ruta();
  if (r.nombre === 'nueva') { // atajo del ícono: "+ Idea"
    history.replaceState(null, '', '#/');
    pintar();
    abrirNuevaIdea();
    return;
  }
  const vistas = {
    inicio: () => ['Ideas', vistaInicio()],
    produccion: () => ['Producción', vistaProduccion()],
    idea: () => ['Idea', vistaDetalle(r.param)],
    calendario: () => ['Calendario', vistaCalendario()],
    mas: () => ['Más', vistaMas()],
    metricas: () => ['Métricas', vistaMetricas()],
    ajustes: () => ['Ajustes', vistaAjustes()]
  };
  const [titulo, vista] = (vistas[r.nombre] || vistas.inicio)();
  mostrar(titulo, vista, r.nombre);
}

function mostrar(titulo, vista, nombre) {
  $titulo.textContent = titulo;
  $vista.replaceChildren(vista.el);
  actual = { nombre, refrescar: vista.refrescar };
  $nav.hidden = nombre === 'conexion';
  for (const a of $nav.querySelectorAll('a')) {
    const activa = { idea: 'produccion', metricas: 'mas', ajustes: 'mas' }[nombre] || nombre;
    if (a.dataset.ruta === activa) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
}

function pintarSync() {
  const st = estado();
  const pendientes = st.cola.length;
  let texto = 'Al día';
  let clase = 'ok';
  if (st.sincronizando) { texto = 'Guardando…'; clase = 'trabajando'; }
  else if (st.error && pendientes) { texto = `${pendientes} sin subir`; clase = 'mal'; }
  else if (st.error) { texto = 'Revisar'; clase = 'mal'; }
  else if (pendientes) { texto = `${pendientes} sin subir`; clase = 'pendiente'; }
  $sync.textContent = texto;
  $sync.className = 'sync ' + clase;
  $sync.hidden = !st.config;
  $aviso.hidden = !st.error;
  $aviso.textContent = st.error ? (navigator.onLine ? st.error : 'Sin señal: los cambios quedan en el teléfono y se suben solos.') : '';
}

// ── Pantalla de conexión (primera vez) ──────────────────────────────────────
function vistaConexion() {
  const url = h('input', { type: 'url', inputmode: 'url', autocomplete: 'off', placeholder: 'https://script.google.com/macros/s/…/exec' });
  const token = h('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: 'Pega el token' });
  const error = h('p', { class: 'error', hidden: true });
  const boton = h('button', { class: 'btn grande primario', type: 'submit' }, 'Conectar');
  const form = h('form', {
    class: 'tarjeta pila',
    onsubmit: async (e) => {
      e.preventDefault();
      error.hidden = true;
      const config = { url: url.value.trim(), token: token.value.trim() };
      if (!direccionValida(config.url)) return mostrarError('Esa no es la dirección de la Web App (termina en /exec).');
      if (config.token.length < 16) return mostrarError('El token es muy corto. Cópialo completo desde la hoja.');
      boton.disabled = true;
      boton.textContent = 'Conectando…';
      try {
        await conectar(config);
        aviso('Conectado');
        location.hash = '#/';
        pintar();
      } catch (err) {
        mostrarError(err.message);
      } finally {
        boton.disabled = false;
        boton.textContent = 'Conectar';
      }
    }
  },
  h('p', {}, 'Solo la primera vez. Encuentras los dos datos en la hoja: menú Publiku (antes «Contenido») → Ver token, y la dirección al implementar la Web App.'),
  h('label', {}, 'Dirección de la Web App', url),
  h('label', {}, 'Token', token),
  error, boton,
  h('p', { class: 'nota' }, 'El token se guarda solo en este teléfono. Si lo pierdes o cambias de celular, cámbialo en la hoja.'));
  function mostrarError(t) { error.textContent = t; error.hidden = false; }
  return { el: h('div', { class: 'pagina' }, form) };
}

// ── Más ─────────────────────────────────────────────────────────────────────
function vistaMas() {
  const enlace = (href, titulo, detalle) => h('a', { class: 'renglon grande', href },
    h('span', { class: 'renglon-texto' }, titulo, h('small', {}, detalle)), h('span', { class: 'flecha' }, '›'));
  return {
    el: h('div', { class: 'pagina pila' },
      h('div', { class: 'lista' },
        enlace('#/metricas', 'Métricas', 'Registrar números y lo mejor y lo peor del mes'),
        enlace('#/ajustes', 'Ajustes', 'Conexión, sincronizar, instalar, olvidar este teléfono')),
      h('p', { class: 'nota' }, `Publiku by KONEKTU · versión ${VERSION}`))
  };
}

// ── Ajustes ─────────────────────────────────────────────────────────────────
function vistaAjustes() {
  const st = estado();
  const host = (() => { try { return new URL(st.config.url).host; } catch { return '—'; } })();
  const ultima = st.ultimaSync ? new Date(st.ultimaSync).toLocaleString('es-CO') : 'nunca';
  const el = h('div', { class: 'pagina pila' },
    h('section', { class: 'tarjeta pila' },
      h('h2', {}, 'Conexión'),
      h('dl', { class: 'datos' },
        h('dt', {}, 'Hoja'), h('dd', {}, host),
        h('dt', {}, 'Token'), h('dd', {}, '••••' + st.config.token.slice(-4)),
        h('dt', {}, 'Última sincronización'), h('dd', {}, ultima),
        h('dt', {}, 'Cambios sin subir'), h('dd', {}, String(st.cola.length))),
      h('button', { class: 'btn', type: 'button', onclick: () => sincronizar() }, 'Sincronizar ahora')),
    botonInstalar(),
    h('section', { class: 'tarjeta pila' },
      h('h2', {}, 'Olvidar este teléfono'),
      h('p', {}, 'Borra el token y las ideas guardadas aquí. Las ideas siguen en la hoja.'),
      h('button', {
        class: 'btn peligro', type: 'button',
        onclick: async () => {
          const extra = st.cola.length ? ` Hay ${st.cola.length} cambio(s) sin subir que se perderán.` : '';
          if (!confirm('¿Olvidar el token y los datos de este teléfono?' + extra)) return;
          await olvidar();
          location.hash = '#/';
          pintar();
        }
      }, 'Olvidar token y datos')),
    h('p', { class: 'nota' }, `Publiku by KONEKTU · versión ${VERSION}`));
  return { el };
}

let eventoInstalar = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); eventoInstalar = e; });

function botonInstalar() {
  const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (instalada) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return h('section', { class: 'tarjeta pila' },
    h('h2', {}, 'Instalar en el celular'),
    ios
      ? h('p', {}, 'En Safari: botón Compartir → «Agregar a inicio».')
      : eventoInstalar
        ? h('button', { class: 'btn', type: 'button', onclick: async () => { eventoInstalar.prompt(); eventoInstalar = null; } }, 'Instalar app')
        : h('p', {}, 'En Chrome: menú ⋮ → «Instalar app» o «Agregar a la pantalla principal».'));
}

// ── Arranque ────────────────────────────────────────────────────────────────
// Cualquier error se muestra en pantalla: en el celular no hay consola.
window.addEventListener('error', (e) => aviso('Error: ' + (e.message || 'desconocido'), 9000));
window.addEventListener('unhandledrejection', (e) => aviso('Error: ' + (e.reason && e.reason.message || e.reason), 9000));

$sync.addEventListener('click', () => sincronizar());
window.addEventListener('hashchange', () => { cerrarHojas(); pintar(); });
window.addEventListener('online', () => sincronizar());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') sincronizar();
});
document.addEventListener('nueva-idea', () => abrirNuevaIdea());

suscribir(() => {
  pintarSync();
  if (!estado().config && actual?.nombre !== 'conexion') pintar();
  else actual?.refrescar?.();
});

await iniciar();
pintar();
pintarSync();
sincronizar();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js');
}
