// ─────────────────────────────────────────────────────────────
// ui/archivos.js
// Guardar un archivo en el equipo y recordar el último proyecto en
// el navegador (autoguardado). Esto sí depende del navegador, por eso
// vive en ui/ y no en core/.
// ─────────────────────────────────────────────────────────────
import { zipSync, strToU8 } from 'fflate';

// Dentro de claude.ai la página corre "encerrada" y no puede descargar
// archivos por sí misma: se le pide a la plataforma con la capacidad
// "downloads". Lo pedimos apenas carga la página (puede tardar).
const descargasClaude = typeof window !== 'undefined' && window.claude?.use
  ? window.claude.use('downloads').catch(() => null)
  : Promise.resolve(null);

const esperar = (ms) => new Promise((r) => setTimeout(() => r(null), ms));


/**
 * Guarda un archivo en el equipo.
 * @param {string} nombre
 * @param {string|Uint8Array} texto  contenido: texto (proyecto, DXF) o bytes (PDF)
 * @returns {Promise<string|null>} mensaje para el usuario (error o aviso), o null si salió bien
 */
export async function guardarArchivo(nombre, texto) {
  const descargas = await Promise.race([descargasClaude, esperar(3000)]);
  if (descargas) {
    try {
      await descargas.save({ filename: nombre, data: texto });
      return null;
    } catch (e) {
      if (e?.code === 'rejected_extension' || e?.code === 'extension_not_enabled') {
        // Esta página (dentro de claude.ai) no deja bajar ese tipo de archivo
        // (p. ej. .dxf): lo entregamos dentro de un .zip, que sí se permite.
        const zip = zipSync({ [nombre]: typeof texto === 'string' ? strToU8(texto) : texto });
        try {
          await descargas.save({ filename: nombre + '.zip', data: zip });
          return `Guardado como ${nombre}.zip: descomprímelo para abrir el archivo`;
        } catch (e2) {
          if (e2?.code === 'declined') return 'Guardado cancelado';
          return 'No se pudo guardar el archivo';
        }
      }
      if (e?.code === 'declined') return 'Guardado cancelado';
      if (e?.code === 'host_unavailable') return 'Esta app no deja guardar archivos: abre la página en el navegador';
      return 'No se pudo guardar el archivo';
    }
  }
  // Navegador normal: creamos un enlace de descarga invisible y lo "clicamos".
  const url = URL.createObjectURL(new Blob([texto], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return null;
}

// ── Autoguardado en el navegador (localStorage) ──
// Sirve para no perder el trabajo si se cierra o recarga la página.
// No reemplaza a "Guardar proyecto": solo vive en este navegador.
const CLAVE = 'app-topo:proyecto:v1';

export function autoguardar(texto) {
  try {
    localStorage.setItem(CLAVE, texto);
  } catch {
    // Sin espacio o sin permiso: simplemente no se autoguarda.
  }
}

export function leerAutoguardado() {
  try {
    return localStorage.getItem(CLAVE);
  } catch {
    return null;
  }
}
