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
