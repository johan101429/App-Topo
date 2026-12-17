// ─────────────────────────────────────────────────────────────
// core/area.js
// Áreas (polígonos en planta) para limitar el corte y lleno a una zona
// que elige el usuario: la dibuja tocando el plano o usa una polilínea
// cerrada o un círculo del dibujo.
//
// Un área es una lista de vértices en planta [{e, n}, ...] (sin repetir
// el primero al final). Puede ser cóncava (en forma de L, de U...), pero
// sus lados no deben cruzarse entre sí.
//
// La idea para recortar el TIN con el área:
//   1) El área se parte en triángulos ("orejas"). Cada triángulo es
//      convexo, y recortar contra algo convexo es fácil.
//   2) Cada triángulo del TIN se recorta contra cada triángulo del área
//      (algoritmo de Sutherland–Hodgman). Lo que queda es un polígono
//      convexo que está sobre el mismo plano del triángulo del TIN, así
//      que la cota de sus esquinas se saca interpolando en línea recta.
//   3) Ese polígono se vuelve a partir en triángulos "en abanico".
// El resultado es una lista de triángulos del terreno que están dentro
// del área, y sobre ella se hace el mismo cálculo de corte y lleno.
// ─────────────────────────────────────────────────────────────
import { numTriangulos, esquinas, areaPlanta } from './tin.js';

const LADOS_CIRCULO = 96; // un círculo se convierte en un polígono de 96 lados

/** Área con signo (fórmula del zapato): positiva si va en sentido antihorario. */
function areaConSigno(v) {
  let s = 0;
  for (let i = 0; i < v.length; i++) {
    const a = v[i];
    const b = v[(i + 1) % v.length];
    s += a.e * b.n - b.e * a.n;
  }
  return s / 2;
}

/** Área en planta de un polígono (m²). */
export function areaPoligono(vertices) {
  return Math.abs(areaConSigno(vertices));
}

/** Perímetro del polígono cerrado (m). */
export function perimetro(vertices) {
  let s = 0;
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    s += Math.hypot(b.e - a.e, b.n - a.n);
  }
  return s;
}

// "Producto cruz": > 0 si c queda a la IZQUIERDA de la recta a→b.
const cruz = (a, b, c) => (b.e - a.e) * (c.n - a.n) - (b.n - a.n) * (c.e - a.e);

/** ¿Se cruzan (de verdad, no solo tocándose) los segmentos ab y cd? */
function seCruzan(a, b, c, d) {
  const d1 = cruz(a, b, c);
  const d2 = cruz(a, b, d);
  const d3 = cruz(c, d, a);
  const d4 = cruz(c, d, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/**
 * Revisa que el polígono sirva como área.
 * @returns {string|null} el problema, o null si está bien
 */
export function problemaDeArea(vertices) {
  if (!vertices || vertices.length < 3) return 'El área necesita al menos 3 puntos.';
  const n = vertices.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // son lados vecinos (comparten el primer vértice)
      if (seCruzan(vertices[i], vertices[(i + 1) % n], vertices[j], vertices[(j + 1) % n])) {
        return 'Los lados del área se cruzan entre sí. Dibuja el contorno sin cruzarlo.';
      }
    }
  }
  if (areaPoligono(vertices) < 1e-6) return 'El área no encierra nada (los puntos están en línea).';
  return null;
}

/** Quita vértices repetidos seguidos (dos toques en el mismo sitio). */
function limpiar(vertices) {
  const r = [];
  for (const v of vertices) {
    const ant = r[r.length - 1];
    if (!ant || Math.hypot(v.e - ant.e, v.n - ant.n) > 1e-9) r.push({ e: v.e, n: v.n });
  }
  if (r.length > 1 && Math.hypot(r[0].e - r[r.length - 1].e, r[0].n - r[r.length - 1].n) <= 1e-9) r.pop();
  return r;
}

/**
 * Parte el polígono en triángulos con el método de las "orejas":
 * una oreja es una esquina convexa cuyo triángulo no tiene ningún otro
 * vértice adentro; se corta, y se repite con lo que queda.
 * @returns {Array<[{e,n},{e,n},{e,n}]>} triángulos en sentido antihorario
 */
