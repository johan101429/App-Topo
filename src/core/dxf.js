// ─────────────────────────────────────────────────────────────
// core/dxf.js
// Exportar e importar DXF, el formato de intercambio de AutoCAD que
// abren Civil 3D, BricsCAD, QGIS, etc.
//
// EXPORTAR: escribimos un DXF versión R12 (AC1009), la más sencilla y
// la que abre cualquier programa. Coordenadas REALES (Este, Norte, Cota).
//   - Capas con su color (el color de AutoCAD más parecido) y ocultas.
//   - LINE, POLYLINE (3D si todos sus vértices tienen cota), CIRCLE, ARC, TEXT.
//   - Las cotas (medidas) van "explotadas": líneas + TEXT en su capa.
//   - Puntos topográficos: POINT con su cota + textos de número, cota
//     y descripción en capas separadas (para poder apagarlas).
//
// IMPORTAR: usamos la librería dxf-parser y convertimos lo que
// entendemos (LINE, LWPOLYLINE, POLYLINE, CIRCLE, ARC, ELLIPSE, TEXT,
// MTEXT, POINT y DIMENSION) a nuestras entidades. Las elipses se vuelven
// polilíneas y las cotas se dibujan con sus líneas, flechas y texto.
// Lo demás se cuenta y se informa.
// ─────────────────────────────────────────────────────────────
import DxfParser from 'dxf-parser';
import ACI from 'dxf-parser/dist/AutoCadColorIndex.js';
import { crearLinea, crearPolilinea, crearCirculo, crearArco, crearTexto, crearCota, trazosDe, textosDe } from './dibujo/entidades.js';
import { CAPA_0 } from './dibujo/capas.js';

// Capas para los puntos del levantamiento en el DXF.
export const CAPAS_PUNTOS = {
  punto: { nombre: 'PUNTOS', color: 7 },
  numero: { nombre: 'PUNTOS-NUMERO', color: 3 },
  cota: { nombre: 'PUNTOS-COTA', color: 2 },
  descripcion: { nombre: 'PUNTOS-DESCRIPCION', color: 4 },
};

// ── Colores ──────────────────────────────────────────────────

/** '#ff0000' → índice de color de AutoCAD (1–255) más parecido. */
export function hexAColorACI(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  if (isNaN(n)) return 7;
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  let mejor = 7, mejorD = Infinity;
  for (let i = 1; i <= 255; i++) {
    const c = ACI[i];
    const d = (r - ((c >> 16) & 255)) ** 2 + (g - ((c >> 8) & 255)) ** 2 + (b - (c & 255)) ** 2;
    if (d < mejorD) { mejorD = d; mejor = i; }
  }
  return mejor;
}

/** Número de color (24 bits) → '#rrggbb'. */
function numeroAHex(n) {
  return '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);
}

// ── Exportar ─────────────────────────────────────────────────

/**
 * Nombre válido para una capa de DXF R12: solo letras, números, $ - _
 * y máximo 31 caracteres. Lo demás se cambia por "_".
 */
export function nombreCapaDXF(nombre) {
  return String(nombre || CAPA_0)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // quita tildes: "Ñ" → "N", "Á" → "A"
    .toUpperCase().replace(/[^A-Z0-9$_-]/g, '_').slice(0, 31) || CAPA_0;
}

/** Texto seguro para DXF R12: tildes y ñ como \U+00F1 (AutoCAD lo entiende). */
function textoDXF(t) {
  return String(t).replace(/[^\x20-\x7e]/g, (c) => '\\U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'));
}

const num = (x) => (Number.isFinite(x) ? Number(x.toFixed(4)).toString() : '0');

/**
 * Crea el texto de un archivo DXF.
 * @param {{puntos, entidades, capas}} proyecto
 * @param {{incluirPuntos?: boolean, alturaTexto?: number}} opciones
 * @returns {string}
 */
