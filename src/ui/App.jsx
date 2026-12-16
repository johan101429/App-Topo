// ─────────────────────────────────────────────────────────────
// ui/App.jsx
// Pantalla principal: botón para abrir un CSV, resumen y visor 3D.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react';
import { leerPNEZD, limites } from '../core/puntos.js';
import VisorPuntos from './VisorPuntos.jsx';
import './app.css';
// "?raw" le pide a Vite el archivo como texto, para el botón de ejemplo.
import csvEjemplo from '../../ejemplos/levantamiento-ejemplo.csv?raw';

const fmt = (x) => x.toLocaleString('es-CO', { maximumFractionDigits: 3 });

export default function App() {
  const [nombreArchivo, setNombreArchivo] = useState('');
  const [puntos, setPuntos] = useState([]);
  const [errores, setErrores] = useState([]);

  // Lee el texto de un CSV y guarda el resultado en el estado.
  function cargarTexto(nombre, texto) {
    const resultado = leerPNEZD(texto); // la lógica vive en core/
    setNombreArchivo(nombre);
    setPuntos(resultado.puntos);
    setErrores(resultado.errores);
  }

  // Se ejecuta cuando el usuario elige un archivo.
  async function alElegirArchivo(evento) {
    const archivo = evento.target.files[0];
    if (!archivo) return;
    cargarTexto(archivo.name, await archivo.text());
  }

  const lim = limites(puntos);

  return (
    <div className="app">
      <aside className="panel">
        <h2>App Topo</h2>
        <label>
          Abrir archivo de puntos .csv o .txt (P, N, E, Z, D):
          <br />
          <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={alElegirArchivo} />
        </label>
        <button type="button" onClick={() => cargarTexto('levantamiento-ejemplo.csv', csvEjemplo)}>
          Cargar ejemplo
        </button>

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

      <main className="visor">
        <VisorPuntos puntos={puntos} />
      </main>
    </div>
  );
}
