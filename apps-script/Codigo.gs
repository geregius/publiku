/** @OnlyCurrentDoc */

/**
 * Publiku · API de la hoja (Google Apps Script, Web App). Publiku by KONEKTU.
 *
 * Despliegue: Implementar → Nueva implementación → Aplicación web,
 *   Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario.
 * La seguridad la da el token guardado en Propiedades del script
 * (TOKEN_API). Sin token válido responde {ok:false, error:401} y no
 * toca la hoja. Apps Script siempre contesta HTTP 200: el código va
 * en el cuerpo.
 *
 * Una sola acción: "sync". Recibe una lista de operaciones (ops),
 * las aplica en orden y devuelve todos los datos. Así la app hace
 * una sola llamada por sincronización.
 */

var HOJA_MARCAS = 'Marcas';
var HOJA_IDEAS = 'Ideas';
var HOJA_METRICAS = 'Metricas';

var COLUMNAS = {
  Marcas: ['id', 'nombre', 'color', 'ig_usuario', 'tt_usuario', 'fb_usuario', 'activa'],
  Ideas: ['id', 'creada', 'marca', 'titulo', 'linea', 'gancho', 'guion', 'formato', 'redes',
    'copy_ig', 'copy_tt', 'copy_fb', 'hashtags', 'video_drive', 'estado', 'planeada',
    'pub_ig', 'pub_tt', 'pub_fb', 'url_ig', 'url_tt', 'url_fb', 'notas', 'actualizada',
    // Agregadas el 2026-12-18: van al final para no mover las columnas que ya existen.
    'proyecto', 'serie'],
  Metricas: ['id_idea', 'red', 'fecha', 'vistas', 'likes', 'comentarios', 'compartidos',
    'guardados', 'fuente', 'registrada']
};

var ESTADOS = ['Idea', 'Guion', 'Grabado', 'Editado', 'Programado', 'Programado en Metricool',
  'Publicado', 'Publicado en Metricool', 'Descartado'];
// «Programado» y «Publicado» a secas son a mano (desde Publiku).
function esPublicado_(e) { return e === 'Publicado' || e === 'Publicado en Metricool'; }
var FORMATOS = ['Carro 20 s', 'Carrusel', 'Historia', 'Reel'];
var REDES = ['IG', 'TT', 'FB'];
var NUMEROS = ['vistas', 'likes', 'comentarios', 'compartidos', 'guardados'];

/** Campos de una idea que la app puede escribir. */
var EDITABLES = ['marca', 'titulo', 'linea', 'gancho', 'guion', 'formato', 'redes',
  'copy_ig', 'copy_tt', 'copy_fb', 'hashtags', 'video_drive', 'estado', 'planeada',
  'pub_ig', 'pub_tt', 'pub_fb', 'url_ig', 'url_tt', 'url_fb', 'notas', 'proyecto', 'serie'];

var MAX_TEXTO = 5000;
var MAX_OPS = 200;
var MAX_FALLOS = 20;          // intentos con token malo antes de bloquear
var VENTANA_FALLOS = 15 * 60; // segundos

var CARPETA_VIDEOS = 'Contenido app - Videos'; // en la raíz de Mi unidad
var DIAS_ANTES_DE_BORRAR = 2;                    // tras quedar Publicado
var HORA_TAREA_DIARIA = 3;                       // 3 a. m. de Colombia

var MARCAS_INICIALES = [
  ['personal', 'Rafael Balaguera', '#5A6070', '', '', '', true],
  ['konektu', 'KONEKTU', '#1D9E75', '@konektu.co', '@konektu.co', '', true],
  ['monety360', 'Monety360', '#1E3A8A', '', '', '', true],
  ['honestidad', 'Momentos de Honestidad', '#534AB7', '', '', '', true]
];

// ─────────────────────────── Menú y configuración ───────────────────────────

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Publiku')
    .addItem('Configurar hoja', 'configurar')
    .addItem('Ver token de la app', 'verToken')
    .addItem('Cambiar token (desconecta el celular)', 'cambiarToken')
    .addSeparator()
    .addItem('Enlazar videos y limpiar Drive ahora', 'tareaDiaria')
    .addToUi();
}

