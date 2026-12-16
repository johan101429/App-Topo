// ─────────────────────────────────────────────────────────────
// core/puntos.js
// Lectura de archivos de puntos topográficos en formato PNEZD:
//   P = número de punto, N = norte, E = este, Z = cota, D = descripción
//
// Este archivo NO sabe nada de React ni de Three.js: solo recibe texto
// y devuelve datos. Así se puede reutilizar (TIN, curvas, exportar...)
// y probar sin abrir el navegador.
// ─────────────────────────────────────────────────────────────

/**
 * Adivina el separador de columnas mirando la primera línea con datos.
 * - ";"  Excel en español (la coma es el separador decimal).
 * - "\t" tabulador, típico al copiar desde Excel o en algunos .txt.
 * - ","  CSV clásico de estación total.
 * - " "  .txt de estación total con columnas separadas por espacios.
 */
function detectarSeparador(linea) {
  if (linea.includes(';')) return ';';
  if (linea.includes('\t')) return '\t';
  if (linea.includes(',')) return ',';
  return ' ';
}

/**
 * Parte una línea en columnas. Con espacios, varios espacios seguidos
 * cuentan como uno solo (los .txt suelen alinear columnas así).
 */
function partir(linea, sep) {
  if (sep === ' ') return linea.trim().split(/\s+/);
  return linea.split(sep);
}

/**
 * Convierte un texto a número aceptando coma decimal ("1234,56").
 * Devuelve NaN si no es un número válido.
 */
function aNumero(texto) {
  if (texto === undefined) return NaN;
  const limpio = texto.trim().replace(',', '.');
  if (limpio === '') return NaN;
  return Number(limpio);
}

/**
 * Lee el contenido de un archivo de puntos PNEZD (.csv o .txt).
 *
 * @param {string} texto  Contenido completo del archivo.
 * @returns {{ puntos: Array<{p:string,n:number,e:number,z:number,d:string}>,
 *             errores: Array<{linea:number, texto:string, motivo:string}> }}
 *
 * - Las líneas vacías se ignoran.
 * - Si la primera línea no tiene números (un encabezado), se salta.
 * - Las líneas mal formadas NO detienen la lectura: se guardan en
 *   `errores` con su número de línea para mostrárselas al usuario.
 */
export function leerPNEZD(texto) {
  const puntos = [];
  const errores = [];

  // Separamos por líneas (sirve para archivos de Windows "\r\n" y de Linux "\n").
  const lineas = texto.split(/\r?\n/);

  const primeraConDatos = lineas.find((l) => l.trim() !== '');
  if (!primeraConDatos) return { puntos, errores };
  const sep = detectarSeparador(primeraConDatos);

  // Si el separador es coma, no puede haber coma decimal en los números;
  // con ";", tabulador o espacios sí la aceptamos.
  const leerNumero = sep === ',' ? (t) => (t === undefined || t.trim() === '' ? NaN : Number(t.trim())) : aNumero;

  let encabezadoRevisado = false;

  lineas.forEach((linea, i) => {
    const numeroLinea = i + 1; // para el usuario, las líneas empiezan en 1
    if (linea.trim() === '') return;

    const columnas = partir(linea, sep);
    const n = leerNumero(columnas[1]);
    const e = leerNumero(columnas[2]);
    const z = leerNumero(columnas[3]);

    // ¿Es un encabezado tipo "P,N,E,Z,D"? Solo lo revisamos en la primera línea.
    if (!encabezadoRevisado) {
      encabezadoRevisado = true;
      if (isNaN(n) && isNaN(e) && isNaN(z)) return;
    }

    if (columnas.length < 4) {
      errores.push({ linea: numeroLinea, texto: linea, motivo: 'Faltan columnas (se esperan P, N, E, Z y D opcional)' });
      return;
    }
    if (isNaN(n) || isNaN(e) || isNaN(z)) {
      errores.push({ linea: numeroLinea, texto: linea, motivo: 'Norte, Este o Cota no es un número' });
      return;
    }

    puntos.push({
      p: columnas[0].trim(),
      n,
      e,
      z,
      // La descripción puede contener el separador; unimos el resto de columnas.
      d: columnas.slice(4).join(sep).trim(),
    });
  });

  return { puntos, errores };
}

/**
 * Calcula los límites de una nube de puntos y su centro.
 * Lo usa el visor para centrar la vista, pero es un cálculo puro de datos.
 */
export function limites(puntos) {
  if (puntos.length === 0) return null;
  let minN = Infinity, maxN = -Infinity;
  let minE = Infinity, maxE = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (const { n, e, z } of puntos) {
    if (n < minN) minN = n; if (n > maxN) maxN = n;
    if (e < minE) minE = e; if (e > maxE) maxE = e;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return {
    min: { n: minN, e: minE, z: minZ },
    max: { n: maxN, e: maxE, z: maxZ },
    centro: { n: (minN + maxN) / 2, e: (minE + maxE) / 2, z: (minZ + maxZ) / 2 },
  };
}
