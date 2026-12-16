// ─────────────────────────────────────────────────────────────
// core/dibujo/cotas.js
// Cota (Z) de los vértices del dibujo, para verlo en 3D sobre el terreno.
//
// Regla:
//  1. Si el vértice se pegó a un punto topográfico, ya trae su cota (v.z).
//  2. Si no, se ESTIMA la cota del terreno en ese lugar con los puntos
//     topográficos más cercanos (promedio ponderado por distancia, "IDW").
//
// Cuando exista la superficie TIN (Hito 2), la estimación del paso 2
// se cambiará por la cota exacta sobre el TIN.
// ─────────────────────────────────────────────────────────────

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

/** Cota de un vértice: la suya si la tiene, o la estimada del terreno. */
export function cotaDeVertice(v, puntos, porDefecto = 0) {
  if (typeof v.z === 'number') return v.z;
  return cotaTerreno(v, puntos) ?? porDefecto;
}
