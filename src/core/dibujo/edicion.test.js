import { describe, it, expect } from 'vitest';
import { crearLinea, crearPolilinea, crearCirculo, crearArco, crearTexto, crearCota, trazosDe, textosDe, extremosDe } from './entidades.js';
import { trasladar, entidadEn, recortar, equidistancia } from './edicion.js';
import { geometriaCota, anguloLegible } from './acotar.js';
import { procesar, ESTADO_INICIAL, mensajeDe, vistaPrevia } from './comandos.js';
import { interseccionSegmentoCirculo, interseccionCirculos } from './geometria.js';

const cerca = (p, x, y) => {
  expect(p.x).toBeCloseTo(x, 6);
  expect(p.y).toBeCloseTo(y, 6);
};

describe('geometría de círculos', () => {
  it('segmento y círculo', () => {
    const r = interseccionSegmentoCirculo({ x: -10, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 0 }, 5);
    expect(r).toHaveLength(2);
    cerca(r[0], -5, 0); cerca(r[1], 5, 0);
  });
  it('dos círculos', () => {
    const r = interseccionCirculos({ x: 0, y: 0 }, 5, { x: 8, y: 0 }, 5);
    expect(r).toHaveLength(2);
    expect(r[0].x).toBeCloseTo(4); expect(Math.abs(r[0].y)).toBeCloseTo(3);
  });
});

describe('trasladar y tocar objetos', () => {
  it('traslada y quita la cota (z)', () => {
    const p = crearPolilinea([{ x: 0, y: 0, z: 100 }, { x: 10, y: 0, z: 101 }]);
    const m = trasladar(p, 5, -2);
    expect(m.id).toBe(p.id);
    expect(m.vertices[1]).toEqual({ x: 15, y: -2 });
    expect(p.vertices[1].x).toBe(10); // el original no cambia
  });
  it('encuentra el objeto más cercano', () => {
    const l = crearLinea({ x: 0, y: 0 }, { x: 10, y: 0 });
    const c = crearCirculo({ x: 0, y: 20 }, 5);
    const t = crearTexto({ x: 30, y: 0 }, 'LOTE', 2);
    expect(entidadEn({ x: 5, y: 0.3 }, [l, c, t], 1)).toBe(l);
    expect(entidadEn({ x: 0, y: 25.2 }, [l, c, t], 1)).toBe(c);
    expect(entidadEn({ x: 32, y: 1 }, [l, c, t], 1)).toBe(t);
    expect(entidadEn({ x: 50, y: 50 }, [l, c, t], 1)).toBe(null);
  });
});

describe('recortar', () => {
  const vertical1 = crearLinea({ x: 3, y: -5 }, { x: 3, y: 5 });
  const vertical2 = crearLinea({ x: 7, y: -5 }, { x: 7, y: 5 });

  it('quita el pedazo del medio de una línea', () => {
    const l = crearLinea({ x: 0, y: 0 }, { x: 10, y: 0 }, 'VIA');
    const r = recortar(l, { x: 5, y: 0 }, [l, vertical1, vertical2]);
    expect(r.error).toBe(null);
    expect(r.nuevas).toHaveLength(2);
    cerca(r.nuevas[0].a, 0, 0); cerca(r.nuevas[0].b, 3, 0);
    cerca(r.nuevas[1].a, 7, 0); cerca(r.nuevas[1].b, 10, 0);
    expect(r.nuevas[0].capa).toBe('VIA');
  });
  it('quita la punta de una línea', () => {
    const l = crearLinea({ x: 0, y: 0 }, { x: 10, y: 0 });
    const r = recortar(l, { x: 9, y: 0 }, [vertical2]);
    expect(r.nuevas).toHaveLength(1);
    cerca(r.nuevas[0].b, 7, 0);
  });
  it('avisa si no cruza con nada', () => {
    const l = crearLinea({ x: 0, y: 0 }, { x: 10, y: 0 });
    expect(recortar(l, { x: 5, y: 0 }, [l]).error).toBeTruthy();
  });
  it('polilínea abierta conserva sus vértices', () => {
    const p = crearPolilinea([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }]);
    const corte = crearLinea({ x: 5, y: -1 }, { x: 5, y: 1 });
    const r = recortar(p, { x: 2, y: 0 }, [corte]);
    expect(r.nuevas).toHaveLength(1);
    expect(r.nuevas[0].vertices).toHaveLength(3);
    cerca(r.nuevas[0].vertices[0], 5, 0);
    cerca(r.nuevas[0].vertices[2], 10, 10);
  });
  it('polilínea cerrada queda abierta', () => {
    const p = crearPolilinea([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], true);
    const corte = crearLinea({ x: 5, y: -5 }, { x: 5, y: 15 });
    const r = recortar(p, { x: 0, y: 5 }, [corte]); // se toca el lado izquierdo
    expect(r.nuevas).toHaveLength(1);
    const v = r.nuevas[0].vertices;
    expect(r.nuevas[0].cerrada).toBe(false);
    cerca(v[0], 5, 0); cerca(v[v.length - 1], 5, 10);
    expect(v.some((q) => q.x === 10 && q.y === 10)).toBe(true);
  });
  it('círculo cortado por una línea queda como arco', () => {
    const c = crearCirculo({ x: 0, y: 0 }, 5);
    const l = crearLinea({ x: -10, y: 0 }, { x: 10, y: 0 });
    const r = recortar(c, { x: 0, y: 5 }, [l]); // se quita la mitad de arriba
    expect(r.nuevas).toHaveLength(1);
    expect(r.nuevas[0].tipo).toBe('arco');
    expect(r.nuevas[0].inicio).toBeCloseTo(180);
    expect(r.nuevas[0].fin).toBeCloseTo(0);
    const [a, b] = extremosDe(r.nuevas[0]);
    cerca(a, -5, 0); cerca(b, 5, 0);
  });
});

