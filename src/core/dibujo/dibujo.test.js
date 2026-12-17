import { describe, it, expect } from 'vitest';
import { interpretarCoordenada, aplicarOrto } from './coordenadas.js';
import { buscarReferencia } from './referencias.js';
import { procesar, ESTADO_INICIAL, mensajeDe, vistaPrevia } from './comandos.js';
import { crearLinea, crearPolilinea, crearCirculo } from './entidades.js';
import { interseccionSegmentos } from './geometria.js';
import { cotaTerreno, cotaDeVertice } from './cotas.js';
import { crearTIN } from '../tin.js';

const cerca = (p, x, y) => {
  expect(p.x).toBeCloseTo(x, 6);
  expect(p.y).toBeCloseTo(y, 6);
};

describe('interpretarCoordenada', () => {
  const ultimo = { x: 100, y: 200 };

  it('absoluta Este,Norte', () => {
    cerca(interpretarCoordenada('1000.5,2000').punto, 1000.5, 2000);
  });
  it('absoluta con ; y coma decimal', () => {
    cerca(interpretarCoordenada('1000,5;2000,25').punto, 1000.5, 2000.25);
  });
  it('relativa @dx,dy', () => {
    cerca(interpretarCoordenada('@10,-5', { ultimo }).punto, 110, 195);
  });
  it('polar @dist<ángulo (0° = Este, antihorario)', () => {
    cerca(interpretarCoordenada('@10<90', { ultimo }).punto, 100, 210);
    cerca(interpretarCoordenada('@10<0', { ultimo }).punto, 110, 200);
  });
  it('distancia directa hacia el cursor', () => {
    cerca(interpretarCoordenada('5', { ultimo, cursor: { x: 100, y: 300 } }).punto, 100, 205);
  });
  it('errores claros', () => {
    expect(interpretarCoordenada('@10,0').error).toMatch(/Primero/);
    expect(interpretarCoordenada('hola').error).toBeTruthy();
  });
  it('orto', () => {
    expect(aplicarOrto({ x: 110, y: 202 }, ultimo)).toEqual({ x: 110, y: 200 });
    expect(aplicarOrto({ x: 101, y: 230 }, ultimo)).toEqual({ x: 100, y: 230 });
  });
});

describe('geometría', () => {
  it('intersección de segmentos', () => {
    cerca(interseccionSegmentos({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }), 5, 5);
    expect(interseccionSegmentos({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 })).toBeNull();
  });
});

describe('buscarReferencia', () => {
  const linea = crearLinea({ x: 0, y: 0 }, { x: 10, y: 0 });
  const otra = crearLinea({ x: 5, y: -5 }, { x: 5, y: 5 });
  const circulo = crearCirculo({ x: 50, y: 50 }, 10);
  const puntosTopo = [{ p: '7', n: 30, e: 30, z: 12, d: 'BM' }];
  const op = { entidades: [linea, otra, circulo], puntosTopo, tolerancia: 1 };

  it('se imanta al punto topográfico (x = Este, y = Norte)', () => {
    const r = buscarReferencia({ x: 30.4, y: 29.8 }, op);
    expect(r.tipo).toBe('punto');
    expect(r.punto).toEqual({ x: 30, y: 30, z: 12 }); // trae la cota del punto
    expect(r.info.p).toBe('7');
  });
  it('extremo y medio', () => {
    expect(buscarReferencia({ x: 9.7, y: 0.2 }, op).tipo).toBe('extremo');
    // cerca del medio de la línea horizontal pero también del cruce (5,0): gana la intersección
    expect(buscarReferencia({ x: 5.1, y: 0.1 }, op).tipo).toBe('interseccion');
    const soloMedio = buscarReferencia({ x: 5.1, y: 0.1 }, { ...op, activas: ['medio'] });
    expect(soloMedio.tipo).toBe('medio');
    cerca(soloMedio.punto, 5, 0);
  });
  it('centro tocando el borde del círculo', () => {
    const r = buscarReferencia({ x: 57.07, y: 57.07 }, op);
    expect(r.tipo).toBe('centro');
    expect(r.punto).toEqual({ x: 50, y: 50 });
  });
  it('cuadrante', () => {
    expect(buscarReferencia({ x: 60.2, y: 50.1 }, op).tipo).toBe('cuadrante');
  });
  it('perpendicular desde el último punto', () => {
    const r = buscarReferencia({ x: 2.3, y: 0.3 }, { ...op, activas: ['perpendicular'], ultimo: { x: 2, y: 8 } });
    expect(r.tipo).toBe('perpendicular');
    cerca(r.punto, 2, 0);
  });
  it('nada si está lejos', () => {
    expect(buscarReferencia({ x: 100, y: 100 }, op)).toBeNull();
  });
});

