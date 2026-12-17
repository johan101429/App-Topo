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
 *   capasConLineas  Map capa → cuántas líneas/polilíneas tiene (para quiebres)
 *   capas        capas del dibujo (para mostrar su color)
 *   irADibujo    lleva al paso Dibujo
 */
export default function PanelSuperficie({ tin, opciones, alCambiar, irAPuntos, capasConLineas = new Map(), capas = [], irADibujo }) {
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
  const q = tin.quiebres;
  const deQuiebre = q?.nuevos ?? 0;
  const elegidas = opciones.capasQuiebre ?? [];
  const alternarCapa = (nombre, si) =>
    cambiar('capasQuiebre', si ? [...elegidas, nombre] : elegidas.filter((c) => c !== nombre));
  const colorDe = (nombre) => capas.find((c) => c.nombre === nombre)?.color ?? '#ffffff';
  return (
    <>
      <div className="resumen">
        <p>Triángulos: <strong>{fmt(numTriangulos(tin), 0)}</strong></p>
        <p>
          Puntos usados: <strong>{fmt(tin.puntos.length - deQuiebre, 0)}</strong>
          {deQuiebre > 0 && <> + {fmt(deQuiebre, 0)} de líneas de quiebre</>}
        </p>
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

      <h3 className="subtitulo">Líneas de quiebre</h3>
      <p className="ayuda">
        Bordes de vía, cunetas, coronas y pies de talud: ningún triángulo cruza
        estas líneas, así la superficie no "redondea" el quiebre. Dibújalas con
        línea o polilínea pegada a los puntos (imán) en una capa, por ejemplo
        QUIEBRES, o tráelas de un DXF, y marca aquí esa capa.
      </p>
      {capasConLineas.size === 0 ? (
        irADibujo && <button type="button" onClick={irADibujo}>Ir a Dibujo</button>
      ) : (
        [...capasConLineas].map(([nombre, cuantas]) => (
          <label className="opcion" key={nombre}>
            <input type="checkbox" checked={elegidas.includes(nombre)}
              onChange={(e) => alternarCapa(nombre, e.target.checked)} />
            <span className="muestra-color" style={{ background: colorDe(nombre) }} />
            Capa {nombre} ({fmt(cuantas, 0)} {cuantas === 1 ? 'línea' : 'líneas'})
          </label>
        ))
      )}
      {q && (
        <p className="ayuda">
          Se aplicaron <strong>{fmt(q.tramos, 0)}</strong> tramos de {fmt(q.lineas, 0)} {q.lineas === 1 ? 'línea' : 'líneas'}.
          {q.nuevos > 0 && <> Se agregaron {fmt(q.nuevos, 0)} puntos (vértices sueltos y cruces; su cota sale de la línea o del terreno).</>}
        </p>
      )}
      {q && (q.omitidos > 0 || q.fallidos > 0) && (
        <div className="errores">
          {q.omitidos > 0 && <p>{fmt(q.omitidos, 0)} tramo(s) no se usaron: tienen vértices fuera del terreno y sin cota.</p>}
          {q.fallidos > 0 && <p>{fmt(q.fallidos, 0)} tramo(s) no se pudieron aplicar (puntos demasiado pegados a la línea).</p>}
        </div>
      )}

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
