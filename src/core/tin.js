// ─────────────────────────────────────────────────────────────
// core/tin.js
// Superficie TIN (red irregular de triángulos) a partir de los puntos
// del levantamiento. Hito 2.
//
// Idea: se triangula SOLO en planta (Este, Norte) con Delaunay, y la
// cota de cada punto le da la altura a cada esquina del triángulo.
//
// Como todo lo de core/, no sabe nada de React ni de Three.js.
// ─────────────────────────────────────────────────────────────
import Delaunator from 'delaunator';
import Constrainautor from '@kninnug/constrainautor';
import { prepararQuiebres } from './quiebres.js';

/**
 * Crea la superficie TIN.
 *
 * @param {Array<{p,n,e,z,d}>} puntos  puntos leídos por core/puntos.js
 * @param {{ladoMaximo?: number, quiebres?: Array<Array<{x,y,z?}>>}} opciones
 *   ladoMaximo: se descartan los triángulos con algún lado mayor a esto
 *   (en metros). Sirve para quitar los triángulos largos del borde que
 *   salen por fuera del terreno real. 0 o vacío = no se descarta ninguno.
 *   quiebres: líneas de quiebre (ver core/quiebres.js). Cada línea es una
 *   lista de vértices {x = Este, y = Norte, z? = Cota}. Ningún triángulo
 *   las atraviesa (Delaunay "restringido").
 *
 * @returns {{
 *   puntos: Array<{p,n,e,z,d}>,   puntos usados (sin duplicados)
 *   triangulos: Uint32Array,      índices de a tres sobre `puntos`
 *   duplicados: Array<{p, igualA}>, puntos que se ignoraron por repetir E,N
 *   descartados: number,          triángulos quitados por el lado máximo
 *   quiebres: null | {            resumen de las líneas de quiebre:
 *     lineas, tramos,             líneas recibidas y tramos aplicados
 *     nuevos,                     puntos agregados (vértices sueltos y cruces)
 *     omitidos,                   tramos sin cota posible (fuera del terreno)
 *     fallidos,                   tramos que no se pudieron forzar
 *     aristas: Array<[i, j]>,     lados del TIN que son de quiebre
 *   }
 * }}
 */
export function crearTIN(puntos, { ladoMaximo = 0, quiebres = [] } = {}) {
  // 1) Quitar puntos duplicados (mismo Este y Norte, al milímetro).
  //    Dos puntos en el mismo sitio con distinta cota darían triángulos
  //    "verticales" (degenerados). Se usa el primero y se avisa del resto.
  const unicos = [];
  const duplicados = [];
  const vistos = new Map(); // "e,n" en mm → punto ya usado
  for (const pt of puntos) {
    const clave = `${Math.round(pt.e * 1000)},${Math.round(pt.n * 1000)}`;
    const previo = vistos.get(clave);
    if (previo) {
      duplicados.push({ p: pt.p, igualA: previo.p });
    } else {
      vistos.set(clave, pt);
      unicos.push(pt);
    }
  }

  if (unicos.length < 3) {
    return { puntos: unicos, triangulos: new Uint32Array(0), duplicados, descartados: 0, quiebres: null };
  }

  // 1b) Líneas de quiebre: sus vértices sueltos y los cruces entre ellas
  //     se vuelven puntos nuevos de la superficie. La cota de un vértice
  //     sin cota propia se lee del terreno SIN quiebres.
  let tramos = [];
  let infoQuiebres = null;
  if (quiebres.length > 0) {
    let base = null; // TIN sin quiebres, solo si hace falta
    const cotaEn = (e, n) => {
      base ??= crearTIN(unicos);
      return cotaEnTIN(base, e, n);
    };
    const prep = prepararQuiebres(unicos, quiebres, cotaEn);
    unicos.splice(0, unicos.length, ...prep.puntos);
    tramos = prep.tramos;
    infoQuiebres = { lineas: quiebres.length, tramos: 0, nuevos: prep.nuevos, omitidos: prep.omitidos, fallidos: 0, aristas: [] };
  }

  // 2) Triangular con delaunator. Restamos un origen local (el primer
  //    punto) porque en CTM12 las coordenadas van por millones y así los
  //    cálculos internos son más precisos.
  const e0 = unicos[0].e;
  const n0 = unicos[0].n;
  const d = Delaunator.from(unicos, (p) => p.e - e0, (p) => p.n - n0);
  // d.triangles = [a,b,c, a,b,c, ...] → índices en `unicos`.
  // Si todos los puntos están en línea recta, sale vacío.

  // 2b) Forzar las líneas de quiebre: constrainautor "voltea" los lados
  //     de los triángulos hasta que cada tramo de quiebre sea un lado.
  //     Cambia d.triangles en el mismo sitio.
  if (infoQuiebres && tramos.length > 0 && d.triangles.length > 0) {
    const con = new Constrainautor(d);
    for (const [i, j] of tramos) {
      try {
        con.constrainOne(i, j);
        infoQuiebres.aristas.push([i, j]);
      } catch {
        infoQuiebres.fallidos += 1; // caso raro (geometría muy pegada); se sigue con los demás
      }
    }
    infoQuiebres.tramos = infoQuiebres.aristas.length;
  }

  // 3) Filtro de lado máximo.
  const max2 = ladoMaximo > 0 ? ladoMaximo * ladoMaximo : Infinity;
  const lado2 = (i, j) => (unicos[i].e - unicos[j].e) ** 2 + (unicos[i].n - unicos[j].n) ** 2;
  const quedan = [];
  let descartados = 0;
  for (let t = 0; t < d.triangles.length; t += 3) {
    const a = d.triangles[t], b = d.triangles[t + 1], c = d.triangles[t + 2];
    if (lado2(a, b) > max2 || lado2(b, c) > max2 || lado2(c, a) > max2) {
      descartados++;
      continue;
    }
    quedan.push(a, b, c);
  }

  return { puntos: unicos, triangulos: Uint32Array.from(quedan), duplicados, descartados, quiebres: infoQuiebres };
}

