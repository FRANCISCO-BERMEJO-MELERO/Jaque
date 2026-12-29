# Cómo está hecho

TypeScript sin bibliotecas de interfaz. La única dependencia de ejecución es Stockfish. El porqué de cada decisión está en [PROYECTO.md](../PROYECTO.md).

## Mapa

| Carpeta | Qué contiene | De qué depende |
| --- | --- | --- |
| `src/rules/` | Reglas del ajedrez, FEN, SAN y PGN | De nada |
| `src/engine/` | Stockfish, el rival y las pistas | De nada |
| `src/review/` | Valora las jugadas y las explica | `rules` y `engine` |
| `src/challenges/` | Los retos y sus mundos | `rules` |
| `src/course/` | El curso: capítulos, lecciones y posiciones | `rules` |
| `src/openings/` | El catálogo de aperturas y las fichas de estudio | `rules` |
| `src/endings/` | Los finales que se practican | `rules` |
| `src/games/` | Lo que se guarda, el repaso espaciado y las cuentas del progreso | `rules`, y los tipos `Level` de `engine` y `Mark` de `review` |
| `src/board/` | El tablero y las figuras | `rules` |
| `src/ui/` | Menú, partida, repetición y personalización | De todas las anteriores |
| `tools/` | Lo que se genera antes de compilar | De nada |

La interfaz no repite reglas: se las pide a `rules`. El tablero no sabe de partidas, turnos ni guardado: la interfaz le dice qué enseñar. Lo específico de Stockfish no sale de `engine`, porque se va a sustituir.

## Qué pasa al jugar

1. `Board` detecta el toque, comprueba con `legalMoves` que la jugada es legal y avisa a la interfaz. Al coronar entrega las cuatro jugadas posibles y la interfaz pregunta cuál.
2. `play`, en `main.ts`, la aplica en `Game`, actualiza el marcador y la guarda. No espera a la animación: si se cierra la página en ese momento, la jugada ya se ha enviado a guardar.
3. `board.play` la anima.
4. Si la partida ha terminado, se muestra el final. Si no, entre dos, el tablero gira hacia quien mueve.
5. Contra la máquina, `think` pide la respuesta. Espera al menos 0,7 segundos y vuelve al paso 2.

**Cancelar.** `turn`, en `main.ts`, es un contador que cambia al jugar, deshacer o salir. Todo lo que espera guarda el valor que tenía al empezar y, si ha cambiado, no sigue. `Board` hace lo mismo con `#run`. Cualquier función nueva con `await` necesita esa comprobación.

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

**Estudio.** `study.ts` guarda en `localStorage`, con la clave `jaque-estudio`, las líneas del repaso, los finales superados, las estrellas de los retos, las lecciones y los capítulos del curso y lo marcado como aprendido, que se identifica por sus jugadas (`learnedKey`) para que no dependa de la traducción del nombre. Los días son textos como «2026-01-31», en la hora local, y se comparan como textos. `DELAYS` son los plazos.

**Progreso.** `progress.ts` cuenta resultados y errores a partir de las partidas. Solo entran las jugadas contra la máquina desde la posición inicial y, para los errores, las valoradas enteras con diez jugadas propias o más.

**Copias.** `transfer.ts` escribe el PGN y la copia en JSON, y la lee. `readBackup` no se fía del fichero: solo copia los campos que conoce y descarta las partidas que no se pueden repetir. `merge` junta las listas por `id`: si una partida está en las dos, manda la que llegó más lejos y se conservan sus valoraciones y ejercicios. Lo estudiado viaja en la misma copia y lo junta `mergeStudy`: de cada línea queda la repasada más recientemente, y lo aprendido en cualquiera de los dos cuenta como aprendido. De cada reto queda la mejor nota y, de cada capítulo, el último repaso. Un campo nuevo de `SavedGame` hay que añadirlo a `readGame`, o se perderá al importar.

## Valoración: `src/review/`

**`topics.ts`** dice qué capítulo del curso trata de cada error. Lo saca del comentario guardado, para que valga con partidas ya valoradas: si se cambia una frase de `whyBad`, hay que mirar `TOPICS`.

`new Reviewer(motor, partida, posiciónInicial, señal).judge(n)` valora la jugada número `n` y devuelve un `Mark`: categoría, comentario, probabilidad de ganar de las blancas, puntos perdidos y la jugada mejor. Trabaja con una copia de la partida y analiza cada posición una sola vez.

