// ─────────────────────────────────────────────────────────────
// core/quiebres.js
// Líneas de quiebre (breaklines) para el TIN.
//
// ¿Para qué sirven? Delaunay une los puntos "como mejor le parece" y a
// veces un triángulo cruza el borde de una vía, el fondo de una cuneta o
// la corona de un talud: el terreno queda "redondeado" donde en realidad
// hay un quiebre. Una línea de quiebre OBLIGA a que sus tramos sean
// lados de triángulos, así ningún triángulo la atraviesa.
//
// Este archivo prepara las líneas (vértices → puntos y tramos) y
// core/tin.js las aplica con la librería constrainautor.
//
// Como todo lo de core/, no sabe nada de React ni de Three.js.
// ─────────────────────────────────────────────────────────────

/** Tolerancia en planta (m): a menos de 1 mm se considera el mismo sitio. */
export const TOL = 0.001;

const clave = (e, n) => `${Math.round(e * 1000)},${Math.round(n * 1000)}`;

/**
 * Saca las líneas de quiebre del dibujo: las líneas y polilíneas de las
 * capas elegidas. Cada línea sale como lista de vértices {x, y, z?}
 * (una polilínea cerrada repite el primer vértice al final).
 *
 * @param {Array} entidades  entidades del dibujo (core/dibujo/entidades.js)
 * @param {string[]} capas   nombres de las capas que son de quiebre
 * @returns {Array<Array<{x,y,z?}>>}
 */
export function quiebresDelDibujo(entidades, capas) {
  if (!capas || capas.length === 0) return [];
  const elegidas = new Set(capas);
  const lineas = [];
  for (const ent of entidades) {
    if (!elegidas.has(ent.capa)) continue;
    if (ent.tipo === 'linea') lineas.push([ent.a, ent.b]);
    else if (ent.tipo === 'polilinea' && ent.vertices.length >= 2) {
      const v = ent.vertices;
      lineas.push(ent.cerrada && v.length > 2 ? [...v, v[0]] : v);
    }
  }
  return lineas;
}

/** Cuántas líneas y polilíneas hay en cada capa (para elegir capas de quiebre). */
export function lineasPorCapa(entidades) {
  const cuenta = new Map();
  for (const ent of entidades) {
    if (ent.tipo === 'linea' || ent.tipo === 'polilinea') cuenta.set(ent.capa, (cuenta.get(ent.capa) ?? 0) + 1);
  }
  return cuenta;
}

/**
 * Convierte las líneas de quiebre en puntos y tramos listos para triangular.
 *
 * - Un vértice que cae sobre un punto del levantamiento usa ESE punto
 *   (y su cota). Es lo normal: la línea se dibuja pegada a los puntos.
 * - Un vértice suelto usa su propia cota (polilínea 3D, DXF) o, si no
 *   tiene, la que diga `cotaEn(e, n)` (el terreno sin quiebres).
 *   Si no hay cota posible (fuera del terreno), sus tramos se omiten.
 * - Si dos líneas se cruzan, se agrega un punto en el cruce.
 * - Si un tramo pasa justo por encima de un punto, se parte en ese punto.
 *
 * @param {Array<{p,n,e,z,d}>} puntos  puntos sin duplicados (se agregan los nuevos al final)
 * @param {Array<Array<{x,y,z?}>>} lineas
 * @param {(e:number, n:number) => number|null} cotaEn
 * @returns {{ puntos, tramos: Array<[number,number]>, nuevos: number, omitidos: number }}
 *   puntos: los de entrada + los nuevos (vértices sueltos y cruces)
 *   tramos: pares de índices sobre `puntos` que deben ser lados de triángulo
 *   nuevos: cuántos puntos se agregaron
 *   omitidos: tramos que no se pudieron usar por falta de cota
 */
