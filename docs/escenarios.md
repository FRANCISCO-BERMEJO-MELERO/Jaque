# Cómo ampliar los escenarios

Todo son datos y funciones de `src/scene/`. Las opciones nuevas aparecen solas en «Personalización».

## Un escenario

Se añade a `ARENAS`, en `arenas.ts`. **Siempre al final:** la semilla del decorado es la posición en la lista, y ponerlo en medio recolocaría los siguientes.

| Campo | Qué es |
| --- | --- |
| `name`, `note` | Lo que se lee en «Personalización» |
| `opening` | Opcional. `line` son las jugadas que lo activan y `rest`, cómo sigue la muestra del menú. En notación inglesa |
| `light` | Dirección, color y fuerza del sol, cielo, suelo, niebla y exposición |
| `fog` | A qué distancia empieza y acaba la niebla |
| `height` | Altura del terreno en cada punto |
| `ground`, `groundFinish` | Color y acabado del suelo |
| `liquid` | Opcional. `kind` 1 es lava, 2 es un mar de nubes; 0 y 3 son agua, y el 3 refleja la aurora |
| `caustic` | Opcional. Luz que baila en el suelo, como bajo el agua |
| `motes` | Partículas del aire: pétalos, nieve, luciérnagas… |
| `tiles`, `figures` | Las que trae de fábrica |
| `build` | Coloca el decorado |

En `build` se recibe un `Kit`:

- `kit.put(x, z, construir)` apoya un objeto en el terreno.
- `kit.scatter(cuántos, opciones, construir)` los reparte sin pisarse. Con `tall: true` los aleja del tablero.
- `kit.move(construir, movimiento)` añade algo que se mueve; `movimiento` recibe el tiempo y devuelve su postura.
- `kit.b` es el `Builder`, con las formas básicas: caja, bola, cono, torno, tubo…

`podium` hace el estrado del tablero, `path` un camino, y `props.ts` tiene árboles, casas, columnas, antorchas y demás. El suelo bajo el tablero tiene que quedar en -0,45: `around` lo aplana y lo funde con el terreno.

Conviene saber:

- **Nada alto pegado al tablero.** Se mira desde los dos lados, así que lo que no molesta a las blancas puede tapar a las negras.
- Solo iluminan las ocho llamas más cercanas al tablero.
- Falta una miniatura: una captura de 600 × 375 de la muestra de «Personalización», sin el panel, en `thumbs/`, con el nombre de la clave (`selva.jpg`).
- Si dos escenarios encajan con la partida, gana la última apertura reconocida.

Para terminar, hay que verlo desde los dos lados y desde arriba, con las tres luces y en tamaño de móvil.

## Losetas

Se añaden a `TILES` con un nombre, un dibujo y tres colores: casilla clara, casilla oscura y detalle (vetas, grietas o musgo).

| Dibujo | Aspecto |
| --- | --- |
| 0 | Barro esmaltado |
| 1 | Mármol con vetas |
| 2 | Roca con grietas |
| 3 | Hielo |
| 4 | Madera |
| 5 | Piedra gastada con musgo |
| 6 | Arena ondulada |
| 7 | Cristal |

Un dibujo nuevo se programa en `shaders.ts`, donde se compara `uTile`. Las casillas claras y las oscuras tienen que distinguirse con las tres luces.

## Figuras

`FIGURES` define los materiales: color, vetas, brillo, luz propia y metal de los detalles. Los tipos son 0 liso, 1 con vetas, 2 madera y 3 con grietas. Los dos bandos tienen que distinguirse también de las losetas; el contorno ayuda, pero no arregla dos colores iguales.

La forma es común a todos los juegos y está en `tools/sculptures.ts`. Lo que distingue a cada figura es el remate: conviene exagerarlo y mirarlo a tamaño de móvil. Si crecen, el rey y la dama vuelven a taparse con los peones. Después de cambiarla: `npm run figures` y volver a arrancar.

## Luces

Se añaden a `HOURS`. El color del botón está en `settings.ts`, en el panel «tablero», y también hay que ponerlo.

## Efectos

1. Añade la clave a su tipo y a su lista en `effects.ts`, con el nombre y la descripción que se leen.
2. Prográmalo en `stage.ts`: mover en `#travel`, capturar en `#take` y el mate en `finish`.

En las capturas, el último `else` es «Derribo»: el efecto nuevo va antes. Las animaciones usan `#tween`, que respeta la cámara lenta, el toque para acelerar y la preferencia de menos movimiento.
