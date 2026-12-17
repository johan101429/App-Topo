// ─────────────────────────────────────────────────────────────
// ui/Icono.jsx
// Íconos sencillos de trazo (SVG) para botones. Se usan así:
//   <Icono nombre="linea" />
// Toman el color del texto del botón (currentColor).
// ─────────────────────────────────────────────────────────────
const TRAZOS = {
  linea: <><path d="M5 19L19 5" /><circle cx="5" cy="19" r="1.6" /><circle cx="19" cy="5" r="1.6" /></>,
  polilinea: <path d="M4 18L9 8l6 6 5-9" />,
  circulo: <circle cx="12" cy="12" r="7" />,
  deshacer: <><path d="M9 7L4 12l5 5" /><path d="M4 12h10a5 5 0 010 10h-3" /></>,
  iman: <><path d="M6 4v8a6 6 0 0012 0V4" /><path d="M6 8h4M14 8h4" /></>,
  orto: <path d="M5 5v14h14" />,
  puntos: <><circle cx="6" cy="7" r="1.5" /><circle cx="16" cy="6" r="1.5" /><circle cx="11" cy="13" r="1.5" /><circle cx="18" cy="17" r="1.5" /><circle cx="6" cy="18" r="1.5" /></>,
  superficie: <path d="M4 18L10 5l10 8-9 6zM10 5l1 14" />,
  curvas: <><path d="M3 16c4-6 8 2 12-4s5-3 6-3" /><path d="M3 20c4-5 9 1 13-3s4-2 5-2" /><path d="M3 11c4-6 7 1 11-4" /></>,
  corte: <><path d="M3 14h18" /><path d="M3 18c3-8 7-10 10-6s5 2 8-2" /></>,
  plano: <><path d="M6 3h9l4 4v14H6z" /><path d="M9 12h7M9 16h5" /></>,
  archivo: <path d="M3 7h6l2 2h10v10H3z" />,
  check: <path d="M5 12l5 5 9-10" />,
  flecha: <path d="M5 12h14M13 6l6 6-6 6" />,
  subir: <path d="M6 15l6-6 6 6" />,
  bajar: <path d="M6 9l6 6 6-6" />,
  atras: <path d="M19 12H5M11 6l-6 6 6 6" />,
};

export default function Icono({ nombre, tam = 20 }) {
  return (
    <svg
      aria-hidden="true" width={tam} height={tam} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
    >
      {TRAZOS[nombre]}
    </svg>
  );
}
