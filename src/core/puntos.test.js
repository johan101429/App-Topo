import { describe, it, expect } from 'vitest';
import { leerPNEZD, limites } from './puntos.js';

describe('leerPNEZD', () => {
  it('lee un CSV con coma y encabezado', () => {
    const csv = 'P,N,E,Z,D\n1,1000.5,2000.25,10.1,BM\n2,1001,2001,10.5,BORDE\n';
    const { puntos, errores } = leerPNEZD(csv);
    expect(errores).toEqual([]);
    expect(puntos).toEqual([
      { p: '1', n: 1000.5, e: 2000.25, z: 10.1, d: 'BM' },
      { p: '2', n: 1001, e: 2001, z: 10.5, d: 'BORDE' },
    ]);
  });

  it('acepta punto y coma con coma decimal (Excel en español)', () => {
    const { puntos } = leerPNEZD('1;2000000,123;4900000,5;2600,75;VIA');
    expect(puntos[0]).toEqual({ p: '1', n: 2000000.123, e: 4900000.5, z: 2600.75, d: 'VIA' });
  });

  it('acepta archivos de Windows y descripción vacía', () => {
    const { puntos } = leerPNEZD('1,10,20,30\r\n2,11,21,31,\r\n');
    expect(puntos).toHaveLength(2);
    expect(puntos[0].d).toBe('');
  });

  it('reporta líneas mal formadas sin detenerse', () => {
    const csv = '1,10,20,30,A\n2,abc,20,30,B\n3,10\n4,11,21,31,C';
    const { puntos, errores } = leerPNEZD(csv);
    expect(puntos.map((p) => p.p)).toEqual(['1', '4']);
    expect(errores.map((e) => e.linea)).toEqual([2, 3]);
  });

  it('lee un .txt separado por espacios (varios espacios cuentan como uno)', () => {
    const txt = '1   1000.500  2000.250   10.100  BM\n2 1001 2001 10.5 BORDE VIA\n';
    const { puntos, errores } = leerPNEZD(txt);
    expect(errores).toEqual([]);
    expect(puntos[0]).toEqual({ p: '1', n: 1000.5, e: 2000.25, z: 10.1, d: 'BM' });
    expect(puntos[1].d).toBe('BORDE VIA');
  });

  it('lee un .txt separado por tabuladores', () => {
    const { puntos } = leerPNEZD('1\t1000\t2000\t10\tBM');
    expect(puntos[0]).toEqual({ p: '1', n: 1000, e: 2000, z: 10, d: 'BM' });
  });

  it('devuelve listas vacías con un archivo vacío', () => {
    expect(leerPNEZD('')).toEqual({ puntos: [], errores: [] });
  });
});

describe('limites', () => {
  it('calcula mínimos, máximos y centro', () => {
    const r = limites([
      { n: 0, e: 10, z: 5 },
      { n: 4, e: 20, z: 7 },
    ]);
    expect(r.centro).toEqual({ n: 2, e: 15, z: 6 });
    expect(r.min).toEqual({ n: 0, e: 10, z: 5 });
  });
});