export function prepararQuiebres(puntos, lineas, cotaEn) {
  const todos = [...puntos];
  const indice = new Map(); // "e,n" en mm → índice en `todos`
  todos.forEach((p, i) => indice.set(clave(p.e, p.n), i));
  let nuevos = 0;
  let omitidos = 0;

  const agregar = (e, n, z) => {
    nuevos += 1;
    todos.push({ p: `Q${nuevos}`, e, n, z, d: 'Línea de quiebre', quiebre: true });
    const i = todos.length - 1;
    indice.set(clave(e, n), i);
    return i;
  };

  // 1) Vértices → índices de punto.
  const tramos = [];
  for (const linea of lineas) {
    // Primero cada vértice a su índice (null = sin cota posible).
    const idx = linea.map((v) => {
      const i = indice.get(clave(v.x, v.y));
      if (i !== undefined) return i;
      const z = typeof v.z === 'number' ? v.z : cotaEn(v.x, v.y);
      return z == null ? null : agregar(v.x, v.y, z);
    });
    // Luego los tramos entre vértices seguidos. Un vértice sin cota corta
    // la línea ahí: los tramos que llegan a él no se usan.
    for (let k = 0; k + 1 < idx.length; k++) {
      if (idx[k] == null || idx[k + 1] == null) omitidos += 1;
      else if (idx[k] !== idx[k + 1]) tramos.push([idx[k], idx[k + 1]]);
    }
  }

  // Para los cálculos de cruces se usa un origen local (precisión en CTM12).
  const e0 = todos[0]?.e ?? 0;
  const n0 = todos[0]?.n ?? 0;
  const X = (i) => todos[i].e - e0;
  const Y = (i) => todos[i].n - n0;

  // 2) Cruces entre tramos: se agrega un punto en cada cruce.
  //    La cota del cruce es el promedio de lo que da cada línea en ese sitio.
  const cortes = tramos.map(() => []); // por tramo: índices de puntos que lo parten
  for (let s = 0; s < tramos.length; s++) {
    const [a, b] = tramos[s];
    for (let t = s + 1; t < tramos.length; t++) {
      const [c, d] = tramos[t];
      if (a === c || a === d || b === c || b === d) continue; // comparten extremo
      const cruce = cruceDeTramos(X(a), Y(a), X(b), Y(b), X(c), Y(c), X(d), Y(d));
      if (!cruce) continue;
      const e = cruce.x + e0, n = cruce.y + n0;
      let i = indice.get(clave(e, n));
      if (i === undefined) {
        const z1 = todos[a].z + cruce.t * (todos[b].z - todos[a].z);
        const z2 = todos[c].z + cruce.u * (todos[d].z - todos[c].z);
        i = agregar(e, n, (z1 + z2) / 2);
      }
      cortes[s].push(i);
      cortes[t].push(i);
    }
  }

  // 3) Partir cada tramo en los puntos que quedan encima de él
  //    (cruces y puntos del levantamiento alineados con el tramo).
  const resultado = [];
  const ya = new Set();
  const anotar = (i, j) => {
    if (i === j) return;
    const k = i < j ? `${i}-${j}` : `${j}-${i}`;
    if (ya.has(k)) return;
    ya.add(k);
    resultado.push([i, j]);
  };
  for (let s = 0; s < tramos.length; s++) {
    const [a, b] = tramos[s];
    const ax = X(a), ay = Y(a), dx = X(b) - ax, dy = Y(b) - ay;
    const largo2 = dx * dx + dy * dy;
    if (largo2 === 0) continue;
    const minX = Math.min(ax, ax + dx) - TOL, maxX = Math.max(ax, ax + dx) + TOL;
    const minY = Math.min(ay, ay + dy) - TOL, maxY = Math.max(ay, ay + dy) + TOL;
    const encima = new Set(cortes[s]);
    for (let i = 0; i < todos.length; i++) {
      if (i === a || i === b) continue;
      const px = X(i), py = Y(i);
      if (px < minX || px > maxX || py < minY || py > maxY) continue;
      const t = ((px - ax) * dx + (py - ay) * dy) / largo2;
      if (t <= 0 || t >= 1) continue;
      const dist = Math.abs((px - ax) * dy - (py - ay) * dx) / Math.sqrt(largo2);
      if (dist < TOL) encima.add(i);
    }
    // Ordenar los puntos de corte desde `a` hacia `b`.
    const orden = [...encima]
      .map((i) => ({ i, t: ((X(i) - ax) * dx + (Y(i) - ay) * dy) / largo2 }))
      .sort((p, q) => p.t - q.t)
      .map((p) => p.i);
    let previo = a;
    for (const i of [...orden, b]) { anotar(previo, i); previo = i; }
  }

  return { puntos: todos, tramos: resultado, nuevos, omitidos };
}

/**
 * Punto donde se cruzan los tramos AB y CD, si se cruzan por dentro
 * (no en los extremos ni si son paralelos).
 * @returns {{x, y, t, u} | null}  t y u: posición (0..1) a lo largo de AB y de CD
 */
export function cruceDeTramos(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null; // paralelos
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  const eps = 1e-9;
  if (t <= eps || t >= 1 - eps || u <= eps || u >= 1 - eps) return null;
  return { x: ax + t * rx, y: ay + t * ry, t, u };
}
