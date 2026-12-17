import { describe, it, expect } from 'vitest';
import { crearTIN } from './tin.js';
import { cortarTriangulo, cotasDeCurvas, curvasDeNivel, puntoDeCruce, cuantasCurvas } from './curvas.js';

// El triángulo de la guía
const P1 = { p: '1', e: 0, n: 0, z: 100.4 };
const P2 = { p: '2', e: 10, n: 0, z: 103.1 };
const P3 = { p: '3', e: 0, n: 10, z: 101.6 };

/** Compara un segmento sin importar en qué orden vienen sus extremos. */
function mismoSegmento(seg, [x1, y1, x2, y2]) {
  const cerca = (a, b) => Math.abs(a - b) < 0.01;
  const directo = cerca(seg[0], x1) && cerca(seg[1], y1) && cerca(seg[2], x2) && cerca(seg[3], y2);
  const inverso = cerca(seg[0], x2) && cerca(seg[1], y2) && cerca(seg[2], x1) && cerca(seg[3], y1);
  return directo || inverso;
}

describe('cortarTriangulo (ejemplos de la guía)', () => {
  it('curva 102: de (5.93, 0) a (2.67, 7.33)', () => {
    expect(mismoSegmento(cortarTriangulo(P1, P2, P3, 102), [5.93, 0, 2.67, 7.33])).toBe(true);
  });
  it('curva 101: de (2.22, 0) a (0, 5)', () => {
    expect(mismoSegmento(cortarTriangulo(P1, P2, P3, 101), [2.22, 0, 0, 5])).toBe(true);
  });
  it('curva 103: de (9.63, 0) a (9.33, 0.67)', () => {
    expect(mismoSegmento(cortarTriangulo(P1, P2, P3, 103), [9.63, 0, 9.33, 0.67])).toBe(true);
  });
  it('una cota fuera del triángulo no da segmento', () => {
    expect(cortarTriangulo(P1, P2, P3, 104)).toBeNull();
    expect(cortarTriangulo(P1, P2, P3, 100)).toBeNull();
  });
  it('un vértice con cota exacta no da tres cruces ni divide por cero', () => {
    const Q = { e: 10, n: 0, z: 102 };
    const seg = cortarTriangulo(P1, Q, P3, 102);
    expect(seg).toHaveLength(4);
    expect(seg.every(Number.isFinite)).toBe(true);
  });
  it('puntoDeCruce devuelve la cota buscada', () => {
    expect(puntoDeCruce(P1, P2, 102).z).toBe(102);
  });
});

describe('cotasDeCurvas', () => {
  it('entre 100.4 y 103.1 cada 1 m: 101, 102 y 103', () => {
    expect(cotasDeCurvas(100.4, 103.1, 1).map((c) => c.cota)).toEqual([101, 102, 103]);
  });
  it('sin errores de decimales con intervalos pequeños', () => {
    expect(cotasDeCurvas(0.05, 0.75, 0.1).map((c) => c.cota)).toEqual([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]);
  });
  it('incluye las cotas exactas de los extremos', () => {
    expect(cotasDeCurvas(100, 102, 1).map((c) => c.cota)).toEqual([100, 101, 102]);
  });
});

describe('curvasDeNivel', () => {
  it('el triángulo de la guía da 3 curvas, mayor la múltiplo de 5 m', () => {
    const tin = crearTIN([P1, P2, P3]);
    const curvas = curvasDeNivel(tin, 1, 5);
    expect(curvas.map((c) => c.cota)).toEqual([101, 102, 103]);
    expect(curvas.every((c) => c.segmentos.length === 4)).toBe(true);
    expect(curvas.map((c) => c.mayor)).toEqual([false, false, false]);
    // Con mayores cada 2 curvas, la 102 es mayor (k = 102, 102 % 2 = 0).
    expect(curvasDeNivel(tin, 1, 2).find((c) => c.cota === 102).mayor).toBe(true);
  });
  it('en un plano inclinado cada curva es una recta continua', () => {
    const pts = [];
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) pts.push({ p: `${i}${j}`, e: i * 10, n: j * 10, z: 100 + i });
    const curvas = curvasDeNivel(crearTIN(pts), 0.5, 2);
    const c = curvas.find((x) => x.cota === 101.5);
    // Todos los segmentos de la curva 101.5 están en e = 15
    for (let s = 0; s < c.segmentos.length; s += 2) expect(c.segmentos[s]).toBeCloseTo(15, 9);
    expect(curvas.find((x) => x.cota === 101).mayor).toBe(true);
  });
  it('cuantasCurvas avisa cuántas saldrían', () => {
    expect(cuantasCurvas(crearTIN([P1, P2, P3]), 0.5)).toBe(6); // 100.5 … 103.0
  });
});
