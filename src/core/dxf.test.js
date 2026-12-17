import { describe, it, expect } from 'vitest';
import { exportarDXF, importarDXF, hexAColorACI, nombreCapaDXF } from './dxf.js';
import { crearLinea, crearPolilinea, crearCirculo, crearArco, crearTexto, crearCota } from './dibujo/entidades.js';

const proyecto = {
  puntos: [
    { p: '1', n: 993000.5, e: 1156100.25, z: 1450.123, d: 'BORDE VÍA' },
    { p: '2', n: 993010, e: 1156110, z: 1451, d: '' },
  ],
  capas: [
    { nombre: '0', color: '#ffffff', visible: true },
    { nombre: 'VIA', color: '#ff0000', visible: true },
    { nombre: 'LOTE 1', color: '#00ff00', visible: false },
  ],
  entidades: [
    { ...crearLinea({ x: 1156100, y: 993000 }, { x: 1156110, y: 993010 }), capa: 'VIA' },
    { ...crearPolilinea([{ x: 1156100, y: 993000, z: 1450 }, { x: 1156110, y: 993000, z: 1451 }, { x: 1156110, y: 993010, z: 1452 }], true), capa: 'VIA' },
    { ...crearPolilinea([{ x: 1156100, y: 993000 }, { x: 1156120, y: 993000 }], false), capa: 'LOTE 1' },
    { ...crearCirculo({ x: 1156105, y: 993005 }, 2.5), capa: '0' },
  ],
};

