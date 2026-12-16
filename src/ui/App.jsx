// ─────────────────────────────────────────────────────────────
// ui/App.jsx
// Pantalla principal: botón para abrir un CSV, resumen, visor 2D/3D
// y herramientas de dibujo.
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react';
import { leerPNEZD, limites } from '../core/puntos.js';
import VisorPuntos from './VisorPuntos.jsx';
import { useDibujo } from './dibujo/useDibujo.js';
import BarraDibujo from './dibujo/BarraDibujo.jsx';
import CapaDibujo from './dibujo/CapaDibujo.jsx';
import PanelCapas from './dibujo/PanelCapas.jsx';
import { proyectoATexto, textoAProyecto, nombreArchivo as nombreDeProyecto } from '../core/proyecto.js';
import { guardarArchivo, autoguardar, leerAutoguardado } from './archivos.js';
import { exportarDXF, importarDXF } from '../core/dxf.js';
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
  const [escenaCtx, setEscenaCtx] = useState(null); // escena del visor, para agregar el dibujo
  const dibujo = useDibujo(puntos);
  const [avisoArchivo, setAvisoArchivo] = useState(null); // mensaje al guardar/abrir

  // Todo lo que forma el proyecto, convertido a texto (core/proyecto.js).
  const textoProyecto = () => proyectoATexto({
    nombre: nombreArchivo, puntos,
    entidades: dibujo.entidades, capas: dibujo.capas, capaActual: dibujo.capaActual,
  });

  // Pone en pantalla un proyecto leído (de un archivo o del autoguardado).
  function aplicarProyecto(p) {
    setNombreArchivo(p.nombre);
    setPuntos(p.puntos);
    setErrores([]);
    setSeleccionado(null);
    dibujo.cargar(p);
  }

  // La app siempre arranca con un proyecto NUEVO (vacío). Si en este
  // navegador quedó trabajo autoguardado, se ofrece el botón
  // "Recuperar último trabajo" en vez de cargarlo solo.
  const [hayRecuperable, setHayRecuperable] = useState(() => !!leerAutoguardado());

  function recuperar() {
    const r = textoAProyecto(leerAutoguardado() ?? '');
    if (r.error) { setAvisoArchivo('No se pudo recuperar el último trabajo'); return; }
    aplicarProyecto(r.proyecto);
    setHayRecuperable(false);
    setAvisoArchivo('Último trabajo recuperado');
  }

  // Deja todo en blanco. Lo anterior sigue en el autoguardado (se puede recuperar)
  // hasta que se empiece a trabajar en el proyecto nuevo.
  function nuevoProyecto() {
    aplicarProyecto({ nombre: '', puntos: [] });
    setHayRecuperable(!!leerAutoguardado());
    setAvisoArchivo('Proyecto nuevo');
  }

  // Autoguardado: medio segundo después de cada cambio, solo si hay algo
  // (así un proyecto vacío no borra el trabajo que se puede recuperar).
  useEffect(() => {
    if (puntos.length === 0 && dibujo.entidades.length === 0) return;
    const t = setTimeout(() => {
      autoguardar(textoProyecto());
      setHayRecuperable(false); // ya se está trabajando en otro proyecto
    }, 500);
    return () => clearTimeout(t);
  }, [puntos, nombreArchivo, dibujo.entidades, dibujo.capas, dibujo.capaActual]);

  async function guardarProyecto() {
    const error = await guardarArchivo(nombreDeProyecto(nombreArchivo), textoProyecto());
    setAvisoArchivo(error ?? 'Proyecto guardado en tu equipo');
  }

  // ── DXF: intercambio con AutoCAD, Civil 3D, QGIS... ──
  async function exportarDxf() {
    const texto = exportarDXF({ puntos, entidades: dibujo.entidades, capas: dibujo.capas });
    const nombre = (nombreArchivo || 'dibujo').replace(/\.(csv|txt|json|dxf)$/i, '') + '.dxf';
    const aviso = await guardarArchivo(nombre, texto);
    setAvisoArchivo(aviso ?? `DXF guardado: ${nombre}`);
  }

  async function importarDxf(evento) {
    const archivo = evento.target.files[0];
    evento.target.value = '';
    if (!archivo) return;
    const r = importarDXF(await archivo.text());
    if (r.error) { setAvisoArchivo(r.error); return; }
    dibujo.agregar(r.entidades, r.capas);
    // Los POINT del DXF se usan como puntos topográficos solo si no hay
    // puntos cargados (para no duplicar un levantamiento ya abierto).
    let notaPuntos = '';
    if (r.puntos.length && puntos.length === 0) {
      setPuntos(r.puntos);
      setNombreArchivo(archivo.name);
      notaPuntos = `, ${r.puntos.length} puntos`;
    } else if (r.puntos.length) {
      notaPuntos = ` (${r.puntos.length} puntos del DXF no se cargaron porque ya hay un levantamiento abierto)`;
    }
    const ignorados = Object.entries(r.resumen.ignoradas).map(([t, n]) => `${n} ${t}`).join(', ');
    setAvisoArchivo(
      `DXF importado: ${r.entidades.length} objetos${notaPuntos}.` + (ignorados ? ` No se importaron: ${ignorados}.` : ''),
    );
  }

  async function abrirProyecto(evento) {
    const archivo = evento.target.files[0];
    evento.target.value = ''; // para poder abrir el mismo archivo otra vez
    if (!archivo) return;
    const r = textoAProyecto(await archivo.text());
    if (r.error) { setAvisoArchivo(r.error); return; }
    aplicarProyecto(r.proyecto);
    setAvisoArchivo(`Abierto: ${archivo.name}`);
  }

  // Al elegir una herramienta pasamos a la vista en planta (se dibuja en 2D)
  // y cerramos la ficha del punto.
  function elegirHerramienta(comando) {
    setModo('2d');
    setSeleccionado(null);
    dibujo.iniciar(comando);
  }

  // Al volver a 3D se sale del comando en curso.
  function cambiarModo(m) {
    if (m === '3d' && dibujo.comando) dibujo.cancelar();
    setModo(m);
  }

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
    <div className={dibujo.comando ? 'app dibujando' : 'app'}>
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

        <div className="proyecto">
          <button type="button" onClick={guardarProyecto}>Guardar proyecto</button>
          <label className="boton-archivo">
            Abrir proyecto
            <input type="file" accept=".json,application/json" onChange={abrirProyecto} />
          </label>
        </div>
        <div className="proyecto">
          <button type="button" onClick={exportarDxf}>Exportar DXF</button>
          <label className="boton-archivo">
            Importar DXF
            <input type="file" accept=".dxf,image/vnd.dxf,application/dxf,application/octet-stream" onChange={importarDxf} />
          </label>
        </div>
        {avisoArchivo && <p className="ayuda">{avisoArchivo}</p>}
        <div className="proyecto">
          <button type="button" onClick={nuevoProyecto}>Nuevo proyecto</button>
          {hayRecuperable && (
            <button type="button" onClick={recuperar}>Recuperar último trabajo</button>
          )}
        </div>
        <p className="ayuda">La app abre siempre un proyecto nuevo. Tu último trabajo queda guardado en este navegador para recuperarlo.</p>

        <label className="opcion">
          <input type="checkbox" checked={etiquetas} onChange={(e) => setEtiquetas(e.target.checked)} />
          Mostrar número y cota en cada punto
        </label>
        <p className="ayuda">Toca un punto para ver toda su información.</p>
        {dibujo.entidades.length > 0 && (
          <p className="ayuda">Objetos dibujados: <strong>{dibujo.entidades.length}</strong></p>
        )}
        <PanelCapas dibujo={dibujo} />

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
          // Mientras se dibuja, tocar un punto no abre la ficha (lo usa el imán).
          onSeleccionar={(i) => { if (!dibujo.comando) setSeleccionado(i); }}
          modo={modo}
          alTocarPlano={dibujo.alTocarPlano}
          alMoverPuntero={dibujo.alMoverPuntero}
          alCrearEscena={(ctx) => { setEscenaCtx(ctx); return () => setEscenaCtx(null); }}
        />
        <CapaDibujo
          ctx={escenaCtx}
          entidades={dibujo.visibles}
          capas={dibujo.capas}
          previa={dibujo.previa}
          referencia={dibujo.referencia}
          // En 3D el dibujo va a la cota de cada vértice o a la del terreno.
          puntos={puntos}
        />
        <BarraDibujo dibujo={dibujo} alElegirHerramienta={elegirHerramienta} />
        <div className="selector-vista" role="group" aria-label="Tipo de vista">
          <button type="button" aria-pressed={modo === '2d'} onClick={() => cambiarModo('2d')}>2D planta</button>
          <button type="button" aria-pressed={modo === '3d'} onClick={() => cambiarModo('3d')}>3D</button>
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
