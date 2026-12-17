# App Topo

App web de modelado 2D/3D con importación de levantamientos topográficos.

## Estado

La app trabaja por pasos:

1. **Puntos**: cargar PNEZD desde .csv o .txt y verlos en 2D/3D.
2. **Superficie** TIN, 3. **Curvas de nivel**, 4. **Corte y lleno** (todo el terreno o un área).
5. **Dibujo**: línea, polilínea, círculo; edición (mover, copiar, recortar,
   equidistancia, borrar); textos y cotas; capas; DXF.
6. **Planos**: hoja con marco, rótulo, norte, escala gráfica y cuadrícula; descarga en PDF vectorial.

## Cómo usarla

Necesitas [Node.js](https://nodejs.org) 20 o más reciente.

```bash
npm install      # solo la primera vez
npm run dev      # abre http://localhost:5173
npm test         # corre las pruebas del lector de CSV
```

En la app, pulsa **Abrir CSV** y elige un archivo. Hay uno de prueba en
`ejemplos/levantamiento-ejemplo.csv` y otro en `ejemplos/estacion-total-ejemplo.txt` (el CSV tiene 400 puntos; la última línea tiene un
error a propósito para que veas cómo se reportan).

### Formato del archivo (.csv o .txt)

Una línea por punto: `P N E Z D` (número, norte, este, cota, descripción).

- Separador `,`, `;`, tabulador o espacios (se detecta solo). Con espacios,
  varios seguidos cuentan como uno, y la descripción puede tener espacios.
- Con `;`, tabulador o espacios se acepta coma decimal (`2600,75`), como guarda Excel en español.
- La primera línea puede ser un encabezado; se salta sola.
- Las líneas con errores no detienen la carga: se listan con su número de línea.

### Controles del visor

- Clic izquierdo + arrastrar: girar
- Clic derecho + arrastrar: desplazar
- Rueda: zoom

Los puntos se colorean por cota (azul bajo, rojo alto).

## Organización del código

```
src/
  core/   Datos y cálculos. Sin React ni Three.js. Se puede probar sin navegador.
    puntos.js        leerPNEZD(texto) y limites(puntos)
    tin.js, curvas.js, volumen.js, area.js   topografía
    dibujo/          entidades, comandos, edición (edicion.js), cotas de medida (acotar.js)
    plano.js         arma la hoja del plano (primitivas en mm)
    pdf.js           escribe el PDF a partir de esas primitivas
    *.test.js        pruebas
  ui/     Interfaz.
    App.jsx          pantalla principal
    VisorPuntos.jsx  visor 3D con Three.js
    dibujo/, planos/, superficie/, curvas/, volumen/   paneles y capas de cada paso
```

Regla: `ui/` puede usar `core/`, pero `core/` nunca importa nada de `ui/`.
Así el TIN, las curvas y el corte/lleno se agregan en `core/` sin tocar la interfaz.
