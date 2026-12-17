// ─────────────────────────────────────────────────────────────
// ui/curvas/PanelCurvas.jsx
// Panel del paso "Curvas de nivel": intervalo, mayores y rótulos.
// Las curvas se calculan en App.jsx (con core/curvas.js).
// ─────────────────────────────────────────────────────────────
import { MAX_CURVAS } from '../../core/curvas.js';

export const INTERVALOS = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10];
export const CADA_MAYOR = [2, 4, 5, 10];

// Sin separador de miles en las cotas ("2600", no "2.600").
const fmt = (x) => x.toLocaleString('es-CO', { maximumFractionDigits: 2, useGrouping: false });

/**
 * Props:
 *   curvas       resultado de curvasDeNivel (o null si no hay superficie)
 *   total        cuántas curvas saldrían con el intervalo elegido
 *   opciones     { intervalo, cadaMayor, mostrar, rotulos }
 *   alCambiar    recibe las opciones nuevas
 *   irASuperficie lleva al paso Superficie
 */
export default function PanelCurvas({ curvas, total, opciones, alCambiar, irASuperficie }) {
  const cambiar = (campo, valor) => alCambiar({ ...opciones, [campo]: valor });

  if (!curvas) {
    return (
      <div className="proximamente">
        <p>Las curvas se trazan sobre la superficie TIN. Primero carga los puntos y revisa la superficie.</p>
        <button type="button" onClick={irASuperficie}>Ir a Superficie</button>
      </div>
    );
  }

  const nMayores = curvas.filter((c) => c.mayor).length;
  return (
    <>
      <label className="campo">
        Intervalo entre curvas
        <select value={opciones.intervalo} onChange={(e) => cambiar('intervalo', Number(e.target.value))}>
          {INTERVALOS.map((i) => <option key={i} value={i}>{fmt(i)} m</option>)}
        </select>
      </label>
      <label className="campo">
        Una curva mayor cada
        <select value={opciones.cadaMayor} onChange={(e) => cambiar('cadaMayor', Number(e.target.value))}>
          {CADA_MAYOR.map((c) => (
            <option key={c} value={c}>{c} curvas ({fmt(c * opciones.intervalo)} m)</option>
          ))}
        </select>
      </label>

      <label className="opcion">
        <input type="checkbox" checked={opciones.mostrar} onChange={(e) => cambiar('mostrar', e.target.checked)} />
        Mostrar curvas de nivel
      </label>
      <label className="opcion">
        <input type="checkbox" checked={opciones.rotulos} disabled={!opciones.mostrar}
          onChange={(e) => cambiar('rotulos', e.target.checked)} />
        Rotular la cota de las mayores
      </label>

      <div className="resumen">
        <p>Curvas: <strong>{curvas.length}</strong> ({nMayores} mayores)</p>
        {curvas.length > 0 && (
          <p>De la {fmt(curvas[0].cota)} a la {fmt(curvas[curvas.length - 1].cota)}</p>
        )}
      </div>
      {total > MAX_CURVAS && (
        <p className="errores">
          Con este intervalo saldrían {total} curvas; solo se dibujan las primeras {MAX_CURVAS}. Usa un intervalo mayor.
        </p>
      )}
      <p className="ayuda">Para ver solo las curvas, oculta la superficie en el paso Superficie.</p>
    </>
  );
}
