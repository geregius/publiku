#!/usr/bin/env node
// Herramienta común para que cualquier proyecto (y cualquier chat de Claude)
// anote ideas, las programe y entregue videos a la app Contenido.
// Usa la misma API que el celular, así que valida todo igual.
//
//   node "D:\Konektu\Proyecto Publiku\herramientas\contenido.mjs" <comando> …
//
// Comandos:
//   conectar                         pide URL /exec y token (una vez) y detecta la carpeta de Drive
//   marcas                           marcas y sus redes
//   ideas [--marca m] [--estado e] [--proyecto p] [--serie s] [--todas]   lista (sin Publicadas ni Descartadas, salvo --todas)
//   ver <id>                         todos los campos de una idea
//   semana [--dias 14]               lo programado desde hoy
//   nueva --archivo ideas.json       crea una o varias ideas (objeto o lista). También --json '{…}'
//   editar <id> --json '{…}'         cambia campos (o --archivo)
//   programar <id> "aaaa-mm-dd hh:mm" [--metricool]   (--metricool = «Programado en Metricool»)
//   estado <id> "<estado>"           cambia el estado (p. ej. "Publicado en Metricool")
//   video <id> <archivo.mp4> [--no-esperar]   copia el video a Drive y lo enlaza a la idea
//   enlazar                          enlaza los videos que ya estén en la carpeta de Drive
//
// La configuración (URL, token, carpeta) vive en D:\Konektu\Llaves\contenido-app.json,
// fuera de cualquier repositorio. Nunca imprimir el token.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const CONFIG = process.env.CONTENIDO_CONFIG || 'D:\\Konektu\\Llaves\\contenido-app.json';
const CARPETA_VIDEOS = 'Contenido app - Videos';
const APP = 'https://publiku.konektu.co';
const enlace = (id) => `${APP}/#/idea/${encodeURIComponent(id)}`;
const ESTADOS = ['Idea', 'Guion', 'Grabado', 'Editado', 'Programado', 'Programado en Metricool', 'Publicado', 'Publicado en Metricool', 'Descartado'];
const REDES = { IG: 'ig', TT: 'tt', FB: 'fb' };
const CAMPOS = ['marca', 'titulo', 'linea', 'gancho', 'guion', 'formato', 'redes', 'copy_ig', 'copy_tt', 'copy_fb',
  'hashtags', 'video_drive', 'estado', 'planeada', 'notas', 'proyecto', 'serie'];

// ── utilidades ──────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const comando = args[0];
function opcion(nombre, def = null) {
  const i = args.indexOf('--' + nombre);
  if (i < 0) return def;
  const v = args[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
}
const CON_VALOR = new Set(['marca', 'estado', 'dias', 'archivo', 'json', 'origen', 'url', 'carpeta']);
const posicionales = [];
// (--metricool y --todas no llevan valor)
for (let i = 1; i < args.length; i++) {
  if (args[i].startsWith('--')) { if (CON_VALOR.has(args[i].slice(2))) i++; continue; }
  posicionales.push(args[i]);
}

function salir(msg, codigo = 1) {
  console.error(msg);
  process.exit(codigo);
}

function leerConfig() {
  if (!fs.existsSync(CONFIG)) salir(`Falta conectar este computador: node ${path.basename(process.argv[1])} conectar`);
  return JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
}

function direccionValida(u) {
  try {
    const x = new URL(u);
    if (x.protocol === 'https:' && x.hostname === 'script.google.com' && /^\/(a\/[^/]+\/)?macros\/s\/[\w-]+\/exec$/.test(x.pathname)) return true;
    if (x.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(x.hostname) && x.pathname === '/api') return true; // pruebas
  } catch { /* no */ }
  return false;
}

async function sync(ops = [], cfg = leerConfig()) {
  if (!direccionValida(cfg.url)) salir('La URL guardada no es la de la Web App (/exec).');
  let r;
  try {
    r = await fetch(cfg.url, {
      method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: cfg.token, accion: 'sync', ops })
    });
  } catch (e) {
    salir('Sin conexión con la hoja: ' + e.message);
  }
  const j = await r.json().catch(() => null);
  if (!j) salir('La hoja respondió algo inesperado (¿la Web App está publicada para «Cualquier usuario»?).');
  if (!j.ok) salir({ 401: 'Token incorrecto.', 429: 'Bloqueada 15 min por intentos fallidos.', 500: j.mensaje }[j.error] || `Error ${j.error}`);
  const fallos = (j.resultados || []).filter((x) => !x.ok);
  return { ...j, fallos };
}

function nuevoId() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const letras = 'abcdefghijkmnpqrstuvwxyz23456789';
  const suf = Array.from(crypto.randomBytes(5), (b) => letras[b % 32]).join('');
  return `I-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${suf}`;
}

