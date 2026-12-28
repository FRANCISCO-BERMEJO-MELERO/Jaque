# Cómo está hecho

TypeScript sin bibliotecas de interfaz ni de 3D. La única dependencia de ejecución es Stockfish. El porqué de cada decisión está en [PROYECTO.md](../PROYECTO.md).

## Mapa

| Carpeta | Qué contiene | De qué depende |
| --- | --- | --- |
| `src/rules/` | Reglas del ajedrez, FEN, SAN y PGN | De nada |
| `src/engine/` | Stockfish, el rival y las pistas | De nada |
| `src/review/` | Valora las jugadas y las explica | `rules` y `engine` |
| `src/openings/` | El catálogo de aperturas y las fichas de estudio | `rules` |
| `src/endings/` | Los finales que se practican | `rules` |
| `src/games/` | Lo que se guarda, el repaso espaciado y las cuentas del progreso | `rules`, y los tipos `Level` de `engine` y `Mark` de `review` |
| `src/scene/` | El tablero 3D | `rules` |
| `src/ui/` | Menú, partida, repetición y personalización | De todas las anteriores |
| `tools/` | Lo que se genera antes de compilar | `scene` |

La interfaz no repite reglas: se las pide a `rules`. El escenario no sabe de partidas, turnos ni guardado: la interfaz le dice qué enseñar. Lo específico de Stockfish no sale de `engine`, porque se va a sustituir.

## Qué pasa al jugar

1. `Stage` detecta el toque, comprueba con `legalMoves` que la jugada es legal y avisa a la interfaz. Al coronar entrega las cuatro jugadas posibles y la interfaz pregunta cuál.
2. `play`, en `main.ts`, la aplica en `Game`, actualiza el marcador y la guarda. No espera a la animación: si se cierra la página en ese momento, la jugada ya se ha enviado a guardar.
3. `stage.play` la anima, con los planos de cine si toca.
4. Si la partida ha terminado, se muestra el final. Si no, se cambia de escenario cuando se reconoce una apertura y la cámara se sienta detrás de quien juega.
5. Contra la máquina, `think` pide la respuesta. Espera al menos 0,7 segundos y a que acabe la cámara, y vuelve al paso 2.

**Cancelar.** `turn`, en `main.ts`, es un contador que cambia al jugar, deshacer o salir. Todo lo que espera guarda el valor que tenía al empezar y, si ha cambiado, no sigue. `Stage` hace lo mismo con `#run`. Cualquier función nueva con `await` necesita esa comprobación.

## Reglas: `src/rules/index.ts`

| Función | Para qué sirve |
| --- | --- |
| `new Game(fen?)` | Partida nueva, desde la posición inicial o desde cualquier otra |
| `game.play(move)`, `game.undo()` | Jugar y deshacer; una jugada ilegal lanza un error |
| `game.status` | En juego, jaque mate o tablas, con el motivo |
| `game.notation('es')` | Las jugadas en notación española (`Cf3`) |
| `Game.replay(sans, fen?)` | Reconstruye una partida a partir de sus jugadas en notación inglesa |
| `legalMoves(position, from?)` | Jugadas legales, para marcarlas en el tablero |
| `parseFen`, `formatFen` | Leer y escribir posiciones |
| `parseSan`, `toSan`, `parseUci`, `toUci` | Notación habitual y la que entiende Stockfish |
| `parsePgn`, `formatPgn` | Leer y escribir una partida en PGN |
| `positionKey(position)` | Clave que no depende del orden de jugadas, para reconocer aperturas |

- Las posiciones son inmutables. Las casillas van de 0 (a1) a 63 (h8).
- Se guarda en notación inglesa, que es la del PGN, y se muestra en española. `parseSan` solo lee la inglesa.
- La triple repetición y las 50 jugadas terminan la partida sin que nadie las reclame. `Game.replay` y `parsePgn` sí permiten continuar, porque hay partidas reales que lo hacen.

## Motor: `src/engine/`

`new Stockfish(createWorker).analyse(petición, señal?)` devuelve las mejores jugadas con su valoración, desde el punto de vista de quien mueve. Atiende las peticiones de una en una y se cancela con un `AbortSignal`. Si el worker falla, se descarta, y la petición siguiente crea otro.

