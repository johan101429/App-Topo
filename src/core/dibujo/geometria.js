// ─────────────────────────────────────────────────────────────
// core/dibujo/geometria.js
// Cálculos geométricos básicos en el plano (2D).
//
// CONVENCIÓN DE COORDENADAS DEL DIBUJO (igual que AutoCAD y DXF):
//   x = Este,  y = Norte   (en metros, coordenadas reales)
//   z = Cota   (opcional: solo la tienen los vértices pegados a un
//               punto topográfico; ver cotas.js)
// Los ángulos se miden en grados, desde el Este y en sentido
// antihorario (0° = Este, 90° = Norte), como en AutoCAD.
//
// Sin React ni Three.js: solo números.
// ─────────────────────────────────────────────────────────────

export const GRADOS = Math.PI / 180;

export function distancia(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function puntoMedio(a, b) {
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  // Si ambos extremos tienen cota, el medio también (promedio).
  if (typeof a.z === 'number' && typeof b.z === 'number') m.z = (a.z + b.z) / 2;
  return m;
}

/** Punto a cierta distancia y ángulo (grados) desde `origen`. */
export function polar(origen, dist, anguloGrados) {
  const a = anguloGrados * GRADOS;
  return { x: origen.x + dist * Math.cos(a), y: origen.y + dist * Math.sin(a) };
}

/** Ángulo (grados, 0–360) de la recta que va de `a` a `b`. */
export function angulo(a, b) {
  const g = Math.atan2(b.y - a.y, b.x - a.x) / GRADOS;
  return (g + 360) % 360;
}

/**
 * Intersección de dos segmentos AB y CD.
 * Devuelve el punto o null si no se cruzan (o son paralelos).
 */
export function interseccionSegmentos(a, b, c, d) {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const den = r.x * s.y - r.y * s.x; // "producto cruz": 0 si son paralelos
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
  // t y u entre 0 y 1 significa que el cruce cae dentro de ambos segmentos.
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return { x: a.x + t * r.x, y: a.y + t * r.y };
}

/** Pie de la perpendicular desde `p` a la recta AB, si cae dentro del segmento. */
export function piePerpendicular(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const largo2 = dx * dx + dy * dy;
  if (largo2 === 0) return null;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / largo2;
  if (t < 0 || t > 1) return null;
  return { x: a.x + t * dx, y: a.y + t * dy };
}

/** Distancia más corta de `p` al segmento AB (para saber qué objeto se tocó). */
export function distanciaASegmento(p, a, b) {
  const pie = piePerpendicular(p, a, b);
  if (pie) return distancia(p, pie);
  return Math.min(distancia(p, a), distancia(p, b));
}

// ── Círculos y arcos ─────────────────────────────────────────

/** Lleva un ángulo (grados) al rango 0 – 360. */
export function normalizarAngulo(g) {
  return ((g % 360) + 360) % 360;
}

/**
 * ¿El ángulo `g` está dentro del arco que va de `inicio` a `fin`
 * en sentido antihorario? (todo en grados)
 */
export function anguloEnArco(g, inicio, fin) {
  const barrido = normalizarAngulo(fin - inicio) || 360;
  return normalizarAngulo(g - inicio) <= barrido + 1e-9;
}

/**
 * Cruces de un segmento AB con un círculo (centro c, radio r).
 * Se resuelve la ecuación de segundo grado |A + t·(B−A) − C|² = r².
 * @returns {Array<{x,y}>} 0, 1 o 2 puntos dentro del segmento
 */
export function interseccionSegmentoCirculo(a, b, c, r) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const fx = a.x - c.x, fy = a.y - c.y;
  const A = dx * dx + dy * dy;
  if (A === 0) return [];
  const B = 2 * (fx * dx + fy * dy);
  const C = fx * fx + fy * fy - r * r;
  const disc = B * B - 4 * A * C; // "discriminante": < 0 = no se tocan
  if (disc < 0) return [];
  const raiz = Math.sqrt(disc);
  const ts = disc === 0 ? [-B / (2 * A)] : [(-B - raiz) / (2 * A), (-B + raiz) / (2 * A)];
  return ts.filter((t) => t >= -1e-9 && t <= 1 + 1e-9).map((t) => ({ x: a.x + t * dx, y: a.y + t * dy }));
}

/** Cruces de dos círculos. @returns {Array<{x,y}>} 0, 1 o 2 puntos */
export function interseccionCirculos(c1, r1, c2, r2) {
  const d = distancia(c1, c2);
  if (d === 0 || d > r1 + r2 + 1e-9 || d < Math.abs(r1 - r2) - 1e-9) return [];
  // a = distancia desde c1 hasta la cuerda que une los dos cruces.
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(r1 * r1 - a * a, 0));
  const mx = c1.x + (a * (c2.x - c1.x)) / d, my = c1.y + (a * (c2.y - c1.y)) / d;
  const ox = (-(c2.y - c1.y) * h) / d, oy = ((c2.x - c1.x) * h) / d;
  if (h < 1e-12) return [{ x: mx, y: my }];
  return [{ x: mx + ox, y: my + oy }, { x: mx - ox, y: my - oy }];
}

/**
 * Cruce de dos RECTAS infinitas (no segmentos): la que pasa por A y B
 * y la que pasa por C y D. Sirve para unir tramos en la equidistancia.
 * @returns {{x,y}|null}  null si son paralelas
 */
export function interseccionRectas(a, b, c, d) {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
  return { x: a.x + t * r.x, y: a.y + t * r.y };
}

/**
 * ¿De qué lado de la recta AB está el punto P?
 * +1 = a la izquierda (mirando de A hacia B), −1 = a la derecha, 0 = encima.
 */
export function lado(p, a, b) {
  const cruz = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  return Math.sign(cruz);
}
