// ─────────────────────────────────────────────────────────────
// core/dibujo/edicion.js
// Herramientas para MODIFICAR el dibujo, como en AutoCAD:
//   - tocar un objeto (saber cuál se tocó)
//   - DESPLAZAR / COPIAR  → trasladar
//   - RECORTAR            → recortar
//   - EQUIDISTANCIA       → equidistancia (OFFSET)
//
// Funciones "puras": reciben entidades y devuelven entidades NUEVAS,
// nunca modifican las que reciben (así funciona Deshacer).
// ─────────────────────────────────────────────────────────────
import {
  distancia, distanciaASegmento, interseccionSegmentos, interseccionSegmentoCirculo,
  interseccionCirculos, interseccionRectas, lado, angulo, anguloEnArco, normalizarAngulo, polar, GRADOS,
} from './geometria.js';
import { crearLinea, crearPolilinea, crearCirculo, crearArco, segmentosDe, trazosDe, textosDe, barridoDe } from './entidades.js';

const EPS = 1e-7;

// ── Mover ───────────────────────────────────────────────────

/**
 * Traslada una entidad dx, dy metros (conserva el id).
 * La cota (z) de los vértices se quita: en el nuevo sitio ya no
 * corresponde, y en 3D se tomará la del terreno.
 */
export function trasladar(ent, dx, dy) {
  const m = (p) => ({ x: p.x + dx, y: p.y + dy });
  switch (ent.tipo) {
    case 'linea': return { ...ent, a: m(ent.a), b: m(ent.b) };
    case 'polilinea': return { ...ent, vertices: ent.vertices.map(m) };
    case 'circulo':
    case 'arco': return { ...ent, centro: m(ent.centro) };
    case 'texto': return { ...ent, posicion: m(ent.posicion) };
    case 'cota': return { ...ent, a: m(ent.a), b: m(ent.b), linea: m(ent.linea) };
    default: return ent;
  }
}

// ── Tocar un objeto ─────────────────────────────────────────

/** Distancia del punto p al recuadro de un texto (0 si está adentro). */
function distanciaATexto(p, t) {
  const ancho = t.altura * 0.8 * Math.max(t.texto.length, 1); // ancho aproximado
  const a = -(t.angulo ?? 0) * GRADOS;
  // Pasamos p a los ejes del texto (x a lo largo del renglón, y hacia arriba).
  const dx = p.x - t.posicion.x, dy = p.y - t.posicion.y;
  const x = dx * Math.cos(a) - dy * Math.sin(a);
  const y = dx * Math.sin(a) + dy * Math.cos(a);
  const x0 = t.alineacion === 'centro' ? -ancho / 2 : 0;
  const fx = Math.max(x0 - x, 0, x - (x0 + ancho));
  const fy = Math.max(-y, 0, y - t.altura);
  return Math.hypot(fx, fy);
}

/** Distancia más corta de un punto a una entidad (para saber qué se tocó). */
export function distanciaAEntidad(p, ent) {
  if (ent.tipo === 'circulo') return Math.abs(distancia(p, ent.centro) - ent.radio);
  if (ent.tipo === 'arco') {
    if (anguloEnArco(angulo(ent.centro, p), ent.inicio, ent.fin)) return Math.abs(distancia(p, ent.centro) - ent.radio);
    return Math.min(distancia(p, polar(ent.centro, ent.radio, ent.inicio)), distancia(p, polar(ent.centro, ent.radio, ent.fin)));
  }
  let d = Infinity;
  for (const trazo of trazosDe(ent, 24)) {
    for (let i = 0; i < trazo.length - 1; i++) d = Math.min(d, distanciaASegmento(p, trazo[i], trazo[i + 1]));
  }
  for (const t of textosDe(ent)) d = Math.min(d, distanciaATexto(p, t));
  return d;
}

/** La entidad más cercana al punto, si está a menos de `tolerancia` metros. */
export function entidadEn(p, entidades, tolerancia) {
  let mejor = null, mejorD = tolerancia;
  for (const ent of entidades) {
    const d = distanciaAEntidad(p, ent);
    if (d <= mejorD) { mejorD = d; mejor = ent; }
  }
  return mejor;
}

