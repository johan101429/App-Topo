// ─────────────────────────────────────────────────────────────
// core/plano.js
// Arma un PLANO para imprimir: una hoja de papel (en milímetros) con
// el marco, el dibujo a escala, la cuadrícula de coordenadas, el norte,
// la escala gráfica y el rótulo (cajetín).
//
// El resultado es una lista de "primitivas" (líneas, polígonos rellenos
// y textos) en milímetros sobre el papel, con el origen ABAJO A LA
// IZQUIERDA (como en PDF). La misma lista se usa para:
//   - la vista previa en pantalla (ui/planos/VistaPlano.jsx)
//   - el archivo PDF (core/pdf.js)
// Así lo que se ve es exactamente lo que se imprime.
// ─────────────────────────────────────────────────────────────
import { trazosDe, textosDe } from './dibujo/entidades.js';
import { anguloLegible } from './dibujo/acotar.js';
import { angulo } from './dibujo/geometria.js';

// Tamaños de papel en mm (ancho × alto en vertical).
export const PAPELES = {
  carta: { nombre: 'Carta (216 × 279 mm)', ancho: 215.9, alto: 279.4 },
  oficio: { nombre: 'Oficio (216 × 330 mm)', ancho: 215.9, alto: 330.2 },
  a3: { nombre: 'A3 (297 × 420 mm)', ancho: 297, alto: 420 },
  a2: { nombre: 'A2 (420 × 594 mm)', ancho: 420, alto: 594 },
  a1: { nombre: 'A1 (594 × 841 mm)', ancho: 594, alto: 841 },
  pliego: { nombre: 'Pliego (70 × 100 cm)', ancho: 700, alto: 1000 },
};

// Escalas usuales (1:valor). 0 = "ajustar a la hoja".
export const ESCALAS = [100, 200, 250, 500, 750, 1000, 1250, 1500, 2000, 2500, 5000, 10000];

export const OPCIONES_PLANO = {
  papel: 'carta',
  orientacion: 'horizontal',
  escala: 0, // 0 = la escala usual más grande en la que quepa todo
  titulo: '',
  dibujo: '', // quién dibujó
  puntos: true,
  numeros: false, // número y cota de cada punto
  curvas: true,
  objetos: true, // el dibujo (líneas, textos, cotas...)
  cuadricula: true,
  colores: true, // false = todo en negro
};

const NEGRO = [0, 0, 0];
const GRIS = [0.6, 0.6, 0.6];
const CAFE = [0.55, 0.38, 0.22]; // color usual de las curvas de nivel
const MARGEN = 10;

/** '#rrggbb' → [r,g,b] de 0 a 1. Los colores muy claros (blanco) salen negros en papel. */
export function colorEnPapel(hex, colores = true) {
  if (!colores) return NEGRO;
  const n = parseInt(String(hex ?? '').replace('#', ''), 16);
  if (Number.isNaN(n)) return NEGRO;
  const c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  const luz = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  return luz > 0.75 ? NEGRO : c;
}

/** Número "redondo" (1, 2, 5, 10, 20, 50...) cercano a x. */
function redondo(x) {
  const p = 10 ** Math.floor(Math.log10(x));
  const f = x / p;
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
}

/** Recorta el segmento ab al rectángulo r (Liang–Barsky). null si queda afuera. */
export function recortarSegmento(a, b, r) {
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const bordes = [[-dx, a[0] - r.x0], [dx, r.x1 - a[0]], [-dy, a[1] - r.y0], [dy, r.y1 - a[1]]];
  for (const [p, q] of bordes) {
    if (p === 0) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
}

/** Límites (E, N) de todo lo que va en el plano. null si no hay nada. */
export function extension({ puntos = [], entidades = [] }) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const ver = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const p of puntos) ver(p.e, p.n);
  for (const ent of entidades) {
    for (const t of trazosDe(ent, 32)) for (const p of t) ver(p.x, p.y);
    for (const t of textosDe(ent)) ver(t.posicion.x, t.posicion.y);
  }
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}

/** Tamaño de la hoja (mm) según papel y orientación. */
export function tamanoHoja(papel, orientacion) {
  const p = PAPELES[papel] ?? PAPELES.carta;
  return orientacion === 'vertical' ? { ancho: p.ancho, alto: p.alto } : { ancho: p.alto, alto: p.ancho };
}

/**
 * Arma el plano.
 * @param {{puntos, entidades, capas, curvas, nombre}} datos
 *   entidades: solo las que se ven; curvas: resultado de curvasDeNivel (o null)
 * @param {object} opciones  ver OPCIONES_PLANO
 * @param {Date} fecha
 * @returns {{ancho, alto, escala, lineas, poligonos, textos} | {error}}
 */