/**
 * Arma las pestañas, encabezados, validaciones, marcas e ideas de
 * ejemplo. Se puede correr varias veces: no borra nada que exista.
 */
function configurar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var marcas = prepararHoja_(ss, HOJA_MARCAS);
  var ideas = prepararHoja_(ss, HOJA_IDEAS);
  var metricas = prepararHoja_(ss, HOJA_METRICAS);

  // Texto plano en Ideas y en la fecha de Métricas: así Sheets no
  // convierte "2026-12-18 19:00" en otra cosa.
  ideas.getRange(1, 1, 1000, COLUMNAS.Ideas.length).setNumberFormat('@');
  metricas.getRange(1, 1, 1000, 3).setNumberFormat('@');
  metricas.getRange(1, 9, 1000, 2).setNumberFormat('@');

  if (leerFilas_(marcas).length === 0) {
    marcas.getRange(2, 1, MARCAS_INICIALES.length, MARCAS_INICIALES[0].length)
      .setValues(MARCAS_INICIALES);
  }
  marcas.getRange(2, 7, 200, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireCheckbox().build());

  var idsMarcas = leerFilas_(marcas).map(function (m) { return String(m.id); });
  validarLista_(ideas, 'marca', idsMarcas);
  validarLista_(ideas, 'formato', FORMATOS);
  validarLista_(ideas, 'estado', ESTADOS);
  validarLista_(metricas, 'red', REDES);

  var props = PropertiesService.getScriptProperties();
  // Los ejemplos se cargan una sola vez en la vida de la hoja.
  if (!props.getProperty('EJEMPLOS_CARGADOS')) {
    if (leerFilas_(ideas).length === 0) {
      cargarEjemplos_(ideas);
      console.log('Ideas de ejemplo cargadas: 4');
    }
    props.setProperty('EJEMPLOS_CARGADOS', 'si');
  }
  if (!props.getProperty('TOKEN_API')) props.setProperty('TOKEN_API', nuevoToken_());

  var carpeta = carpetaVideos_();
  console.log('Carpeta de videos en Drive: «' + carpeta.getName() + '»');
  instalarTareaDiaria_();

  console.log('Hoja lista. Token de la app: ' + props.getProperty('TOKEN_API'));
  return 'ok';
}

function verToken() {
  var token = PropertiesService.getScriptProperties().getProperty('TOKEN_API');
  SpreadsheetApp.getUi().alert('Token de la app',
    token ? token + '\n\nNo lo compartas. Cópialo en la app la primera vez.' :
      'Aún no hay token. Usa Publiku → Configurar hoja.',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

function cambiarToken() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.alert('Cambiar token',
    'El celular quedará desconectado hasta que escribas el token nuevo. ¿Seguir?',
    ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  var token = nuevoToken_();
  PropertiesService.getScriptProperties().setProperty('TOKEN_API', token);
  ui.alert('Token nuevo', token, ui.ButtonSet.OK);
}

// ─────────────────────────── Videos en Drive ────────────────────────────────
// Los proyectos dejan el video editado en la carpeta CARPETA_VIDEOS (Drive
// para escritorio la sube) con el nombre "<id de la idea>__<texto>.mp4".
// enlazarVideos_ pone el enlace en la idea; limpiarVideos_ manda a la
// papelera los de ideas Publicadas hace DIAS_ANTES_DE_BORRAR días o más.
// Solo se tocan archivos de esa carpeta.

function carpetaVideos_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('CARPETA_VIDEOS_ID');
  if (id) {
    try {
      var guardada = DriveApp.getFolderById(id);
      if (!guardada.isTrashed()) return guardada;
    } catch (e) { /* la borraron: se crea otra */ }
  }
  var existentes = DriveApp.getRootFolder().getFoldersByName(CARPETA_VIDEOS);
  var carpeta = existentes.hasNext() ? existentes.next() : DriveApp.getRootFolder().createFolder(CARPETA_VIDEOS);
  props.setProperty('CARPETA_VIDEOS_ID', carpeta.getId());
  return carpeta;
}

function instalarTareaDiaria_() {
  var ya = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'tareaDiaria'; });
  if (!ya) {
    ScriptApp.newTrigger('tareaDiaria').timeBased().everyDays(1).atHour(HORA_TAREA_DIARIA).create();
    console.log('Tarea diaria instalada (enlazar videos y limpiar Drive).');
  }
}

