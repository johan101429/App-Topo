// ─────────────────────────────────────────────────────────────
// core/dibujo/acotar.js
// Cotas de dimensión (la medida dibujada en el plano, como DIMALIGNED
// de AutoCAD). No confundir con la cota = altura (ver cotas.js).
//
// Una cota guarda solo 3 puntos: los dos que mide (a, b) y un punto
// por donde pasa la línea de cota (linea). Todo lo demás (líneas de
// extensión, marcas inclinadas y el texto con la medida) se CALCULA
// aquí, así al mover la cota todo se recalcula solo.
//
//        |  12.35  |      ← texto, centrado y encima de la línea
//        /---------/      ← línea de cota con marcas inclinadas (45°)
//        |         |      ← líneas de extensión
//        a         b
// ─────────────────────────────────────────────────────────────
import { distancia, angulo, normalizarAngulo, GRADOS } from './geometria.js';

/** Medida como texto, con 2 decimales y punto decimal (como en los planos). */
export function textoMedida(metros) {
  return metros.toFixed(2);
}

/**
 * Ángulo para que un texto se lea bien (nunca de cabeza): si apunta
 * hacia la izquierda se gira 180°.
 */
export function anguloLegible(grados) {
  const g = normalizarAngulo(grados);
  return g > 90 && g <= 270 ? normalizarAngulo(g + 180) : g;
}

/**
 * Calcula el dibujo de una cota.
 * @param {{a, b, linea, altura}} cota
 * @returns {{ trazos: Array<Array<{x,y}>>, texto: {posicion, texto, altura, angulo, alineacion}, medida: number }}
 */
export function geometriaCota({ a, b, linea, altura = 1 }) {
  const medida = distancia(a, b);
  if (medida === 0) return { trazos: [], texto: { posicion: a, texto: '0.00', altura, angulo: 0, alineacion: 'centro' }, medida };

  // u = dirección de a hacia b; n = perpendicular (90° a la izquierda).
  const u = { x: (b.x - a.x) / medida, y: (b.y - a.y) / medida };
  const n = { x: -u.y, y: u.x };
  // d = qué tan lejos (y hacia qué lado) quedó la línea de cota.
  const d = (linea.x - a.x) * n.x + (linea.y - a.y) * n.y;
  const s = d >= 0 ? 1 : -1;
  const mas = (p, v, k) => ({ x: p.x + v.x * k, y: p.y + v.y * k });

  const a2 = mas(a, n, d); // extremos de la línea de cota
  const b2 = mas(b, n, d);
  const separacion = 0.25 * altura; // hueco entre el objeto y la línea de extensión
  const sobresale = 0.5 * altura; // cuánto pasa la extensión más allá de la línea de cota

  const trazos = [];
  // Líneas de extensión (solo si la cota está separada del objeto).
  if (Math.abs(d) > separacion) {
    trazos.push([mas(a, n, s * separacion), mas(a2, n, s * sobresale)]);
    trazos.push([mas(b, n, s * separacion), mas(b2, n, s * sobresale)]);
  }
  // Línea de cota.
  trazos.push([a2, b2]);
  // Marcas inclinadas a 45° en cada extremo (como en los planos de obra).
  const diag = { x: (u.x + n.x) / Math.SQRT2, y: (u.y + n.y) / Math.SQRT2 };
  for (const p of [a2, b2]) trazos.push([mas(p, diag, -0.5 * altura), mas(p, diag, 0.5 * altura)]);

  // Texto: en el centro, un poco por encima de la línea (encima según como se lee).
  const ang = anguloLegible(angulo(a, b));
  const arriba = { x: -Math.sin(ang * GRADOS), y: Math.cos(ang * GRADOS) };
  const medio = { x: (a2.x + b2.x) / 2, y: (a2.y + b2.y) / 2 };
  const texto = { posicion: mas(medio, arriba, 0.3 * altura), texto: textoMedida(medida), altura, angulo: ang, alineacion: 'centro' };

  return { trazos, texto, medida };
}
