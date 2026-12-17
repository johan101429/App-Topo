import { describe, it, expect } from 'vitest';
import { armarPlano, recortarSegmento, colorEnPapel, tamanoHoja, extension } from './plano.js';
import { crearPDF, anchoTexto, contenidoPagina } from './pdf.js';
import { crearLinea, crearTexto, crearCota } from './dibujo/entidades.js';
import { unzlibSync } from 'fflate';

const puntos = [
  { p: '1', n: 1000, e: 5000, z: 100, d: '' },
  { p: '2', n: 1080, e: 5150, z: 104, d: '' },
  { p: '3', n: 1040, e: 5070, z: 102, d: '' },
];

describe('plano', () => {
  it('elige la escala usual más grande en la que cabe todo', () => {
    const r = armarPlano({ puntos, entidades: [], capas: [] }, { papel: 'carta', orientacion: 'horizontal' });
    // 150 m de ancho en ~250 mm útiles → necesita al menos 1:600 → 1:750
    expect(r.escala).toBe(750);
    expect(r.ancho).toBeCloseTo(279.4);
    expect(r.textos.some((t) => t.texto === '1:750')).toBe(true);
  });
  it('respeta una escala elegida y recorta lo que se sale', () => {
    const l = crearLinea({ x: 4000, y: 1040 }, { x: 6000, y: 1040 });
    const r = armarPlano({ puntos, entidades: [l], capas: [] }, { escala: 500, cuadricula: false });
    expect(r.escala).toBe(500);
    for (const li of r.lineas) for (const [x] of li.pts) expect(x).toBeLessThanOrEqual(r.ancho);
  });
  it('textos y cotas del dibujo pasan a mm del papel', () => {
    const t = crearTexto({ x: 5050, y: 1050 }, 'Lote 5', 2);
    const c = crearCota({ x: 5000, y: 1000 }, { x: 5100, y: 1000 }, { x: 5050, y: 1005 }, 2);
    const r = armarPlano({ puntos: [], entidades: [t, c], capas: [] }, { escala: 1000 });
    const lote = r.textos.find((x) => x.texto === 'Lote 5');
    expect(lote.altura).toBeCloseTo(2); // 2 m a 1:1000 = 2 mm
    expect(r.textos.some((x) => x.texto === '100.00')).toBe(true);
  });
  it('sin nada que dibujar avisa', () => {
    expect(armarPlano({ puntos: [], entidades: [] }).error).toBeTruthy();
  });
  it('utilidades', () => {
    expect(recortarSegmento([-5, 5], [15, 5], { x0: 0, y0: 0, x1: 10, y1: 10 })).toEqual([[0, 5], [10, 5]]);
    expect(recortarSegmento([-5, 20], [15, 20], { x0: 0, y0: 0, x1: 10, y1: 10 })).toBe(null);
    expect(colorEnPapel('#ffffff')).toEqual([0, 0, 0]);
    expect(colorEnPapel('#ff0000')).toEqual([1, 0, 0]);
    expect(colorEnPapel('#ff0000', false)).toEqual([0, 0, 0]);
    expect(tamanoHoja('a3', 'vertical')).toEqual({ ancho: 297, alto: 420 });
    expect(extension({ puntos })).toEqual({ x0: 5000, y0: 1000, x1: 5150, y1: 1080 });
  });
});

describe('pdf', () => {
  it('escribe un PDF válido con su tabla xref', () => {
    const r = armarPlano({ puntos, entidades: [crearTexto({ x: 5050, y: 1050 }, 'Vía (ñ)', 2)], capas: [] }, { titulo: 'Lote', numeros: true });
    const bytes = crearPDF([r], { comprimir: false });
    const s = new TextDecoder('latin1').decode(bytes);
    expect(s.startsWith('%PDF-1.4')).toBe(true);
    expect(s.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(s).toContain('(V\\355a \\(\\361\\))'); // í y ñ en octal, paréntesis escapados
    // Cada entrada de la xref apunta al inicio de su objeto.
    const inicio = Number(s.match(/startxref\n(\d+)/)[1]);
    expect(s.slice(inicio, inicio + 4)).toBe('xref');
    const filas = s.slice(inicio).split('\n').slice(3, 8);
    filas.forEach((f, i) => expect(s.slice(Number(f.slice(0, 10)), Number(f.slice(0, 10)) + 7)).toBe(`${i + 1} 0 obj`));
  });
  it('comprime el contenido', () => {
    const r = armarPlano({ puntos, entidades: [], capas: [] });
    const bytes = crearPDF([r]);
    const s = new TextDecoder('latin1').decode(bytes);
    expect(s).toContain('/FlateDecode');
    const i = s.indexOf('stream\n') + 7, f = s.indexOf('\nendstream');
    const texto = new TextDecoder().decode(unzlibSync(bytes.slice(i, f)));
    expect(texto).toBe(contenidoPagina(r));
  });
  it('rayas y comillas también salen bien', () => {
    const t = contenidoPagina({ textos: [{ x: 0, y: 0, texto: 'Lote 5 – vía', altura: 2 }] });
    expect(t).toContain('(Lote 5 \\226 v\\355a)');
  });
  it('mide textos', () => {
    expect(anchoTexto('11')).toBeCloseTo(1.112);
    expect(anchoTexto('á')).toBe(anchoTexto('a'));
  });
});