/** Corre sola cada día; también desde el menú Publiku. */
function tareaDiaria() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_IDEAS);
    var enlazados = enlazarVideos_(hoja, null);
    var borrados = limpiarVideos_(hoja);
    console.log('Videos enlazados: ' + enlazados.length + ' · enviados a la papelera: ' + borrados.length);
    return { enlazados: enlazados, borrados: borrados };
  } finally {
    lock.releaseLock();
  }
}

function idDeArchivo_(nombre) {
  var m = /^(I-[A-Za-z0-9-]{4,40})__/.exec(String(nombre));
  return m ? m[1] : null;
}

/** Enlaza los videos de la carpeta con su idea. soloId limita a una idea. */
function enlazarVideos_(hoja, soloId) {
  var cab = encabezados_(hoja);
  var archivos = carpetaVideos_().getFiles();
  var enlazados = [];
  while (archivos.hasNext()) {
    var f = archivos.next();
    var id = idDeArchivo_(f.getName());
    if (!id || (soloId && id !== soloId)) continue;
    var fila = buscarFila_(hoja, cab, 'id', id);
    if (fila < 0) continue;
    var idea = filaComoObjeto_(hoja, cab, fila);
    var url = f.getUrl();
    if (idea.video_drive === url) continue;
    var cambios = { video_drive: url, actualizada: fecha_(new Date()) };
    var orden = ESTADOS.indexOf(String(idea.estado));
    if (orden >= 0 && orden < ESTADOS.indexOf('Editado')) cambios.estado = 'Editado';
    escribirCampos_(hoja, cab, fila, cambios);
    enlazados.push(id);
  }
  return enlazados;
}

function limpiarVideos_(hoja) {
  var cab = encabezados_(hoja);
  var limite = new Date(Date.now() - DIAS_ANTES_DE_BORRAR * 86400000);
  var archivos = carpetaVideos_().getFiles();
  var borrados = [];
  while (archivos.hasNext()) {
    var f = archivos.next();
    var id = idDeArchivo_(f.getName());
    if (!id) continue;
    var fila = buscarFila_(hoja, cab, 'id', id);
    if (fila < 0) continue;
    var idea = filaComoObjeto_(hoja, cab, fila);
    if (!esPublicado_(String(idea.estado))) continue;
    // Fecha de referencia: la última publicación por red; si se publicó por
    // Metricool y no hay fechas por red, la fecha planeada o la última edición.
    var ultima = ['pub_ig', 'pub_tt', 'pub_fb'].map(function (k) { return String(idea[k] || ''); }).sort().pop() ||
      String(idea.planeada || idea.actualizada || '');
    var cuando = ultima ? new Date(ultima.replace(' ', 'T') + (ultima.length === 10 ? 'T00:00' : '') + ':00-05:00') : null;
    if (!cuando || isNaN(cuando) || cuando > limite) continue;
    f.setTrashed(true);
    escribirCampos_(hoja, cab, fila, {
      video_drive: '',
      notas: [String(idea.notas || '').trim(), 'Video borrado de Drive el ' + fecha_(new Date()).slice(0, 10) + '.'].filter(String).join('\n'),
      actualizada: fecha_(new Date())
    });
    borrados.push(id);
  }
  return borrados;
}

function prepararHoja_(ss, nombre) {
  var hoja = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  var columnas = COLUMNAS[nombre];
  var ultima = Math.max(hoja.getLastColumn(), 1);
  var actuales = hoja.getRange(1, 1, 1, ultima).getValues()[0]
    .map(function (v) { return String(v).trim(); }).filter(String);
  if (actuales.length === 0) {
    hoja.getRange(1, 1, 1, columnas.length).setValues([columnas]);
  } else {
    // Agrega al final las columnas que falten; no mueve las existentes.
    var faltan = columnas.filter(function (c) { return actuales.indexOf(c) < 0; });
    if (faltan.length) hoja.getRange(1, actuales.length + 1, 1, faltan.length).setValues([faltan]);
  }
  hoja.setFrozenRows(1);
  hoja.getRange(1, 1, 1, hoja.getLastColumn()).setFontWeight('bold').setBackground('#E6F1FB');
  return hoja;
}