describe('comandos', () => {
  const run = (eventos) => {
    let estado = ESTADO_INICIAL;
    let entidades = [];
    let ultimo;
    for (const ev of eventos) {
      ultimo = procesar(estado, ev);
      estado = ultimo.estado;
      entidades = entidades.filter((e) => !ultimo.eliminar.includes(e.id)).concat(ultimo.nuevas);
    }
    return { estado, entidades, ultimo };
  };
  const P = (x, y) => ({ tipo: 'punto', punto: { x, y } });

  it('LÍNEA crea un objeto por tramo y C cierra', () => {
    const { estado, entidades } = run([
      { tipo: 'iniciar', comando: 'linea' }, P(0, 0), P(10, 0), P(10, 10), { tipo: 'texto', texto: 'c' },
    ]);
    expect(entidades.map((e) => e.tipo)).toEqual(['linea', 'linea', 'linea']);
    expect(entidades[2].b).toEqual({ x: 0, y: 0 });
    expect(estado.comando).toBeNull();
  });

  it('LÍNEA: deshacer quita el último tramo', () => {
    const { entidades, estado } = run([
      { tipo: 'iniciar', comando: 'linea' }, P(0, 0), P(10, 0), P(10, 10), { tipo: 'deshacer' },
    ]);
    expect(entidades).toHaveLength(1);
    expect(estado.puntos).toHaveLength(2);
  });

  it('POLILÍNEA con coordenadas escritas y Enter', () => {
    const { entidades } = run([
      { tipo: 'iniciar', comando: 'polilinea' },
      { tipo: 'texto', texto: '1000,2000' },
      { tipo: 'texto', texto: '@20,0' },
      { tipo: 'texto', texto: '@10<90' },
      { tipo: 'enter' },
    ]);
    expect(entidades).toHaveLength(1);
    const v = entidades[0].vertices;
    cerca(v[2], 1020, 2010);
    expect(entidades[0].cerrada).toBe(false);
  });

  it('POLILÍNEA cerrada con C', () => {
    const { entidades } = run([{ tipo: 'iniciar', comando: 'polilinea' }, P(0, 0), P(1, 0), P(1, 1), { tipo: 'texto', texto: 'C' }]);
    expect(entidades[0].cerrada).toBe(true);
  });

  it('CÍRCULO con radio escrito o tocado', () => {
    const a = run([{ tipo: 'iniciar', comando: 'circulo' }, P(5, 5), { tipo: 'texto', texto: '2.5' }]);
    expect(a.entidades[0]).toMatchObject({ tipo: 'circulo', centro: { x: 5, y: 5 }, radio: 2.5 });
    const b = run([{ tipo: 'iniciar', comando: 'circulo' }, P(0, 0), P(3, 4)]);
    expect(b.entidades[0].radio).toBe(5);
  });

  it('mensajes y vista previa', () => {
    const { estado } = run([{ tipo: 'iniciar', comando: 'polilinea' }, P(0, 0)]);
    expect(mensajeDe(estado)).toMatch(/siguiente punto/);
    expect(vistaPrevia(estado, { x: 1, y: 1 })[0].vertices).toHaveLength(2);
  });

  it('coordenada inválida devuelve error sin cambiar el estado', () => {
    const r = run([{ tipo: 'iniciar', comando: 'linea' }, { tipo: 'texto', texto: 'xyz' }]);
    expect(r.ultimo.error).toBeTruthy();
    expect(r.estado.comando).toBe('linea');
  });

  it('cambiar de herramienta guarda la polilínea a medias', () => {
    const { entidades } = run([{ tipo: 'iniciar', comando: 'polilinea' }, P(0, 0), P(1, 0), { tipo: 'iniciar', comando: 'circulo' }]);
    expect(entidades).toHaveLength(1);
    expect(entidades[0].tipo).toBe('polilinea');
  });

  it('polilínea con entidades helper', () => {
    expect(crearPolilinea([{ x: 0, y: 0 }], false).vertices).toHaveLength(1);
  });
});

describe('cotas', () => {
  const puntos = [
    { n: 0, e: 0, z: 100 }, { n: 0, e: 10, z: 110 },
    { n: 10, e: 0, z: 100 }, { n: 10, e: 10, z: 110 },
  ];
  it('sobre un punto devuelve su cota exacta', () => {
    expect(cotaTerreno({ x: 10, y: 0 }, puntos)).toBe(110);
  });
  it('en el centro promedia los vecinos', () => {
    expect(cotaTerreno({ x: 5, y: 5 }, puntos)).toBeCloseTo(105, 6);
  });
  it('más cerca de un punto, se parece más a su cota', () => {
    expect(cotaTerreno({ x: 9, y: 5 }, puntos)).toBeGreaterThan(107);
  });
  it('un vértice con z conserva su cota', () => {
    expect(cotaDeVertice({ x: 5, y: 5, z: 42 }, puntos)).toBe(42);
    expect(cotaDeVertice({ x: 5, y: 5 }, [], 7)).toBe(7);
  });

  it('con TIN usa la cota exacta del terreno y, fuera de él, la estimada', () => {
    const pts = [
      { p: '1', e: 0, n: 0, z: 100.4 }, { p: '2', e: 10, n: 0, z: 103.1 }, { p: '3', e: 0, n: 10, z: 101.6 },
    ];
    const tin = crearTIN(pts);
    expect(cotaDeVertice({ x: 5, y: 0 }, pts, 0, tin)).toBeCloseTo(101.75, 9);
    expect(cotaDeVertice({ x: 8, y: 8 }, pts, 0, tin)).toBeCloseTo(cotaTerreno({ x: 8, y: 8 }, pts), 9);
  });
  it('la polilínea guarda la cota de los vértices pegados a puntos', () => {
    let estado = ESTADO_INICIAL; const nuevas = [];
    for (const ev of [
      { tipo: 'iniciar', comando: 'polilinea' },
      { tipo: 'punto', punto: { x: 0, y: 0, z: 100 } },
      { tipo: 'punto', punto: { x: 10, y: 0, z: 110 } },
      { tipo: 'enter' },
    ]) { const r = procesar(estado, ev); estado = r.estado; nuevas.push(...r.nuevas); }
    expect(nuevas[0].vertices.map((v) => v.z)).toEqual([100, 110]);
  });
});