export function triangularPoligono(vertices) {
  let v = limpiar(vertices);
  if (v.length < 3) return [];
  if (areaConSigno(v) < 0) v = v.slice().reverse(); // trabajamos en antihorario
  const tris = [];
  let vueltas = 0;
  while (v.length > 3 && vueltas < v.length) {
    let corto = false;
    for (let i = 0; i < v.length; i++) {
      const a = v[(i - 1 + v.length) % v.length];
      const b = v[i];
      const c = v[(i + 1) % v.length];
      if (cruz(a, b, c) <= 0) continue; // esquina cóncava (o recta): no es oreja
      const otroAdentro = v.some((p) => p !== a && p !== b && p !== c
        && cruz(a, b, p) >= 0 && cruz(b, c, p) >= 0 && cruz(c, a, p) >= 0);
      if (otroAdentro) continue;
      tris.push([a, b, c]);
      v = v.filter((_, k) => k !== i);
      corto = true;
      break;
    }
    // Si en una pasada no se pudo cortar ninguna oreja, el polígono está
    // mal formado (lados cruzados): paramos para no quedar en un bucle.
    vueltas = corto ? 0 : vueltas + 1;
  }
  if (v.length === 3 && cruz(v[0], v[1], v[2]) > 0) tris.push([v[0], v[1], v[2]]);
  return tris;
}

/**
 * Recorta un polígono convexo con cota (vértices {e,n,z}) contra un
 * triángulo convexo en antihorario. Sutherland–Hodgman: se va "pasando"
 * el polígono por cada lado del triángulo y se queda solo lo de adentro.
 */
function recortar(poligono, tri) {
  let salida = poligono;
  for (let i = 0; i < 3 && salida.length > 0; i++) {
    const a = tri[i];
    const b = tri[(i + 1) % 3];
    const entrada = salida;
    salida = [];
    for (let k = 0; k < entrada.length; k++) {
      const p = entrada[k];
      const q = entrada[(k + 1) % entrada.length];
      const dp = cruz(a, b, p); // ≥ 0: p está adentro (a la izquierda del lado)
      const dq = cruz(a, b, q);
      if (dp >= 0) salida.push(p);
      if ((dp >= 0) !== (dq >= 0)) {
        // El lado p→q atraviesa el borde: agregamos el punto de cruce,
        // con su cota interpolada en línea recta.
        const t = dp / (dp - dq);
        salida.push({ e: p.e + t * (q.e - p.e), n: p.n + t * (q.n - p.n), z: p.z + t * (q.z - p.z) });
      }
    }
  }
  return salida;
}

const cajaDe = (pts) => {
  let minE = Infinity, maxE = -Infinity, minN = Infinity, maxN = -Infinity;
  for (const p of pts) {
    if (p.e < minE) minE = p.e; if (p.e > maxE) maxE = p.e;
    if (p.n < minN) minN = p.n; if (p.n > maxN) maxN = p.n;
  }
  return { minE, maxE, minN, maxN };
};
const seTocan = (a, b) => a.minE <= b.maxE && b.minE <= a.maxE && a.minN <= b.maxN && b.minN <= a.maxN;

/**
 * Los triángulos del terreno (TIN) que quedan DENTRO del área.
 * Los que el borde del área corta se recortan.
 *
 * @param {object} tin      superficie de core/tin.js
 * @param {Array<{e,n}>} area  polígono en planta
 * @returns {Array<[{e,n,z},{e,n,z},{e,n,z}]>}
 */
export function recortarTIN(tin, area) {
  const trisArea = triangularPoligono(area).map((t) => ({ t, caja: cajaDe(t) }));
  const cajaArea = cajaDe(area);
  const salida = [];
  for (let i = 0; i < numTriangulos(tin); i++) {
    const tri = esquinas(tin, i);
    const caja = cajaDe(tri);
    if (!seTocan(caja, cajaArea)) continue; // lejos del área: ni lo miramos
    // El TIN trae sus triángulos en cualquier sentido; los recortes no
    // dependen de eso, pero el abanico final sí queda bien igual.
    for (const { t, caja: cajaT } of trisArea) {
      if (!seTocan(caja, cajaT)) continue;
      const pol = recortar(tri, t);
      // Abanico desde el primer vértice.
      for (let k = 1; k + 1 < pol.length; k++) {
        if (areaPlanta(pol[0], pol[k], pol[k + 1]) > 1e-12) salida.push([pol[0], pol[k], pol[k + 1]]);
      }
    }
  }
  return salida;
}

/**
 * Convierte una entidad del dibujo en área, si se puede.
 * Sirven las polilíneas cerradas (3 o más vértices) y los círculos.
 * El dibujo guarda sus puntos como {x = Este, y = Norte}.
 * @returns {Array<{e,n}>|null}
 */
export function areaDeEntidad(ent) {
  if (ent?.tipo === 'polilinea' && ent.cerrada && ent.vertices.length >= 3) {
    return ent.vertices.map((v) => ({ e: v.x, n: v.y }));
  }
  if (ent?.tipo === 'circulo' && ent.radio > 0) {
    const r = [];
    for (let i = 0; i < LADOS_CIRCULO; i++) {
      const a = (i / LADOS_CIRCULO) * 2 * Math.PI;
      r.push({ e: ent.centro.x + ent.radio * Math.cos(a), n: ent.centro.y + ent.radio * Math.sin(a) });
    }
    return r;
  }
  return null;
}