export function exportarDXF({ puntos = [], entidades = [], capas = [] }, opciones = {}) {
  const { incluirPuntos = true } = opciones;
  const L = []; // líneas del archivo; un DXF son pares "código / valor"
  const par = (codigo, valor) => L.push(String(codigo), String(valor));

  // Extensión del dibujo (para que AutoCAD haga zoom a todo al abrir).
  const xs = [], ys = [], zs = [];
  const anotar = (p) => { xs.push(p.x); ys.push(p.y); zs.push(p.z ?? 0); };
  if (incluirPuntos) for (const pt of puntos) anotar({ x: pt.e, y: pt.n, z: pt.z });
  for (const e of entidades) {
    if (e.tipo === 'linea') { anotar(e.a); anotar(e.b); }
    if (e.tipo === 'polilinea') e.vertices.forEach(anotar);
    if (e.tipo === 'circulo' || e.tipo === 'arco') {
      anotar({ x: e.centro.x - e.radio, y: e.centro.y - e.radio });
      anotar({ x: e.centro.x + e.radio, y: e.centro.y + e.radio });
    }
    if (e.tipo === 'texto') anotar(e.posicion);
    if (e.tipo === 'cota') { anotar(e.a); anotar(e.b); anotar(e.linea); }
  }
  const min = xs.length ? { x: Math.min(...xs), y: Math.min(...ys), z: Math.min(...zs) } : { x: 0, y: 0, z: 0 };
  const max = xs.length ? { x: Math.max(...xs), y: Math.max(...ys), z: Math.max(...zs) } : { x: 100, y: 100, z: 0 };

  // Altura de los textos de los puntos: proporcional al tamaño del levantamiento.
  const tamano = Math.max(max.x - min.x, max.y - min.y, 1);
  const h = opciones.alturaTexto ?? Math.min(5, Math.max(0.1, Number((tamano / 300).toFixed(2))));

  // 1) HEADER
  par(0, 'SECTION'); par(2, 'HEADER');
  par(9, '$ACADVER'); par(1, 'AC1009');
  par(9, '$INSBASE'); par(10, 0); par(20, 0); par(30, 0);
  par(9, '$EXTMIN'); par(10, num(min.x)); par(20, num(min.y)); par(30, num(min.z));
  par(9, '$EXTMAX'); par(10, num(max.x)); par(20, num(max.y)); par(30, num(max.z));
  par(0, 'ENDSEC');

  // 2) TABLES: tipo de línea continuo y las capas
  const tablaCapas = new Map(); // nombre DXF → { color, visible }
  tablaCapas.set(CAPA_0, { color: 7, visible: true });
  for (const c of capas) tablaCapas.set(nombreCapaDXF(c.nombre), { color: hexAColorACI(c.color), visible: c.visible !== false });
  if (incluirPuntos && puntos.length) {
    for (const c of Object.values(CAPAS_PUNTOS)) tablaCapas.set(c.nombre, { color: c.color, visible: true });
  }

  par(0, 'SECTION'); par(2, 'TABLES');
  par(0, 'TABLE'); par(2, 'LTYPE'); par(70, 1);
  par(0, 'LTYPE'); par(2, 'CONTINUOUS'); par(70, 0); par(3, 'Solid line'); par(72, 65); par(73, 0); par(40, '0.0');
  par(0, 'ENDTAB');
  par(0, 'TABLE'); par(2, 'LAYER'); par(70, tablaCapas.size);
  for (const [nombre, { color, visible }] of tablaCapas) {
    // Color negativo = capa apagada (así lo guarda AutoCAD).
    par(0, 'LAYER'); par(2, nombre); par(70, 0); par(62, visible ? color : -color); par(6, 'CONTINUOUS');
  }
  par(0, 'ENDTAB');
  par(0, 'ENDSEC');

  // 3) ENTITIES
  par(0, 'SECTION'); par(2, 'ENTITIES');
  const xyz = (p, z) => { par(10, num(p.x)); par(20, num(p.y)); par(30, num(z ?? p.z ?? 0)); };

  for (const e of entidades) {
    const capa = nombreCapaDXF(e.capa);
    if (e.tipo === 'linea') {
      par(0, 'LINE'); par(8, capa);
      xyz(e.a);
      par(11, num(e.b.x)); par(21, num(e.b.y)); par(31, num(e.b.z ?? 0));
    } else if (e.tipo === 'polilinea') {
      // Es 3D solo si TODOS los vértices tienen cota real (pegados a puntos).
      const es3D = e.vertices.every((v) => typeof v.z === 'number');
      par(0, 'POLYLINE'); par(8, capa); par(66, 1);
      par(10, 0); par(20, 0); par(30, 0);
      par(70, (e.cerrada ? 1 : 0) | (es3D ? 8 : 0));
      for (const v of e.vertices) {
        par(0, 'VERTEX'); par(8, capa);
        xyz(v, es3D ? v.z : 0);
        par(70, es3D ? 32 : 0);
      }
      par(0, 'SEQEND'); par(8, capa);
    } else if (e.tipo === 'circulo') {
      par(0, 'CIRCLE'); par(8, capa);
      xyz(e.centro, 0);
      par(40, num(e.radio));
    } else if (e.tipo === 'arco') {
      par(0, 'ARC'); par(8, capa);
      xyz(e.centro, 0);
      par(40, num(e.radio)); par(50, num(e.inicio)); par(51, num(e.fin));
    } else if (e.tipo === 'texto' || e.tipo === 'cota') {
      // Las cotas se exportan como sus líneas sueltas más el texto de la medida.
      if (e.tipo === 'cota') {
        for (const t of trazosDe(e)) {
          par(0, 'LINE'); par(8, capa);
          xyz(t[0], 0);
          par(11, num(t[1].x)); par(21, num(t[1].y)); par(31, 0);
        }
      }
      for (const t of textosDe(e)) escribirTexto(par, xyz, capa, t);
    }
  }

  if (incluirPuntos) {
    for (const pt of puntos) {
      const p = { x: pt.e, y: pt.n, z: pt.z };
      par(0, 'POINT'); par(8, CAPAS_PUNTOS.punto.nombre); xyz(p);
      // Textos a la derecha del punto: número arriba, cota en medio, descripción abajo.
      const texto = (capa, valor, dy) => {
        par(0, 'TEXT'); par(8, capa);
        xyz({ x: p.x + h * 0.6, y: p.y + dy }, p.z);
        par(40, num(h)); par(1, textoDXF(valor));
      };
      texto(CAPAS_PUNTOS.numero.nombre, pt.p, h * 0.3);
      texto(CAPAS_PUNTOS.cota.nombre, pt.z.toFixed(3), -h * 1.1);
      if (pt.d) texto(CAPAS_PUNTOS.descripcion.nombre, pt.d, -h * 2.5);
    }
  }

  par(0, 'ENDSEC');
  par(0, 'EOF');
  return L.join('\r\n') + '\r\n';
}

