// ─────────────────────────────────────────────────────────────
// ui/App.jsx
// Pantalla principal, organizada POR PASOS (Puntos → Superficie →
// Curvas → Corte y lleno → Dibujo → Planos). Arriba la barra de pasos,
// a la izquierda el panel del paso elegido y a la derecha el visor.
// En celular: visor arriba, panel debajo y pasos como barra inferior.
// ─────────────────────────────────────────────────────────────
import { useEffect, useMemo, useState } from 'react';
import { leerPNEZD, limites } from '../core/puntos.js';
import { crearTIN, numTriangulos } from '../core/tin.js';
import { quiebresDelDibujo, lineasPorCapa } from '../core/quiebres.js';
import { curvasDeNivel, cuantasCurvas } from '../core/curvas.js';
import { piezasCorteLleno, sumarPiezas, cotaDeEquilibrio } from '../core/volumen.js';
import { areaPoligono, recortarTIN, areaDeEntidad } from '../core/area.js';
import { areaPlanta } from '../core/tin.js';
import VisorPuntos from './VisorPuntos.jsx';
import { useDibujo } from './dibujo/useDibujo.js';
import BarraDibujo from './dibujo/BarraDibujo.jsx';
import CapaDibujo from './dibujo/CapaDibujo.jsx';
import PanelCapas from './dibujo/PanelCapas.jsx';
import { proyectoATexto, textoAProyecto, nombreArchivo as nombreDeProyecto } from '../core/proyecto.js';
import { guardarArchivo, autoguardar, leerAutoguardado } from './archivos.js';
import { exportarDXF, importarDXF } from '../core/dxf.js';
import { PASOS, buscarPaso } from './pasos/pasos.js';
import BarraPasos from './pasos/BarraPasos.jsx';
import PasoProximamente from './pasos/PasoProximamente.jsx';
import MenuArchivo from './MenuArchivo.jsx';
import Icono from './Icono.jsx';
import CapaSuperficie from './superficie/CapaSuperficie.jsx';
import PanelSuperficie from './superficie/PanelSuperficie.jsx';
import CapaCurvas from './curvas/CapaCurvas.jsx';
import PanelCurvas from './curvas/PanelCurvas.jsx';
import CapaVolumen from './volumen/CapaVolumen.jsx';
import PanelVolumen, { leerCota } from './volumen/PanelVolumen.jsx';
import CapaArea from './volumen/CapaArea.jsx';
import BarraArea from './volumen/BarraArea.jsx';
import { useArea } from './volumen/useArea.js';
import VistaPlano from './planos/VistaPlano.jsx';
import PanelPlanos from './planos/PanelPlanos.jsx';
import { armarPlano, OPCIONES_PLANO } from '../core/plano.js';
import { crearPDF } from '../core/pdf.js';
import './app.css';
// "?raw" le pide a Vite el archivo como texto, para el botón de ejemplo.
import csvEjemplo from '../../ejemplos/levantamiento-ejemplo.csv?raw';

