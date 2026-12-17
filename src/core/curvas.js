// ─────────────────────────────────────────────────────────────
// core/curvas.js
// Curvas de nivel sobre la superficie TIN. Hito 3.
//
// Una curva de nivel es donde un plano horizontal a cierta cota corta
// el terreno. Como cada triángulo del TIN es plano, ese corte dentro de
// un triángulo es siempre un segmento recto. Juntando los segmentos de
// todos los triángulos salen las curvas.
// ─────────────────────────────────────────────────────────────
import { numTriangulos, esquinas } from './tin.js';

// Más curvas que esto no se ven y pondrían lento el celular.
export const MAX_CURVAS = 1000;

/**
 * Punto donde la cota `cota` cruza el lado p→q (regla de tres).
 * Se usa también en el corte y lleno (Hito 4).
 * @returns {{e:number, n:number, z:number}}
 */
export function puntoDeCruce(p, q, cota) {
  const t = (cota - p.z) / (q.z - p.z); // 0 = en p, 1 = en q
  return { e: p.e + t * (q.e - p.e), n: p.n + t * (q.n - p.n), z: cota };
}

/**
 * Corta un triángulo con la cota dada.
 * @returns {[number,number,number,number] | null}  segmento [e1, n1, e2, n2],
 *          o null si la cota no cruza el triángulo.
 *
 * Truco: un punto con cota EXACTA (por ejemplo 102.00 en la curva 102)
 * se cuenta como "arriba" (>=). Así nunca salen tres cruces ni
 * divisiones por cero.
 */
export function cortarTriangulo(a, b, c, cota) {
  const cruces = [];
  for (const [p, q] of [[a, b], [b, c], [c, a]]) {
    if ((p.z >= cota) !== (q.z >= cota)) { // un extremo arriba y el otro abajo
      const x = puntoDeCruce(p, q, cota);
      cruces.push(x.e, x.n);
    }
  }
  return cruces.length === 4 ? cruces : null;
}

/**
 * Cotas que hay que trazar entre zMin y zMax.
 * La cota se calcula como k × intervalo con k entero (no sumando
 * 0.5 + 0.5 + …) para no acumular errores como 101.99999.
 * @returns {Array<{k:number, cota:number}>}
 */
export function cotasDeCurvas(zMin, zMax, intervalo) {
  if (!(intervalo > 0) || !(zMax >= zMin)) return [];
  const kMin = Math.ceil(zMin / intervalo - 1e-9);
  const kMax = Math.floor(zMax / intervalo + 1e-9);
  const lista = [];
  for (let k = kMin; k <= kMax && lista.length < MAX_CURVAS; k++) {
    // toFixed + Number limpia la cola de decimales (0.1 × 3 = 0.30000000000000004).
    lista.push({ k, cota: Number((k * intervalo).toFixed(6)) });
  }
  return lista;
}

/**
 * Todas las curvas de nivel del TIN.
 *
 * @param {object} tin        superficie de core/tin.js
 * @param {number} intervalo  metros entre curvas (por ejemplo 1)
 * @param {number} cadaMayor  cada cuántas curvas va una mayor (por ejemplo 5)
 * @returns {Array<{cota:number, mayor:boolean, segmentos:number[]}>}
 *   segmentos = [e1,n1,e2,n2, e1,n1,e2,n2, ...] (de a 4 números por segmento).
 *   Solo se devuelven las cotas que tienen algún segmento.
 */
export function curvasDeNivel(tin, intervalo, cadaMayor = 5) {
  const nt = numTriangulos(tin);
  if (nt === 0) return [];
  let zMin = Infinity, zMax = -Infinity;
  for (const p of tin.puntos) { if (p.z < zMin) zMin = p.z; if (p.z > zMax) zMax = p.z; }

  const cotas = cotasDeCurvas(zMin, zMax, intervalo);
  const porCota = new Map(cotas.map(({ k, cota }) => [k, { cota, mayor: cadaMayor > 0 && k % cadaMayor === 0, segmentos: [] }]));

  // Triángulo por triángulo: solo se prueban las cotas que caen entre
  // su esquina más baja y su esquina más alta (así es rápido).
  for (let t = 0; t < nt; t++) {
    const [a, b, c] = esquinas(tin, t);
    const bajo = Math.min(a.z, b.z, c.z);
    const alto = Math.max(a.z, b.z, c.z);
    for (const { k, cota } of cotasDeCurvas(bajo, alto, intervalo)) {
      const curva = porCota.get(k);
      if (!curva) continue; // pasa del máximo de curvas
      const seg = cortarTriangulo(a, b, c, cota);
      if (seg) curva.segmentos.push(...seg);
    }
  }
  return [...porCota.values()].filter((c) => c.segmentos.length > 0);
}

/** Cuántas curvas saldrían con un intervalo (para avisar si son demasiadas). */
export function cuantasCurvas(tin, intervalo) {
  let zMin = Infinity, zMax = -Infinity;
  for (const p of tin.puntos) { if (p.z < zMin) zMin = p.z; if (p.z > zMax) zMax = p.z; }
  if (!(intervalo > 0) || tin.puntos.length === 0) return 0;
  return Math.max(Math.floor(zMax / intervalo + 1e-9) - Math.ceil(zMin / intervalo - 1e-9) + 1, 0);
}