/** Escribe un TEXT (izquierda o centrado) con su giro. */
function escribirTexto(par, xyz, capa, t) {
  par(0, 'TEXT'); par(8, capa);
  xyz(t.posicion, 0);
  par(40, num(t.altura)); par(1, textoDXF(t.texto));
  if (t.angulo) par(50, num(t.angulo));
  if (t.alineacion === 'centro') {
    // Centrado: AutoCAD usa el "punto de alineación" (11, 21) con 72 = 1.
    par(72, 1);
    par(11, num(t.posicion.x)); par(21, num(t.posicion.y)); par(31, 0);
  }
}

// ── Importar ─────────────────────────────────────────────────

/**
 * Vértices de una polilínea con "bulge" (tramos en arco de LWPOLYLINE).
 * bulge = tan(ángulo del arco / 4); 0 = tramo recto.
 */
function expandirBulges(vs, cerrada) {
  const out = [];
  const n = vs.length;
  for (let i = 0; i < n; i++) {
    const a = vs[i];
    out.push(a);
    const b = vs[(i + 1) % n];
    if (!a.bulge || (i === n - 1 && !cerrada)) continue;
    const ang = 4 * Math.atan(a.bulge); // ángulo del arco (con signo)
    const cuerda = Math.hypot(b.x - a.x, b.y - a.y);
    if (cuerda === 0) continue;
    const r = cuerda / (2 * Math.sin(Math.abs(ang) / 2));
    // Centro: desde el punto medio, perpendicular a la cuerda.
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const d = r * Math.cos(Math.abs(ang) / 2) * Math.sign(a.bulge);
    const ux = -(b.y - a.y) / cuerda, uy = (b.x - a.x) / cuerda;
    const c = { x: mx + ux * d, y: my + uy * d };
    const a1 = Math.atan2(a.y - c.y, a.x - c.x);
    const pasos = Math.max(4, Math.ceil(Math.abs(ang) / (Math.PI / 32)));
    for (let k = 1; k < pasos; k++) {
      const t = a1 + (ang * k) / pasos;
      out.push({ x: c.x + r * Math.cos(t), y: c.y + r * Math.sin(t), ...(typeof a.z === 'number' ? { z: a.z } : {}) });
    }
  }
  return out;
}