// ── Recortar ────────────────────────────────────────────────

/** Las piezas "cortantes" de una entidad: tramos rectos y círculos/arcos. */
function piezasCortantes(ent) {
  if (ent.tipo === 'circulo') return { tramos: [], curvas: [{ c: ent.centro, r: ent.radio }] };
  if (ent.tipo === 'arco') return { tramos: [], curvas: [{ c: ent.centro, r: ent.radio, inicio: ent.inicio, fin: ent.fin }] };
  if (ent.tipo === 'linea' || ent.tipo === 'polilinea') return { tramos: segmentosDe(ent), curvas: [] };
  return { tramos: [], curvas: [] }; // textos y cotas no cortan
}

const enCurva = (p, k) => k.inicio == null || anguloEnArco(angulo(k.c, p), k.inicio, k.fin);

/** Puntos donde un tramo AB cruza a las cortantes. */
function crucesConTramo(a, b, cortantes) {
  const out = [];
  for (const { tramos, curvas } of cortantes) {
    for (const [c, d] of tramos) {
      const p = interseccionSegmentos(a, b, c, d);
      if (p) out.push(p);
    }
    for (const k of curvas) out.push(...interseccionSegmentoCirculo(a, b, k.c, k.r).filter((p) => enCurva(p, k)));
  }
  return out;
}

/** Puntos donde un círculo (c, r) cruza a las cortantes. */
function crucesConCirculo(c, r, cortantes) {
  const out = [];
  for (const { tramos, curvas } of cortantes) {
    for (const [a, b] of tramos) out.push(...interseccionSegmentoCirculo(a, b, c, r));
    for (const k of curvas) out.push(...interseccionCirculos(c, r, k.c, k.r).filter((p) => enCurva(p, k)));
  }
  return out;
}

/**
 * Elige qué tramo quitar en una recta "medida" de 0 a `total`:
 * el que queda entre los dos cortes más cercanos al lugar tocado (s).
 * @returns {{lo, hi} | null}   null si no hay cortes alrededor
 */
function tramoAQuitar(cortes, s, total, cerrada) {
  const lista = [...new Set(cortes.map((c) => Math.round(c / EPS) * EPS))].sort((x, y) => x - y);
  if (cerrada) {
    if (lista.length < 2) return null;
    const antes = lista.filter((c) => c < s);
    const despues = lista.filter((c) => c > s);
    return { lo: antes.length ? antes[antes.length - 1] : lista[lista.length - 1], hi: despues.length ? despues[0] : lista[0] };
  }
  const internos = lista.filter((c) => c > EPS && c < total - EPS);
  const antes = internos.filter((c) => c < s);
  const despues = internos.filter((c) => c > s);
  const lo = antes.length ? antes[antes.length - 1] : 0;
  const hi = despues.length ? despues[0] : total;
  if (lo === 0 && hi === total) return null;
  return { lo, hi };
}

/** Punto a la distancia s a lo largo de un camino (con cota si ambos extremos la tienen). */
function puntoEn(camino, acum, s) {
  let i = 0;
  while (i < camino.length - 2 && acum[i + 1] < s) i++;
  const a = camino[i], b = camino[i + 1];
  const largo = acum[i + 1] - acum[i];
  const t = largo > 0 ? Math.min(Math.max((s - acum[i]) / largo, 0), 1) : 0;
  const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  if (typeof a.z === 'number' && typeof b.z === 'number') p.z = a.z + (b.z - a.z) * t;
  return p;
}

/** Vértices del camino entre las distancias s1 y s2 (s1 < s2). */
function subCamino(camino, acum, s1, s2) {
  const pts = [puntoEn(camino, acum, s1)];
  for (let i = 0; i < camino.length; i++) if (acum[i] > s1 + EPS && acum[i] < s2 - EPS) pts.push({ ...camino[i] });
  pts.push(puntoEn(camino, acum, s2));
  return pts;
}

/** Longitudes acumuladas de un camino: [0, l1, l1+l2, ...]. */
function acumulado(camino) {
  const acum = [0];
  for (let i = 1; i < camino.length; i++) acum.push(acum[i - 1] + distancia(camino[i - 1], camino[i]));
  return acum;
}