// Opciones iniciales de la superficie: sin lado máximo, visible y con bordes,
// y sin líneas de quiebre (capasQuiebre = capas del dibujo que son de quiebre).
const OPCIONES_SUPERFICIE = { ladoMaximo: 0, mostrar: true, malla: true, capasQuiebre: [] };
// Curvas: menores cada 1 m y mayores cada 5 curvas (5 m), con su cota rotulada.
const OPCIONES_CURVAS = { intervalo: 1, cadaMayor: 5, mostrar: true, rotulos: true };
// Corte y lleno: la cota de diseño se guarda como texto (lo que escribe el usuario).
// donde: 'todo' (todo el terreno) o 'area' (solo dentro del polígono `area`).
const OPCIONES_VOLUMEN = { cotaTexto: '', pintar: true, plano: true, donde: 'todo', area: null };
// Alturas de texto "redondas" (m) para sugerir según el tamaño del terreno.
const ALTURAS_TEXTO = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10];
const NOMBRE_TIPO = { polilinea: 'Polilínea cerrada', circulo: 'Círculo' };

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
  const [pasoId, setPasoId] = useState('puntos'); // paso de trabajo que se está viendo
  // En celular el panel del paso se puede bajar (plegar) para dar espacio al plano.
  const [plegado, setPlegado] = useState(false);
  const [toqueY, setToqueY] = useState(null); // dónde empezó el dedo al deslizar el panel

  // ── Superficie TIN (Hito 2) ──
  // Se recalcula sola cada vez que cambian los puntos, el lado máximo o
  // las líneas de quiebre.
  // useMemo guarda el resultado para no triangular de nuevo en cada pantallazo.
  const [optSuperficie, setOptSuperficie] = useState(OPCIONES_SUPERFICIE);
  // Líneas de quiebre: las líneas y polilíneas de las capas elegidas.
  // Se pasan a texto (JSON) para que el TIN se recalcule solo cuando
  // cambian ESAS líneas, y no con cualquier cambio del dibujo.
  const textoQuiebres = useMemo(
    () => JSON.stringify(quiebresDelDibujo(dibujo.entidades, optSuperficie.capasQuiebre)),
    [dibujo.entidades, optSuperficie.capasQuiebre],
  );
  const capasConLineas = useMemo(() => lineasPorCapa(dibujo.entidades), [dibujo.entidades]);
  const tin = useMemo(
    () => (puntos.length > 0
      ? crearTIN(puntos, { ladoMaximo: optSuperficie.ladoMaximo, quiebres: JSON.parse(textoQuiebres) })
      : null),
    [puntos, optSuperficie.ladoMaximo, textoQuiebres],
  );

  // ── Curvas de nivel (Hito 3): se trazan sobre el TIN ──
  const [optCurvas, setOptCurvas] = useState(OPCIONES_CURVAS);
  const hayTIN = tin != null && numTriangulos(tin) > 0;
  const curvas = useMemo(
    () => (hayTIN ? curvasDeNivel(tin, optCurvas.intervalo, optCurvas.cadaMayor) : null),
    [tin, hayTIN, optCurvas.intervalo, optCurvas.cadaMayor],
  );

  // ── Corte y lleno (Hito 4) contra una cota de diseño ──
  const [optVolumen, setOptVolumen] = useState(OPCIONES_VOLUMEN);
  const cotaDiseno = leerCota(optVolumen.cotaTexto);
  // Si se eligió "solo un área" pero todavía no se ha marcado, no hay cálculo.
  const soloArea = optVolumen.donde === 'area';
  const areaCalculo = soloArea ? optVolumen.area : null;
  const sePuedeCalcular = hayTIN && (!soloArea || areaCalculo != null);
  const piezas = useMemo(
    () => (sePuedeCalcular && cotaDiseno != null ? piezasCorteLleno(tin, cotaDiseno, areaCalculo) : null),
    [tin, sePuedeCalcular, cotaDiseno, areaCalculo],
  );
  const volumen = useMemo(() => (piezas ? sumarPiezas(piezas) : null), [piezas]);
  const equilibrio = useMemo(
    () => (sePuedeCalcular ? cotaDeEquilibrio(tin, 0.001, areaCalculo) : null),
    [tin, sePuedeCalcular, areaCalculo],
  );
  // Tamaño del área elegida y cuánto de ella tiene terreno debajo.
  const infoArea = useMemo(() => {
    if (!areaCalculo || !hayTIN) return null;
    const conTerreno = recortarTIN(tin, areaCalculo).reduce((s, t) => s + areaPlanta(...t), 0);
    return { area: areaPoligono(areaCalculo), conTerreno };
  }, [tin, hayTIN, areaCalculo]);
  // Objetos del dibujo que sirven como área (polilíneas cerradas y círculos).
  const objetosArea = useMemo(() => dibujo.entidades
    .map((ent) => ({ ent, area: areaDeEntidad(ent) }))
    .filter((o) => o.area)
    .map(({ ent, area }, i) => ({
      id: ent.id, area,
      nombre: `${NOMBRE_TIPO[ent.tipo]} ${i + 1} · capa ${ent.capa} · ${areaPoligono(area).toLocaleString('es-CO', { maximumFractionDigits: 1 })} m²`,
    })), [dibujo.entidades]);
  // Marcar el área tocando el plano.
  const marcarArea = useArea(puntos, dibujo.entidades, (area) => setOptVolumen((o) => ({ ...o, donde: 'area', area })));

  // ── Planos para imprimir (PDF) ──
  const [optPlano, setOptPlano] = useState(OPCIONES_PLANO);
  // Solo se arma mientras se está en el paso Planos (no hace falta antes).
  const plano = useMemo(
    () => (pasoId === 'planos'
      ? armarPlano({ puntos, entidades: dibujo.visibles, capas: dibujo.capas, curvas, nombre: nombreArchivo }, optPlano)
      : null),
    [pasoId, puntos, dibujo.visibles, dibujo.capas, curvas, nombreArchivo, optPlano],
  );

  async function descargarPDF() {
    if (!plano || plano.error) return;
    const titulo = optPlano.titulo || nombreArchivo || 'plano';
    const bytes = crearPDF([plano], { titulo });
    const nombre = titulo.replace(/\.(csv|txt|json|dxf)$/i, '').replace(/[\\/:*?"<>|]/g, '_') + '.pdf';
    const aviso = await guardarArchivo(nombre, bytes);
    setAvisoArchivo(aviso ?? `PDF guardado: ${nombre}`);
  }

  // Todo lo que forma el proyecto, convertido a texto (core/proyecto.js).
  const textoProyecto = () => proyectoATexto({
    nombre: nombreArchivo, puntos,
    entidades: dibujo.entidades, capas: dibujo.capas, capaActual: dibujo.capaActual, alturaTexto: dibujo.alturaTexto,
    superficie: { ladoMaximo: optSuperficie.ladoMaximo, capasQuiebre: optSuperficie.capasQuiebre },
    curvas: { intervalo: optCurvas.intervalo, cadaMayor: optCurvas.cadaMayor },
    volumen: {
      ...(cotaDiseno != null ? { cotaDiseno } : {}),
      ...(optVolumen.area ? { area: optVolumen.area, soloArea } : {}),
    },
    plano: optPlano,
  });

  // Pone en pantalla un proyecto leído (de un archivo o del autoguardado).
  function aplicarProyecto(p) {
    setNombreArchivo(p.nombre);
    setPuntos(p.puntos);
    setErrores([]);
    setSeleccionado(null);
    setOptSuperficie({ ...OPCIONES_SUPERFICIE, ...p.superficie });
    setOptCurvas({ ...OPCIONES_CURVAS, ...p.curvas });
    setOptVolumen({
      ...OPCIONES_VOLUMEN,
      cotaTexto: p.volumen?.cotaDiseno != null ? String(p.volumen.cotaDiseno) : '',
      area: p.volumen?.area ?? null,
      donde: p.volumen?.area && p.volumen?.soloArea ? 'area' : 'todo',
    });
    setOptPlano({ ...OPCIONES_PLANO, ...p.plano });
    marcarArea.cancelar();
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
  }, [puntos, nombreArchivo, dibujo.entidades, dibujo.capas, dibujo.capaActual, dibujo.alturaTexto, optSuperficie.ladoMaximo, optSuperficie.capasQuiebre, optCurvas.intervalo, optCurvas.cadaMayor, cotaDiseno, optVolumen.area, soloArea, optPlano]);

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
    setPlegado(true); // al dibujar, el panel se baja solo
    dibujo.iniciar(comando);
  }

  // Marcar el área de corte y lleno: como al dibujar, se pasa a planta
  // y en celular se baja el panel para dejar el plano libre.
  function dibujarArea() {
    setModo('2d');
    setSeleccionado(null);
    setPlegado(true);
    marcarArea.iniciar();
  }

  // Al volver a 3D se sale del comando en curso.
  function cambiarModo(m) {
    if (m === '3d' && dibujo.comando) dibujo.cancelar();
    if (m === '3d' && marcarArea.activo) marcarArea.cancelar();
    setModo(m);
  }

  // Lee el texto de un CSV y guarda el resultado en el estado.
  function cargarTexto(nombre, texto) {
    const resultado = leerPNEZD(texto); // la lógica vive en core/
    setNombreArchivo(nombre);
    setPuntos(resultado.puntos);
    setErrores(resultado.errores);
    setSeleccionado(null);
    // Si todavía no hay dibujo, se sugiere una altura de texto acorde al tamaño del terreno.
    const l = limites(resultado.puntos);
    if (l && dibujo.entidades.length === 0) {
      const tamano = Math.max(l.max.e - l.min.e, l.max.n - l.min.n);
      dibujo.setAlturaTexto(ALTURAS_TEXTO.find((h) => h >= tamano / 80) ?? 10);
    }
  }

  // Se ejecuta cuando el usuario elige un archivo.
  async function alElegirArchivo(evento) {
    const archivo = evento.target.files[0];
    if (!archivo) return;
    cargarTexto(archivo.name, await archivo.text());
  }

  // Cambiar de paso. Si se estaba dibujando y se sale de "Dibujo",
  // se cancela el comando para no dejarlo a medias.
  function elegirPaso(id) {
    if (id !== 'dibujo' && dibujo.comando) dibujo.cancelar();
    if (id !== 'corte' && marcarArea.activo) marcarArea.cancelar();
    setPasoId(id);
  }

  const lim = limites(puntos);
  // El plano de diseño en 3D cubre el área elegida, o todo el levantamiento.
  const limPlano = useMemo(
    () => limites(areaCalculo ? areaCalculo.map((v) => ({ ...v, z: 0 })) : puntos),
    [areaCalculo, puntos],
  );
  const pt = seleccionado != null ? puntos[seleccionado] : null;

  const paso = buscarPaso(pasoId);
  const numPaso = PASOS.indexOf(paso);
  const anterior = PASOS[numPaso - 1];
  const siguiente = PASOS[numPaso + 1];
  // Pasos con trabajo hecho (se marcan con ✓ en la barra).
  const hechos = [];
  if (puntos.length) hechos.push('puntos');
  if (hayTIN) hechos.push('superficie');
  if (curvas?.length) hechos.push('curvas');
  if (volumen) hechos.push('corte');
  if (dibujo.entidades.length) hechos.push('dibujo');

  return (
    <div className={dibujo.comando || marcarArea.activo ? 'app dibujando' : 'app'}>
      <header className="cabecera">
        <strong className="marca">App-Topo</strong>
        <span className="nombre-proyecto">{nombreArchivo || 'Proyecto nuevo'}</span>
        <MenuArchivo
          hayRecuperable={hayRecuperable}
          acciones={{
            nuevo: nuevoProyecto, abrir: abrirProyecto, guardar: guardarProyecto,
            recuperar, importarDxf, exportarDxf,
          }}
        />
      </header>

      <BarraPasos actual={pasoId} alElegir={elegirPaso} hechos={hechos} />

      <div className="cuerpo">
        <aside className={plegado ? 'panel plegado' : 'panel'}>
          {/* Título del paso. En celular sirve también de "asa": tocar la
              flecha o deslizar el dedo hacia abajo/arriba baja o sube el panel. */}
          <div
            className="panel-titulo"
            onTouchStart={(e) => setToqueY(e.touches[0].clientY)}
            onTouchEnd={(e) => {
              if (toqueY == null) return;
              const dy = e.changedTouches[0].clientY - toqueY;
              if (dy > 30) setPlegado(true); // deslizó hacia abajo
              if (dy < -30) setPlegado(false); // deslizó hacia arriba
              setToqueY(null);
            }}
          >
            <div className="panel-titulo-texto">
              <small>Paso {numPaso + 1} de {PASOS.length}</small>
              <h1>{paso.nombre}</h1>
            </div>
            <button
              type="button" className="panel-asa" aria-expanded={!plegado}
              aria-label={plegado ? 'Mostrar panel' : 'Ocultar panel'}
              onClick={() => setPlegado(!plegado)}
            >
              <Icono nombre={plegado ? 'subir' : 'bajar'} />
            </button>
            {paso.listo && <p className="ayuda">{paso.explicacion}</p>}
          </div>

          <div className="panel-contenido">

          {!paso.listo && <PasoProximamente paso={paso} />}

          {pasoId === 'puntos' && (
            <>
              <label className="boton-archivo boton-principal">
                Abrir archivo de puntos (.csv o .txt)
                <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={alElegirArchivo} />
              </label>
              <button type="button" onClick={() => cargarTexto('levantamiento-ejemplo.csv', csvEjemplo)}>
                Cargar ejemplo
              </button>
              {hayRecuperable && (
                <button type="button" onClick={recuperar}>Recuperar último trabajo</button>
              )}
              <p className="ayuda">Columnas: P, N, E, Z, D (número, norte, este, cota, descripción).</p>

              <label className="opcion">
                <input type="checkbox" checked={etiquetas} onChange={(e) => setEtiquetas(e.target.checked)} />
                Mostrar número y cota en cada punto
              </label>
              <p className="ayuda">Toca un punto para ver toda su información.</p>

              {nombreArchivo && (
                <div className="resumen">
                  <p><strong>{nombreArchivo}</strong></p>
                  <p>Puntos leídos: <strong>{puntos.length}</strong></p>
                  {lim && (
                    <p>
                      Norte: {fmt(lim.min.n)} – {fmt(lim.max.n)}<br />
                      Este: {fmt(lim.min.e)} – {fmt(lim.max.e)}<br />
                      Cota: {fmt(lim.min.z)} – {fmt(lim.max.z)}
                    </p>
                  )}
                </div>
              )}

              {errores.length > 0 && (
                <div className="errores">
                  <p><strong>{errores.length} línea(s) con problemas:</strong></p>
                  <ul>
                    {errores.slice(0, 50).map((e) => (
                      <li key={e.linea}>Línea {e.linea}: {e.motivo}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {pasoId === 'superficie' && (
            <PanelSuperficie
              tin={tin} opciones={optSuperficie} alCambiar={setOptSuperficie}
              irAPuntos={() => elegirPaso('puntos')}
              capasConLineas={capasConLineas} capas={dibujo.capas}
              irADibujo={() => elegirPaso('dibujo')}
            />
          )}

          {pasoId === 'curvas' && (
            <PanelCurvas
              curvas={curvas} total={hayTIN ? cuantasCurvas(tin, optCurvas.intervalo) : 0}
              opciones={optCurvas} alCambiar={setOptCurvas}
              irASuperficie={() => elegirPaso('superficie')}
            />
          )}

          {pasoId === 'corte' && (
            <PanelVolumen
              resultado={volumen} equilibrio={equilibrio}
              rangoZ={hayTIN && lim ? { min: lim.min.z, max: lim.max.z } : null}
              opciones={optVolumen} alCambiar={setOptVolumen}
              irASuperficie={() => elegirPaso('superficie')}
              infoArea={soloArea ? infoArea : null} objetos={objetosArea} alDibujarArea={dibujarArea}
            />
          )}

          {pasoId === 'dibujo' && (
            <>
              <p className="ayuda">Elige una herramienta en la barra sobre el plano: Dibujar, Editar (desplazar, copiar, recortar, equidistancia, borrar) o Anotar (textos y cotas).</p>
              <label className="campo">
                Altura de textos y cotas (m)
                <input
                  type="number" inputMode="decimal" min="0.01" step="0.1" value={dibujo.alturaTexto}
                  onChange={(e) => { const v = Number(e.target.value); if (v > 0) dibujo.setAlturaTexto(v); }}
                />
              </label>
              <p className="ayuda">En un plano a escala 1:500, 1 m de altura se imprime de 2 mm.</p>
              {dibujo.entidades.length > 0 && (
                <p className="ayuda">Objetos dibujados: <strong>{dibujo.entidades.length}</strong></p>
              )}
              <PanelCapas dibujo={dibujo} />
            </>
          )}

          {pasoId === 'planos' && (
            <PanelPlanos
              opciones={optPlano} alCambiar={setOptPlano} plano={plano}
              hayCurvas={!!curvas?.length} alDescargar={descargarPDF}
            />
          )}

          <div className="panel-nav">
            {anterior ? (
              <button type="button" className="boton-texto" onClick={() => elegirPaso(anterior.id)}>
                <Icono nombre="atras" tam={16} /> {anterior.nombre}
              </button>
            ) : <span />}
            {siguiente && (
              <button type="button" onClick={() => elegirPaso(siguiente.id)}>
                {siguiente.nombre} <Icono nombre="flecha" tam={16} />
              </button>
            )}
          </div>
          </div>
        </aside>

        <main className="visor">
          <VisorPuntos
            puntos={puntos}
            etiquetas={etiquetas}
            seleccionado={seleccionado}
            // Mientras se dibuja, tocar un punto no abre la ficha (lo usa el imán).
            onSeleccionar={(i) => { if (!dibujo.comando && !marcarArea.activo) setSeleccionado(i); }}
            modo={modo}
            // Mientras se marca el área de corte y lleno, los toques van a ella.
            alTocarPlano={marcarArea.activo ? marcarArea.alTocarPlano : dibujo.alTocarPlano}
            alMoverPuntero={marcarArea.activo ? marcarArea.alMoverPuntero : dibujo.alMoverPuntero}
            alCrearEscena={(ctx) => { setEscenaCtx(ctx); return () => setEscenaCtx(null); }}
          />
          <CapaSuperficie
            ctx={escenaCtx} tin={tin}
            visible={optSuperficie.mostrar} malla={optSuperficie.malla}
          />
          <CapaCurvas
            ctx={escenaCtx} curvas={optCurvas.mostrar ? curvas : null} rotulos={optCurvas.rotulos}
            sobreSuperficie={optSuperficie.mostrar}
            tamano={lim ? Math.max(lim.max.e - lim.min.e, lim.max.n - lim.min.n, 1) : 100}
          />
          {/* Las zonas de corte y lleno solo se pintan en su paso. */}
          <CapaVolumen
            ctx={escenaCtx} piezas={pasoId === 'corte' && optVolumen.pintar ? piezas : null}
            cotaDiseno={cotaDiseno} plano={optVolumen.plano} limites={limPlano}
          />
          <CapaArea
            ctx={escenaCtx} tin={tin}
            area={pasoId === 'corte' && soloArea ? optVolumen.area : null}
            marcando={marcarArea.activo ? marcarArea : null}
          />
          {marcarArea.activo && <BarraArea marcar={marcarArea} />}
          <CapaDibujo
            ctx={escenaCtx}
            entidades={dibujo.visibles}
            capas={dibujo.capas}
            previa={dibujo.previa}
            referencia={dibujo.referencia}
            resaltadas={dibujo.resaltadas}
            // En 3D el dibujo va a la cota de cada vértice o a la del terreno (TIN).
            puntos={puntos}
            tin={tin}
          />
          {/* En el paso Planos se ve la hoja tal como sale en el PDF. */}
          {pasoId === 'planos' && <VistaPlano plano={plano} />}
          {/* Las herramientas de dibujo solo aparecen en el paso "Dibujo". */}
          {pasoId === 'dibujo' && <BarraDibujo dibujo={dibujo} alElegirHerramienta={elegirHerramienta} />}
          <div className="selector-vista" role="group" aria-label="Tipo de vista">
            <button type="button" aria-pressed={modo === '2d'} onClick={() => cambiarModo('2d')}>2D</button>
            <button type="button" aria-pressed={modo === '3d'} onClick={() => cambiarModo('3d')}>3D</button>
          </div>
          {avisoArchivo && (
            <div className="aviso" role="status">
              {avisoArchivo}
              <button type="button" onClick={() => setAvisoArchivo(null)} aria-label="Cerrar aviso">×</button>
            </div>
          )}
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
    </div>
  );
}
