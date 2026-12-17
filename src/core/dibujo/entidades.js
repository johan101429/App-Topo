// ─────────────────────────────────────────────────────────────
// core/dibujo/entidades.js
// Las "entidades" son los objetos dibujados, igual que en AutoCAD
// y en un DXF: LINEA, POLILINEA, CIRCULO...
//
// Cada entidad es un objeto simple (se puede guardar en JSON tal cual):
//   { id, tipo: 'linea',     capa, a:{x,y}, b:{x,y} }
//   { id, tipo: 'polilinea', capa, vertices:[{x,y},...], cerrada }
//   { id, tipo: 'circulo',   capa, centro:{x,y}, radio }
//   { id, tipo: 'arco',      capa, centro:{x,y}, radio, inicio, fin }
//        (ángulos en grados; el arco va de `inicio` a `fin` en sentido antihorario)
//   { id, tipo: 'texto',     capa, posicion:{x,y}, texto, altura, angulo, alineacion }
//        (altura en metros reales; alineacion 'izquierda' o 'centro')
//   { id, tipo: 'cota',      capa, a:{x,y}, b:{x,y}, linea:{x,y}, altura }
//        (cota alineada: mide de a a b; la línea de cota pasa por `linea`.
//         Ver acotar.js. OJO: "cota" aquí es la medida dibujada, no la altura)
//
// Coordenadas reales: x = Este, y = Norte y, opcional, z = Cota
// (ver geometria.js y cotas.js). Una polilínea con z es una "polilínea 3D".
// ─────────────────────────────────────────────────────────────
import { puntoMedio, polar, normalizarAngulo, GRADOS } from './geometria.js';
import { geometriaCota } from './acotar.js';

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

export function crearArco(centro, radio, inicio, fin, capa = '0') {
  return { id: nuevoId(), tipo: 'arco', capa, centro: { x: centro.x, y: centro.y }, radio, inicio: normalizarAngulo(inicio), fin: normalizarAngulo(fin) };
}

export function crearTexto(posicion, texto, altura = 1, angulo = 0, capa = '0', alineacion = 'izquierda') {
  return { id: nuevoId(), tipo: 'texto', capa, posicion: { x: posicion.x, y: posicion.y }, texto: String(texto), altura, angulo, alineacion };
}

export function crearCota(a, b, linea, altura = 1, capa = '0') {
  return { id: nuevoId(), tipo: 'cota', capa, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, linea: { x: linea.x, y: linea.y }, altura };
}

/** Copia de una entidad con otro id (para COPIAR). */
export function clonar(ent) {
  return { ...structuredClone(ent), id: nuevoId() };
}

/** Grados que recorre un arco (de 0 a 360). */
export function barridoDe(arco) {
  return normalizarAngulo(arco.fin - arco.inicio) || 360;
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
  if (ent.tipo === 'arco') return [polar(ent.centro, ent.radio, ent.inicio), polar(ent.centro, ent.radio, ent.fin)];
  return [];
}

/** Puntos medios de cada tramo. */
export function mediosDe(ent) {
  if (ent.tipo === 'arco') return [polar(ent.centro, ent.radio, ent.inicio + barridoDe(ent) / 2)];
  return segmentosDe(ent).map(([a, b]) => puntoMedio(a, b));
}

/** Puntos de un círculo o arco, como polígono de muchos lados. */
function puntosDeCurva(centro, radio, inicio, barrido, lados) {
  const n = Math.max(2, Math.ceil((lados * barrido) / 360));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = (inicio + (barrido * i) / n) * GRADOS;
    pts.push({ x: centro.x + radio * Math.cos(a), y: centro.y + radio * Math.sin(a) });
  }
  return pts;
}

/**
 * Cómo se DIBUJA una entidad: lista de trazos, cada uno una lista de
 * puntos unidos por rectas. Lo usan la pantalla (Three.js) y el plano PDF.
 * Los textos no van aquí (ver textosDe).
 */
export function trazosDe(ent, lados = 96) {
  switch (ent.tipo) {
    case 'linea': return [[ent.a, ent.b]];
    case 'polilinea': {
      const v = ent.vertices;
      return [ent.cerrada && v.length > 2 ? [...v, v[0]] : v];
    }
    case 'circulo': return [puntosDeCurva(ent.centro, ent.radio, 0, 360, lados)];
    case 'arco': return [puntosDeCurva(ent.centro, ent.radio, ent.inicio, barridoDe(ent), lados)];
    case 'cota': return geometriaCota(ent).trazos;
    default: return [];
  }
}

/**
 * Textos que lleva una entidad: { posicion, texto, altura, angulo, alineacion }.
 * El texto de una cota es su medida.
 */
export function textosDe(ent) {
  if (ent.tipo === 'texto') {
    return [{ posicion: ent.posicion, texto: ent.texto, altura: ent.altura, angulo: ent.angulo ?? 0, alineacion: ent.alineacion ?? 'izquierda' }];
  }
  if (ent.tipo === 'cota') return [geometriaCota(ent).texto];
  return [];
}
