// Selector de estado: hoja inferior con botones grandes, un toque y listo.
import { encolar, ideaPorId } from './estado.js';
import { h, abrirHoja, aviso } from './util.js';

const GRUPOS = [
  { titulo: 'En producción', opciones: [['Idea', 'Idea'], ['Guion', 'Guion'], ['Grabado', 'Grabado'], ['Editado', 'Editado']] },
  { titulo: 'Programado', opciones: [['Programado', 'A mano'], ['Programado en Metricool', 'En Metricool']] },
  { titulo: 'Publicado', opciones: [['Publicado', 'A mano'], ['Publicado en Metricool', 'En Metricool']] }
];

export function abrirSelectorEstado(id, alCambiar) {
  const actual = () => ideaPorId(id)?.estado || 'Idea';
  const { cerrar, cuerpo } = abrirHoja('Cambiar estado');
  const elegir = async (estado) => {
    if (estado !== actual()) {
      await encolar({ op: 'guardarIdea', id, campos: { estado } });
      const sinFecha = estado.startsWith('Programado') && !ideaPorId(id)?.planeada;
      aviso(sinFecha ? `${estado}. Ponle fecha y hora en la idea.` : estado);
    }
    cerrar();
    alCambiar?.(estado);
  };
  const boton = ([estado, texto]) => h('button', {
    type: 'button', class: 'opcion-estado', 'aria-pressed': String(actual() === estado),
    onclick: () => elegir(estado)
  }, texto);
  cuerpo.append(
    ...GRUPOS.map((g) => h('div', { class: 'pila-chica' },
      h('p', { class: 'etiqueta' }, g.titulo),
      h('div', { class: g.opciones.length === 2 ? 'dos' : 'cuatro' }, g.opciones.map(boton)))),
    h('button', { type: 'button', class: 'opcion-estado peligro', 'aria-pressed': String(actual() === 'Descartado'), onclick: () => elegir('Descartado') }, 'Descartar'));
}