function hoyTexto(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function normalizarFecha(v) {
  const t = String(v || '').trim().replace('T', ' ');
  if (!/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/.test(t)) salir(`Fecha inválida «${v}». Usa "aaaa-mm-dd hh:mm" (hora de Colombia).`);
  return t;
}

function slug(t) {
  return String(t || 'video').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'video';
}

function leerJson() {
  const archivo = opcion('archivo');
  const texto = archivo ? fs.readFileSync(archivo, 'utf8') : opcion('json');
  if (!texto || texto === true) salir('Falta --archivo ideas.json o --json \'{…}\'.');
  try { return JSON.parse(texto); } catch (e) { salir('JSON inválido: ' + e.message); }
}

function linea(i) {
  const extra = [i.estado, i.marca, [i.proyecto, i.serie].filter(Boolean).join(' / '), i.formato, i.redes, i.planeada && 'para ' + i.planeada, i.video_drive && 'con video'].filter(Boolean).join(' · ');
  return `${i.id}  ${i.titulo || i.linea || '(sin título)'}\n          ${extra}`;
}

function redesDeMarca(m) {
  const r = Object.entries(REDES).filter(([, k]) => String(m?.[k + '_usuario'] || '').trim()).map(([id]) => id);
  return r.length ? r.join(',') : 'IG,TT,FB';
}

function avisarChoques(datos, ideas) {
  for (const i of ideas) {
    if (!i.planeada) continue;
    const dia = String(i.planeada).slice(0, 10);
    const otras = datos.ideas.filter((x) => x.id !== i.id && x.marca === i.marca && String(x.planeada || '').slice(0, 10) === dia && x.estado !== 'Descartado');
    if (otras.length) console.log(`  ⚠ ${i.id}: ese día (${dia}) ${i.marca} ya tiene ${otras.length} publicación(es): ${otras.map((x) => x.titulo || x.id).join('; ')}`);
  }
}

function buscarCarpetaDrive() {
  for (const letra of 'GHIJKLMNOPQRSTUVWXYZ') {
    for (const raizDrive of ['Mi unidad', 'My Drive']) {
      const base = `${letra}:\\${raizDrive}`;
      if (fs.existsSync(base)) return path.join(base, CARPETA_VIDEOS);
    }
  }
  return null;
}

// ── comandos ────────────────────────────────────────────────────────────────
const comandos = {
  async conectar() {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    // Sin tener que pegar: si presiona Enter sin escribir, se lee lo copiado.
    const portapapeles = () => {
      try {
        return execFileSync('powershell', ['-NoProfile', '-Command', 'Get-Clipboard -Raw'], { encoding: 'utf8' }).trim();
      } catch { return ''; }
    };
    async function pedir(pregunta) {
      const escrito = (await rl.question(pregunta)).trim();
      return escrito || portapapeles();
    }
    let url = opcion('url');
    for (let i = 0; !url && i < 3; i++) {
      const v = (await pedir('Copia la URL de la Web App (termina en /exec) y presiona Enter aquí: ')).split(/\s+/)[0];
      if (direccionValida(v)) url = v;
      else console.log('Lo copiado no es la URL /exec. Cópiala otra vez y presiona Enter.');
    }
    if (!url || !direccionValida(url)) { rl.close(); salir('No recibí la URL de la Web App.'); }
    let token = (process.env.CONTENIDO_TOKEN || '').trim();
    for (let i = 0; !token && i < 3; i++) {
      const v = (await pedir('Ahora copia el token (menú Publiku → Ver token) y presiona Enter aquí: ')).split(/\s+/)[0];
      if (v && v !== url && /^[A-Za-z0-9_-]{16,}$/.test(v)) token = v;
      else console.log('Lo copiado no parece el token. Cópialo otra vez (solo el token) y presiona Enter.');
    }
    if (!token) { rl.close(); salir('No recibí el token.'); }
    console.log('Token recibido (no se muestra).');
    let carpeta = opcion('carpeta') || buscarCarpetaDrive();
    if (!carpeta) {
      carpeta = (await rl.question('No encontré Google Drive para escritorio. Ruta de la carpeta «Contenido app - Videos» (Enter para dejarlo para después): ')).trim() || null;
    }
    rl.close();
    const cfg = { url, token, carpetaVideos: carpeta };
    const r = await sync([], cfg);
    if (carpeta) fs.mkdirSync(carpeta, { recursive: true });
    fs.mkdirSync(path.dirname(CONFIG), { recursive: true });
    fs.writeFileSync(CONFIG, JSON.stringify(cfg, null, 2));
    console.log(`Conectado. ${r.datos.ideas.length} ideas en la hoja. Configuración guardada en ${CONFIG}.`);
    console.log(carpeta ? `Videos: ${carpeta}` : 'Videos: sin carpeta de Drive todavía (instala Google Drive para escritorio y vuelve a conectar).');
  },

  async marcas() {
    const { datos } = await sync();
    for (const m of datos.marcas) {
      console.log(`${m.id.padEnd(12)} ${m.nombre}  ·  redes: ${redesDeMarca(m)}  ·  IG ${m.ig_usuario || '—'}  TT ${m.tt_usuario || '—'}  FB ${m.fb_usuario || '—'}${m.activa ? '' : '  (inactiva)'}`);
    }
  },

  async ideas() {
    const { datos } = await sync();
    const marca = opcion('marca');
    const estado = opcion('estado');
    const todas = opcion('todas');
    const igual = (a, b) => String(a || '').trim().toLowerCase() === String(b).trim().toLowerCase();
    const proyecto = opcion('proyecto');
    const serie = opcion('serie');
    const lista = datos.ideas.filter((i) => (!marca || i.marca === marca) && (!estado || i.estado === estado) &&
      (!proyecto || igual(i.proyecto, proyecto)) && (!serie || igual(i.serie, serie)) &&
      (todas || estado || !['Publicado', 'Publicado en Metricool', 'Descartado'].includes(i.estado)));
    lista.sort((a, b) => ESTADOS.indexOf(a.estado) - ESTADOS.indexOf(b.estado) || String(a.planeada || '9').localeCompare(String(b.planeada || '9')));
    console.log(lista.length ? lista.map(linea).join('\n') : 'No hay ideas con ese filtro.');
  },

  async ver() {
    const id = posicionales[0] || salir('Uso: ver <id>');
    const { datos } = await sync();
    const i = datos.ideas.find((x) => x.id === id) || salir('No existe ' + id);
    for (const [k, v] of Object.entries(i)) if (v !== '' && v != null) console.log(`${k}: ${v}`);
    console.log(`enlace: ${enlace(id)}`);
  },

  async semana() {
    const dias = Number(opcion('dias', 14));
    const { datos } = await sync();
    const desde = hoyTexto();
    const hasta = hoyTexto(new Date(Date.now() + dias * 86400000));
    const lista = datos.ideas.filter((i) => i.planeada && i.estado !== 'Descartado' && String(i.planeada).slice(0, 10) >= desde && String(i.planeada).slice(0, 10) <= hasta)
      .sort((a, b) => String(a.planeada).localeCompare(String(b.planeada)));
    console.log(lista.length ? lista.map(linea).join('\n') : `Nada programado entre ${desde} y ${hasta}.`);
  },

  async nueva() {
    const entrada = leerJson();
    const lista = Array.isArray(entrada) ? entrada : [entrada];
    const { datos } = await sync();
    const origen = opcion('origen') || path.basename(process.cwd());
    const ops = lista.map((x) => {
      const m = datos.marcas.find((mm) => mm.id === x.marca);
      if (!m) salir(`Marca «${x.marca}» no existe. Marcas: ${datos.marcas.map((mm) => mm.id).join(', ')}`);
      if (!x.linea && !x.titulo) salir('Cada idea necesita al menos "linea" o "titulo".');
      const campos = {};
      for (const k of CAMPOS) if (x[k] != null && x[k] !== '') campos[k] = String(x[k]);
      campos.redes ||= redesDeMarca(m);
      campos.titulo ||= String(x.linea).slice(0, 80);
      // Toda idea lleva su proyecto: el que diga el JSON, --proyecto, o la carpeta desde donde se anota.
      campos.proyecto ||= opcion('proyecto') || origen.replace(/^Proyecto\s+/i, '');
      if (campos.planeada) campos.planeada = normalizarFecha(campos.planeada);
      if (campos.planeada && !x.estado) campos.estado = 'Programado';
      campos.notas = [campos.notas, `Origen: ${origen} (Claude, ${hoyTexto()}).`].filter(Boolean).join('\n');
      return { op: 'guardarIdea', id: x.id || nuevoId(), campos };
    });
    const r = await sync(ops);
    for (const [n, op] of ops.entries()) {
      const res = r.resultados[n];
      console.log(res.ok ? `✓ ${op.id}  ${op.campos.titulo}\n    ${enlace(op.id)}` : `✗ ${op.campos.titulo}: ${res.mensaje}`);
    }
    avisarChoques(r.datos, ops.map((o) => ({ id: o.id, ...o.campos })));
    if (r.fallos.length) process.exitCode = 1;
  },

  async editar() {
    const id = posicionales[0] || salir('Uso: editar <id> --json \'{…}\'');
    const cambios = leerJson();
    const campos = {};
    for (const k of CAMPOS) if (k in cambios) campos[k] = cambios[k] == null ? '' : String(cambios[k]);
    if (campos.planeada) campos.planeada = normalizarFecha(campos.planeada);
    const r = await sync([{ op: 'guardarIdea', id, campos }]);
    if (r.fallos.length) salir('✗ ' + r.fallos[0].mensaje);
    console.log(`✓ ${id} actualizada (${Object.keys(campos).join(', ')})\n    ${enlace(id)}`);
    const idea = r.datos.ideas.find((i) => i.id === id);
    avisarChoques(r.datos, [idea]);
  },

  async programar() {
    const [id, ...resto] = posicionales;
    if (!id || !resto.length) salir('Uso: programar <id> "aaaa-mm-dd hh:mm"');
    const planeada = normalizarFecha(resto.join(' '));
    const { datos } = await sync();
    const idea = datos.ideas.find((i) => i.id === id) || salir('No existe ' + id);
    const campos = { planeada };
    if (opcion('metricool')) campos.estado = 'Programado en Metricool';
    else if (ESTADOS.indexOf(idea.estado) < ESTADOS.indexOf('Programado')) campos.estado = 'Programado';
    const r = await sync([{ op: 'guardarIdea', id, campos }]);
    if (r.fallos.length) salir('✗ ' + r.fallos[0].mensaje);
    console.log(`✓ ${id} programada para ${planeada}\n    ${enlace(id)}`);
    avisarChoques(r.datos, [{ ...idea, planeada }]);
  },

  async estado() {
    const [id, ...resto] = posicionales;
    const nuevo = resto.join(' ').trim();
    if (!id || !ESTADOS.includes(nuevo)) salir(`Uso: estado <id> "<estado>". Estados: ${ESTADOS.join(', ')}`);
    const r = await sync([{ op: 'guardarIdea', id, campos: { estado: nuevo } }]);
    if (r.fallos.length) salir('✗ ' + r.fallos[0].mensaje);
    console.log(`✓ ${id} quedó en «${nuevo}»\n    ${enlace(id)}`);
  },

  async video() {
    const [id, archivo] = posicionales;
    if (!id || !archivo) salir('Uso: video <id> <archivo.mp4>');
    if (!fs.existsSync(archivo)) salir('No existe el archivo ' + archivo);
    const cfg = leerConfig();
    if (!cfg.carpetaVideos || !fs.existsSync(path.dirname(cfg.carpetaVideos))) {
      salir('No hay carpeta de Google Drive para escritorio. Instálalo y corre «conectar» otra vez.');
    }
    const { datos } = await sync([], cfg);
    const idea = datos.ideas.find((i) => i.id === id) || salir('No existe ' + id);
    fs.mkdirSync(cfg.carpetaVideos, { recursive: true });
    const destino = path.join(cfg.carpetaVideos, `${id}__${slug(idea.titulo || idea.linea)}${path.extname(archivo).toLowerCase() || '.mp4'}`);
    fs.copyFileSync(archivo, destino);
    const mb = (fs.statSync(destino).size / 1048576).toFixed(1);
    console.log(`✓ Copiado a Drive: ${path.basename(destino)} (${mb} MB). Drive para escritorio lo sube solo.`);
    if (opcion('no-esperar')) {
      console.log('Se enlazará a la idea en la tarea diaria o con el comando «enlazar».');
      return;
    }
    process.stdout.write('Esperando a que termine de subir para enlazarlo');
    const limite = Date.now() + 8 * 60 * 1000;
    while (Date.now() < limite) {
      const r = await sync([{ op: 'enlazarVideos', id }], cfg);
      const i = r.datos.ideas.find((x) => x.id === id);
      if (r.resultados[0]?.ok && i?.video_drive) {
        console.log(`\n✓ Enlazado. La idea quedó en «${i.estado}». En el celular: Publicar → Escoger → Examinar → Drive → «${CARPETA_VIDEOS}».`);
        return;
      }
      if (!r.resultados[0]?.ok) salir('\n✗ ' + r.resultados[0]?.mensaje);
      process.stdout.write('.');
      await new Promise((ok) => setTimeout(ok, 20000));
    }
    console.log('\nTodavía no aparece en Drive (¿subida lenta?). Se enlazará solo en la tarea diaria o con «enlazar».');
  },

  async enlazar() {
    const r = await sync([{ op: 'enlazarVideos' }]);
    if (r.fallos.length) salir('✗ ' + r.fallos[0].mensaje);
    const e = r.resultados[0].enlazados;
    console.log(e.length ? `✓ Enlazados: ${e.join(', ')}` : 'No había videos nuevos para enlazar.');
  }
};

if (!comandos[comando]) {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).slice(0, 30).map((l) => l.slice(3)).join('\n'));
  process.exit(comando ? 1 : 0);
}
await comandos[comando]();