/** Número de triángulos de un TIN. */
export const numTriangulos = (tin) => tin.triangulos.length / 3;

/** Las tres esquinas {e,n,z} del triángulo número t. */
export function esquinas(tin, t) {
  const { puntos, triangulos } = tin;
  return [puntos[triangulos[t * 3]], puntos[triangulos[t * 3 + 1]], puntos[triangulos[t * 3 + 2]]];
}

/** Área en planta (m²) de un triángulo, con la fórmula del producto cruz. */
export function areaPlanta(a, b, c) {
  return Math.abs((b.e - a.e) * (c.n - a.n) - (c.e - a.e) * (b.n - a.n)) / 2;
}

/** Área en planta total del TIN (m²). */
export function areaTIN(tin) {
  let area = 0;
  for (let t = 0; t < numTriangulos(tin); t++) area += areaPlanta(...esquinas(tin, t));
  return area;
}

// ── Cota del terreno en cualquier sitio (e, n) ──────────────────
//
// Para saber la cota en (e, n) hay que encontrar el triángulo que
// contiene ese punto y "leer" la altura del plano del triángulo.
// Revisar todos los triángulos uno por uno es lento cuando se pide
// muchas veces (las líneas del dibujo en 3D piden cientos de cotas),
// así que se arma una CUADRÍCULA: cada casilla sabe qué triángulos
// la tocan, y solo se revisan esos.

const indices = new WeakMap(); // TIN → su cuadrícula (se arma la primera vez)

function cuadricula(tin) {
  let idx = indices.get(tin);
  if (idx) return idx;
  const nt = numTriangulos(tin);
  let minE = Infinity, minN = Infinity, maxE = -Infinity, maxN = -Infinity;
  for (const p of tin.puntos) {
    if (p.e < minE) minE = p.e; if (p.e > maxE) maxE = p.e;
    if (p.n < minN) minN = p.n; if (p.n > maxN) maxN = p.n;
  }
  // Unas pocas casillas por triángulo: tamaño ≈ lado de un triángulo típico.
  const tam = Math.max(Math.sqrt(((maxE - minE) * (maxN - minN)) / Math.max(nt, 1)) * 1.5, 1e-6);
  const columnas = Math.floor((maxE - minE) / tam) + 1;
  const filas = Math.floor((maxN - minN) / tam) + 1;
  const casillas = new Map();
  for (let t = 0; t < nt; t++) {
    const [a, b, c] = esquinas(tin, t);
    const c1 = Math.floor((Math.min(a.e, b.e, c.e) - minE) / tam);
    const c2 = Math.floor((Math.max(a.e, b.e, c.e) - minE) / tam);
    const f1 = Math.floor((Math.min(a.n, b.n, c.n) - minN) / tam);
    const f2 = Math.floor((Math.max(a.n, b.n, c.n) - minN) / tam);
    for (let f = f1; f <= f2; f++) {
      for (let col = c1; col <= c2; col++) {
        const k = f * columnas + col;
        if (!casillas.has(k)) casillas.set(k, []);
        casillas.get(k).push(t);
      }
    }
  }
  idx = { minE, minN, maxE, maxN, tam, columnas, filas, casillas };
  indices.set(tin, idx);
  return idx;
}

/**
 * Cota del terreno en (e, n) sobre el TIN.
 * @returns {number|null}  null si (e, n) cae fuera de la superficie.
 */
export function cotaEnTIN(tin, e, n) {
  if (tin.triangulos.length === 0) return null;
  const g = cuadricula(tin);
  if (e < g.minE || e > g.maxE || n < g.minN || n > g.maxN) return null;
  const col = Math.min(Math.floor((e - g.minE) / g.tam), g.columnas - 1);
  const fila = Math.min(Math.floor((n - g.minN) / g.tam), g.filas - 1);
  for (const t of g.casillas.get(fila * g.columnas + col) ?? []) {
    const [a, b, c] = esquinas(tin, t);
    // Coordenadas baricéntricas: cuánto "pesa" cada esquina en (e, n).
    // Si las tres son ≥ 0, el punto está dentro del triángulo.
    const det = (b.n - c.n) * (a.e - c.e) + (c.e - b.e) * (a.n - c.n);
    if (det === 0) continue;
    const wa = ((b.n - c.n) * (e - c.e) + (c.e - b.e) * (n - c.n)) / det;
    const wb = ((c.n - a.n) * (e - c.e) + (a.e - c.e) * (n - c.n)) / det;
    const wc = 1 - wa - wb;
    const tol = -1e-9; // un pelo de tolerancia para puntos justo en el borde
    if (wa >= tol && wb >= tol && wc >= tol) return wa * a.z + wb * b.z + wc * c.z;
  }
  return null;
}
