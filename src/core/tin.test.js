import { describe, it, expect } from 'vitest';
import { crearTIN, numTriangulos, areaPlanta, areaTIN, cotaEnTIN } from './tin.js';

// El triángulo de la guía: P1 (0,0) 100.4 · P2 (10,0) 103.1 · P3 (0,10) 101.6
const P1 = { p: '1', e: 0, n: 0, z: 100.4, d: '' };
const P2 = { p: '2', e: 10, n: 0, z: 103.1, d: '' };
const P3 = { p: '3', e: 0, n: 10, z: 101.6, d: '' };

describe('crearTIN', () => {
  it('tres puntos forman un triángulo de 50 m²', () => {
    const tin = crearTIN([P1, P2, P3]);
    expect(numTriangulos(tin)).toBe(1);
    expect(areaTIN(tin)).toBeCloseTo(50, 9);
  });

  it('un cuadrado de 4 puntos da 2 triángulos', () => {
    const P4 = { p: '4', e: 10, n: 10, z: 104, d: '' };
    const tin = crearTIN([P1, P2, P3, P4]);
    expect(numTriangulos(tin)).toBe(2);
    expect(areaTIN(tin)).toBeCloseTo(100, 9);
  });

  it('ignora y reporta puntos duplicados en planta', () => {
    const dup = { p: '9', e: 10, n: 0, z: 50, d: '' };
    const tin = crearTIN([P1, P2, P3, dup]);
    expect(tin.puntos).toHaveLength(3);
    expect(tin.duplicados).toEqual([{ p: '9', igualA: '2' }]);
  });

  it('descarta triángulos con un lado mayor al máximo', () => {
    const lejos = { p: '5', e: 100, n: 100, z: 100, d: '' };
    const sinFiltro = crearTIN([P1, P2, P3, lejos]);
    const conFiltro = crearTIN([P1, P2, P3, lejos], { ladoMaximo: 30 });
    expect(numTriangulos(sinFiltro)).toBe(2);
    expect(numTriangulos(conFiltro)).toBe(1);
    expect(conFiltro.descartados).toBe(1);
  });

  it('con menos de 3 puntos o puntos en línea no hay triángulos', () => {
    expect(numTriangulos(crearTIN([P1, P2]))).toBe(0);
    const enLinea = [P1, P2, { p: '6', e: 20, n: 0, z: 1, d: '' }];
    expect(numTriangulos(crearTIN(enLinea))).toBe(0);
  });

  it('funciona con coordenadas grandes (CTM12)', () => {
    const mover = (p) => ({ ...p, e: p.e + 4870000.123, n: p.n + 2070000.456 });
    const tin = crearTIN([P1, P2, P3].map(mover));
    expect(areaTIN(tin)).toBeCloseTo(50, 6);
  });
});

describe('areaPlanta y cotaEnTIN', () => {
  it('área del triángulo de la guía', () => {
    expect(areaPlanta(P1, P2, P3)).toBe(50);
  });

  it('la cota en una esquina es la del punto', () => {
    const tin = crearTIN([P1, P2, P3]);
    expect(cotaEnTIN(tin, 10, 0)).toBeCloseTo(103.1, 9);
  });

  it('dentro del triángulo interpola sobre el plano', () => {
    const tin = crearTIN([P1, P2, P3]);
    // Plano: z = 100.4 + 0.27·e + 0.12·n
    expect(cotaEnTIN(tin, 5, 0)).toBeCloseTo(101.75, 9);
    expect(cotaEnTIN(tin, 2, 3)).toBeCloseTo(100.4 + 0.54 + 0.36, 9);
  });

  it('fuera de la superficie devuelve null', () => {
    const tin = crearTIN([P1, P2, P3]);
    expect(cotaEnTIN(tin, 8, 8)).toBeNull(); // dentro del recuadro pero fuera del triángulo
    expect(cotaEnTIN(tin, -1, 0)).toBeNull();
  });

  it('encuentra la cota en una malla grande', () => {
    // Plano inclinado z = 0.1·e + 0.2·n con 400 puntos
    const pts = [];
    for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) {
      const e = i * 5 + (j % 2) * 0.7, n = j * 5 + (i % 3) * 0.4;
      pts.push({ p: `${i}-${j}`, e, n, z: 0.1 * e + 0.2 * n, d: '' });
    }
    const tin = crearTIN(pts);
    expect(cotaEnTIN(tin, 47.3, 51.9)).toBeCloseTo(0.1 * 47.3 + 0.2 * 51.9, 9);
  });
});