function validarLista_(hoja, columna, valores) {
  var col = encabezados_(hoja).indexOf(columna) + 1;
  if (col < 1 || !valores.length) return;
  hoja.getRange(2, col, 999, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(valores, true).setAllowInvalid(false).build());
}

function cargarEjemplos_(hoja) {
  var hoy = new Date();
  var en2 = new Date(hoy.getTime() + 2 * 86400000);
  var ahora = fecha_(hoy);
  var nota = 'Ejemplo: bórrala cuando quieras.';
  var ejemplos = [
    {
      id: 'I-EJEMPLO-1', creada: ahora, marca: 'konektu', titulo: 'Tu negocio no contesta a las 11 p. m.',
      linea: 'El cliente escribe de noche, nadie responde y se va con otro.',
      gancho: '¿Cuántos clientes te escribieron anoche y nadie les contestó?',
      guion: '1. Gancho a cámara.\n2. Muestro un chat sin respuesta.\n3. Así contesta Citu.\n4. Comenta NEGOCIO.',
      formato: 'Reel', redes: 'IG,TT,FB',
      copy_ig: 'Tu negocio también duerme. Tus clientes no. Comenta NEGOCIO y te cuento cómo hacer que siempre conteste.',
      copy_tt: '¿Tu negocio contesta a las 11 p. m.? Comenta NEGOCIO.',
      copy_fb: 'Si un cliente te escribe de noche y nadie responde, se va con otro. Escríbeme NEGOCIO y te muestro cómo evitarlo.',
      hashtags: '#negocios #emprendedores #armenia #whatsapp', estado: 'Programado',
      planeada: fecha_(en2).slice(0, 10) + ' 19:00', notas: nota
    },
    {
      id: 'I-EJEMPLO-2', creada: ahora, marca: 'monety360', titulo: '¿Tienes que declarar renta?',
      linea: 'El semáforo de ingresos explicado en 20 segundos.',
      gancho: 'Si ganaste más de esto este año, ojo con la DIAN.', formato: 'Carro 20 s',
      redes: 'TT,IG', estado: 'Guion', hashtags: '#finanzaspersonales #renta #colombia', notas: nota
    },
    {
      id: 'I-EJEMPLO-3', creada: ahora, marca: 'personal', titulo: 'Lo que aprendí manejando de noche',
      linea: 'Tres conversaciones con pasajeros que me cambiaron la semana.',
      formato: 'Carro 20 s', redes: 'TT', estado: 'Idea', notas: nota
    },
    {
      id: 'I-EJEMPLO-4', creada: ahora, marca: 'honestidad', titulo: 'Lo que no le dije a nadie este año',
      linea: 'Una confesión corta y un aprendizaje.', formato: 'Historia', redes: 'IG,FB',
      estado: 'Grabado', notas: nota
    }
  ];
  var cols = COLUMNAS.Ideas;
  var filas = ejemplos.map(function (e) {
    e.actualizada = ahora;
    return cols.map(function (c) { return e[c] === undefined ? '' : e[c]; });
  });
  hoja.getRange(2, 1, filas.length, cols.length).setValues(filas);
}

// ─────────────────────────────────── API ────────────────────────────────────

function doGet() {
  return json_({ ok: false, error: 401 });
}