`rivalMove(motor, nivel, posición, señal?)` devuelve la respuesta del rival y `hint(motor, posición, señal?)`, la mejor jugada tras 0,6 segundos.

Cada nivel, en `LEVELS`, tiene tres ajustes:

| Ajuste | Qué cambia |
| --- | --- |
| `depth` | Cuántas medias jugadas mira Stockfish |
| `temperature` | Cuánto se reparte la elección entre jugadas peores; con 0 juega siempre la mejor |
| `maxLoss` | Lo máximo que puede perder en una jugada, en centésimas de peón |

En las ocho primeras medias jugadas también el nivel máximo varía un poco, para no repetir siempre la misma partida.

**Estudio.** `study.ts` guarda en `localStorage`, con la clave `jaque-estudio`, las líneas del repaso y los finales superados. Los días son textos como «2026-01-31», en la hora local, y se comparan como textos. `DELAYS` son los plazos.

**Progreso.** `progress.ts` cuenta resultados y errores a partir de las partidas. Solo entran las jugadas contra la máquina desde la posición inicial y, para los errores, las valoradas enteras con diez jugadas propias o más.

**Copias.** `transfer.ts` escribe el PGN y la copia en JSON, y la lee. `readBackup` no se fía del fichero: solo copia los campos que conoce y descarta las partidas que no se pueden repetir. `merge` junta las listas por `id`: si una partida está en las dos, manda la que llegó más lejos y se conservan sus valoraciones y ejercicios. Lo estudiado viaja en la misma copia y lo junta `mergeStudy`: de cada línea queda la repasada más recientemente. Un campo nuevo de `SavedGame` hay que añadirlo a `readGame`, o se perderá al importar.

## Valoración: `src/review/`

`new Reviewer(motor, partida, posiciónInicial, señal).judge(n)` valora la jugada número `n` y devuelve un `Mark`: categoría, comentario, probabilidad de ganar de las blancas, puntos perdidos y la jugada mejor. Trabaja con una copia de la partida y analiza cada posición una sola vez.

- **`review.ts`** decide la categoría. Los límites están en `LIMITS`, en puntos de probabilidad perdidos. Por encima del último se repite el análisis con cuatro veces más tiempo, y si no se confirma queda como `doubtful`. Permitir un mate en tres o menos es siempre un error, aunque la partida ya estuviera perdida: ahí la probabilidad apenas se mueve.
- **`reasons.ts`** busca el motivo: `whyBad` y `whyGood`. Cada uno se demuestra con las reglas sobre la línea del motor; si no se puede, devuelven `null` y solo se dice qué jugada era mejor. Para añadir otro hace falta una posición en `test/review.test.ts` en la que se cumpla y otra parecida en la que no.

- **`drills.ts`** saca los ejercicios de las partidas valoradas: los errores propios contra la máquina, sin repetir posiciones. Lo resuelto se anota en `solved`, dentro de la partida de la que salió.

En `main.ts`, `rate` valora la jugada recién hecha si la partida es `rated`, y `review`, las que falten de una terminada. Las dos usan `judging`, aparte de `search`, porque la respuesta del rival no debe cancelarlas; `leave` sí las cancela. `rate` se pide antes que la respuesta, y el motor atiende en orden. Mientras `review` avanza no se rehace la lista de jugadas: se añade cada signo en su sitio, para no comerse los toques.

## Aperturas: `src/openings/`

- **`lines.ts`** son las 3865 líneas de Lichess con la probabilidad de ganar de las blancas. Lo genera `tools/openings.ts`, que las valora con Stockfish completo.
- **`names.ts`** traduce los nombres. Las familias que no siguen la regla general están en `FAMILIES`; de las variantes solo se traducen las palabras corrientes.
- **`catalog.ts`** reconoce posiciones, no órdenes de jugadas: guarda las claves de `positionKey` de todas las líneas. Construirlo tarda unas décimas, así que `loadCatalog`, en `main.ts`, lo carga la primera vez que hace falta y en un fichero aparte.

