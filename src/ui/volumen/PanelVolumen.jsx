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
 *   infoArea     { area, conTerreno } m² del área elegida (o null)
 *   objetos      objetos del dibujo que sirven como área: [{ id, nombre, area }]
 *   alDibujarArea empieza a marcar el área en el plano
 */
export default function PanelVolumen({
  resultado, rangoZ, equilibrio, opciones, alCambiar, irASuperficie, infoArea, objetos = [], alDibujarArea,
}) {
  const cambiar = (campo, valor) => alCambiar({ ...opciones, [campo]: valor });
  const soloArea = opciones.donde === 'area';

  if (!rangoZ) {
    return (
      <div className="proximamente">
        <p>El corte y lleno se calcula sobre la superficie TIN. Primero carga los puntos y revisa la superficie.</p>
        <button type="button" onClick={irASuperficie}>Ir a Superficie</button>
      </div>
    );
  }

  const cota = leerCota(opciones.cotaTexto);
  // Parte del área que cae fuera del levantamiento (no tiene terreno para calcular).
  const fuera = infoArea ? infoArea.area - infoArea.conTerreno : 0;
  return (
    <>
      {/* ── Dónde calcular: todo el terreno o solo un área ── */}
      <fieldset className="donde">
        <legend>¿Dónde calcular?</legend>
        <label className="opcion">
          <input type="radio" name="donde" checked={!soloArea} onChange={() => cambiar('donde', 'todo')} />
          Todo el terreno
        </label>
        <label className="opcion">
          <input type="radio" name="donde" checked={soloArea} onChange={() => cambiar('donde', 'area')} />
          Solo en un área que yo elija
        </label>
        {soloArea && (
          <div className="area-elegida">
            {infoArea ? (
              <p>
                Área elegida: <strong>{fmt(infoArea.area)} m²</strong>
                {fuera > infoArea.area * 0.005 && (
                  <span className="aviso-fuera"><br />{fmt(fuera)} m² quedan fuera del levantamiento y no se cuentan.</span>
                )}
              </p>
            ) : (
              <p className="ayuda">Marca el área tocando sus esquinas en el plano, o usa un objeto del dibujo.</p>
            )}
            <button type="button" className={infoArea ? '' : 'boton-principal'} onClick={alDibujarArea}>
              {infoArea ? 'Marcar otra área' : 'Marcar área en el plano'}
            </button>
            {objetos.length > 0 && (
              <label className="campo">
                Usar un objeto del dibujo
                <select value="" onChange={(e) => {
                  const o = objetos.find((x) => x.id === e.target.value);
                  if (o) cambiar('area', o.area);
                }}>
                  <option value="">Elegir polilínea cerrada o círculo…</option>
                  {objetos.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
                </select>
              </label>
            )}
            {infoArea && <button type="button" className="boton-texto" onClick={() => cambiar('area', null)}>Quitar área</button>}
          </div>
        )}
      </fieldset>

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

      {soloArea && !infoArea && cota != null && (
        <p className="ayuda">Falta marcar el área para ver el corte y lleno.</p>
      )}
      {resultado && infoArea && infoArea.conTerreno === 0 && (
        <p className="errores">El área está fuera del levantamiento: no hay terreno para calcular.</p>
      )}
      {resultado && (
        <div className="resultado-volumen">
          {soloArea && infoArea && <p className="ayuda solo-area">Solo dentro del área elegida</p>}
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