function doPost(e) {
  var cache = CacheService.getScriptCache();
  var fallos = Number(cache.get('fallos') || 0);
  if (fallos >= MAX_FALLOS) return json_({ ok: false, error: 429 });

  var cuerpo;
  try {
    cuerpo = JSON.parse(e && e.postData && e.postData.contents || '');
  } catch (err) {
    return json_({ ok: false, error: 400 });
  }
  var esperado = PropertiesService.getScriptProperties().getProperty('TOKEN_API');
  if (!esperado || !cuerpo || !igualSeguro_(String(cuerpo.token || ''), esperado)) {
    cache.put('fallos', String(fallos + 1), VENTANA_FALLOS);
    return json_({ ok: false, error: 401 });
  }
  if (cuerpo.accion !== 'sync') return json_({ ok: false, error: 400 });

  var ops = Array.isArray(cuerpo.ops) ? cuerpo.ops : [];
  if (ops.length > MAX_OPS) return json_({ ok: false, error: 413 });

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var ctx = {
      marcas: ss.getSheetByName(HOJA_MARCAS),
      ideas: ss.getSheetByName(HOJA_IDEAS),
      metricas: ss.getSheetByName(HOJA_METRICAS)
    };
    if (!ctx.marcas || !ctx.ideas || !ctx.metricas) {
      return json_({ ok: false, error: 500, mensaje: 'Falta configurar la hoja (Publiku → Configurar hoja).' });
    }
    var resultados = ops.map(function (op) {
      try {
        return aplicarOp_(ctx, op);
      } catch (err) {
        if (err && err.publico) return { ok: false, mensaje: err.message };
        console.error(err); // el detalle queda solo en el registro de ejecuciones
        return { ok: false, mensaje: 'Error interno. Revisa el registro de ejecuciones del script.' };
      }
    });
    return json_({ ok: true, resultados: resultados, datos: leerTodo_(ctx) });
  } finally {
    lock.releaseLock();
  }
}

function aplicarOp_(ctx, op) {
  if (!op || typeof op !== 'object') throw falla_('Operación vacía');
  if (op.op === 'guardarIdea') return guardarIdea_(ctx, op);
  if (op.op === 'marcarPublicada') return marcarPublicada_(ctx, op);
  if (op.op === 'guardarMetrica') return guardarMetrica_(ctx, op);
  if (op.op === 'enlazarVideos') {
    var soloId = op.id ? String(op.id) : null;
    return { ok: true, enlazados: enlazarVideos_(ctx.ideas, soloId) };
  }
  throw falla_('Operación desconocida');
}

function guardarIdea_(ctx, op) {
  var id = String(op.id || '');
  if (!/^I-[A-Za-z0-9-]{4,40}$/.test(id)) throw falla_('Id inválido');
  var campos = op.campos && typeof op.campos === 'object' ? op.campos : {};
  var limpio = {};
  Object.keys(campos).forEach(function (k) {
    if (EDITABLES.indexOf(k) < 0) return;
    limpio[k] = validarCampo_(ctx, k, campos[k]);
  });

  var hoja = ctx.ideas;
  var cab = encabezados_(hoja);
  var fila = buscarFila_(hoja, cab, 'id', id);
  var ahora = fecha_(new Date());
  limpio.actualizada = ahora;

  if (fila < 0) {
    if (!limpio.marca) throw falla_('La idea nueva necesita marca');
    if (!limpio.linea && !limpio.titulo) throw falla_('La idea nueva necesita una línea');
    var nueva = { id: id, creada: ahora, estado: 'Idea', redes: 'IG,TT,FB' };
    Object.keys(limpio).forEach(function (k) { nueva[k] = limpio[k]; });
    escribirFila_(hoja, cab.map(function (c) { return protegerTexto_(nueva[c] === undefined ? '' : nueva[c]); }));
    return { ok: true, id: id, creada: true };
  }
  escribirCampos_(hoja, cab, fila, limpio);
  return { ok: true, id: id };
}

