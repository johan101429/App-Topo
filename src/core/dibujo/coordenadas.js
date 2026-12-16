// ─────────────────────────────────────────────────────────────
// core/dibujo/coordenadas.js
// Entrada de coordenadas por teclado, como en AutoCAD:
//
//   1000,2000     absoluta   → Este = 1000, Norte = 2000
//   @10,0         relativa   → 10 m al Este del último punto
//   @25<45        polar      → 25 m a 45° (desde el Este, antihorario)
//   15            distancia directa: 15 m en la dirección del cursor
//
// Se usa PUNTO como decimal y COMA para separar X,Y (igual que AutoCAD).
// También se acepta ";" como separador, por si escribes "1000,5;2000,3"
// con coma decimal.
// ─────────────────────────────────────────────────────────────
import { polar, distancia } from './geometria.js';

function num(t) {
  const s = t.trim().replace(',', '.');
  if (s === '') return NaN;
  return Number(s);
}

/**
 * Convierte lo que el usuario escribió en un punto.
 *
 * @param {string} texto
 * @param {{ultimo?: {x,y}, cursor?: {x,y}}} contexto
 *   ultimo: último punto marcado (necesario para @ y distancia directa)
 *   cursor: posición actual del puntero (da la dirección en distancia directa)
 * @returns {{punto:{x,y}} | {error:string}}
 */
export function interpretarCoordenada(texto, { ultimo, cursor } = {}) {
  const t = texto.trim().replace(/\s+/g, '');
  if (t === '') return { error: 'Escribe una coordenada' };

  const relativa = t.startsWith('@');
  const cuerpo = relativa ? t.slice(1) : t;

  if (relativa && !ultimo) return { error: 'Primero marca un punto para usar @' };

  // Polar: distancia<ángulo
  if (cuerpo.includes('<')) {
    const [d, a] = cuerpo.split('<').map(num);
    if (isNaN(d) || isNaN(a)) return { error: 'Formato polar: @distancia<ángulo' };
    const origen = relativa ? ultimo : { x: 0, y: 0 };
    return { punto: polar(origen, d, a) };
  }

  // X,Y  o  X;Y
  const sep = cuerpo.includes(';') ? ';' : ',';
  const partes = cuerpo.split(sep);
  if (partes.length === 2) {
    const x = num(partes[0]);
    const y = num(partes[1]);
    if (isNaN(x) || isNaN(y)) return { error: 'Formato: Este,Norte (ej. 1000,2000)' };
    return { punto: relativa ? { x: ultimo.x + x, y: ultimo.y + y } : { x, y } };
  }

  // Un solo número sin @: distancia directa en la dirección del cursor.
  if (!relativa && partes.length === 1) {
    const d = num(cuerpo);
    if (isNaN(d)) return { error: 'No entiendo la coordenada' };
    if (!ultimo) return { error: 'Primero marca un punto (o escribe Este,Norte)' };
    if (!cursor || distancia(ultimo, cursor) === 0) return { error: 'Mueve el cursor para dar la dirección' };
    const dx = cursor.x - ultimo.x, dy = cursor.y - ultimo.y;
    const k = d / Math.hypot(dx, dy);
    return { punto: { x: ultimo.x + dx * k, y: ultimo.y + dy * k } };
  }

  return { error: 'No entiendo la coordenada' };
}

/**
 * Modo ORTO: obliga a que el punto quede horizontal o vertical
 * respecto al último punto (lo que esté más cerca).
 */
export function aplicarOrto(punto, ultimo) {
  if (!ultimo) return punto;
  const dx = Math.abs(punto.x - ultimo.x);
  const dy = Math.abs(punto.y - ultimo.y);
  return dx >= dy ? { x: punto.x, y: ultimo.y } : { x: ultimo.x, y: punto.y };
}