describe('equidistancia', () => {
  it('línea hacia el lado tocado', () => {
    const l = crearLinea({ x: 0, y: 0 }, { x: 10, y: 0 });
    const arriba = equidistancia(l, 2, { x: 5, y: 3 }).nueva;
    cerca(arriba.a, 0, 2); cerca(arriba.b, 10, 2);
    const abajo = equidistancia(l, 2, { x: 5, y: -3 }).nueva;
    cerca(abajo.a, 0, -2);
  });
  it('círculo hacia afuera y hacia adentro', () => {
    const c = crearCirculo({ x: 0, y: 0 }, 5);
    expect(equidistancia(c, 1, { x: 10, y: 0 }).nueva.radio).toBe(6);
    expect(equidistancia(c, 1, { x: 1, y: 0 }).nueva.radio).toBe(4);
    expect(equidistancia(c, 6, { x: 1, y: 0 }).error).toBeTruthy();
  });
  it('polilínea en L: esquina bien unida', () => {
    const p = crearPolilinea([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }]);
    const n = equidistancia(p, 1, { x: 5, y: 1 }).nueva; // por dentro de la L
    expect(n.vertices).toHaveLength(3);
    cerca(n.vertices[0], 0, 1); cerca(n.vertices[1], 9, 1); cerca(n.vertices[2], 9, 10);
  });
  it('rectángulo cerrado hacia afuera', () => {
    const p = crearPolilinea([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], true);
    const n = equidistancia(p, 1, { x: 5, y: -2 }).nueva;
    expect(n.cerrada).toBe(true);
    cerca(n.vertices[0], -1, -1); cerca(n.vertices[2], 11, 11);
  });
});

describe('cotas de dimensión', () => {
  it('mide y ubica el texto encima', () => {
    const g = geometriaCota({ a: { x: 0, y: 0 }, b: { x: 12.345, y: 0 }, linea: { x: 5, y: 3 }, altura: 1 });
    expect(g.medida).toBeCloseTo(12.345);
    expect(g.texto.texto).toBe('12.35');
    expect(g.texto.angulo).toBe(0);
    cerca(g.texto.posicion, 12.345 / 2, 3.3);
    expect(g.trazos).toHaveLength(5); // 2 extensiones + línea + 2 marcas
  });
  it('el texto nunca queda de cabeza', () => {
    expect(anguloLegible(180)).toBe(0);
    expect(anguloLegible(135)).toBe(315);
    expect(anguloLegible(90)).toBe(90);
    const c = crearCota({ x: 10, y: 0 }, { x: 0, y: 0 }, { x: 5, y: 2 });
    expect(textosDe(c)[0].angulo).toBe(0);
    expect(trazosDe(c).length).toBeGreaterThan(0);
  });
});