- **`sheets.ts`** son las fichas. Las líneas se escriben en la notación inglesa que da `Game.notation('en')`, porque el repaso compara los textos; `test/study.test.ts` lo comprueba. Antes de añadir una hay que valorarla con Stockfish: las líneas acaban igualadas, y los errores típicos, con al menos un peón de desventaja para quien se equivoca.

`explorer.ts` pinta la pantalla: `view` es lo que se mira y `browse` lo cambia según el botón. `practice.ts` es la lección que repite una línea; con `review` se juega de memoria y anota el resultado.

## Finales: `src/endings/`

`endings.ts` tiene las posiciones y `ui/ending.ts`, la lección. La máquina juega siempre la mejor defensa. Tras cada jugada, `isLost` decide con su valoración si se ha escapado el resultado, y lo confirma con cuatro veces más tiempo antes de decirlo. En 480 posiciones de rey y peón contra rey, comparadas con la solución exacta, acertó todas.

## Escenario: `src/scene/`

- **`stage.ts`**, el tablero jugable:

  | Método | Para qué sirve |
  | --- | --- |
  | `set` | Coloca una posición de golpe |
  | `play` | Anima una jugada |
  | `go` | Pasa a otra posición sin efectos: deshacer y repetir |
  | `sit` | Sienta la cámara detrás de un color. Mover o cambiar de posición corta el viaje |
  | `face` | Lo mismo, pero de golpe |
  | `arrive`, `wander` | Entrada de la partida y vueltas de la muestra de «Personalizar» |
  | `view` | Cambia entre perspectiva y desde arriba |
  | `hint` | Señala la pista |
  | `finish` | Anima el mate |

- **`renderer.ts`** y **`shaders.ts`**, el dibujado en WebGL 2.
- **`arenas.ts`**, los escenarios y los juegos de losetas, figuras y luces. **`props.ts`** tiene los objetos de decorado y **`builder.ts`**, las formas con las que se hacen.
- **`flat.ts`**, los dibujos de las figuras planas: en una textura para la vista desde arriba y como símbolos de SVG para la interfaz.
- **`effects.ts`**, los nombres de los efectos y de los modos de cámara.
- **`origins.ts`**, de dónde sale cada figura entre dos posiciones. Compara posiciones y no jugadas, así que sirve también para deshacer.

**Coordenadas.** Cada casilla mide 1. El centro del tablero es el origen, `y` va hacia arriba y las blancas se sientan en la `z` positiva: a1 está en `x = -3,5`, `z = 3,5`.

**Cada fotograma.** Primero las sombras: las del decorado se calculan una vez y las de lo que se mueve, solo si algo ha cambiado de sitio. Después la escena, el líquido y las partículas. Al final, el resplandor, el ajuste de color y el suavizado de los bordes (FXAA).

**Que se vean lisas.** Tres cosas lo consiguen, y conviene no perderlas:

- `polygon`, en `tools/sculptures.ts`, redondea los cantos del perfil y `carve`, los de lo que se recorta. Una arista viva no coincide con la rejilla de `sculpt` y sale con dientes.
- En las figuras, `aCol.r` no dice si un vértice es de latón, sino lo cerca que está del borde. El corte se hace por píxel, en `WORLD_FRAGMENT`.
- `Builder.grid` funde las caras vecinas en una curva, salvo si forman arista (`CREASE`). `flat` deja todas las caras planas, como en los cristales, y `soft` las funde todas, como en rocas, copas y terreno.

**Que se reconozcan las figuras.** En la partida miden unos cincuenta píxeles, así que hay tres ayudas:

- Un contorno, oscuro en las blancas y claro en las negras (`INK`). Es la misma malla algo más grande, de la que solo se dibuja la cara de atrás. La figura elegida lo lleva dorado. Va empujado un poco hacia el fondo (`polygonOffset`) para que no asome a puntos por los pliegues.
- La inclinación de la cámara, `PITCH.seat`, y la altura de las figuras. Van juntas: el rey y la dama no deben llegar a los peones de delante en la posición inicial.
- `#stand` recuesta un poco las figuras hacia el fondo cuando la cámara está alta. Así enseñan el perfil y no la coronilla. Solo cambia el dibujo: `Stage` no lo sabe.

