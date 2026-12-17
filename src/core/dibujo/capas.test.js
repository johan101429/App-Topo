import { describe, it, expect } from 'vitest';
import {
  capasIniciales, crearCapa, renombrarCapa, eliminarCapa, cambiarCapa, entidadesVisibles, colorDe,
  verTodas,
} from './capas.js';
import { proyectoATexto, textoAProyecto, nombreArchivo } from '../proyecto.js';

describe('capas', () => {
  it('prende y apaga todas las capas', () => {
    const capas = [{ nombre: '0', color: '#fff', visible: true }, { nombre: 'VIA', color: '#f00', visible: false }];
    expect(verTodas(capas, false).every((c) => !c.visible)).toBe(true);
    expect(verTodas(capas, true).every((c) => c.visible)).toBe(true);
    expect(capas[1].visible).toBe(false); // no cambia la lista original
  });

  const base = capasIniciales();

  it('crea capas en mayúsculas y sin repetir', () => {
    const r = crearCapa(base, ' via ', '#ff0000');
    expect(r.error).toBeNull();
    expect(r.capas[1]).toEqual({ nombre: 'VIA', color: '#ff0000', visible: true });
    expect(crearCapa(r.capas, 'Via').error).toMatch(/Ya existe/);
    expect(crearCapa(base, '  ').error).toBeTruthy();
    expect(crearCapa(base, 'a/b').error).toBeTruthy();
  });

  it('renombrar cambia también las entidades', () => {
    const capas = crearCapa(base, 'VIA').capas;
    const ents = [{ id: 1, capa: 'VIA' }, { id: 2, capa: '0' }];
    const r = renombrarCapa(capas, ents, 'VIA', 'calzada');
    expect(r.capas.map((c) => c.nombre)).toEqual(['0', 'CALZADA']);
    expect(r.entidades[0].capa).toBe('CALZADA');
    expect(renombrarCapa(capas, ents, '0', 'X').error).toBeTruthy();
  });

  it('solo borra capas vacías y nunca la 0', () => {
    const capas = crearCapa(base, 'VIA').capas;
    expect(eliminarCapa(capas, [{ capa: 'VIA' }], 'VIA').error).toMatch(/1 objeto/);
    expect(eliminarCapa(capas, [], 'VIA').capas).toHaveLength(1);
    expect(eliminarCapa(capas, [], '0').error).toBeTruthy();
  });

  it('visibilidad y color', () => {
    const capas = cambiarCapa(crearCapa(base, 'VIA', '#00ff00').capas, 'VIA', { visible: false });
    const ents = [{ capa: 'VIA' }, { capa: '0' }];
    expect(entidadesVisibles(ents, capas)).toEqual([{ capa: '0' }]);
    expect(colorDe({ capa: 'VIA' }, capas)).toBe('#00ff00');
  });
});

describe('proyecto', () => {
  it('guarda y vuelve a abrir lo mismo', () => {
    const datos = {
      nombre: 'obra.csv',
      puntos: [{ p: '1', n: 1, e: 2, z: 3, d: 'BM' }],
      entidades: [{ id: 'a', tipo: 'linea', capa: 'VIA', a: { x: 0, y: 0, z: 3 }, b: { x: 1, y: 1 } }],
      capas: [{ nombre: '0', color: '#ffffff', visible: true }, { nombre: 'VIA', color: '#ff0000', visible: false }],
      capaActual: 'VIA',
      superficie: { ladoMaximo: 30 },
      curvas: { intervalo: 0.5, cadaMayor: 4 },
      volumen: { cotaDiseno: 2600.5 },
      alturaTexto: 1.5,
      plano: { escala: 500 },
    };
    const { proyecto } = textoAProyecto(proyectoATexto(datos));
    expect(proyecto).toEqual(datos);
  });

  it('rechaza archivos que no son proyectos', () => {
    expect(textoAProyecto('hola').error).toBeTruthy();
    expect(textoAProyecto('{"a":1}').error).toMatch(/App Topo/);
  });

  it('repara capas que faltan', () => {
    const t = JSON.stringify({ formato: 'app-topo', version: 1, entidades: [{ tipo: 'linea', capa: 'X' }, { tipo: 'linea' }] });
    const { proyecto } = textoAProyecto(t);
    expect(proyecto.capas.map((c) => c.nombre)).toEqual(['0', 'X']);
    expect(proyecto.entidades[1].capa).toBe('0');
  });

  it('nombre de archivo', () => {
    expect(nombreArchivo('PTS ALC.txt')).toBe('PTS ALC.apptopo.json');
    expect(nombreArchivo('')).toBe('proyecto.apptopo.json');
  });
});
