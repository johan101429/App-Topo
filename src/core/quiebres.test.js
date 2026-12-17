import { describe, it, expect } from 'vitest';
import { crearTIN, numTriangulos, areaTIN, cotaEnTIN } from './tin.js';
import { quiebresDelDibujo, lineasPorCapa, cruceDeTramos } from './quiebres.js';

const pt = (p, e, n, z) => ({ p, e, n, z, d: '' });

// Un rombo: Delaunay une la diagonal CORTA (B–D, de norte a sur).
// Una línea de quiebre A–C (eje de una vía, corona de un talud) obliga a
// usar la diagonal LARGA, y la cota en el centro cambia.
//        D (10,2) z=100
//  A (0,0) z=110      C (20,0) z=110
//        B (10,-2) z=100
const A = pt('A', 0, 0, 110), B = pt('B', 10, -2, 100), C = pt('C', 20, 0, 110), D = pt('D', 10, 2, 100);
const rombo = [A, B, C, D];
const lado = (tin, a, b) => {
  const ia = tin.puntos.findIndex((p) => p.p === a), ib = tin.puntos.findIndex((p) => p.p === b);
  const t = tin.triangulos;
  for (let k = 0; k < t.length; k += 3) {
    const tri = [t[k], t[k + 1], t[k + 2]];
    if (tri.includes(ia) && tri.includes(ib)) return true;
  }
  return false;
};

describe('líneas de quiebre en el TIN', () => {
  it('sin quiebre, Delaunay usa la diagonal corta', () => {
    const tin = crearTIN(rombo);
    expect(lado(tin, 'B', 'D')).toBe(true);
    expect(cotaEnTIN(tin, 10, 0)).toBeCloseTo(100, 9);
    expect(tin.quiebres).toBeNull();
  });

  it('con quiebre A–C, el TIN sigue la línea y cambia la cota del centro', () => {
    const tin = crearTIN(rombo, { quiebres: [[{ x: 0, y: 0 }, { x: 20, y: 0 }]] });
    expect(lado(tin, 'A', 'C')).toBe(true);
    expect(lado(tin, 'B', 'D')).toBe(false);
    expect(numTriangulos(tin)).toBe(2);
    expect(areaTIN(tin)).toBeCloseTo(40, 9);
    expect(cotaEnTIN(tin, 10, 0)).toBeCloseTo(110, 9);
    expect(tin.quiebres).toMatchObject({ lineas: 1, tramos: 1, nuevos: 0, omitidos: 0, fallidos: 0 });
  });

  it('un vértice suelto sin cota toma la del terreno y se vuelve punto', () => {
    // Quiebre de A a un punto suelto en (10, 0): su cota sale del TIN sin quiebres (100).
    const tin = crearTIN(rombo, { quiebres: [[{ x: 0, y: 0 }, { x: 10, y: 0 }]] });
    expect(tin.puntos).toHaveLength(5);
    const nuevo = tin.puntos[4];
    expect(nuevo).toMatchObject({ e: 10, n: 0, quiebre: true });
    expect(nuevo.z).toBeCloseTo(100, 9);
    expect(tin.quiebres.nuevos).toBe(1);
  });

  it('un vértice con cota propia (polilínea 3D / DXF) usa esa cota', () => {
    const tin = crearTIN(rombo, { quiebres: [[{ x: 5, y: 0, z: 107 }, { x: 15, y: 0, z: 107 }]] });
    expect(cotaEnTIN(tin, 10, 0)).toBeCloseTo(107, 9);
    expect(tin.quiebres.tramos).toBe(1);
  });

  it('un vértice fuera del terreno y sin cota se omite', () => {
    const tin = crearTIN(rombo, { quiebres: [[{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 50, y: 50 }]] });
    expect(tin.quiebres.omitidos).toBe(1);
    expect(tin.quiebres.tramos).toBe(1);
  });

  it('dos líneas que se cruzan generan un punto en el cruce', () => {
    const tin = crearTIN(rombo, {
      quiebres: [
        [{ x: 0, y: 0 }, { x: 20, y: 0 }],
        [{ x: 10, y: -2 }, { x: 10, y: 2 }],
      ],
    });
    expect(tin.quiebres.nuevos).toBe(1);
    expect(tin.quiebres.fallidos).toBe(0);
    expect(tin.quiebres.tramos).toBe(4); // cada línea partida en dos
    // Cota del cruce: promedio de lo que da cada línea (110 y 100).
    expect(cotaEnTIN(tin, 10, 0)).toBeCloseTo(105, 9);
  });

  it('un tramo que pasa por encima de un punto se parte en él', () => {
    // Cuadrícula 3×3; el quiebre va de esquina a esquina pasando por el centro.
    const puntos = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) puntos.push(pt(`${i}${j}`, i * 10, j * 10, 100 + i + j * 2));
    const tin = crearTIN(puntos, { quiebres: [[{ x: 0, y: 0 }, { x: 20, y: 20 }]] });
    expect(tin.quiebres).toMatchObject({ tramos: 2, nuevos: 0, fallidos: 0 });
    expect(lado(tin, '00', '11')).toBe(true);
    expect(lado(tin, '11', '22')).toBe(true);
  });

  it('una polilínea cerrada también cierra su último tramo', () => {
    const tin = crearTIN(rombo, { quiebres: quiebresDelDibujo([
      { tipo: 'polilinea', capa: 'Q', cerrada: true, vertices: [{ x: 0, y: 0 }, { x: 10, y: -2 }, { x: 20, y: 0 }, { x: 10, y: 2 }] },
    ], ['Q']) });
    expect(tin.quiebres.tramos).toBe(4);
    expect(tin.quiebres.fallidos).toBe(0);
  });

  it('funciona con coordenadas grandes (CTM12)', () => {
    const E = 4_900_000, N = 2_100_000;
    const lejos = rombo.map((p) => ({ ...p, e: p.e + E, n: p.n + N }));
    const tin = crearTIN(lejos, { quiebres: [[{ x: E, y: N }, { x: E + 20, y: N }]] });
    expect(cotaEnTIN(tin, E + 10, N)).toBeCloseTo(110, 6);
  });
});

describe('quiebres desde el dibujo', () => {
  const entidades = [
    { tipo: 'linea', capa: 'VIA', a: { x: 0, y: 0 }, b: { x: 1, y: 1 } },
    { tipo: 'polilinea', capa: 'VIA', cerrada: false, vertices: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }] },
    { tipo: 'circulo', capa: 'VIA', centro: { x: 0, y: 0 }, radio: 1 },
    { tipo: 'linea', capa: '0', a: { x: 0, y: 0 }, b: { x: 1, y: 1 } },
  ];
  it('toma solo líneas y polilíneas de las capas elegidas', () => {
    expect(quiebresDelDibujo(entidades, ['VIA'])).toHaveLength(2);
    expect(quiebresDelDibujo(entidades, [])).toHaveLength(0);
  });
  it('cuenta líneas por capa (sin círculos)', () => {
    expect(Object.fromEntries(lineasPorCapa(entidades))).toEqual({ VIA: 2, 0: 1 });
  });
  it('cruceDeTramos ignora extremos y paralelas', () => {
    expect(cruceDeTramos(0, 0, 2, 0, 1, -1, 1, 1)).toMatchObject({ x: 1, y: 0 });
    expect(cruceDeTramos(0, 0, 2, 0, 2, 0, 3, 1)).toBeNull();
    expect(cruceDeTramos(0, 0, 2, 0, 0, 1, 2, 1)).toBeNull();
  });
});