Desde arriba no hay figuras 3D: `#drawFlats` pinta las planas de `flat.ts` encima de la imagen final, con toda la resolución. `Stage` tampoco lo sabe, así que se mueven con las mismas animaciones. El caballo del icono, `public/icon.svg`, es el de `flat.ts`.

**Dos relojes.** `#clock` mueve las figuras y lo frena la cámara lenta. `#real` mueve la cámara y no se frena. Tocar durante un plano acelera los dos.

**Rendimiento.** Lo caro es la luz de cada píxel, así que se evita calcular lo que no se va a ver:

- La escena se dibuja de delante hacia atrás: figuras, tablero, decorado y, al final, el terreno.
- No se dibujan las caras de atrás. `Builder.grid` orienta los cuerpos cerrados y duplica las caras de láminas y tubos abiertos, que se ven por los dos lados. `oneSided` lo evita en el terreno y el líquido.
- Lo que la niebla tapa del todo no se ilumina.
- `simplify`, en `tools/prepare.ts`, quita de las figuras los triángulos que no aportan forma. `BEND` dice cuánto. Un lado corto que gira mucho no se toca: está en una ranura.

Si los fotogramas tardan más de 20 ms de forma continuada, `quality` baja la resolución de la escena por pasos, hasta algo más de la mitad. El lienzo no cambia de tamaño: la ampliación se hace en `FINAL_FRAGMENT`, que afina el detalle y suaviza los bordes. Si la hiciera el navegador, se verían los píxeles. Cuando va bien un rato, prueba a subirla; cada bajada dobla la espera. En pantallas de más de 110 Hz se dibuja uno de cada dos fotogramas.

## Partidas: `src/games/`

`record.ts` define `SavedGame` y calcula el resultado y cuántas jugadas retira «Deshacer». `store.ts` guarda en IndexedDB: base `jaque`, versión 1, almacén `games`, con `id` como clave.

Solo se guardan la posición inicial y las jugadas; el resto se reconstruye con `Game.replay`. Si se añade un campo a `SavedGame`, las partidas antiguas no lo tendrán: tiene que ser opcional o hay que subir la versión de la base y convertirlas.

La personalización, los nombres y el último nivel van aparte, en `localStorage`, con la clave `jaque-ajustes`. Un valor que ya no exista se ignora y queda el de fábrica.

## Interfaz: `src/ui/`

- **`main.ts`**: las pantallas y el flujo de la partida. `data-screen` y `data-mode`, en `<body>`, deciden qué se ve; el resto lo hace `styles.css`. Los botones llevan `data-go` con el nombre de su acción.
- **`settings.ts`**: las opciones y sus paneles.
- **`openings.ts`**: reconoce la apertura de cada escenario.
- **`material.ts`** y **`pieces.ts`**: capturas, ventaja y nombres de las figuras.

Los nombres los escribe quien juega: al meterlos en el HTML hay que pasarlos por `escape`.

- **`styles.css`**: paneles azul noche, rojo para la acción principal y dorado para lo elegido o lo que está a medias. Sobre el dorado la letra va oscura (`--night`). Los botones van en mayúsculas, menos los que llevan jugadas. Todos los botones salen de una sola regla, al principio del archivo: para uno nuevo, añade ahí su contenedor. `--drop` es el borde de los paneles que flotan sobre la escena y `--sheet`, el de las tarjetas de dentro.

La cabecera de cada pantalla la pone `drawer`, con el título y la ilustración de la ficha del menú que lleva a ella (`ENTRIES`).

**Las lecciones.** Lo que se practica en el tablero sin ser una partida cumple `Lesson`, en `lessons.ts`: dice qué texto, botones y casillas enseñar y si se puede mover, y recibe las jugadas y los botones pulsados. `teach` la pone en el tablero sobre una partida que no se guarda, y `settle` deja el tablero como diga la lección. Al salir se cancela `table.signal`: hay que mirarlo después de cada espera.

**El menú.** Las fichas (`#shelf`) y las ilustraciones (`#cover`) salen de `portada.ts`. `openMenu` lee las partidas y prepara lo que se cuenta de cada opción; `pick` elige una y cambia la ilustración, y `offerHtml` escribe su texto y sus botones. El formulario de partida nueva lo dibuja `renderNew` a partir de `settings`, que recuerda lo elegido.