/**
 * RECORTAR (modo rápido de AutoCAD): quita el pedazo del objeto que se
 * tocó, entre los dos cruces más cercanos con los demás objetos.
 *
 * @param {object} ent         objeto a recortar
 * @param {{x,y}} toque        dónde se tocó (decide qué pedazo se va)
 * @param {Array} otras        los demás objetos (sirven de "tijera")
 * @returns {{nuevas: Array, error: string|null}}
 *   nuevas = las piezas que quedan (0, 1 o 2 objetos) que reemplazan a `ent`
 */
export function recortar(ent, toque, otras) {
  const cortantes = otras.filter((o) => o.id !== ent.id).map(piezasCortantes);
  const sinCruces = { nuevas: [], error: 'Ese objeto no cruza con nada: no hay dónde cortarlo' };
  const capa = ent.capa;

  if (ent.tipo === 'linea' || ent.tipo === 'polilinea') {
    const cerrada = ent.tipo === 'polilinea' && ent.cerrada && ent.vertices.length > 2;
    const base = ent.tipo === 'linea' ? [ent.a, ent.b] : ent.vertices;
    const camino = cerrada ? [...base, base[0]] : base;
    const acum = acumulado(camino);
    const total = acum[acum.length - 1];

    // Cruces, expresados como distancia desde el inicio del camino.
    const cortes = [];
    let sToque = 0, dToque = Infinity;
    for (let i = 0; i < camino.length - 1; i++) {
      const a = camino[i], b = camino[i + 1];
      for (const p of crucesConTramo(a, b, cortantes)) cortes.push(acum[i] + distancia(a, p));
      const d = distanciaASegmento(toque, a, b);
      if (d < dToque) {
        dToque = d;
        const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
        const t = Math.min(Math.max(((toque.x - a.x) * (b.x - a.x) + (toque.y - a.y) * (b.y - a.y)) / l2, 0), 1);
        sToque = acum[i] + t * Math.sqrt(l2);
      }
    }
    const q = tramoAQuitar(cortes, sToque, total, cerrada);
    if (!q) return sinCruces;

    // Pedazos que quedan, como caminos de puntos.
    let piezas;
    if (cerrada) {
      // Se recorre de `hi` hacia adelante hasta `lo`, dando la vuelta si hace falta.
      const doble = [...camino, ...camino.slice(1)];
      const acumDoble = acumulado(doble);
      const fin = q.lo > q.hi ? q.lo : q.lo + total;
      piezas = [subCamino(doble, acumDoble, q.hi, fin)];
    } else {
      piezas = [];
      if (q.lo > EPS) piezas.push(subCamino(camino, acum, 0, q.lo));
      if (q.hi < total - EPS) piezas.push(subCamino(camino, acum, q.hi, total));
    }
    const nuevas = piezas.map((pts) => (ent.tipo === 'linea' ? crearLinea(pts[0], pts[pts.length - 1], capa) : crearPolilinea(pts, false, capa)));
    return { nuevas, error: null };
  }

  if (ent.tipo === 'circulo' || ent.tipo === 'arco') {
    const esArco = ent.tipo === 'arco';
    const inicio = esArco ? ent.inicio : 0;
    const total = esArco ? barridoDe(ent) : 360;
    // En un círculo o arco la "distancia" es el ángulo desde el inicio.
    const param = (p) => normalizarAngulo(angulo(ent.centro, p) - inicio);
    const cortes = crucesConCirculo(ent.centro, ent.radio, cortantes)
      .filter((p) => !esArco || anguloEnArco(angulo(ent.centro, p), ent.inicio, ent.fin))
      .map(param);
    const q = tramoAQuitar(cortes, param(toque), total, !esArco);
    if (!q) return { nuevas: [], error: esArco ? sinCruces.error : 'Para recortar un círculo debe cruzarse con algo en dos puntos' };
    const nuevas = [];
    if (!esArco) nuevas.push(crearArco(ent.centro, ent.radio, inicio + q.hi, inicio + q.lo, capa));
    else {
      if (q.lo > EPS) nuevas.push(crearArco(ent.centro, ent.radio, inicio, inicio + q.lo, capa));
      if (q.hi < total - EPS) nuevas.push(crearArco(ent.centro, ent.radio, inicio + q.hi, ent.fin, capa));
    }
    return { nuevas, error: null };
  }

  return { nuevas: [], error: 'Los textos y las cotas no se recortan' };
}

