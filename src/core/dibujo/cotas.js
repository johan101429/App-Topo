// ─────────────────────────────────────────────────────────────
// core/dibujo/cotas.js
// Cota (Z) de los vértices del dibujo, para verlo en 3D sobre el terreno.
//
// Regla:
//  1. Si el vértice se pegó a un punto topográfico, ya trae su cota (v.z).
//  2. Si no, y hay superficie TIN (Hito 2), se usa la cota EXACTA del
//     terreno sobre el TIN en ese lugar.
//  3. Si no hay TIN o el vértice cae por fuera de él, se ESTIMA con los
//     puntos topográficos más cercanos (promedio ponderado por distancia, "IDW").
// ─────────────────────────────────────────────────────────────
import { cotaEnTIN } from '../tin.js';

const VECINOS = 4; // cuántos puntos cercanos se usan para estimar

/**
 * Estima la cota del terreno en (x, y) a partir de los puntos topográficos.
 * Los puntos cercanos pesan más (peso = 1 / distancia²).
 *
 * @param {{x:number,y:number}} p   x = Este, y = Norte
 * @param {Array<{n,e,z}>} puntos
 * @returns {number|null}  null si no hay puntos
 */
export function cotaTerreno(p, puntos) {
  if (puntos.length === 0) return null;
  // Buscamos los VECINOS más cercanos (búsqueda simple; suficiente para miles de puntos).
  const cercanos = [];
  for (const pt of puntos) {
    const d2 = (pt.e - p.x) ** 2 + (pt.n - p.y) ** 2;
    if (d2 < 1e-12) return pt.z; // cae justo sobre un punto
    if (cercanos.length < VECINOS) {
      cercanos.push({ d2, z: pt.z });
      cercanos.sort((a, b) => a.d2 - b.d2);
    } else if (d2 < cercanos[VECINOS - 1].d2) {
      cercanos[VECINOS - 1] = { d2, z: pt.z };
      cercanos.sort((a, b) => a.d2 - b.d2);
    }
  }
  let suma = 0, pesos = 0;
  for (const { d2, z } of cercanos) {
    const w = 1 / d2;
    suma += w * z;
    pesos += w;
  }
  return suma / pesos;
}

/**
 * Cota de un vértice: la suya si la tiene; si no, la del TIN; si no,
 * la estimada con los puntos cercanos.
 * @param {{x,y,z?}} v
 * @param {Array} puntos  puntos topográficos
 * @param {number} porDefecto  si no hay nada con qué calcular
 * @param {object|null} tin  superficie de core/tin.js (opcional)
 */
export function cotaDeVertice(v, puntos, porDefecto = 0, tin = null) {
  if (typeof v.z === 'number') return v.z;
  if (tin) {
    const z = cotaEnTIN(tin, v.x, v.y);
    if (z != null) return z;
  }
  return cotaTerreno(v, puntos) ?? porDefecto;
}
