// ─────────────────────────────────────────────────────────────
// ui/archivos.js
// Guardar un archivo en el equipo y recordar el último proyecto en
// el navegador (autoguardado). Esto sí depende del navegador, por eso
// vive en ui/ y no en core/.
// ─────────────────────────────────────────────────────────────

// Dentro de claude.ai la página corre "encerrada" y no puede descargar
// archivos por sí misma: se le pide a la plataforma con la capacidad
// "downloads". Lo pedimos apenas carga la página (puede tardar).
const descargasClaude = typeof window !== 'undefined' && window.claude?.use
  ? window.claude.use('downloads').catch(() => null)
  : Promise.resolve(null);

const esperar = (ms) => new Promise((r) => setTimeout(() => r(null), ms));

/**
 * Guarda un archivo de texto en el equipo.
 * @returns {Promise<string|null>} mensaje de error, o null si salió bien
 */
export async function guardarArchivo(nombre, texto) {
  const descargas = await Promise.race([descargasClaude, esperar(3000)]);
  if (descargas) {
    try {
      await descargas.save({ filename: nombre, data: texto });
      return null;
    } catch (e) {
      if (e?.code === 'declined') return 'Guardado cancelado';
      if (e?.code === 'host_unavailable') return 'Esta app no deja guardar archivos: abre la página en el navegador';
      return 'No se pudo guardar el archivo';
    }
  }
  // Navegador normal: creamos un enlace de descarga invisible y lo "clicamos".
  const url = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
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