/** Deshace el \\U+00F1 de AutoCAD (tildes y ñ). */
function decodificar(t) {
  return String(t).replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

/** Punto {x,y,z?}: la cota se conserva solo si no es 0 (0 = dibujo plano). */
function punto(v, zFija) {
  const p = { x: v.x, y: v.y };
  const z = zFija ?? v.z;
  if (typeof z === 'number' && z !== 0) p.z = z;
  return p;
}

/** Quita los códigos de formato de un MTEXT ("{\\fArial;\\H2.5;Hola}" → "Hola"). */
export function textoPlano(t) {
  return decodificar(String(t))
    .replace(/\\P/g, ' ') // salto de párrafo → espacio (nuestros textos son de una línea)
    .replace(/\\S([^^;]*)\^([^;]*);/g, '$1/$2') // fracciones apiladas
    .replace(/\\[ACcFfHhQqTtWw][^;]*;/g, '') // fuente, altura, color, ancho...
    .replace(/\\[LlOoKk]/g, '') // subrayado, tachado
    .replace(/\\~/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±')
    .trim();
}

/** Vértices de una ELLIPSE (o un trozo de ella), en tramos rectos. */
function verticesElipse(e) {
  const c = e.center, M = e.majorAxisEndPoint; // M va del centro al extremo del eje mayor
  const r = e.axisRatio ?? 1;
  const m = { x: -M.y * r, y: M.x * r }; // eje menor: perpendicular, más corto
  const t0 = e.startAngle ?? 0;
  let t1 = e.endAngle ?? Math.PI * 2;
  if (t1 <= t0) t1 += Math.PI * 2;
  const completa = Math.abs(t1 - t0 - Math.PI * 2) < 1e-6;
  const pasos = Math.max(8, Math.ceil(((t1 - t0) / (Math.PI * 2)) * 72));
  const vs = [];
  for (let k = 0; k <= pasos; k++) {
    if (completa && k === pasos) break; // la cerrada no repite el primer punto
    const t = t0 + ((t1 - t0) * k) / pasos;
    vs.push({ x: c.x + M.x * Math.cos(t) + m.x * Math.sin(t), y: c.y + M.y * Math.cos(t) + m.y * Math.sin(t) });
  }
  return { vs, cerrada: completa };
}

/**
 * Convierte una entidad del DXF a las nuestras (una o varias).
 * Devuelve null si no la entendemos.
 */
function convertir(e, capa) {
  switch (e.type) {
    case 'LINE':
      return [crearLinea(punto(e.vertices[0]), punto(e.vertices[1]), capa)];
    case 'LWPOLYLINE': {
      const vs = expandirBulges(e.vertices, e.shape).map((v) => punto(v, e.elevation));
      return vs.length >= 2 ? [crearPolilinea(vs, !!e.shape, capa)] : null;
    }
    case 'POLYLINE': {
      // Las mallas (polyface) no son líneas: se ignoran.
      const vs = e.vertices.filter((v) => !v.polyfaceMeshVertex && !v.threeDPolylineMesh && v.faceA === undefined);
      if (vs.length < 2) return null;
      const lista = e.is3dPolyline ? vs.map((v) => punto(v)) : expandirBulges(vs, e.shape).map((v) => punto(v, 0));
      return [crearPolilinea(lista, !!e.shape, capa)];
    }
    case 'CIRCLE':
      return [crearCirculo(punto(e.center, 0), e.radius, capa)];
    case 'ARC':
      // dxf-parser entrega los ángulos en radianes; los guardamos en grados.
      return [crearArco(punto(e.center, 0), e.radius, (e.startAngle * 180) / Math.PI, (e.endAngle * 180) / Math.PI, capa)];
    case 'ELLIPSE': {
      // No tenemos elipses: se convierte en una polilínea que la sigue de cerca.
      if (!e.center || !e.majorAxisEndPoint) return null;
      const { vs, cerrada } = verticesElipse(e);
      return [crearPolilinea(vs, cerrada, capa)];
    }
    case 'SOLID': {
      // Triángulos o cuadriláteros rellenos (las flechas de las cotas): su contorno.
      const ps = (e.points ?? []).filter(Boolean);
      if (ps.length < 3) return null;
      // En un SOLID el 3.º y el 4.º punto van "cruzados".
      const orden = ps.length === 4 ? [ps[0], ps[1], ps[3], ps[2]] : ps;
      return [crearPolilinea(orden.map((v) => punto(v, 0)), true, capa)];
    }
    case 'TEXT': {
      if (!e.text) return null;
      const centrado = e.halign === 1 || e.halign === 4;
      const pos = centrado && e.endPoint ? e.endPoint : e.startPoint;
      return [crearTexto(punto(pos, 0), textoPlano(e.text), e.textHeight || 1, e.rotation || 0, capa, centrado ? 'centro' : 'izquierda')];
    }
    case 'MTEXT': {
      const texto = textoPlano(e.text ?? '');
      if (!texto || !e.position) return null;
      const h = e.height || 1;
      // Giro: por el vector de dirección si viene; si no, el ángulo (en grados).
      const ang = e.directionVector ? (Math.atan2(e.directionVector.y, e.directionVector.x) * 180) / Math.PI : (e.rotation ?? 0);
      // Punto de anclaje 1–9: fila (arriba, medio, abajo) y columna (izq., centro, der.).
      const ap = e.attachmentPoint ?? 1;
      const fila = Math.floor((ap - 1) / 3), col = (ap - 1) % 3;
      // Bajamos el punto a la línea base del texto (nuestros textos se apoyan en ella).
      const baja = fila === 0 ? h : fila === 1 ? h / 2 : 0;
      const rad = (ang * Math.PI) / 180;
      const pos = { x: e.position.x + Math.sin(rad) * baja, y: e.position.y - Math.cos(rad) * baja };
      return [crearTexto(pos, texto, h, ang, capa, col === 1 ? 'centro' : 'izquierda')];
    }
    default:
      return null;
  }
}

/**
 * Convierte una DIMENSION (cota de AutoCAD).
 * AutoCAD guarda el dibujo de cada cota en un bloque escondido ("*D12"):
 * sus líneas, flechas y texto. Si el bloque existe, lo usamos tal cual
 * (se ve igual que en AutoCAD). Si no, armamos una cota nuestra con
 * los puntos que mide (solo para cotas lineales).
 */
function convertirCota(e, capa, bloques = {}, alturaTexto = 1) {
  const bloque = e.block ? bloques[e.block] : null;
  if (bloque?.entities?.length) {
    // El bloque de una cota está en coordenadas reales; a veces lleva un desplazamiento.
    const dx = e.insertionPoint?.x ?? 0, dy = e.insertionPoint?.y ?? 0;
    const out = [];
    for (const hija of bloque.entities) {
      if (hija.type === 'POINT') continue; // puntos de definición (capa DEFPOINTS)
      const r = convertir(hija, capa);
      if (r) out.push(...r);
    }
    return dx || dy ? out.map((ent) => desplazar(ent, dx, dy)) : out;
  }
  // Sin bloque: cotas lineales (0 = girada, 1 = alineada).
  const tipo = (e.dimensionType ?? 0) & 7;
  const p1 = e.linearOrAngularPoint1, p2 = e.linearOrAngularPoint2, linea = e.anchorPoint;
  if (tipo > 1 || !p1 || !p2 || !linea) return null;
  const altura = alturaTexto;
  if (tipo === 1) return [crearCota(punto(p1, 0), punto(p2, 0), punto(linea, 0), altura, capa)];
  // Girada (horizontal, vertical...): se mide a lo largo de su ángulo.
  const ang = ((e.angle ?? 0) * Math.PI) / 180;
  const u = { x: Math.cos(ang), y: Math.sin(ang) };
  const sobre = (p) => {
    const t = (p.x - linea.x) * u.x + (p.y - linea.y) * u.y;
    return { x: linea.x + u.x * t, y: linea.y + u.y * t };
  };
  const a = sobre(p1), b = sobre(p2);
  return [crearCota(a, b, a, altura, capa)];
}

/** Copia de una entidad movida dx, dy. */
function desplazar(ent, dx, dy) {
  const m = (p) => ({ ...p, x: p.x + dx, y: p.y + dy });
  const c = { ...ent };
  if (c.a) c.a = m(c.a);
  if (c.b) c.b = m(c.b);
  if (c.linea) c.linea = m(c.linea);
  if (c.centro) c.centro = m(c.centro);
  if (c.posicion) c.posicion = m(c.posicion);
  if (c.vertices) c.vertices = c.vertices.map(m);
  return c;
}

/**
 * Lee el texto de un DXF.
 * @param {{alturaTexto?: number}} opciones  altura para las cotas que no traen su dibujo
 * @returns {{ entidades, capas, puntos, resumen } | { error }}
 *   resumen: { importadas: {LINE: n, ...}, ignoradas: {INSERT: n, ...} }
 */
export function importarDXF(texto, opciones = {}) {
  let dxf;
  try {
    dxf = new DxfParser().parseSync(texto);
  } catch (e) {
    return { error: 'No se pudo leer el DXF: ' + (e?.message ?? 'formato no reconocido') };
  }
  if (!dxf) return { error: 'No se pudo leer el DXF' };

  // Capas con su color y visibilidad.
  const capas = [];
  const tabla = dxf.tables?.layer?.layers ?? {};
  for (const l of Object.values(tabla)) {
    capas.push({
      nombre: String(l.name).toUpperCase(),
      color: typeof l.color === 'number' ? numeroAHex(l.color) : '#ffffff',
      visible: l.visible !== false && !l.frozen,
    });
  }

  const entidades = [];
  const puntos = [];
  const importadas = {};
  const ignoradas = {};
  const contar = (obj, tipo) => { obj[tipo] = (obj[tipo] ?? 0) + 1; };

  for (const e of dxf.entities ?? []) {
    const capa = String(e.layer ?? CAPA_0).toUpperCase();
    if (e.type === 'POINT') {
      // Un POINT con cota se toma como punto topográfico.
      puntos.push({ p: `DXF${puntos.length + 1}`, n: e.position.y, e: e.position.x, z: e.position.z ?? 0, d: '' });
      contar(importadas, e.type);
      continue;
    }
    // Los textos de las etiquetas de puntos se usan más abajo.
    if (e.type === 'TEXT' && capa.startsWith('PUNTOS-')) continue;

    let nuevas;
    if (e.type === 'DIMENSION') nuevas = convertirCota(e, capa, dxf.blocks, opciones.alturaTexto);
    else nuevas = convertir(e, capa);

    if (nuevas && nuevas.length) {
      entidades.push(...nuevas);
      contar(importadas, e.type);
    } else {
      contar(ignoradas, e.type);
    }
  }

  // Si el DXF lo hizo esta app, recuperamos número y descripción de cada
  // punto a partir de sus textos (están a una distancia fija del punto).
  const clave = (x, y) => `${Math.round(x * 100)},${Math.round(y * 100)}`;
  const etiquetas = new Map();
  for (const t of dxf.entities ?? []) {
    if (t.type !== 'TEXT' || !t.startPoint || !t.textHeight) continue;
    const h = t.textHeight;
    const capaT = String(t.layer).toUpperCase();
    let x = t.startPoint.x - h * 0.6, y = null, campo = null;
    if (capaT === CAPAS_PUNTOS.numero.nombre) { y = t.startPoint.y - h * 0.3; campo = 'p'; }
    if (capaT === CAPAS_PUNTOS.descripcion.nombre) { y = t.startPoint.y + h * 2.5; campo = 'd'; }
    if (!campo) continue;
    const k = clave(x, y);
    etiquetas.set(k, { ...etiquetas.get(k), [campo]: t.text });
  }
  for (const pt of puntos) {
    const et = etiquetas.get(clave(pt.e, pt.n));
    if (et?.p) pt.p = et.p;
    if (et?.d) pt.d = decodificar(et.d);
  }

  // Las capas de etiquetas de puntos no hacen falta en el dibujo.
  const nombresPuntos = new Set(Object.values(CAPAS_PUNTOS).map((c) => c.nombre));
  for (let i = capas.length - 1; i >= 0; i--) if (nombresPuntos.has(capas[i].nombre)) capas.splice(i, 1);

  // Toda capa usada debe existir en la lista.
  for (const e of entidades) {
    if (!capas.some((c) => c.nombre === e.capa)) capas.push({ nombre: e.capa, color: '#ffffff', visible: true });
  }

  return { entidades, capas, puntos, resumen: { importadas, ignoradas } };
}
