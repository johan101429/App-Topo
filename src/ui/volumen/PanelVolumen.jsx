// ─────────────────────────────────────────────────────────────
// ui/volumen/PanelVolumen.jsx
// Panel del paso "Corte y lleno": cota de diseño y resultados.
// El cálculo se hace en App.jsx con core/volumen.js.
// ─────────────────────────────────────────────────────────────
const fmt = (x, dec = 2) => x.toLocaleString('es-CO', { minimumFractionDigits: dec, maximumFractionDigits: dec });
// Cotas sin separador de miles ("2600,50", no "2.600,50").
const fmtCota = (x) => x.toLocaleString('es-CO', { maximumFractionDigits: 3, useGrouping: false });

/** Lee lo escrito en el campo (acepta coma o punto decimal). null si no es número. */
export function leerCota(texto) {
  const limpio = String(texto ?? '').trim().replace(',', '.');
  if (limpio === '') return null;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

/**
 * Props:
 *   resultado    { corte, lleno, neto, areaCorte, areaLleno } o null
 *   rangoZ       { min, max } cotas del terreno (o null si no hay superficie)
 *   equilibrio   cota con la que corte = lleno (o null)
 *   opciones     { cotaTexto, pintar, plano }
 *   alCambiar    recibe las opciones nuevas
 *   irASuperficie lleva al paso Superficie
 */
export default function PanelVolumen({ resultado, rangoZ, equilibrio, opciones, alCambiar, irASuperficie }) {
  const cambiar = (campo, valor) => alCambiar({ ...opciones, [campo]: valor });

  if (!rangoZ) {
    return (
      <div className="proximamente">
        <p>El corte y lleno se calcula sobre la superficie TIN. Primero carga los puntos y revisa la superficie.</p>
        <button type="button" onClick={irASuperficie}>Ir a Superficie</button>
      </div>
    );
  }

  const cota = leerCota(opciones.cotaTexto);
  return (
    <>
      <label className="campo">
        Cota de diseño (m)
        <input
          type="text" inputMode="decimal" placeholder={`Entre ${fmtCota(rangoZ.min)} y ${fmtCota(rangoZ.max)}`}
          value={opciones.cotaTexto} onChange={(e) => cambiar('cotaTexto', e.target.value)}
        />
      </label>
      {opciones.cotaTexto !== '' && cota == null && <p className="errores">Escribe un número, por ejemplo 2600,5</p>}
      <p className="ayuda">Terreno de {fmtCota(rangoZ.min)} a {fmtCota(rangoZ.max)} m.</p>
      {equilibrio != null && (
        <button type="button" onClick={() => cambiar('cotaTexto', fmtCota(Math.round(equilibrio * 100) / 100))}>
          Usar cota de equilibrio ({fmtCota(Math.round(equilibrio * 100) / 100)})
        </button>
      )}

      {resultado && (
        <div className="resultado-volumen">
          <div className="vol corte">
            <span>Corte</span>
            <strong>{fmt(resultado.corte)} m³</strong>
            <small>{fmt(resultado.areaCorte)} m² en planta</small>
          </div>
          <div className="vol lleno">
            <span>Lleno</span>
            <strong>{fmt(resultado.lleno)} m³</strong>
            <small>{fmt(resultado.areaLleno)} m² en planta</small>
          </div>
          <p className="balance">
            {Math.abs(resultado.neto) < 0.005
              ? 'Corte y lleno están en equilibrio.'
              : resultado.neto > 0
                ? <>Sobran <strong>{fmt(resultado.neto)} m³</strong> (más corte que lleno).</>
                : <>Faltan <strong>{fmt(-resultado.neto)} m³</strong> (más lleno que corte).</>}
          </p>
          <p className="ayuda">Volúmenes geométricos, sin factor de expansión ni compactación.</p>
        </div>
      )}

      <label className="opcion">
        <input type="checkbox" checked={opciones.pintar} onChange={(e) => cambiar('pintar', e.target.checked)} />
        Pintar corte (rojo) y lleno (verde)
      </label>
      <label className="opcion">
        <input type="checkbox" checked={opciones.plano} onChange={(e) => cambiar('plano', e.target.checked)} />
        Mostrar plano de diseño (en 3D)
      </label>
    </>
  );
}
