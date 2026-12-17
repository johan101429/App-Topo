// ─────────────────────────────────────────────────────────────
// ui/pasos/PasoProximamente.jsx
// Panel de un paso que todavía no existe: explica qué hará.
// ─────────────────────────────────────────────────────────────
export default function PasoProximamente({ paso }) {
  return (
    <div className="proximamente">
      <span className="etiqueta-pronto">Próximamente</span>
      <p>{paso.explicacion}</p>
      <p className="ayuda">Este paso está en la hoja de ruta. Mientras tanto puedes seguir con Puntos y Dibujo.</p>
    </div>
  );
}
