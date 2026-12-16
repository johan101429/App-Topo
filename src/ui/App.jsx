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
  const [etiquetas, setEtiquetas] = useState(false);
  const [seleccionado, setSeleccionado] = useState(null); // índice del punto tocado
  const [modo, setModo] = useState('3d'); // '2d' = planta, '3d' = perspectiva

  // Lee el texto de un CSV y guarda el resultado en el estado.
  function cargarTexto(nombre, texto) {
    const resultado = leerPNEZD(texto); // la lógica vive en core/
    setNombreArchivo(nombre);
    setPuntos(resultado.puntos);
    setErrores(resultado.errores);
    setSeleccionado(null);
  }

  // Se ejecuta cuando el usuario elige un archivo.
  async function alElegirArchivo(evento) {
    const archivo = evento.target.files[0];
    if (!archivo) return;
    cargarTexto(archivo.name, await archivo.text());
  }

  const lim = limites(puntos);
  const pt = seleccionado != null ? puntos[seleccionado] : null;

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

        <label className="opcion">
          <input type="checkbox" checked={etiquetas} onChange={(e) => setEtiquetas(e.target.checked)} />
          Mostrar número y cota en cada punto
        </label>
        <p className="ayuda">Toca un punto para ver toda su información.</p>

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
        <VisorPuntos
          puntos={puntos}
          etiquetas={etiquetas}
          seleccionado={seleccionado}
          onSeleccionar={setSeleccionado}
          modo={modo}
        />
        <div className="selector-vista" role="group" aria-label="Tipo de vista">
          <button type="button" aria-pressed={modo === '2d'} onClick={() => setModo('2d')}>2D planta</button>
          <button type="button" aria-pressed={modo === '3d'} onClick={() => setModo('3d')}>3D</button>
        </div>
        {pt && (
          <div className="ficha">
            <button type="button" className="cerrar" onClick={() => setSeleccionado(null)} aria-label="Cerrar">×</button>
            <strong>Punto {pt.p}</strong>
            <table>
              <tbody>
                <tr><th>Norte</th><td>{fmt(pt.n)}</td></tr>
                <tr><th>Este</th><td>{fmt(pt.e)}</td></tr>
                <tr><th>Cota</th><td>{fmt(pt.z)}</td></tr>
                <tr><th>Descripción</th><td>{pt.d || '—'}</td></tr>
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
