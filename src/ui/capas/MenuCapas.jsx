// ─────────────────────────────────────────────────────────────
// ui/capas/MenuCapas.jsx
// Botón "Capas" flotante sobre el visor, disponible en TODOS los pasos
// (también en celular): abre una lista corta para prender y apagar
// capas con un toque, como el interruptor de capas de AutoCAD.
//   - Terreno: superficie y curvas (si ya existen).
//   - Dibujo: cada capa del dibujo (las importadas del DXF incluidas),
//     con su color y cuántos objetos tiene, y "Prender todas / Apagar todas".
// Crear, renombrar o borrar capas sigue en el panel del paso Dibujo.
// ─────────────────────────────────────────────────────────────
import { useState } from 'react';

/**
 * @param {object} props
 * @param {object} props.dibujo  el hook useDibujo (capas, entidades, cambiarCapa, verTodas)
 * @param {{id: string, nombre: string, visible: boolean, alCambiar: (v: boolean) => void}[]} props.terreno
 */
export default function MenuCapas({ dibujo, terreno = [] }) {
  const [abierto, setAbierto] = useState(false);
  const { capas, entidades } = dibujo;

  // Cuántos objetos tiene cada capa.
  const cuenta = {};
  for (const e of entidades) cuenta[e.capa] = (cuenta[e.capa] ?? 0) + 1;
  const apagadas = capas.filter((c) => !c.visible).length;

  return (
    <div className="menu-capas">
      <button
        type="button" className="menu-capas-boton" aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)} title="Prender y apagar capas"
      >
        Capas{apagadas > 0 && <small> ({apagadas} apagada{apagadas > 1 ? 's' : ''})</small>}
      </button>

      {abierto && (
        <div className="menu-capas-lista" role="dialog" aria-label="Capas">
          {terreno.length > 0 && (
            <>
              <h4>Terreno</h4>
              {terreno.map((t) => (
                <label key={t.id} className="menu-capas-fila">
                  <input type="checkbox" checked={t.visible} onChange={(e) => t.alCambiar(e.target.checked)} />
                  <span className="capa-nombre">{t.nombre}</span>
                </label>
              ))}
            </>
          )}

          <h4>Dibujo</h4>
          <div className="menu-capas-todas">
            <button type="button" onClick={() => dibujo.verTodas(true)}>Prender todas</button>
            <button type="button" onClick={() => dibujo.verTodas(false)}>Apagar todas</button>
          </div>
          <div className="menu-capas-filas">
            {capas.map((c) => (
              <label key={c.nombre} className="menu-capas-fila">
                <input
                  type="checkbox" checked={c.visible}
                  onChange={(e) => dibujo.cambiarCapa(c.nombre, { visible: e.target.checked })}
                />
                <span className="muestra-color" style={{ background: c.color }} />
                <span className="capa-nombre">{c.nombre}</span>
                <small>{cuenta[c.nombre] ?? 0}</small>
              </label>
            ))}
          </div>
          <button type="button" className="boton-texto" onClick={() => setAbierto(false)}>Cerrar</button>
        </div>
      )}
    </div>
  );
}
