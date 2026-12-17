// ─────────────────────────────────────────────────────────────
// core/volumen.js
// Corte y lleno del terreno (TIN) contra una cota de diseño horizontal.
// Hito 4.
//
// Cada triángulo del TIN, comparado con la cota de diseño d, forma un
// prisma vertical. Su volumen es:
//
//     V = área en planta × ((z1 − d) + (z2 − d) + (z3 − d)) / 3
//
// V positivo = corte (el terreno está por encima del diseño);
// V negativo = lleno (el terreno está por debajo).
// La fórmula es exacta porque el triángulo es plano y el diseño también.
//
// Si el diseño CORTA el triángulo (unas esquinas arriba y otras abajo),
// primero se parte el triángulo por la línea de cota d, para separar
// lo que es corte de lo que es lleno.
//
// Todas las funciones aceptan un ÁREA opcional (polígono en planta
// [{e, n}, ...]): si se da, solo se cuenta el terreno dentro de ella
// (ver core/area.js, que recorta el TIN con el polígono).
// ─────────────────────────────────────────────────────────────
import { numTriangulos, esquinas, areaPlanta } from './tin.js';
import { puntoDeCruce } from './curvas.js';
import { recortarTIN } from './area.js';

/** Triángulos del terreno a usar: todos los del TIN, o solo lo que cae en el área. */
export function triangulosDe(tin, area = null) {
  if (area) return recortarTIN(tin, area);
  const r = [];
  for (let t = 0; t < numTriangulos(tin); t++) r.push(esquinas(tin, t));
  return r;
}

/**
 * Parte cada triángulo del TIN en piezas que son SOLO corte o SOLO lleno.
 *
 * @param {object} tin         superficie de core/tin.js
 * @param {number} cotaDiseno  cota de diseño d (m)
 * @param {Array<{e,n}>|null} area  solo dentro de este polígono (opcional)
 * @returns {Array<{tipo:'corte'|'lleno', a, b, c, area:number, volumen:number}>}
 *   a, b, c = esquinas {e, n, z}; volumen siempre positivo (m³).
 */
export function piezasCorteLleno(tin, cotaDiseno, area = null) {
  return piezasDeTriangulos(triangulosDe(tin, area), cotaDiseno);
}

/** Lo mismo, pero sobre una lista de triángulos [{e,n,z} ×3] ya preparada. */
export function piezasDeTriangulos(triangulos, cotaDiseno) {
  const piezas = [];
  const agregar = (tipo, a, b, c) => {
    const area = areaPlanta(a, b, c);
    if (area === 0) return; // pieza aplastada (pasa cuando el diseño toca justo una esquina)
    const difProm = (a.z - cotaDiseno + b.z - cotaDiseno + c.z - cotaDiseno) / 3;
    piezas.push({ tipo, a, b, c, area, volumen: Math.abs(area * difProm) });
  };

  for (const tri of triangulos) {
    // "Arriba" = terreno en o por encima del diseño (el mismo truco de >= de las curvas).
    const arriba = tri.map((p) => p.z >= cotaDiseno);
    const nArriba = arriba.filter(Boolean).length;

    // 1) Todo el triángulo de un solo lado.
    if (nArriba === 3) { agregar('corte', ...tri); continue; }
    if (nArriba === 0) { agregar('lleno', ...tri); continue; }

    // 2) Signos mezclados: una esquina queda SOLA de un lado.
    //    Si hay 1 arriba, la sola es esa; si hay 2 arriba, la sola es la de abajo.
    const iSola = arriba.indexOf(nArriba === 1);
    const sola = tri[iSola];
    const otra1 = tri[(iSola + 1) % 3];
    const otra2 = tri[(iSola + 2) % 3];
    // Puntos donde la línea de cota d cruza los dos lados que salen de la sola.
    const x = puntoDeCruce(sola, otra1, cotaDiseno);
    const y = puntoDeCruce(sola, otra2, cotaDiseno);

    const tipoSola = nArriba === 1 ? 'corte' : 'lleno';
    const tipoOtras = nArriba === 1 ? 'lleno' : 'corte';
    // La sola con los dos cruces forma un triángulo...
    agregar(tipoSola, sola, x, y);
    // ...y las otras dos esquinas con los cruces forman un cuadrilátero
    // (x, otra1, otra2, y), que se parte en dos triángulos.
    agregar(tipoOtras, x, otra1, otra2);
    agregar(tipoOtras, x, otra2, y);
  }
  return piezas;
}

/**
 * Volúmenes de corte y lleno.
 * @returns {{corte, lleno, neto, areaCorte, areaLleno}}
 *   corte y lleno en m³ (positivos); neto = corte − lleno
 *   (positivo: sobra material; negativo: falta material);
 *   áreas en planta en m² (sirven para descapote).
 */
export function corteYLleno(tin, cotaDiseno, area = null) {
  return sumarPiezas(piezasCorteLleno(tin, cotaDiseno, area));
}

/** Suma los volúmenes y áreas de unas piezas ya calculadas. */
export function sumarPiezas(piezas) {
  const r = { corte: 0, lleno: 0, neto: 0, areaCorte: 0, areaLleno: 0 };
  for (const p of piezas) {
    if (p.tipo === 'corte') { r.corte += p.volumen; r.areaCorte += p.area; }
    else { r.lleno += p.volumen; r.areaLleno += p.area; }
  }
  r.neto = r.corte - r.lleno;
  return r;
}

/**
 * Cota de equilibrio: la cota de diseño con la que el corte es igual al
 * lleno (no sobra ni falta tierra), en todo el terreno o dentro del área. Se busca "partiendo a la mitad":
 * si con una cota sobra material, la de equilibrio está más arriba.
 * @returns {number|null}
 */
export function cotaDeEquilibrio(tin, precision = 0.001, area = null) {
  // Los triángulos se recortan UNA vez y se reusan en cada intento.
  const tris = triangulosDe(tin, area);
  if (tris.length === 0) return null;
  let bajo = Infinity, alto = -Infinity;
  for (const tri of tris) for (const p of tri) { if (p.z < bajo) bajo = p.z; if (p.z > alto) alto = p.z; }
  while (alto - bajo > precision) {
    const medio = (bajo + alto) / 2;
    if (sumarPiezas(piezasDeTriangulos(tris, medio)).neto > 0) bajo = medio; // sobra: subir el diseño
    else alto = medio;
  }
  return (bajo + alto) / 2;
}
