// ─────────────────────────────────────────────────────────────
// core/pdf.js
// Escribe un archivo PDF VECTORIAL (líneas y textos nítidos a
// cualquier zoom) a partir de las primitivas de core/plano.js.
//
// Un PDF es un archivo de texto con "objetos" numerados:
//   catálogo → páginas → página → contenido (los trazos) + fuentes
// y al final una tabla ("xref") con la posición en bytes de cada
// objeto. Usamos las fuentes Helvetica que trae todo lector de PDF,
// así no hay que incrustar ninguna fuente.
//
// Unidades: el plano está en milímetros; el PDF usa "puntos"
// (1 pt = 1/72 de pulgada). Al inicio del contenido escalamos todo
// (comando "cm") para poder escribir directamente en milímetros.
// ─────────────────────────────────────────────────────────────
import { zlibSync } from 'fflate';

const MM_A_PT = 72 / 25.4;
// La altura de un texto en el plano es la de las MAYÚSCULAS; en Helvetica
// la mayúscula mide 0.718 del tamaño de la letra.
const MAYUSCULA = 0.718;

// Ancho de cada letra de Helvetica (en milésimas del tamaño), códigos 32 a 126.
const ANCHOS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

/** Ancho de un texto en Helvetica, en unidades del tamaño de letra (1 = tamaño). */
export function anchoTexto(texto, negrita = false) {
  let w = 0;
  for (const ch of texto) {
    // Letras con tilde: se miden como la letra sin tilde ("á" → "a").
    const base = ch.normalize('NFD')[0];
    const c = base.charCodeAt(0);
    w += c >= 32 && c <= 126 ? ANCHOS[c - 32] : ch === '—' ? 1000 : 556;
  }
  return (w / 1000) * (negrita ? 1.06 : 1);
}

// Signos que no están en Latin-1 pero sí en WinAnsi (rayas, comillas...).
const WIN_ANSI = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };

/**
 * Texto en formato PDF: entre paréntesis, escapando ( ) \ y escribiendo
 * las letras con tilde y la ñ en código octal (\341 = á, codificación
 * WinAnsi, que coincide con Latin-1 para el español).
 */
function cadenaPDF(texto) {
  let s = '(';
  for (const ch of texto) {
    const c = ch.charCodeAt(0);
    if (ch === '(' || ch === ')' || ch === '\\') s += '\\' + ch;
    else if (c >= 32 && c <= 126) s += ch;
    else if (c >= 160 && c <= 255) s += '\\' + c.toString(8).padStart(3, '0');
    else if (WIN_ANSI[ch]) s += '\\' + WIN_ANSI[ch].toString(8);
    else s += '?';
  }
  return s + ')';
}

const n = (x) => (Math.round(x * 1000) / 1000).toString();
const rgb = (c) => `${n(c[0])} ${n(c[1])} ${n(c[2])}`;

/** Instrucciones de dibujo de una página (el "content stream"). */
export function contenidoPagina({ lineas = [], poligonos = [], textos = [] }) {
  const L = [];
  L.push(`${n(MM_A_PT)} 0 0 ${n(MM_A_PT)} 0 0 cm`); // de aquí en adelante, todo en mm
  L.push('1 J 1 j'); // puntas y esquinas redondeadas

  for (const p of poligonos) {
    L.push(`${rgb(p.color)} rg`);
    L.push(p.pts.map(([x, y], i) => `${n(x)} ${n(y)} ${i === 0 ? 'm' : 'l'}`).join(' ') + ' h f');
  }

  // Agrupamos las líneas por grosor y color para que el archivo pese menos.
  let estilo = '';
  for (const l of lineas) {
    const e = `${n(l.grosor)} w ${rgb(l.color)} RG`;
    if (e !== estilo) { L.push(e); estilo = e; }
    L.push(l.pts.map(([x, y], i) => `${n(x)} ${n(y)} ${i === 0 ? 'm' : 'l'}`).join(' ') + ' S');
  }

  for (const t of textos) {
    const tam = t.altura / MAYUSCULA; // tamaño de letra para que la mayúscula mida `altura`
    const a = ((t.angulo ?? 0) * Math.PI) / 180;
    const cos = Math.cos(a), sin = Math.sin(a);
    // Centrado: corremos el inicio la mitad del ancho, a lo largo del renglón.
    const corrimiento = t.alineacion === 'centro' ? (anchoTexto(t.texto, t.negrita) * tam) / 2 : 0;
    const x = t.x - corrimiento * cos, y = t.y - corrimiento * sin;
    L.push(`BT /${t.negrita ? 'F2' : 'F1'} ${n(tam)} Tf ${rgb(t.color ?? [0, 0, 0])} rg ${n(cos)} ${n(sin)} ${n(-sin)} ${n(cos)} ${n(x)} ${n(y)} Tm ${cadenaPDF(t.texto)} Tj ET`);
  }
  return L.join('\n');
}

/**
 * Crea el PDF.
 * @param {Array<{ancho, alto, lineas, poligonos, textos}>} paginas  tamaños en mm
 * @param {{titulo?: string, comprimir?: boolean}} opciones
 * @returns {Uint8Array} los bytes del archivo
 */
export function crearPDF(paginas, { titulo = 'Plano', comprimir = true } = {}) {
  const enc = new TextEncoder(); // todo lo que escribimos es ASCII
  const partes = [];
  let largo = 0;
  const posiciones = [];
  const escribir = (x) => {
    const bytes = typeof x === 'string' ? enc.encode(x) : x;
    partes.push(bytes);
    largo += bytes.length;
  };
  const objeto = (num, cuerpo) => {
    posiciones[num] = largo;
    escribir(`${num} 0 obj\n`);
    if (Array.isArray(cuerpo)) cuerpo.forEach(escribir); else escribir(cuerpo);
    escribir('\nendobj\n');
  };

  // Numeración: 1 catálogo, 2 páginas, 3 y 4 fuentes, 5 información, luego 2 por página.
  const idsPagina = paginas.map((_, i) => 6 + i * 2);
  escribir('%PDF-1.4\n'); // cabecera
  objeto(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objeto(2, `<< /Type /Pages /Kids [${idsPagina.map((i) => `${i} 0 R`).join(' ')}] /Count ${paginas.length} >>`);
  objeto(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objeto(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  objeto(5, `<< /Title ${cadenaPDF(titulo)} /Producer (App-Topo) >>`);

  paginas.forEach((pag, i) => {
    const id = idsPagina[i];
    objeto(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pag.ancho * MM_A_PT)} ${n(pag.alto * MM_A_PT)}] `
      + `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${id + 1} 0 R >>`);
    let datos = enc.encode(contenidoPagina(pag));
    let filtro = '';
    if (comprimir) { datos = zlibSync(datos, { level: 6 }); filtro = ' /Filter /FlateDecode'; }
    objeto(id + 1, [`<< /Length ${datos.length}${filtro} >>\nstream\n`, datos, '\nendstream']);
  });

  // Tabla de posiciones (xref): cada línea mide exactamente 20 bytes.
  const total = 6 + paginas.length * 2;
  const inicioXref = largo;
  escribir(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) escribir(`${String(posiciones[i]).padStart(10, '0')} 00000 n \n`);
  escribir(`trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`);

  const salida = new Uint8Array(largo);
  let pos = 0;
  for (const p of partes) { salida.set(p, pos); pos += p.length; }
  return salida;
}
