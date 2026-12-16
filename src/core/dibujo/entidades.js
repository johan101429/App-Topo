// ─────────────────────────────────────────────────────────────
// core/dibujo/entidades.js
// Las "entidades" son los objetos dibujados, igual que en AutoCAD
// y en un DXF: LINEA, POLILINEA, CIRCULO...
//
// Cada entidad es un objeto simple (se puede guardar en JSON tal cual):
//   { id, tipo: 'linea',     capa, a:{x,y}, b:{x,y} }
//   { id, tipo: 'polilinea', capa, vertices:[{x,y},...], cerrada }
//   { id, tipo: 'circulo',   capa, centro:{x,y}, radio }
//
// Coordenadas reales: x = Este, y = Norte y, opcional, z = Cota
// (ver geometria.js y cotas.js). Una polilínea con z es una "polilínea 3D".
// ─────────────────────────────────────────────────────────────
import { puntoMedio } from './geometria.js';

let contador = 0;
/** Identificador único sencillo para cada entidad. */
function nuevoId() {
  contador += 1;
  return `ent-${Date.now().toString(36)}-${contador}`;
}

export function crearLinea(a, b, capa = '0') {
  return { id: nuevoId(), tipo: 'linea', capa, a: { ...a }, b: { ...b } };
}

export function crearPolilinea(vertices, cerrada = false, capa = '0') {
  return { id: nuevoId(), tipo: 'polilinea', capa, vertices: vertices.map((v) => ({ ...v })), cerrada };
}

export function crearCirculo(centro, radio, capa = '0') {
  return { id: nuevoId(), tipo: 'circulo', capa, centro: { ...centro }, radio };
}

/**
 * Devuelve los tramos rectos [a, b] de una entidad.
 * Sirve para referencias (punto medio, intersección) y para dibujarla.
 */
export function segmentosDe(ent) {
  if (ent.tipo === 'linea') return [[ent.a, ent.b]];
  if (ent.tipo === 'polilinea') {
    const v = ent.vertices;
    const tramos = [];
    for (let i = 0; i < v.length - 1; i++) tramos.push([v[i], v[i + 1]]);
    if (ent.cerrada && v.length > 2) tramos.push([v[v.length - 1], v[0]]);
    return tramos;
  }
  return [];
}

/** Extremos (puntos finales y vértices) de una entidad. */
export function extremosDe(ent) {
  if (ent.tipo === 'linea') return [ent.a, ent.b];
  if (ent.tipo === 'polilinea') return ent.vertices;
  return [];
}

/** Puntos medios de cada tramo. */
export function mediosDe(ent) {
  return segmentosDe(ent).map(([a, b]) => puntoMedio(a, b));
}