describe('comandos de edición', () => {
  const ctxCon = (entidades) => ({ entidades, capa: 'C1', alturaTexto: 2 });
  const tocar = (estado, x, y, entidades) => procesar(estado, { tipo: 'punto', punto: { x, y }, crudo: { x, y }, tolerancia: 0.5 }, ctxCon(entidades));

  it('DESPLAZAR: seleccionar, base y destino', () => {
    const l = crearLinea({ x: 0, y: 0 }, { x: 10, y: 0 });
    let r = procesar(ESTADO_INICIAL, { tipo: 'iniciar', comando: 'mover' });
    expect(mensajeDe(r.estado)).toMatch(/DESPLAZAR/);
    r = tocar(r.estado, 5, 0.1, [l]);
    expect(r.estado.seleccion).toEqual([l.id]);
    r = procesar(r.estado, { tipo: 'enter' }, ctxCon([l]));
    expect(r.estado.fase).toBe('base');
    r = tocar(r.estado, 0, 0, [l]);
    expect(vistaPrevia(r.estado, { x: 1, y: 1 }, ctxCon([l])).length).toBe(2);
    r = procesar(r.estado, { tipo: 'texto', texto: '@5,5' }, ctxCon([l]));
    expect(r.eliminar).toEqual([l.id]);
    expect(r.nuevas[0].id).toBe(l.id);
    cerca(r.nuevas[0].a, 5, 5);
    expect(r.estado.comando).toBe(null);
  });

  it('COPIAR deja varias copias', () => {
    const c = crearCirculo({ x: 0, y: 0 }, 1);
    let r = procesar(ESTADO_INICIAL, { tipo: 'iniciar', comando: 'copiar' });
    r = procesar(r.estado, { tipo: 'texto', texto: 'T' }, ctxCon([c]));
    r = procesar(r.estado, { tipo: 'enter' }, ctxCon([c]));
    r = tocar(r.estado, 0, 0, [c]);
    r = tocar(r.estado, 10, 0, [c]);
    expect(r.nuevas[0].id).not.toBe(c.id);
    cerca(r.nuevas[0].centro, 10, 0);
    r = tocar(r.estado, 20, 0, [c]);
    cerca(r.nuevas[0].centro, 20, 0);
    expect(r.estado.comando).toBe('copiar');
  });

  it('BORRAR', () => {
    const l = crearLinea({ x: 0, y: 0 }, { x: 10, y: 0 });
    let r = procesar(ESTADO_INICIAL, { tipo: 'iniciar', comando: 'borrar' });
    r = tocar(r.estado, 2, 0, [l]);
    r = procesar(r.estado, { tipo: 'enter' }, ctxCon([l]));
    expect(r.eliminar).toEqual([l.id]);
  });

  it('EQUIDISTANCIA: distancia, objeto y lado', () => {
    const l = crearLinea({ x: 0, y: 0 }, { x: 10, y: 0 });
    let r = procesar(ESTADO_INICIAL, { tipo: 'iniciar', comando: 'equidistancia' });
    r = procesar(r.estado, { tipo: 'texto', texto: '2,5' }, ctxCon([l]));
    expect(r.estado.distancia).toBe(2.5);
    r = tocar(r.estado, 5, 0, [l]);
    expect(r.estado.fase).toBe('lado');
    r = tocar(r.estado, 5, -4, [l]);
    cerca(r.nuevas[0].a, 0, -2.5);
    expect(r.estado.fase).toBe('objeto');
  });

  it('RECORTAR', () => {
    const l = crearLinea({ x: 0, y: 0 }, { x: 10, y: 0 });
    const v = crearLinea({ x: 5, y: -1 }, { x: 5, y: 1 });
    let r = procesar(ESTADO_INICIAL, { tipo: 'iniciar', comando: 'recortar' });
    r = tocar(r.estado, 8, 0, [l, v]);
    expect(r.eliminar).toEqual([l.id]);
    cerca(r.nuevas[0].b, 5, 0);
  });

  it('TEXTO con giro y COTA', () => {
    let r = procesar(ESTADO_INICIAL, { tipo: 'iniciar', comando: 'texto' });
    r = tocar(r.estado, 0, 0, []);
    r = tocar(r.estado, 0, 10, []); // gira el texto a 90°
    r = procesar(r.estado, { tipo: 'texto', texto: 'Vía principal' }, ctxCon([]));
    expect(r.nuevas[0]).toMatchObject({ tipo: 'texto', texto: 'Vía principal', altura: 2, angulo: 90, capa: 'C1' });

    r = procesar(ESTADO_INICIAL, { tipo: 'iniciar', comando: 'cota' });
    r = tocar(r.estado, 0, 0, []);
    r = tocar(r.estado, 4, 0, []);
    r = tocar(r.estado, 2, 1, []);
    expect(r.nuevas[0]).toMatchObject({ tipo: 'cota', altura: 2, capa: 'C1' });
    expect(r.estado.comando).toBe('cota'); // sigue para la siguiente cota
  });

  it('los comandos de dibujo usan la capa del contexto', () => {
    let r = procesar(ESTADO_INICIAL, { tipo: 'iniciar', comando: 'linea' });
    r = procesar(r.estado, { tipo: 'punto', punto: { x: 0, y: 0 } }, { capa: 'VIA' });
    r = procesar(r.estado, { tipo: 'punto', punto: { x: 1, y: 0 } }, { capa: 'VIA' });
    expect(r.nuevas[0].capa).toBe('VIA');
  });

  it('arco se dibuja como trazo', () => {
    const a = crearArco({ x: 0, y: 0 }, 5, 0, 90);
    const t = trazosDe(a, 96)[0];
    cerca(t[0], 5, 0); cerca(t[t.length - 1], 0, 5);
  });
});