// ── Equidistancia ───────────────────────────────────────────

/** Quita vértices repetidos seguidos (tramos de largo cero). */
function sinRepetidos(vs) {
  return vs.filter((v, i) => i === 0 || distancia(v, vs[i - 1]) > EPS);
}

/**
 * EQUIDISTANCIA (OFFSET): copia paralela del objeto a `d` metros,
 * hacia el lado donde está `ladoPunto`.
 * @returns {{nueva: object|null, error: string|null}}
 */
export function equidistancia(ent, d, ladoPunto) {
  if (!(d > 0)) return { nueva: null, error: 'La distancia debe ser mayor que cero' };
  const capa = ent.capa;
  // Mueve el tramo AB hacia su izquierda (s = +1) o derecha (s = −1).
  const correr = (a, b, s) => {
    const l = distancia(a, b);
    const nx = (-(b.y - a.y) / l) * d * s, ny = ((b.x - a.x) / l) * d * s;
    return [{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }];
  };

  if (ent.tipo === 'linea') {
    const s = lado(ladoPunto, ent.a, ent.b);
    if (s === 0 || distancia(ent.a, ent.b) === 0) return { nueva: null, error: 'Toca a un lado de la línea' };
    const [a, b] = correr(ent.a, ent.b, s);
    return { nueva: crearLinea(a, b, capa), error: null };
  }

  if (ent.tipo === 'circulo' || ent.tipo === 'arco') {
    const adentro = distancia(ladoPunto, ent.centro) < ent.radio;
    const r = adentro ? ent.radio - d : ent.radio + d;
    if (r <= EPS) return { nueva: null, error: 'La distancia es mayor que el radio' };
    const nueva = ent.tipo === 'circulo'
      ? crearCirculo(ent.centro, r, capa)
      : crearArco(ent.centro, r, ent.inicio, ent.fin, capa);
    return { nueva, error: null };
  }

  if (ent.tipo === 'polilinea') {
    const cerrada = ent.cerrada && ent.vertices.length > 2;
    let vs = sinRepetidos(ent.vertices.map((v) => ({ x: v.x, y: v.y })));
    if (cerrada && vs.length > 1 && distancia(vs[0], vs[vs.length - 1]) <= EPS) vs = vs.slice(0, -1);
    if (vs.length < 2) return { nueva: null, error: 'La polilínea es muy corta' };
    const tramos = [];
    for (let i = 0; i < vs.length - 1; i++) tramos.push([vs[i], vs[i + 1]]);
    if (cerrada) tramos.push([vs[vs.length - 1], vs[0]]);

    // El lado lo decide el tramo más cercano al punto tocado.
    let cercano = tramos[0], dMin = Infinity;
    for (const t of tramos) {
      const dd = distanciaASegmento(ladoPunto, t[0], t[1]);
      if (dd < dMin) { dMin = dd; cercano = t; }
    }
    const s = lado(ladoPunto, cercano[0], cercano[1]);
    if (s === 0) return { nueva: null, error: 'Toca a un lado de la polilínea' };

    const corridos = tramos.map(([a, b]) => correr(a, b, s));
    const n = corridos.length;
    const nuevos = [];
    // Cada vértice nuevo es donde se cruzan los dos tramos corridos que llegan a él.
    const unir = (t1, t2) => interseccionRectas(t1[0], t1[1], t2[0], t2[1]) ?? t2[0];
    if (cerrada) {
      for (let i = 0; i < n; i++) nuevos.push(unir(corridos[(i - 1 + n) % n], corridos[i]));
    } else {
      nuevos.push(corridos[0][0]);
      for (let i = 1; i < n; i++) nuevos.push(unir(corridos[i - 1], corridos[i]));
      nuevos.push(corridos[n - 1][1]);
    }
    return { nueva: crearPolilinea(nuevos, cerrada, capa), error: null };
  }

  return { nueva: null, error: 'Equidistancia funciona con líneas, polilíneas, círculos y arcos' };
}
