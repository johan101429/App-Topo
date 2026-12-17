import { describe, it, expect } from 'vitest';
import { crearTIN } from './tin.js';
import { corteYLleno, cotaDeEquilibrio } from './volumen.js';
import { areaPoligono, triangularPoligono, recortarTIN, problemaDeArea, areaDeEntidad } from './area.js';
import { areaPlanta } from './tin.js';
import { proyectoATexto, textoAProyecto } from './proyecto.js';

// Terreno plano inclinado: z = 100 + 0,1·E, en un cuadrado de 0 a 100 m.
const malla = [];
for (let e = 0; e <= 100; e += 10) {
  for (let n = 0; n <= 100; n += 10) malla.push({ p: `${e}-${n}`, e, n, z: 100 + 0.1 * e });
}
const tin = crearTIN(malla);
const sumaAreas = (tris) => tris.reduce((s, t) => s + areaPlanta(...t), 0);

describe('polígonos', () => {
  const L = [{ e: 0, n: 0 }, { e: 20, n: 0 }, { e: 20, n: 10 }, { e: 10, n: 10 }, { e: 10, n: 20 }, { e: 0, n: 20 }];

  it('área de una L (cóncava) = 300 m²', () => {
    expect(areaPoligono(L)).toBeCloseTo(300, 9);
  });

  it('la L se parte en triángulos que suman lo mismo, en cualquier sentido', () => {
    expect(sumaAreas(triangularPoligono(L))).toBeCloseTo(300, 9);
    expect(sumaAreas(triangularPoligono([...L].reverse()))).toBeCloseTo(300, 9);
  });

  it('detecta lados cruzados ("moño")', () => {
    const mono = [{ e: 0, n: 0 }, { e: 10, n: 10 }, { e: 10, n: 0 }, { e: 0, n: 10 }];
    expect(problemaDeArea(mono)).toMatch(/cruzan/);
    expect(problemaDeArea(L)).toBeNull();
    expect(problemaDeArea([{ e: 0, n: 0 }, { e: 1, n: 1 }])).toMatch(/3 puntos/);
  });

  it('polilínea cerrada y círculo sirven como área; la línea abierta no', () => {
    expect(areaDeEntidad({ tipo: 'polilinea', cerrada: true, vertices: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 3 }] }))
      .toEqual([{ e: 0, n: 0 }, { e: 4, n: 0 }, { e: 0, n: 3 }]);
    expect(areaDeEntidad({ tipo: 'polilinea', cerrada: false, vertices: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 3 }] })).toBeNull();
    const c = areaDeEntidad({ tipo: 'circulo', centro: { x: 50, y: 50 }, radio: 10 });
    expect(areaPoligono(c)).toBeCloseTo(Math.PI * 100, 0); // 96 lados ≈ círculo
  });
});

describe('recortar el TIN con un área', () => {
  it('un cuadrado que no coincide con la malla da exactamente su área', () => {
    const cuadro = [{ e: 13, n: 17 }, { e: 47, n: 17 }, { e: 47, n: 61 }, { e: 13, n: 61 }];
    expect(sumaAreas(recortarTIN(tin, cuadro))).toBeCloseTo(34 * 44, 6);
  });

  it('lo que sale del levantamiento no cuenta', () => {
    const mitadFuera = [{ e: 80, n: 0 }, { e: 120, n: 0 }, { e: 120, n: 10 }, { e: 80, n: 10 }];
    expect(sumaAreas(recortarTIN(tin, mitadFuera))).toBeCloseTo(200, 6);
  });
});

describe('corte y lleno dentro del área', () => {
  // Cuadro de E 20 a 40: el terreno va de 102 a 104 (promedio 103).
  const cuadro = [{ e: 20, n: 0 }, { e: 40, n: 0 }, { e: 40, n: 50 }, { e: 20, n: 50 }];

  it('todo corte: área × (cota media − diseño)', () => {
    const r = corteYLleno(tin, 100, cuadro);
    expect(r.corte).toBeCloseTo(1000 * 3, 6);
    expect(r.lleno).toBe(0);
    expect(r.areaCorte).toBeCloseTo(1000, 6);
  });

  it('diseño en el medio: mitad corte y mitad lleno, iguales', () => {
    const r = corteYLleno(tin, 103, cuadro);
    // Cada mitad: 10 m × 50 m, con 0,5 m de altura media → 250 m³.
    expect(r.corte).toBeCloseTo(250, 6);
    expect(r.lleno).toBeCloseTo(250, 6);
    expect(r.areaCorte + r.areaLleno).toBeCloseTo(1000, 6);
  });

  it('la cota de equilibrio se calcula solo con el área', () => {
    expect(cotaDeEquilibrio(tin, 0.0001, cuadro)).toBeCloseTo(103, 3);
    expect(cotaDeEquilibrio(tin, 0.0001)).toBeCloseTo(105, 3); // todo el terreno
  });

  it('área fuera del terreno: nada que calcular', () => {
    const lejos = [{ e: 500, n: 500 }, { e: 510, n: 500 }, { e: 510, n: 510 }];
    expect(corteYLleno(tin, 100, lejos).corte).toBe(0);
    expect(cotaDeEquilibrio(tin, 0.001, lejos)).toBeNull();
  });
});

describe('el área se guarda en el proyecto', () => {
  it('ida y vuelta', () => {
    const area = [{ e: 1, n: 2 }, { e: 5, n: 2 }, { e: 5, n: 9 }];
    const texto = proyectoATexto({ puntos: [], volumen: { cotaDiseno: 100, area, soloArea: true } });
    const { proyecto } = textoAProyecto(texto);
    expect(proyecto.volumen).toEqual({ cotaDiseno: 100, area, soloArea: true });
  });
  it('un área dañada se ignora', () => {
    const texto = proyectoATexto({ puntos: [], volumen: { area: [{ e: 1 }, null] } });
    expect(textoAProyecto(texto).proyecto.volumen).toEqual({});
  });
});
