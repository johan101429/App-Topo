// ─────────────────────────────────────────────────────────────
// ui/superficie/PanelSuperficie.jsx
// Panel del paso "Superficie": resumen del TIN y sus opciones.
// El TIN se calcula en App.jsx (con core/tin.js); aquí solo se muestra.
// ─────────────────────────────────────────────────────────────
import { numTriangulos, areaTIN } from '../../core/tin.js';

const fmt = (x, dec = 2) => x.toLocaleString('es-CO', { maximumFractionDigits: dec });

/**
 * Props:
 *   tin          superficie calculada (o null si no hay puntos suficientes)
 *   opciones     { ladoMaximo, mostrar, malla }
 *   alCambiar    recibe las opciones nuevas
 *   irAPuntos    lleva al paso Puntos
 */
export default function PanelSuperficie({ tin, opciones, alCambiar, irAPuntos }) {
  const cambiar = (campo, valor) => alCambiar({ ...opciones, [campo]: valor });

  if (!tin || numTriangulos(tin) === 0) {
    return (
      <div className="proximamente">
        <p>
          {tin && tin.puntos.length >= 3
            ? 'Con estos puntos no se forma ningún triángulo (¿están todos en línea, o el lado máximo es muy corto?).'
            : 'Para crear la superficie se necesitan al menos 3 puntos.'}
        </p>
        {!tin || tin.puntos.length < 3
          ? <button type="button" onClick={irAPuntos}>Ir a Puntos</button>
          : <button type="button" onClick={() => cambiar('ladoMaximo', 0)}>Quitar el lado máximo</button>}
      </div>
    );
  }

  const area = areaTIN(tin);
  return (
    <>
      <div className="resumen">
        <p>Triángulos: <strong>{fmt(numTriangulos(tin), 0)}</strong></p>
        <p>Puntos usados: <strong>{fmt(tin.puntos.length, 0)}</strong></p>
        <p>Área en planta: <strong>{fmt(area)} m²</strong> ({fmt(area / 10000, 4)} ha)</p>
      </div>

      <label className="opcion">
        <input type="checkbox" checked={opciones.mostrar} onChange={(e) => cambiar('mostrar', e.target.checked)} />
        Mostrar superficie
      </label>
      <label className="opcion">
        <input type="checkbox" checked={opciones.malla} disabled={!opciones.mostrar}
          onChange={(e) => cambiar('malla', e.target.checked)} />
        Mostrar bordes de los triángulos
      </label>

      <label className="campo">
        Lado máximo de triángulo (m)
        <input
          type="number" inputMode="decimal" min="0" step="any" placeholder="Sin límite"
          value={opciones.ladoMaximo || ''}
          onChange={(e) => cambiar('ladoMaximo', Math.max(Number(e.target.value) || 0, 0))}
        />
      </label>
      <p className="ayuda">
        Quita los triángulos largos del borde que salen por fuera del terreno real
        (por ejemplo en un lote en forma de L). Vacío = sin límite.
        {tin.descartados > 0 && <> Se quitaron <strong>{fmt(tin.descartados, 0)}</strong> triángulos.</>}
      </p>

      {tin.duplicados.length > 0 && (
        <div className="errores">
          <p><strong>{tin.duplicados.length} punto(s) repetido(s)</strong> (mismo Norte y Este). No se usaron:</p>
          <ul>
            {tin.duplicados.slice(0, 30).map((d) => (
              <li key={d.p + '-' + d.igualA}>Punto {d.p} (igual al {d.igualA})</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
