// ─────────────────────────────────────────────────────────────
// ui/MenuArchivo.jsx
// Botón "Archivo" de la cabecera: abre un menú con nuevo, abrir,
// guardar y DXF. Las acciones vienen de App (aquí solo se muestran).
// ─────────────────────────────────────────────────────────────
import { useState } from 'react';
import Icono from './Icono.jsx';

export default function MenuArchivo({ acciones, hayRecuperable }) {
  const [abierto, setAbierto] = useState(false);
  // Ejecuta la acción y cierra el menú.
  const hacer = (fn) => (ev) => { setAbierto(false); fn(ev); };

  return (
    <div className="menu-archivo">
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <Icono nombre="archivo" tam={18} /> Archivo
      </button>
      {abierto && (
        <div className="menu-archivo-lista">
          <button type="button" onClick={hacer(acciones.nuevo)}>Nuevo proyecto</button>
          <label className="boton-archivo">
            Abrir proyecto…
            <input type="file" accept=".json,application/json" onChange={hacer(acciones.abrir)} />
          </label>
          <button type="button" onClick={hacer(acciones.guardar)}>Guardar proyecto</button>
          {hayRecuperable && (
            <button type="button" onClick={hacer(acciones.recuperar)}>Recuperar último trabajo</button>
          )}
          <hr />
          <label className="boton-archivo">
            Importar DXF…
            <input
              type="file" accept=".dxf,image/vnd.dxf,application/dxf,application/octet-stream"
              onChange={hacer(acciones.importarDxf)}
            />
          </label>
          <button type="button" onClick={hacer(acciones.exportarDxf)}>Exportar DXF</button>
        </div>
      )}
    </div>
  );
}