export function armarPlano(datos, opciones = {}, fecha = new Date()) {
  const o = { ...OPCIONES_PLANO, ...opciones };
  const { puntos = [], entidades = [], capas = [], curvas = null } = datos;
  const ext = extension({ puntos: o.puntos || o.curvas ? puntos : [], entidades: o.objetos ? entidades : [] });
  if (!ext) return { error: 'No hay nada que poner en el plano: carga puntos o dibuja algo' };

  const { ancho: W, alto: H } = tamanoHoja(o.papel, o.orientacion);
  const lineas = [], poligonos = [], textos = [];
  const linea = (pts, grosor = 0.25, color = NEGRO) => lineas.push({ pts, grosor, color });
  const texto = (x, y, t, altura, extra = {}) => textos.push({ x, y, texto: String(t), altura, angulo: 0, alineacion: 'izquierda', color: NEGRO, ...extra });

  // ── Zonas de la hoja ──
  const altoRotulo = Math.min(Math.max(H * 0.1, 22), 45);
  const area = { x0: MARGEN + 3, y0: MARGEN + altoRotulo + 3, x1: W - MARGEN - 3, y1: H - MARGEN - 3 };
  const anchoArea = area.x1 - area.x0, altoArea = area.y1 - area.y0;

  // ── Escala ──
  const anchoM = Math.max(ext.x1 - ext.x0, 1), altoM = Math.max(ext.y1 - ext.y0, 1);
  // 1:escala → 1 m del terreno mide 1000/escala mm en el papel.
  const escalaMinima = Math.max((anchoM * 1000) / (anchoArea * 0.95), (altoM * 1000) / (altoArea * 0.95));
  const escala = o.escala > 0 ? o.escala : (ESCALAS.find((e) => e >= escalaMinima) ?? redondo(escalaMinima * 1.5));
  const k = 1000 / escala;
  const ce = (ext.x0 + ext.x1) / 2, cn = (ext.y0 + ext.y1) / 2;
  const cx = (area.x0 + area.x1) / 2, cy = (area.y0 + area.y1) / 2;
  const aPapel = (e, n) => [cx + (e - ce) * k, cy + (n - cn) * k];
  const adentro = ([x, y]) => x >= area.x0 && x <= area.x1 && y >= area.y0 && y <= area.y1;
  // Agrega un trazo del terreno recortado al área de dibujo.
  const trazoRecortado = (pts, grosor, color) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const s = recortarSegmento(pts[i], pts[i + 1], area);
      if (s) linea(s, grosor, color);
    }
  };

  // ── Cuadrícula de coordenadas ──
  if (o.cuadricula) {
    const paso = redondo((anchoArea / k) / 5);
    const e0 = ce - (cx - area.x0) / k, e1 = ce + (area.x1 - cx) / k;
    const n0 = cn - (cy - area.y0) / k, n1 = cn + (area.y1 - cy) / k;
    const fmt = (v) => Math.round(v).toLocaleString('en-US');
    for (let e = Math.ceil(e0 / paso) * paso; e <= e1; e += paso) {
      const [x] = aPapel(e, cn);
      linea([[x, area.y0], [x, area.y1]], 0.08, GRIS);
      texto(x - 0.8, area.y0 + 1.5, `E ${fmt(e)}`, 1.6, { angulo: 90, color: GRIS });
    }
    for (let n = Math.ceil(n0 / paso) * paso; n <= n1; n += paso) {
      const [, y] = aPapel(ce, n);
      linea([[area.x0, y], [area.x1, y]], 0.08, GRIS);
      texto(area.x0 + 1.5, y + 0.8, `N ${fmt(n)}`, 1.6, { color: GRIS });
    }
  }

  // ── Curvas de nivel ──
  if (o.curvas && curvas) {
    for (const c of curvas) {
      const color = o.colores ? CAFE : NEGRO;
      const grosor = c.mayor ? 0.3 : 0.1;
      const s = c.segmentos;
      let mejor = null; // segmento para el rótulo: el más largo dentro de la hoja
      for (let i = 0; i < s.length; i += 4) {
        const a = aPapel(s[i], s[i + 1]), b = aPapel(s[i + 2], s[i + 3]);
        trazoRecortado([a, b], grosor, color);
        if (c.mayor && adentro(a) && adentro(b)) {
          const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (!mejor || l > mejor.l) mejor = { a, b, l };
        }
      }
      if (mejor) {
        const ang = anguloLegible(angulo({ x: mejor.a[0], y: mejor.a[1] }, { x: mejor.b[0], y: mejor.b[1] }));
        texto((mejor.a[0] + mejor.b[0]) / 2, (mejor.a[1] + mejor.b[1]) / 2 + 0.4, Number(c.cota.toFixed(2)), 1.8, { angulo: ang, alineacion: 'centro', color });
      }
    }
  }

  // ── Puntos del levantamiento ──
  if (o.puntos) {
    for (const p of puntos) {
      const [x, y] = aPapel(p.e, p.n);
      if (!adentro([x, y])) continue;
      linea([[x - 0.6, y], [x + 0.6, y]], 0.15);
      linea([[x, y - 0.6], [x, y + 0.6]], 0.15);
      if (o.numeros) {
        texto(x + 0.8, y + 0.3, p.p, 1.2);
        texto(x + 0.8, y - 1.5, p.z.toFixed(2), 1.2, { color: GRIS });
      }
    }
  }

  // ── Dibujo (capas visibles) ──
  if (o.objetos) {
    for (const ent of entidades) {
      const color = colorEnPapel(capas.find((c) => c.nombre === ent.capa)?.color, o.colores);
      for (const t of trazosDe(ent, 128)) trazoRecortado(t.map((p) => aPapel(p.x, p.y)), ent.tipo === 'cota' ? 0.15 : 0.25, color);
      for (const t of textosDe(ent)) {
        const [x, y] = aPapel(t.posicion.x, t.posicion.y);
        if (adentro([x, y]) && t.texto) texto(x, y, t.texto, t.altura * k, { angulo: t.angulo ?? 0, alineacion: t.alineacion, color });
      }
    }
  }

  // ── Marco y rótulo ──
  linea([[MARGEN, MARGEN], [W - MARGEN, MARGEN], [W - MARGEN, H - MARGEN], [MARGEN, H - MARGEN], [MARGEN, MARGEN]], 0.5);
  const yR = MARGEN + altoRotulo;
  linea([[MARGEN, yR], [W - MARGEN, yR]], 0.35);
  // Celdas del rótulo: [proporción del ancho, etiqueta, valor]
  const celdas = [
    [0.46, 'PROYECTO', o.titulo || datos.nombre || 'Proyecto sin nombre'],
    [0.14, 'ESCALA', `1:${escala.toLocaleString('en-US')}`],
    [0.14, 'FECHA', fecha.toLocaleDateString('es-CO', { year: 'numeric', month: '2-digit', day: '2-digit' })],
    [0.16, 'DIBUJÓ', o.dibujo || '—'],
    [0.10, 'PLANO', '1 de 1'],
  ];
  const anchoR = W - 2 * MARGEN;
  const hEtiqueta = Math.min(altoRotulo * 0.09, 2.2);
  let x = MARGEN;
  celdas.forEach(([f, etiqueta, valor], i) => {
    const w = anchoR * f;
    if (i > 0) linea([[x, MARGEN], [x, yR]], 0.25);
    texto(x + 2, yR - 2 - hEtiqueta, etiqueta, hEtiqueta, { color: GRIS });
    const grande = i === 0 ? Math.min(altoRotulo * 0.2, 6) : Math.min(altoRotulo * 0.14, 4);
    // Que el valor no se salga de la celda (ancho aproximado de la letra: 0.75 × altura).
    const cabe = Math.min(grande, (w - 4) / (0.75 * Math.max(String(valor).length, 1)));
    texto(x + 2, MARGEN + altoRotulo * 0.3, valor, cabe, { negrita: i === 0 });
    x += w;
  });

  // ── Norte (arriba a la derecha del área) ──
  const tn = Math.min(anchoArea, altoArea) * 0.05 + 4;
  const nx = area.x1 - tn, ny = area.y1 - tn * 1.6;
  poligonos.push({ pts: [[nx, ny + tn], [nx - tn * 0.35, ny - tn * 0.4], [nx, ny - tn * 0.15]], color: NEGRO });
  linea([[nx, ny + tn], [nx + tn * 0.35, ny - tn * 0.4], [nx, ny - tn * 0.15]], 0.25);
  texto(nx, ny + tn + 1.2, 'N', tn * 0.35, { alineacion: 'centro', negrita: true });

  // ── Escala gráfica (abajo a la izquierda del área) ──
  const largoM = redondo((anchoArea * 0.18) / k); // metros de la barra
  const largoMm = largoM * k;
  const bx = area.x0 + 4, by = area.y0 + 6, alto = 1.5;
  for (let i = 0; i < 4; i++) {
    const x0 = bx + (largoMm * i) / 4, x1 = bx + (largoMm * (i + 1)) / 4;
    const caja = [[x0, by], [x1, by], [x1, by + alto], [x0, by + alto]];
    if (i % 2 === 0) poligonos.push({ pts: caja, color: NEGRO });
    linea([...caja, caja[0]], 0.15);
  }
  texto(bx, by + alto + 1, '0', 1.6, { alineacion: 'centro' });
  texto(bx + largoMm, by + alto + 1, `${largoM.toLocaleString('en-US')} m`, 1.6, { alineacion: 'centro' });
  texto(bx, by - 2.6, `Escala 1:${escala.toLocaleString('en-US')}`, 1.8);

  return { ancho: W, alto: H, escala, lineas, poligonos, textos };
}