describe('DXF', () => {
  it('colores y nombres de capa', () => {
    expect(hexAColorACI('#ff0000')).toBe(1);
    expect(hexAColorACI('#ffffff')).toBe(7);
    expect(hexAColorACI('#00ff00')).toBe(3);
    expect(nombreCapaDXF('lote 1')).toBe('LOTE_1');
    expect(nombreCapaDXF('Vía Ñ')).toBe('VIA_N');
  });

  it('exporta un DXF R12 con coordenadas reales', () => {
    const t = exportarDXF(proyecto);
    expect(t).toContain('AC1009');
    expect(t).toContain('1156100.25');
    expect(t).toContain('993000.5');
    expect(t).toContain('BORDE V\\U+00CDA'); // tilde codificada
    expect(t.trim().endsWith('EOF')).toBe(true);
  });

  it('ida y vuelta: exportar e importar da lo mismo', () => {
    const r = importarDXF(exportarDXF(proyecto));
    expect(r.error).toBeUndefined();
    const tipos = r.entidades.map((e) => e.tipo);
    expect(tipos).toEqual(['linea', 'polilinea', 'polilinea', 'circulo']);
    // polilínea 3D cerrada conserva cotas
    expect(r.entidades[1].cerrada).toBe(true);
    expect(r.entidades[1].vertices.map((v) => v.z)).toEqual([1450, 1451, 1452]);
    // polilínea 2D sin cota
    expect(r.entidades[2].vertices[0].z).toBeUndefined();
    expect(r.entidades[2].capa).toBe('LOTE_1');
    expect(r.entidades[3]).toMatchObject({ radio: 2.5, centro: { x: 1156105, y: 993005 } });
    // capas con color y visibilidad
    const via = r.capas.find((c) => c.nombre === 'VIA');
    expect(via.color).toBe('#ff0000');
    expect(r.capas.find((c) => c.nombre === 'LOTE_1').visible).toBe(false);
    // puntos con cota
    expect(r.puntos).toHaveLength(2);
    expect(r.puntos[0]).toMatchObject({ e: 1156100.25, n: 993000.5, z: 1450.123 });
    expect(r.resumen.ignoradas.TEXT).toBeUndefined(); // las etiquetas de puntos se aprovechan
    // número y descripción recuperados de los textos
    expect(r.puntos[0]).toMatchObject({ p: '1', d: 'BORDE VÍA' });
    expect(r.puntos[1]).toMatchObject({ p: '2', d: '' });
    expect(r.capas.some((c) => c.nombre.startsWith('PUNTOS'))).toBe(false); // número y cota de 2 puntos + 1 descripción
  });

  it('importa LWPOLYLINE con arcos (bulge) y ARC', () => {
    const dxf = [
      '0', 'SECTION', '2', 'ENTITIES',
      '0', 'LWPOLYLINE', '8', 'BORDE', '90', '2', '70', '0',
      '10', '0', '20', '0', '42', '1', // bulge 1 = media circunferencia
      '10', '10', '20', '0',
      '0', 'ARC', '8', 'BORDE', '10', '0', '20', '0', '30', '0', '40', '5', '50', '0', '51', '90',
      '0', 'ENDSEC', '0', 'EOF',
    ].join('\n');
    const r = importarDXF(dxf);
    expect(r.entidades).toHaveLength(2);
    const semi = r.entidades[0].vertices;
    expect(semi.length).toBeGreaterThan(4);
    // todos los vértices del semicírculo están a 5 m del centro (5,0)
    for (const v of semi) expect(Math.hypot(v.x - 5, v.y)).toBeCloseTo(5, 6);
    const arco = r.entidades[1];
    expect(arco.tipo).toBe('arco');
    expect(arco.radio).toBe(5); expect(arco.inicio).toBeCloseTo(0); expect(arco.fin).toBeCloseTo(90);
  });

  it('error con un archivo que no es DXF', () => {
    const r = importarDXF('hola mundo');
    expect(r.error || r.entidades.length === 0).toBeTruthy();
  });

  it('exporta e importa arcos, textos y cotas', () => {
    const entidades = [
      crearArco({ x: 0, y: 0 }, 5, 0, 90, 'EJE'),
      crearTexto({ x: 10, y: 10 }, 'Vía ñandú', 2, 30, 'TEXTOS'),
      crearCota({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 3 }, 1, 'COTAS'),
    ];
    const texto = exportarDXF({ puntos: [], entidades, capas: [] });
    expect(texto).toContain('ARC');
    expect(texto).toContain('\\U+00F1');
    const r = importarDXF(texto);
    const tipos = r.entidades.map((e) => e.tipo);
    expect(tipos.filter((t) => t === 'arco')).toHaveLength(1);
    const textos = r.entidades.filter((e) => e.tipo === 'texto');
    expect(textos.map((t) => t.texto)).toEqual(['Vía ñandú', '10.00']);
    expect(textos[0].angulo).toBeCloseTo(30);
    expect(textos[1].alineacion).toBe('centro');
    expect(textos[1].posicion.x).toBeCloseTo(5);
    expect(tipos.filter((t) => t === 'linea')).toHaveLength(5); // la cota explotada
  });

  // DXF tipo AutoCAD 2000+ con una elipse, un MTEXT y dos cotas
  // (una con su bloque "*D1" y otra sin bloque).
  const dxfAutoCAD = (() => {
    const g = (...pares) => pares.join('\n');
    return g(
      '0', 'SECTION', '2', 'BLOCKS',
      '0', 'BLOCK', '8', '0', '2', '*D1', '70', '1', '10', '0', '20', '0', '30', '0', '3', '*D1',
      '0', 'LINE', '8', '0', '10', '0', '20', '3', '30', '0', '11', '10', '21', '3', '31', '0',
      '0', 'SOLID', '8', '0', '10', '0', '20', '3', '30', '0', '11', '0.5', '21', '3.1', '31', '0', '12', '0.5', '22', '2.9', '32', '0', '13', '0.5', '23', '2.9', '33', '0',
      '0', 'MTEXT', '8', '0', '10', '5', '20', '3.5', '30', '0', '40', '0.5', '71', '8', '1', '\\A1;10.00',
      '0', 'POINT', '8', 'DEFPOINTS', '10', '0', '20', '0', '30', '0',
      '0', 'ENDBLK', '8', '0',
      '0', 'ENDSEC',
      '0', 'SECTION', '2', 'ENTITIES',
      '0', 'ELLIPSE', '8', 'ARBOLES', '10', '100', '20', '200', '30', '0', '11', '4', '21', '0', '31', '0', '40', '0.5', '41', '0', '42', '6.283185307179586',
      '0', 'MTEXT', '8', 'TEXTOS', '10', '50', '20', '60', '30', '0', '40', '2', '71', '1', '1', '{\\fArial|b0;Lote\\P%%c 4}',
      '0', 'DIMENSION', '8', 'COTAS', '2', '*D1', '10', '0', '20', '3', '30', '0', '11', '5', '21', '3.5', '31', '0', '70', '33', '13', '0', '23', '0', '33', '0', '14', '10', '24', '0', '34', '0',
      '0', 'DIMENSION', '8', 'COTAS', '10', '0', '20', '-4', '30', '0', '70', '1', '13', '0', '23', '0', '33', '0', '14', '6', '24', '8', '34', '0',
      '0', 'ENDSEC', '0', 'EOF', '',
    );
  })();

  it('importa elipses como polilíneas', () => {
    const r = importarDXF(dxfAutoCAD);
    const elipse = r.entidades.find((e) => e.capa === 'ARBOLES');
    expect(elipse.tipo).toBe('polilinea');
    expect(elipse.cerrada).toBe(true);
    // Eje mayor 4 m en X, eje menor 2 m en Y, centrada en (100, 200).
    const xs = elipse.vertices.map((v) => v.x), ys = elipse.vertices.map((v) => v.y);
    expect(Math.max(...xs)).toBeCloseTo(104); expect(Math.min(...xs)).toBeCloseTo(96);
    expect(Math.max(...ys)).toBeCloseTo(202); expect(Math.min(...ys)).toBeCloseTo(198);
    expect(r.resumen.ignoradas.ELLIPSE).toBeUndefined();
  });

  it('importa MTEXT sin códigos de formato', () => {
    const r = importarDXF(dxfAutoCAD);
    const t = r.entidades.find((e) => e.capa === 'TEXTOS');
    expect(t.texto).toBe('Lote Ø 4');
    expect(t.altura).toBe(2);
    expect(t.posicion.y).toBeCloseTo(58); // anclado arriba: baja a la línea base
  });

  it('importa cotas: con su bloque o armándolas', () => {
    const r = importarDXF(dxfAutoCAD, { alturaTexto: 0.5 });
    const cotas = r.entidades.filter((e) => e.capa === 'COTAS');
    // Del bloque: línea, flecha (polilínea cerrada) y texto; sin los puntos de definición.
    expect(cotas.filter((e) => e.tipo === 'linea')).toHaveLength(1);
    expect(cotas.filter((e) => e.tipo === 'polilinea')).toHaveLength(1);
    expect(cotas.find((e) => e.tipo === 'texto').texto).toBe('10.00');
    // Sin bloque (alineada): una cota nuestra que mide 10 m.
    const propia = cotas.find((e) => e.tipo === 'cota');
    expect(propia.b).toEqual({ x: 6, y: 8 });
    expect(propia.altura).toBe(0.5);
    expect(r.resumen.ignoradas.DIMENSION).toBeUndefined();
    expect(r.resumen.importadas.DIMENSION).toBe(2);
  });
});