- **`review.ts`** decide la categoría. Los límites están en `LIMITS`, en puntos de probabilidad perdidos. Por encima del último se repite el análisis con cuatro veces más tiempo, y si no se confirma queda como `doubtful`. Permitir un mate en tres o menos es siempre un error, aunque la partida ya estuviera perdida: ahí la probabilidad apenas se mueve.
- **`settle`**, en `review.ts`, deja en `neutral` lo que no se puede juzgar porque la partida ya está decidida. `listGames` la pasa también al leer, para corregir las partidas valoradas antes. La diferencia en peones no sirve para afinar ahí: de 25 pérdidas grandes que Stockfish ligero vio dos veces, el completo solo confirmó 16.
- **`reasons.ts`** busca el motivo: `whyBad` y `whyGood`. Cada uno se demuestra con las reglas sobre la línea del motor; si no se puede, devuelven `null` y solo se dice qué jugada era mejor. `haul` sigue la línea y cuenta el material: solo habla de una pérdida si dura hasta donde llega la línea. Para añadir otro hace falta una posición en `test/review.test.ts` en la que se cumpla y otra parecida en la que no.

- **`drills.ts`** saca los ejercicios de las partidas valoradas: los errores propios contra la máquina, sin repetir posiciones. Lo resuelto se anota en `solved`, dentro de la partida de la que salió.

En `main.ts`, `rate` valora la jugada recién hecha si la partida es `rated`, y `review`, las que falten de una terminada. Las dos usan `judging`, aparte de `search`, porque la respuesta del rival no debe cancelarlas; `leave` sí las cancela. `rate` se pide antes que la respuesta, y el motor atiende en orden. Mientras `review` avanza no se rehace la lista de jugadas: se añade cada signo en su sitio, para no comerse los toques.

## Aperturas: `src/openings/`

- **`lines.ts`** son las 3865 líneas de Lichess con la probabilidad de ganar de las blancas. Lo genera `tools/openings.ts`, que las valora con Stockfish completo.
- **`names.ts`** traduce los nombres. Las familias que no siguen la regla general están en `FAMILIES`; de las variantes solo se traducen las palabras corrientes.
- **`catalog.ts`** reconoce posiciones, no órdenes de jugadas: guarda las claves de `positionKey` de todas las líneas. Construirlo tarda unas décimas, así que `loadCatalog`, en `main.ts`, lo carga la primera vez que hace falta y en un fichero aparte. `families` junta las líneas en 125 aperturas a partir de lo que dice `parts` de cada nombre: el gambito de rey, el aceptado y el rehusado son una sola.

- **`sheets.ts`** son las fichas. Las líneas se escriben en la notación inglesa que da `Game.notation('en')`, porque el repaso compara los textos; `test/study.test.ts` lo comprueba. Antes de añadir una hay que valorarla con Stockfish: las líneas acaban igualadas, y los errores típicos, con al menos un peón de desventaja para quien se equivoca.

`explorer.ts` pinta la pantalla: `view` es lo que se mira y `browse` lo cambia según el botón. `practice.ts` es la lección que repite una línea; con `review` se juega de memoria y anota el resultado.

## Retos: `src/challenges/`

- **`levels.ts`** son los 120 problemas, elegidos de la base de Lichess por `tools/challenges.ts` según el tema y la dificultad de cada mundo. La posición es la de antes de que mueva el rival.
- **`challenges.ts`** tiene los mundos y las cuentas: cuál toca, cuáles están abiertos y cuántas estrellas se ganan.

`ui/challenge.ts` es la lección. No usa Stockfish: compara con la solución, que en estos problemas es única, y acepta además cualquier mate. `ui/map.ts` pinta el camino. Las estrellas se guardan por el identificador de Lichess, así que cambiar los retos de sitio no las pierde, pero sustituir uno sí.

## Curso: `src/course/`

- **`course.ts`** tiene los tipos, el temario (`PLAN`) y las cuentas: qué está abierto, dónde está cada peón y qué toca. Cada columna es una lista de `Content` en `WRITTEN`, en orden.
- **`basics.ts`** es la primera fila, y hay un fichero por columna (`mates.ts`, `tactics.ts`, `attack.ts`…) con sus textos y demostraciones. `build.ts` les pone las posiciones.
- **`positions.ts`** son las posiciones de Lichess. Las elige `tools/course.ts`; cada regla de `tools/course-rules.ts` comprueba su motivo, porque las etiquetas solas no bastan para enseñar. Lo ya elegido no cambia al añadir una lección. Dentro de cada una van de fácil a difícil: las tres primeras son las que llevan ayuda.
- **`endgames.ts`** son posiciones con una sola jugada que conserva el resultado. Las busca `tools/endgames.ts` y las confirma la tabla de finales de Lichess.