function marcarPublicada_(ctx, op) {
  var id = String(op.id || '');
  var red = String(op.red || '');
  if (REDES.indexOf(red) < 0) throw falla_('Red inválida');
  var hoja = ctx.ideas;
  var cab = encabezados_(hoja);
  var fila = buscarFila_(hoja, cab, 'id', id);
  if (fila < 0) throw falla_('No existe la idea ' + id);
  var k = red.toLowerCase();
  var cambios = {};
  cambios['pub_' + k] = op.fecha ? validarFecha_(op.fecha) : fecha_(new Date());
  if (op.url) cambios['url_' + k] = validarUrl_(op.url);

  var idea = filaComoObjeto_(hoja, cab, fila);
  Object.keys(cambios).forEach(function (c) { idea[c] = cambios[c]; });
  var redes = String(idea.redes || '').split(',').filter(String);
  var todas = redes.length > 0 && redes.every(function (r) { return idea['pub_' + r.toLowerCase()]; });
  if (todas && !esPublicado_(String(idea.estado))) cambios.estado = 'Publicado';
  cambios.actualizada = fecha_(new Date());
  escribirCampos_(hoja, cab, fila, cambios);
  return { ok: true, id: id, publicada: todas };
}

function guardarMetrica_(ctx, op) {
  var idIdea = String(op.id_idea || '');
  var red = String(op.red || '');
  if (REDES.indexOf(red) < 0) throw falla_('Red inválida');
  if (buscarFila_(ctx.ideas, encabezados_(ctx.ideas), 'id', idIdea) < 0) throw falla_('No existe la idea ' + idIdea);
  var fecha = String(op.fecha || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw falla_('Fecha inválida');

  var hoja = ctx.metricas;
  var cab = encabezados_(hoja);
  var datos = hoja.getDataRange().getValues();
  var iId = cab.indexOf('id_idea'), iRed = cab.indexOf('red'), iFecha = cab.indexOf('fecha');
  var fila = -1;
  for (var r = 1; r < datos.length; r++) {
    if (String(datos[r][iId]) === idIdea && String(datos[r][iRed]) === red && textoFecha_(datos[r][iFecha]).slice(0, 10) === fecha) {
      fila = r + 1;
      break;
    }
  }
  var valores = { id_idea: idIdea, red: red, fecha: fecha, fuente: 'manual', registrada: fecha_(new Date()) };
  NUMEROS.forEach(function (n) {
    var v = Number(op[n]);
    if (op[n] === '' || op[n] === null || op[n] === undefined) v = '';
    else if (!isFinite(v) || v < 0 || v > 1e10) throw falla_('Número inválido en ' + n);
    else v = Math.round(v);
    valores[n] = v;
  });
  if (fila < 0) {
    escribirFila_(hoja, cab.map(function (c) { return valores[c] === undefined ? '' : valores[c]; }));
  } else {
    // Al corregir una fila, un número vacío no borra el que ya estaba.
    NUMEROS.forEach(function (n) { if (valores[n] === '') delete valores[n]; });
    escribirCampos_(hoja, cab, fila, valores);
  }
  return { ok: true };
}

// ──────────────────────────────── Validación ────────────────────────────────

/** Error con un mensaje que sí se puede mostrar en la app. */
function falla_(mensaje) {
  var e = new Error(mensaje);
  e.publico = true;
  return e;
}

function validarCampo_(ctx, k, v) {
  if (v === null || v === undefined) v = '';
  if (typeof v !== 'string' && typeof v !== 'number') throw falla_('Valor inválido en ' + k);
  v = String(v).slice(0, MAX_TEXTO);
  if (k === 'marca') {
    var ids = leerFilas_(ctx.marcas).map(function (m) { return String(m.id); });
    if (ids.indexOf(v) < 0) throw falla_('Marca desconocida');
  }
  if (k === 'proyecto' || k === 'serie') v = v.replace(/\s+/g, ' ').trim().slice(0, 60);
  if (k === 'estado' && ESTADOS.indexOf(v) < 0) throw falla_('Estado inválido');
  if (k === 'formato' && v && FORMATOS.indexOf(v) < 0) throw falla_('Formato inválido');
  if (k === 'redes') {
    var lista = v.split(',').map(function (s) { return s.trim(); }).filter(String);
    if (lista.some(function (r) { return REDES.indexOf(r) < 0; })) throw falla_('Red inválida');
    v = REDES.filter(function (r) { return lista.indexOf(r) >= 0; }).join(',');
  }
  if ((k === 'planeada' || k.indexOf('pub_') === 0) && v) v = validarFecha_(v);
  if ((k === 'video_drive' || k.indexOf('url_') === 0) && v) v = validarUrl_(v);
  return v;
}

function validarFecha_(v) {
  v = String(v).replace('T', ' ').slice(0, 16);
  if (!/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/.test(v)) throw falla_('Fecha inválida');
  return v;
}

function validarUrl_(v) {
  v = String(v).trim();
  if (!/^https:\/\/[^\s"<>]+$/i.test(v) || v.length > 500) throw falla_('Enlace inválido (debe empezar por https://)');
  return v;
}

/** Evita que un texto que empieza por = + - @ se vuelva fórmula. */
function protegerTexto_(v) {
  if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v;
  return v;
}

function igualSeguro_(a, b) {
  if (a.length !== b.length) return false;
  var dif = 0;
  for (var i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

function nuevoToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

// ───────────────────────────────── Lectura ──────────────────────────────────

function leerTodo_(ctx) {
  var marcas = leerFilas_(ctx.marcas).map(function (m) {
    m.activa = m.activa === true || String(m.activa).toUpperCase() === 'TRUE';
    return m;
  });
  var metricas = leerFilas_(ctx.metricas).map(function (m) {
    NUMEROS.forEach(function (n) { m[n] = m[n] === '' ? null : Number(m[n]); });
    m.fecha = String(m.fecha).slice(0, 10);
    return m;
  });
  return { marcas: marcas, ideas: leerFilas_(ctx.ideas), metricas: metricas };
}

function leerFilas_(hoja) {
  var datos = hoja.getDataRange().getValues();
  if (datos.length < 2) return [];
  var cab = datos[0].map(function (c) { return String(c).trim(); });
  var filas = [];
  for (var r = 1; r < datos.length; r++) {
    var fila = datos[r];
    // Una fila cuenta solo si tiene la primera columna (el id). Así no
    // aparecen filas que solo tienen una casilla vacía (FALSE) o formato.
    if (String(fila[0] === null ? '' : fila[0]).trim() === '') continue;
    var o = {};
    cab.forEach(function (c, i) {
      if (!c) return;
      var v = fila[i];
      o[c] = v instanceof Date ? textoFecha_(v) : v;
    });
    filas.push(o);
  }
  return filas;
}

function encabezados_(hoja) {
  return hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0]
    .map(function (c) { return String(c).trim(); });
}

function buscarFila_(hoja, cab, columna, valor) {
  var i = cab.indexOf(columna);
  if (i < 0 || hoja.getLastRow() < 2) return -1;
  var col = hoja.getRange(2, i + 1, hoja.getLastRow() - 1, 1).getValues();
  for (var r = 0; r < col.length; r++) if (String(col[r][0]) === valor) return r + 2;
  return -1;
}

/**
 * Escribe en la primera fila con la columna A vacía. No se usa appendRow
 * ni getLastRow: en Sheets cuentan las filas que solo tienen listas
 * desplegables o formato, y las filas nuevas quedarían muy abajo.
 */
function escribirFila_(hoja, valores) {
  var ultima = Math.max(hoja.getLastRow(), 1);
  var colA = hoja.getRange(1, 1, ultima, 1).getValues();
  var fila = 1;
  for (var r = colA.length - 1; r >= 0; r--) {
    if (String(colA[r][0]).trim() !== '') { fila = r + 1; break; }
  }
  hoja.getRange(fila + 1, 1, 1, valores.length).setValues([valores]);
}

function filaComoObjeto_(hoja, cab, fila) {
  var v = hoja.getRange(fila, 1, 1, cab.length).getValues()[0];
  var o = {};
  cab.forEach(function (c, i) { o[c] = v[i] instanceof Date ? textoFecha_(v[i]) : v[i]; });
  return o;
}

function escribirCampos_(hoja, cab, fila, campos) {
  Object.keys(campos).forEach(function (k) {
    var col = cab.indexOf(k);
    if (col < 0) return;
    hoja.getRange(fila, col + 1).setValue(protegerTexto_(campos[k]));
  });
}

function fecha_(d) {
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
}

function textoFecha_(v) {
  return v instanceof Date ? fecha_(v) : String(v || '');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