La opción «Seguir» no tiene ilustración: deja ver el tablero en 3D con la partida a medias. En las demás, y en las pantallas con diagrama (`#diagram`, que pinta `picture`), `stage.resting` detiene el dibujo del tablero: no gasta batería y no pasa el tiempo.

En una ventana ancha y baja, como la de un portátil con la pantalla ampliada, el formulario de «Jugar» es lo que primero deja de caber, y las fichas lo tapan. Por eso se aprieta por debajo de 50rem y de 38rem de alto. Si le añades algo, mira que el botón se vea a 1366 × 650 y a 1100 × 500.

El rótulo está en `index.html`: el caballo de `flat.ts` y el nombre escrito con la letra de la aplicación.

Los dibujos de los botones son símbolos SVG al principio de `index.html`; se piden con `iconHtml`. Con un panel lateral abierto, el lienzo se encoge para que el tablero no quede tapado.

## Archivos generados

| Archivo | Quién lo genera | ¿En el repositorio? |
| --- | --- | --- |
| `src/openings/lines.ts` | `node tools/openings.ts carpeta`, a mano y solo si cambia el catálogo | Sí |
| `public/figures.bin` | `tools/prepare.ts`, antes de `dev` y `build`, si ha cambiado su código | No |
| `public/stockfish/` | `tools/prepare.ts`, desde `node_modules` | No |
| `src/scene/thumbs/*.jpg` | A mano: capturas de 600 × 375 de la muestra de «Personalizar», sin el panel | Sí |
| `src/ui/covers/*.webp` | A mano, desde `/tools/covers/` con `npm run dev`; las escenas están en `tools/covers/covers.ts` | Sí |
| `public/icon.png` y `icon-192.png` | A mano: `public/icon.svg` a 512 y a 192 píxeles | Sí |
| `public/fonts/` | Barlow y Barlow Condensed, copiadas de los paquetes `@fontsource` con su licencia, `OFL.txt` | Sí |
| `sw.js` | `vite.config.ts`, al compilar | No |

La forma de las figuras está en `tools/sculptures.ts`. Si cambia, hay que repetir las miniaturas de los escenarios y las ilustraciones del menú.

**Ilustraciones del menú.** Hay dos por opción: apaisada y vertical (`-tall`). La página muestra un enlace por imagen. Guárdalas en otra carpeta y cópialas todas juntas al acabar: cada archivo nuevo en `src/` recarga la página.

**Sin conexión.** El service worker guarda todos los archivos en la primera visita. Solo se registra en la versión compilada. La página se pide a la red para recibir las novedades; lo demás sale de lo guardado.

## Pruebas

`npm test` las ejecuta con Node, sin compilar. No dependen del azar ni de Stockfish: usan un `random` fijo y un worker simulado.

| Archivo | Qué comprueba |
| --- | --- |
| `perft.test.ts` | El número de jugadas legales, contra recuentos publicados |
| `rules.test.ts`, `pgn.test.ts` | Finales, enroque, notación, FEN y PGN |
| `rival.test.ts` | Elección de jugada, cancelación y fallo de arranque |
| `games.test.ts` | Guardar, reabrir y deshacer |
| `review.test.ts` | Categorías, motivos y ejercicios |
| `openings.test.ts` | Catálogo, búsqueda, traducción y práctica de una línea |
| `study.test.ts` | Plazos del repaso, fichas, finales y progreso |
| `transfer.test.ts` | PGN y copias |
| `layout.test.ts` | Qué figura va a cada casilla y qué se ha capturado |

El 3D, la cámara y la interfaz no tienen pruebas en el repositorio: se comprueban en el navegador, a tamaño de móvil y de ordenador.

## Sin comprobar y límites conocidos

- No se ha probado en un móvil real ni en Safari.
- No se han jugado partidas enteras contra cada nivel en la interfaz.
- En el ordenador de desarrollo, con la gráfica integrada a 1920 × 1080 y sin bajar la resolución, un fotograma cuesta 23 ms en el patio y 28 ms en la selva. Con la resolución más baja del ajuste automático son 13 y 15 ms.
- En perspectiva, el rey y la dama tapan un poco a una figura alta que tengan justo detrás.