Cada examen de las columnas tiene dieciocho posiciones y saca seis: `examTasks` y `reviewTasks` las reparten en tandas que no comparten ninguna, para que aprobar o repasar no sea recordar la respuesta. `main.ts` pasa a la siguiente tanda en cada intento.

Una posición (`Task`) se resuelve en pasos, propios y del rival alternados. Un paso puede ser una jugada concreta o una condición, como «cualquier jaque»; la lista está en el comentario de `Task`. `matches` da las jugadas que lo cumplen y `wayOn`, una con la que aún se puede llegar al final: así se detecta la que vale por sí sola pero cierra el camino.

Cuidado con las posiciones de un caballo o un alfil solos: son tablas y no se puede jugar. Por eso llevan un peón negro.

Las demostraciones hay que comprobarlas con Stockfish antes de añadirlas. Lo que más falla es el mate en la última fila.

`ui/course.ts` tiene la pantalla, `DemoLesson`, `TaskLesson` y `runRound`, que encadena las posiciones de una lección, un examen o un repaso. Los identificadores de los capítulos y el orden de sus lecciones son la clave con la que se guarda el progreso: no se cambian.

## Finales: `src/endings/`

`endings.ts` tiene las posiciones y `ui/ending.ts`, la lección. La máquina juega siempre la mejor defensa. Tras cada jugada, `isLost` decide con su valoración si se ha escapado el resultado, y lo confirma con cuatro veces más tiempo antes de decirlo. En 480 posiciones de rey y peón contra rey, comparadas con la solución exacta, acertó todas.

## Tablero: `src/board/`

- **`board.ts`**, el tablero. Hay uno solo, que comparten todas las pantallas:

  | Método | Para qué sirve |
  | --- | --- |
  | `set` | Coloca una posición de golpe |
  | `play` | Anima una jugada |
  | `go` | Pasa a otra posición llevando cada figura a su sitio: deshacer, repetir y mirar |
  | `turn`, `face` | Ponen abajo un color, girando o de golpe |
  | `hint` | Señala la pista |
  | `finish` | Anima el mate |
  | `active` | Si los toques cuentan; solo en la partida |

- **`drawings.ts`**, los dibujos de las figuras, como símbolos de SVG: con su color (`wq`, `bq`) o en silueta (`q`), que toma el color de donde se ponga.
- **`effects.ts`**, los nombres de los tableros y de las animaciones. Los colores de cada tablero están en `styles.css`, en `[data-board]`.
- **`origins.ts`**, de dónde sale cada figura entre dos posiciones. Compara posiciones y no jugadas, así que sirve también para deshacer.

**Cómo está montado.** Una rejilla de 64 casillas y, encima, una caja por figura colocada con `transform` en porcentajes. El tamaño lo decide la hoja de estilos y no hay que recalcular nada al cambiarlo. La caja (`box`) viaja; el dibujo que lleva dentro (`art`) salta, se inclina o se parte.

**Girar.** Medio giro deja las casillas claras y oscuras donde estaban, así que solo cambian las letras y el sitio de las figuras. `turn` coloca todo ya girado y anima el camino.

**Rendimiento.** Solo se animan `transform` y `opacity`, con `element.animate`. No hay ningún bucle: con el tablero quieto no se gasta nada. `#mark` solo toca las casillas que cambian.

**Cortar.** `#halt` cancela las animaciones, quita los trozos que quedaran y deja cada figura en su casilla. Todo lo que coloca otra posición empieza por ahí.

## Partidas: `src/games/`

`record.ts` define `SavedGame` y calcula el resultado y cuántas jugadas retira «Deshacer». `store.ts` guarda en IndexedDB: base `jaque`, versión 1, almacén `games`, con `id` como clave.

Solo se guardan la posición inicial y las jugadas; el resto se reconstruye con `Game.replay`. Si se añade un campo a `SavedGame`, las partidas antiguas no lo tendrán: tiene que ser opcional o hay que subir la versión de la base y convertirlas.

La personalización, los nombres y el último nivel van aparte, en `localStorage`, con la clave `jaque-ajustes`. Un valor que ya no exista se ignora y queda el de fábrica.

## Interfaz: `src/ui/`

- **`main.ts`**: las pantallas y el flujo de la partida. `data-screen`, `data-tone` y `data-mode`, en `<body>`, deciden qué se ve; el resto lo hace `styles.css`. Los botones llevan `data-go` con el nombre de su acción.
- **`settings.ts`**: las opciones y su pantalla.
- **`material.ts`** y **`pieces.ts`**: capturas, ventaja y nombres de las figuras.

