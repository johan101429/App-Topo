import { describe, it, expect } from 'vitest';
import { crearTIN } from './tin.js';
import { corteYLleno, piezasCorteLleno, cotaDeEquilibrio } from './volumen.js';

// El triángulo de la guía: 50 m² en planta
const P1 = { p: '1', e: 0, n: 0, z: 100.4 };
const P2 = { p: '2', e: 10, n: 0, z: 103.1 };
const P3 = { p: '3', e: 0, n: 10, z: 101.6 };
const tin = crearTIN([P1, P2, P3]);

describe('corteYLleno (ejemplos de la guía)', () => {
  it('caso 1, d = 100: 85 m³ de corte y nada de lleno', () => {
    const r = corteYLleno(tin, 100);
    expect(r.corte).toBeCloseTo(85, 9);
    expect(r.lleno).toBe(0);
    expect(r.areaCorte).toBeCloseTo(50, 9);
  });

  it('caso 2, d = 102: 5.48 m³ de corte y 20.48 m³ de lleno', () => {
    const r = corteYLleno(tin, 102);
    expect(r.corte).toBeCloseTo(5.48, 2);
    expect(r.lleno).toBeCloseTo(20.48, 2);
    // Comprobación de la guía: el neto es igual al del promedio directo (−15 m³).
    expect(r.neto).toBeCloseTo(-15, 9);
    expect(r.areaCorte).toBeCloseTo(14.94, 2);
    expect(r.areaCorte + r.areaLleno).toBeCloseTo(50, 9);
  });

  it('todo por debajo: solo lleno', () => {
    const r = corteYLleno(tin, 110);
    expect(r.corte).toBe(0);
    expect(r.lleno).toBeCloseTo(50 * (110 - (100.4 + 103.1 + 101.6) / 3), 9);
  });

  it('el diseño justo en una esquina no rompe el cálculo', () => {
    const r = corteYLleno(tin, 101.6);
    expect(r.neto).toBeCloseTo(50 * ((100.4 + 103.1 + 101.6) / 3 - 101.6), 9);
    expect(Number.isFinite(r.corte) && Number.isFinite(r.lleno)).toBe(true);
  });

  it('en un TIN grande, corte − lleno siempre es igual al neto directo', () => {
    const pts = [];
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
      pts.push({ p: `${i}-${j}`, e: i * 4 + (j % 3) * 0.5, n: j * 4, z: 100 + Math.sin(i / 2) * 2 + Math.cos(j / 3) });
    }
    const t = crearTIN(pts);
    const d = 100.7;
    const piezas = piezasCorteLleno(t, d);
    const r = corteYLleno(t, d);
    // Neto directo: suma de área × diferencia promedio de cada triángulo, sin partir.
    let netoDirecto = 0, areaTotal = 0;
    for (let k = 0; k < t.triangulos.length; k += 3) {
      const [a, b, c] = [0, 1, 2].map((x) => t.puntos[t.triangulos[k + x]]);
      const area = Math.abs((b.e - a.e) * (c.n - a.n) - (c.e - a.e) * (b.n - a.n)) / 2;
      netoDirecto += area * ((a.z + b.z + c.z) / 3 - d);
      areaTotal += area;
    }
    expect(r.neto).toBeCloseTo(netoDirecto, 6);
    expect(r.areaCorte + r.areaLleno).toBeCloseTo(areaTotal, 6);
    expect(piezas.every((p) => p.volumen >= 0)).toBe(true);
  });
});

describe('cotaDeEquilibrio', () => {
  it('en el triángulo de la guía es el promedio de las tres cotas', () => {
    // En un solo triángulo plano, corte = lleno cuando d es el promedio.
    expect(cotaDeEquilibrio(tin)).toBeCloseTo((100.4 + 103.1 + 101.6) / 3, 2);
    expect(Math.abs(corteYLleno(tin, cotaDeEquilibrio(tin)).neto)).toBeLessThan(0.1);
  });
});
