// Servidor de pruebas: sirve app/ y ejecuta apps-script/Codigo.gs real
// sobre una hoja simulada en memoria (no toca Google).
//   node herramientas/servidor-local.mjs            → http://localhost:5080
// En la app: dirección http://localhost:5080/api y el token que imprime abajo.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = Number(process.env.PORT || 5080);
const ZONA = 'America/Bogota';

// ── Hoja simulada ───────────────────────────────────────────────────────────
let esCasilla = false;
const nada = new Proxy({}, {
  get: (_, k) => {
    if (k === 'requireCheckbox') return () => { esCasilla = true; return nada; };
    if (k === 'build') return () => { const r = { casilla: esCasilla }; esCasilla = false; return r; };
    return () => nada;
  }
});

function crearHoja(nombre) {
  const datos = [];
  let conFormato = 0;
  const ancho = () => datos.reduce((m, f) => Math.max(m, f.length), 0);
  const asegurar = (f, c) => { while (datos.length < f) datos.push([]); for (const fila of datos) while (fila.length < c) fila.push(''); };
  const limpiar = (v) => (typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v);
  const rango = (f, c, nf = 1, nc = 1) => {
    const r = {
      getValues: () => Array.from({ length: nf }, (_, i) => Array.from({ length: nc }, (_, j) => datos[f - 1 + i]?.[c - 1 + j] ?? '')),
      setValues: (v) => { asegurar(f - 1 + nf, c - 1 + nc); v.forEach((fila, i) => fila.forEach((x, j) => { datos[f - 1 + i][c - 1 + j] = limpiar(x); })); return r; },
      setValue: (x) => { asegurar(f, c); datos[f - 1][c - 1] = limpiar(x); return r; },
      // Como en Sheets real: formato y listas hacen que getLastRow cuente esas filas.
      setDataValidation: (regla) => {
        conFormato = Math.max(conFormato, f - 1 + nf);
        if (regla && regla.casilla) { asegurar(f - 1 + nf, c - 1 + nc); for (let i = 0; i < nf; i++) if (datos[f - 1 + i][c - 1] === '') datos[f - 1 + i][c - 1] = false; }
        return px;
      },
      setNumberFormat: () => { conFormato = Math.max(conFormato, f - 1 + nf); return px; }
    };
    const px = new Proxy(r, { get: (o, k) => o[k] ?? (() => px) });
    return px;
  };
  const hoja = {
    getName: () => nombre,
    getRange: rango,
    getLastRow: () => { let n = datos.length; while (n > 0 && datos[n - 1].every((v) => v === '')) n--; return Math.max(n, conFormato); },
    getLastColumn: () => ancho(),
    getDataRange: () => rango(1, 1, Math.max(hoja.getLastRow(), 1), Math.max(ancho(), 1)),
    appendRow: (fila) => { const n = hoja.getLastRow(); asegurar(n, 1); datos.length = n; datos.push(fila.map(limpiar)); asegurar(datos.length, ancho()); },
    _datos: datos
  };
  const hpx = new Proxy(hoja, { get: (o, k) => o[k] ?? (() => hpx) });
  return hpx;
}

const hojas = {};
const ss = {
  getSheetByName: (n) => hojas[n] || null,
  insertSheet: (n) => (hojas[n] = crearHoja(n))
};
const props = new Map();
const cache = new Map();

function formatear(d, _zona, fmt) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return fmt.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute);
}

// Drive simulado: una carpeta local hace de «Contenido app - Videos».
const carpetaLocal = process.env.CARPETA_DRIVE || path.join(raiz, 'herramientas', '.drive-local');
fs.mkdirSync(carpetaLocal, { recursive: true });
const iterador = (lista) => { let i = 0; return { hasNext: () => i < lista.length, next: () => lista[i++] }; };
const carpetaDrive = {
  getId: () => 'carpeta-local', getName: () => 'Contenido app - Videos', isTrashed: () => false,
  getFiles: () => iterador(fs.readdirSync(carpetaLocal, { withFileTypes: true }).filter((d) => d.isFile()).map((d) => ({
    getName: () => d.name,
    getUrl: () => 'https://drive.google.com/file/d/local-' + encodeURIComponent(d.name) + '/view',
    setTrashed: () => {
      fs.mkdirSync(path.join(carpetaLocal, '.papelera'), { recursive: true });
      fs.renameSync(path.join(carpetaLocal, d.name), path.join(carpetaLocal, '.papelera', d.name));
    }
  })))
};
const disparadores = [];

const contexto = vm.createContext({
  console,
  SpreadsheetApp: { getActiveSpreadsheet: () => ss, newDataValidation: () => nada, getUi: () => nada },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v) }) },
  CacheService: {
    getScriptCache: () => ({
      get: (k) => { const e = cache.get(k); return e && e.hasta > Date.now() ? e.v : null; },
      put: (k, v, s) => cache.set(k, { v, hasta: Date.now() + s * 1000 })
    })
  },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType: () => ({ getContent: () => s }) }) },
  Utilities: { getUuid: () => crypto.randomUUID(), formatDate: formatear },
  Session: { getScriptTimeZone: () => ZONA },
  DriveApp: {
    getFolderById: () => carpetaDrive,
    getRootFolder: () => ({ getFoldersByName: () => iterador([carpetaDrive]), createFolder: () => carpetaDrive })
  },
  ScriptApp: {
    getProjectTriggers: () => disparadores,
    newTrigger: (fn) => { const t = { getHandlerFunction: () => fn }; const b = new Proxy({}, { get: (_, k) => (k === 'create' ? () => disparadores.push(t) : () => b) }); return b; }
  }
});
vm.runInContext(fs.readFileSync(path.join(raiz, 'apps-script', 'Codigo.gs'), 'utf8'), contexto, { filename: 'Codigo.gs' });
contexto.configurar();
if (process.env.TOKEN) props.set('TOKEN_API', process.env.TOKEN);

// ── HTTP ────────────────────────────────────────────────────────────────────
const tipos = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api') {
    if (req.method !== 'POST') { res.end(contexto.doGet().getContent()); return; }
    let cuerpo = '';
    req.on('data', (c) => { cuerpo += c; });
    req.on('end', () => {
      const salida = contexto.doPost({ postData: { contents: cuerpo } }).getContent();
      setTimeout(() => { res.setHeader('Content-Type', 'application/json'); res.end(salida); }, Number(process.env.RETARDO || 600));
    });
    return;
  }
  if (url.pathname === '/__tarea-diaria') { // simula el activador diario
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(contexto.tareaDiaria()));
    return;
  }
  if (url.pathname === '/__hoja') { // para revisar la hoja simulada
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(Object.fromEntries(Object.entries(hojas).map(([n, h]) => [n, h._datos])), null, 1));
    return;
  }
  let archivo = path.join(raiz, 'app', decodeURIComponent(url.pathname));
  if (!archivo.startsWith(path.join(raiz, 'app'))) { res.statusCode = 403; res.end(); return; }
  if (fs.existsSync(archivo) && fs.statSync(archivo).isDirectory()) archivo = path.join(archivo, 'index.html');
  if (!fs.existsSync(archivo)) { res.statusCode = 404; res.end('No existe'); return; }
  res.setHeader('Content-Type', tipos[path.extname(archivo)] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-cache');
  fs.createReadStream(archivo).pipe(res);
}).listen(PUERTO, () => {
  console.log(`App de prueba: http://localhost:${PUERTO}`);
  console.log(`Dirección de la API: http://localhost:${PUERTO}/api`);
  console.log(`Token de prueba: ${props.get('TOKEN_API')}`);
});