Los nombres los escribe quien juega: al meterlos en el HTML hay que pasarlos por `escape`.

**Las mitades.** `#white`, `#black` y `#red` están siempre en la página. El negro y el rojo son paneles del tamaño de la pantalla que se corren con `transform` por encima del blanco. `--cut` es la frontera entre las dos mitades: cambiar de pantalla es cambiar `--cut`. Con la pantalla de pie se corre en vertical. `TONES`, en `main.ts`, dice el color de cada pantalla.

**Los colores.** Cada zona define `--bg`, `--fg`, `--rule` y `--soft`, al principio de `styles.css`, y lo de dentro solo usa esas cuatro. Así un mismo botón sirve en blanco, en negro y en rojo. Los botones salen también de una sola regla: para uno nuevo, añade ahí su contenedor.

**La partida.** `#plate-w` y `#plate-b` son los jugadores; `#mine` tiene el estado, la valoración y los mandos, y `#theirs`, las jugadas. En el ordenador, `data-own` dice en qué mitad van los mandos, y no cambia. En el móvil manda `data-near`, el color de abajo, que entre dos cambia en cada turno.

**Cambiar de pantalla.** `show` mide el tablero antes y después y lo anima de un sitio al otro. `drawer` escribe el contenido; si la pantalla es la misma, la cabecera no se toca.

**El menú.** `openMenu` lee las partidas y `renderMenu` escribe las opciones. `openHalf` abre una mitad. `renderNew` dibuja la partida nueva a partir de `settings`, que recuerda lo elegido.

Los selectores que buscan un botón con `data-half` deben decir `button`: `<body>` lleva el mismo atributo.

**Las lecciones.** Lo que se practica en el tablero sin ser una partida cumple `Lesson`, en `lessons.ts`: dice qué texto, botones y casillas enseñar y si se puede mover, y recibe las jugadas y los botones pulsados. `teach` la pone en el tablero sobre una partida que no se guarda, y `settle` deja el tablero como diga la lección. Al salir se cancela `table.signal`: hay que mirarlo después de cada espera.

Los dibujos de los botones son símbolos SVG al principio de `index.html`; se piden con `iconHtml`.

## Archivos generados

| Archivo | Quién lo genera | ¿En el repositorio? |
| --- | --- | --- |
| `src/openings/lines.ts` | `node tools/openings.ts carpeta`, a mano y solo si cambia el catálogo | Sí |
| `src/challenges/levels.ts` y `src/course/positions.ts` | `node tools/challenges.ts fichero` y `node tools/course.ts fichero`, a mano. El segundo tarda unos cuatro minutos si se eligen todas | Sí |
| `src/course/endgames.ts` | `node tools/endgames.ts`, a mano. Tarda más de media hora, porque la tabla limita las preguntas | Sí |
| `public/stockfish/` | `tools/prepare.ts`, desde `node_modules` | No |
| `public/icon.png` y `icon-192.png` | A mano: `public/icon.svg` a 512 y a 192 píxeles | Sí |
| `public/fonts/` | Barlow, copiada del paquete `@fontsource/barlow` con su licencia, `OFL.txt` | Sí |
| `sw.js` | `vite.config.ts`, al compilar | No |

**Sin conexión.** El service worker guarda todos los archivos en la primera visita. Solo se registra en la versión compilada. La página se pide a la red para recibir las novedades; lo demás sale de lo guardado.

**Publicación.** Cada `push` a `main` lanza `.github/workflows/pages.yml`, que pasa las pruebas, compila y publica `dist/` en GitHub Pages. Las rutas son relativas, así que funciona igual en una subcarpeta que en un subdominio propio.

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
| `challenges.test.ts` | Que los retos se puedan jugar y cumplan lo que dice su mundo, estrellas y orden |
| `course.test.ts` | Que cada posición del curso se resuelva, orden de los capítulos, exámenes y repaso |
| `study.test.ts` | Plazos del repaso, fichas, finales y progreso |
| `transfer.test.ts` | PGN y copias |
| `layout.test.ts` | Qué figura va a cada casilla y qué se ha capturado |
| `settings.test.ts` | Los ajustes guardados por versiones anteriores |

El tablero y la interfaz no tienen pruebas en el repositorio: se comprueban en el navegador, a tamaño de móvil y de ordenador.

## Sin comprobar y límites conocidos

- No se ha probado en un móvil real ni en Safari.
- No se han jugado partidas enteras contra cada nivel en la interfaz.
