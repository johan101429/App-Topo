// ─────────────────────────────────────────────────────────────
// ui/App.jsx
// Pantalla principal: botón para abrir un CSV, resumen y visor 3D.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react';
import { leerPNEZD, limites } from '../core/puntos.js';
import VisorPuntos from './VisorPuntos.jsx';

const fmt = (x) => x.toLocaleString('es-CO', { maximumFractionDigits: 3 });

export default function App() {
  const [nombreArchivo, setNombreArchivo] = useState('');
  const [puntos, setPuntos] = useState([]);
  const [errores, setErrores] = useState([]);

  // Se ejecuta cuando el usuario elige un archivo.
  async function alElegirArchivo(evento) {
    const archivo = evento.target.files[0];
    if (!archivo) return;
    const texto = await archivo.text(); // leemos el archivo como texto
    const resultado = leerPNEZD(texto); // la lógica vive en core/
    setNombreArchivo(archivo.name);
    setPuntos(resultado.puntos);
    setErrores(resultado.errores);
  }

  const lim = limites(puntos);

  return (
    <div style={{ display: 'flex', height: '100vh', fontFamily: 'system-ui, sans-serif' }}>
      <aside style={{ width: 300, padding: 16, overflowY: 'auto', borderRight: '1px solid #ccc' }}>
        <h2 style={{ marginTop: 0 }}>App Topo</h2>
        <label>
          Abrir CSV de puntos (P, N, E, Z, D):
          <br />
          <input type="file" accept=".csv,.txt" onChange={alElegirArchivo} />
        </label>

        {nombreArchivo && (
          <>
            <p><strong>{nombreArchivo}</strong></p>
            <p>Puntos leídos: <strong>{puntos.length}</strong></p>
            {lim && (
              <p style={{ fontSize: 14 }}>
                Norte: {fmt(lim.min.n)} – {fmt(lim.max.n)}<br />
                Este: {fmt(lim.min.e)} – {fmt(lim.max.e)}<br />
                Cota: {fmt(lim.min.z)} – {fmt(lim.max.z)}
              </p>
            )}
          </>
        )}

        {errores.length > 0 && (
          <div style={{ color: '#b00020', fontSize: 14 }}>
            <p><strong>{errores.length} línea(s) con problemas:</strong></p>
            <ul style={{ paddingLeft: 18 }}>
              {errores.slice(0, 50).map((e) => (
                <li key={e.linea}>Línea {e.linea}: {e.motivo}</li>
              ))}
            </ul>
          </div>
        )}
      </aside>

      <main style={{ flex: 1 }}>
        <VisorPuntos puntos={puntos} />
      </main>
    </div>
  );
}
