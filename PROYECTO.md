# Jaque: documento del proyecto

Jaque es una aplicación web para practicar ajedrez contra la máquina y aprender de los propios errores. La usará una sola persona, Fran, que ya sabe mover las piezas.

**Cómo leerlo.** Todo es diseño vigente. Lo que lleva la marca **[sin confirmar]** es una propuesta que Fran no ha aprobado: hay que preguntarle antes de construirlo.

## 1. Decisiones de Fran

- Todo funciona en local y sin coste: sin servidor, sin cuentas y sin API de pago. Esto descarta usar Claude dentro de la aplicación.
- Es para uso personal, con el repositorio público y licencia GPLv3.
- Tiene que estar igual de cuidada en el móvil y en el ordenador.
- Stockfish es lo único ajeno que se ejecuta en la aplicación, y solo para lo que recoge este documento: rival, pistas y juzgar las jugadas. Todo lo demás lo hacemos nosotros, incluidos la interfaz y el tablero. La única excepción es la tipografía, Barlow, que es libre y no es código.
- Stockfish es provisional: en el futuro se quitará del todo y lo sustituirá un motor propio (sección 9).
- Se puede jugar entre dos en el mismo dispositivo, y el tablero gira hacia quien mueve. Se puede desactivar.
- Todo es en 2D, con el estilo «Dos mitades» (sección 5). La versión en 3D se retiró porque añadía complejidad sin aportar, pero se conserva en la etiqueta de git `con-3d` por si se quiere rescatar.
- En «Personalizar» se eligen los colores del tablero y las animaciones.
- Quiere una sección con todas las aperturas, para verlas, estudiarlas y practicarlas.
- Quiere un curso con todos los conceptos, del más sencillo al de experto y sin aperturas, y que no sea una página de tarjetas. Incluye cómo se mueven las figuras, con una prueba para saltárselo.
- Quiere retos por niveles de dificultad en un mapa por el que se avanza, como en Candy Crush.
- Quiere una sección con todas sus partidas, para repetirlas jugada a jugada.

## 2. Funcionalidades por bloques

Cada bloque se termina, se prueba y se usa antes de empezar el siguiente.

### Bloque 1: jugar y guardar

- Tablero cómodo con el dedo y con el ratón, con las jugadas legales marcadas.
- Dos jugadores en el mismo dispositivo.
- Stockfish como rival, con cinco niveles.
- Pistas, deshacer y abandonar.
- Partidas que se guardan solas y se pueden retomar.
- Lista de partidas y reproductor jugada a jugada, con «jugar desde aquí».

### Bloque 2: aprender

- Repaso de la partida: los dos o tres errores que más costaron, explicados.
- Ejercicios creados a partir de los propios fallos.
- Retos por mundos (sección 6).
- El curso (sección 6).
- Aperturas: ver, estudiar y practicar.

### Bloque 3: completar

- Finales básicos.
- Progreso.
- Exportar e importar las partidas.

### Más adelante

- Motor propio en lugar de Stockfish, también para el repaso (sección 9).

### Fuera

Juego en línea, clasificaciones y logros.

## 3. Lo que ya está hecho

El bloque 1 está construido y se puede jugar con `npm run dev`. Falta probarlo en un móvil real y en Safari para darlo por terminado.

- [docs/uso.md](docs/uso.md): qué hace la aplicación y cómo se maneja.
- [docs/arquitectura.md](docs/arquitectura.md): los módulos, sus funciones y lo que hay que saber antes de tocarlos.

Comprobado:

- **Reglas:** recuentos de jugadas publicados en seis posiciones, comparación con la biblioteca chess.js en unas 41.000 posiciones y las 3865 líneas del catálogo de aperturas de Lichess.
- **Aplicación,** en Chrome de escritorio: partidas entre dos, los cinco niveles, retomar tras recargar, repetir, uso sin conexión, dedo simulado y tamaños de 320 a 1920 píxeles.

Del bloque 2 están hechos la valoración de las jugadas, los ejercicios, los retos y el curso (sección 6). También las aperturas (sección 7), con sus fichas y su repaso. El bloque 3 está construido entero (sección 8). Los dos están por usar y ajustar.

## 4. Decisiones técnicas

- **TypeScript con Vite.** Vite solo se usa para desarrollar y compilar. La interfaz es propia, sobre las API del navegador, sin Preact ni otra biblioteca.
- **Tablero:** propio y en 2D, con HTML, SVG y las animaciones del navegador, sin chessground.
- **Almacenamiento:** IndexedDB, en el navegador de cada dispositivo.
- **Tipografía:** Barlow, con licencia OFL, guardada en `public/fonts/` para que funcione sin conexión.
- **Sin conexión:** web instalable en el móvil, con manifiesto y service worker.

### Stockfish en el navegador

- Se usa el paquete de npm `stockfish`, versión 19, en su variante ligera de un solo hilo: `bin/stockfish-19-lite-single.js` y su `.wasm`.
- Pesa 1,9 MB, o 1,2 MB comprimida. La versión completa ronda los 94 MB y no compensa.
- El `.js` busca el `.wasm` a su lado. Lo más sencillo es copiar los dos a `public/stockfish/` al compilar, fuera del control de versiones, junto con el texto de su licencia (`Copying.txt`).
- La variante de un hilo funciona en cualquier alojamiento estático. Las de varios hilos exigen cabeceras especiales en el servidor.
- Necesita iOS 16 o posterior en iPhone.
- Una sola copia de Stockfish sirve para jugar, dar pistas y repasar.

### Licencia

Todo el proyecto se publica con GPLv3, igual que Stockfish. El texto está en [LICENSE](LICENSE). Al desplegar la web habrá que incluirlo y dar acceso al código fuente, también al de Stockfish.

## 5. Bloque 1 en detalle

### El rival

Stockfish trae su propio limitador, pero su mínimo es de 1320 puntos Elo, demasiado para quien empieza. Por eso Stockfish valora todas las jugadas y nuestro código elige una: cuanto más pierde respecto a la mejor, menos probable es.

| Nivel | Cómo juega | Contra el nivel anterior |
| --- | --- | --- |
| 1. Principiante | Se deja piezas a menudo | — |
| 2. Aficionado | Se le escapan amenazas | 75 de 83 (90 %) |
| 3. Club | Falla de vez en cuando | 59 de 74 (80 %) |
| 4. Fuerte | Comete pocos errores | 63 de 70 (90 %) |
| 5. Máximo | Casi imposible de ganar | 44 de 44 |

La última columna son los puntos conseguidos en partidas entre niveles. El 1 falla más o menos lo que Fran en sus primeras partidas, medido en solo 37 jugadas suyas. Los saltos aún son grandes, sobre todo hacia el 5, y no dicen cómo se sentirán contra una persona. Se ajustan en `LEVELS` jugando: el nivel adecuado es el que Fran gana más o menos la mitad de las veces.

- Del nivel 2 en adelante, el rival no deja pasar un mate en una.
- Los niveles no muestran puntuación Elo, porque no está medida.
- El rival espera al menos 0,7 segundos, para que se vea la jugada.

### El tablero

- Las figuras se tienen que reconocer de un vistazo, también en el móvil: dibujos planos y macizos, con un filo claro en las negras.
- Se juega tocando origen y destino, o arrastrando.
- Al coronar se pregunta la pieza.
- Se marcan la última jugada, el jaque y las casillas de destino.
- Se ven las piezas capturadas y la lista de jugadas en notación española.
- Las animaciones son parte del juego: cada figura se mueve a su manera, la capturada se parte en dos y, en el mate, el rey cae y el color que gana barre la pantalla.
- Entre dos: nombres, tablas de mutuo acuerdo, marcador de la sesión y revancha con los colores cambiados.
- La pista va en dos pasos: primero señala la pieza y después la jugada.
- Deshacer retira también la respuesta del rival.
- Si el rival está pensando y se deshace o se sale de la partida, su búsqueda se cancela.

### El aspecto: «Dos mitades»

Lo eligió Fran entre varias propuestas.

- **El color dice dónde se está.** Blanco, jugar; negro, aprender; rojo, lo propio: mis partidas, progreso y personalizar. En las demás pantallas el rojo queda para el botón principal, el jaque y los errores.
- El menú son dos mitades con una franja roja debajo. La elegida empuja a la otra. Cada una lleva la silueta gigante de una figura.
- Al entrar en una sección, la otra mitad se encoge en una franja lateral que lleva a su lado.
- En la partida cada mitad es un jugador, con el tablero en medio. En el móvil las mitades se apilan, y abajo está quien juega.
- Una sola familia de letra, Barlow: la de 900 para títulos y botones principales, y la de 400 y 600 para el resto.
- Sin esquinas redondeadas, sombras ni degradados. El único color añadido es el amarillo de la última jugada y de las imprecisiones.
- El icono es el caballo partido por las dos mitades.
- El rival y el color, o los nombres, se eligen en una sola pantalla. Se recuerda lo último elegido.

### Las partidas

- Se guardan jugada a jugada: cerrar la aplicación a media partida no pierde nada.
- De cada una se guarda: identificador, fecha, modo, nombres, color, nivel, posición inicial, jugadas, tiempo de cada jugada y resultado con su motivo.
- La lista muestra fecha, color, nivel, resultado y número de jugadas. Las que están a medias aparecen arriba. Se pueden borrar.
- El reproductor va adelante, atrás, al principio y al final; con las flechas del teclado en el ordenador, o tocando una jugada.
- «Jugar desde aquí» abre una partida nueva desde esa posición y no modifica la original.
- La aplicación pide almacenamiento persistente al navegador. Safari borra los datos de las webs que pasan siete días de navegación sin usarse; instalarla en la pantalla de inicio reduce ese riesgo.
- El móvil y el ordenador tienen listas distintas, porque no hay servidor. Se juntan con la copia del bloque 3.

### Se da por terminado cuando

1. Se puede jugar una partida completa contra cada nivel, en móvil y en ordenador.
2. Recargar la página a media partida la deja donde estaba.
3. Una partida con enroques, captura al paso y coronación se repite entera.
4. Funciona sin conexión después de la primera visita.
5. Pasan las pruebas y la comprobación de tipos.

## 6. Bloque 2: repaso de errores

Es preferible que el repaso calle a que corrija mal una jugada buena.

1. Stockfish analiza cada jugada y la compara con la mejor.
2. La diferencia se convierte en probabilidad de ganar: `100 / (1 + exp(-0,00368208 × centésimas de peón))`.
3. Si la caída es de 20 puntos o más, se repite el análisis con cuatro veces más tiempo.
4. Solo se señala si los dos análisis coinciden. Si no, queda como «dudoso», sin explicación.
5. Se enseñan los dos o tres errores que más costaron, con la jugada que los castiga y la alternativa.

Con 0,4 segundos por análisis, una partida de 40 jugadas tardaría algo más de medio minuto. El resultado se guarda con la partida. En una prueba con 240 jugadas simuladas, sin el paso 3, Stockfish ligero detectó 24 de 35 errores graves y no tachó de grave ninguna de las 151 jugadas buenas. El árbitro fue la versión completa de Stockfish, así que la prueba le favorece.

**Explicaciones con reglas propias.** Solo motivos que se puedan comprobar en el tablero: pieza sin defensa, mate permitido o desaprovechado, ataque doble, clavada, captura desfavorable, material que se pierde o se deja de ganar unas jugadas después y rey expuesto. Si ninguno encaja, se dice cuál era la mejor jugada y qué respuesta castiga la mala, sin inventar una razón. En 180 errores de partidas entre niveles, 55 llevan motivo; los demás suelen ser de posición.

**Valoración de cada jugada.** Al practicar y al revisar, cada jugada se valora, también las buenas, y lleva comentarios.

- Categorías, según los puntos de probabilidad de ganar que se pierden: excelente (menos de 2), buena (menos de 6), imprecisión (menos de 12), error (menos de 20) y error grave.
- Con la partida decidida (90 % o más para un lado, unos seis peones), lo que saldría excelente o buena queda «sin nota», salvo la mejor jugada y los mates: ahí nada mueve la probabilidad, ni regalar la dama. Tampoco tiene nota la única jugada legal.
- Permitir un mate en tres jugadas o menos es siempre un error; dejarlo pasar, al menos una imprecisión.
- Practicar es jugar contra la máquina con el interruptor «Con valoración»: la nota sale al momento y se puede apagar.
- En las partidas normales solo aparece al revisarlas.

Los errores graves siguen pasando por la comprobación doble de arriba, y ningún comentario da una razón que no se haya comprobado en el tablero.

El reproductor permite saltar entre errores, ver una gráfica de la partida y reintentar la jugada fallada. Los ejercicios salen de esos mismos errores: se repite la posición hasta encontrar una jugada buena, aunque no sea la mejor. Las partidas entre dos no cuentan, porque no se sabe quién es Fran.

En 439 jugadas de partidas entre niveles, con Stockfish completo como árbitro, ninguna de las 301 buenas salió como error ni como error grave. De 36 errores graves se señalaron 29 como graves y 6 como errores. Falta la colección de posiciones revisadas a mano.

**Se da por terminado cuando** se señalan como graves menos del 1 % de las jugadas buenas, y cada explicación es cierta en una colección de posiciones revisadas a mano.

### Retos

Seis mundos de veinte retos, cada uno con el nombre de una figura, su tema y su dificultad: mate en una, ataque doble, clavadas y enfiladas, mate en dos, sacrificios y descubiertas, y mate en tres.

- Las posiciones salen de la [base de problemas de Lichess](https://database.lichess.org/#puzzles), de dominio público (CC0), que mide la dificultad con millones de intentos. Van de unos 500 puntos a unos 2360, y el último de cada mundo salta por encima del resto.
- Se avanza de uno en uno por un camino que se sube, y los mundos alternan papel y tinta. No hay vidas ni esperas.
- Hasta tres estrellas: cada fallo o pista quita una, y la solución obliga a repetirlo.

Falta comprobar jugando si la dificultad sube al ritmo adecuado para Fran.

### El curso

El índice es un tablero: 64 casillas, 64 capítulos. La primera fila es cómo se mueve todo. Encima, cada columna es un tema, de más fácil a más difícil: mates, táctica, ataque, defensa, peones, figuras, estrategia y finales. Un peón marca por dónde se va en cada una y corona al terminarla.

- Un capítulo tiene de 2 a 5 lecciones y un examen. Cada lección lo enseña en el tablero, con una frase por escena; después, tres posiciones con ayuda y otras sin ella. La que se falla sin ayuda vuelve hasta que sale limpia.
- El examen no dice qué buscar ni da pistas, y permite un fallo. En las columnas saca seis posiciones de dieciocho, distintas en cada intento. Se puede hacer sin pasar por las lecciones.
- Las columnas se abren al aprobar la primera fila, entera o con una prueba de ocho posiciones.
- Los capítulos aprobados vuelven a los 1, 3, 7 y 21 días, como las líneas de aperturas.
- Las posiciones salen de la base de Lichess, y cada lección comprueba su motivo en el tablero. Las de los finales exactos, las fortalezas y los ahogados se buscan con una tabla de finales. La primera fila y todas las demostraciones se escriben a mano, y las de las columnas se comprueban con Stockfish.
- Al revisar una partida, cada error lleva al capítulo que trata de él, y el capítulo dice cuántos errores de ese tema hay en las partidas propias.

Están escritos los 64 capítulos. En peones, figuras y estrategia, la posición tiene el rasgo que se enseña y una sola jugada buena, pero a menudo la razón última es táctica. Falta comprobar jugando si la dificultad y el ritmo son los adecuados.

## 7. Bloque 2: aperturas

### El catálogo

Es el [catálogo abierto de Lichess](https://github.com/lichess-org/chess-openings), de dominio público (CC0): 3865 líneas en 149 familias, unos 50 KB comprimido.

- No explica nada: las explicaciones hay que escribirlas.
- Incluye aperturas malas. Stockfish las valora una vez, al preparar la aplicación, y las que dejan a un bando con un peón o más de desventaja llevan la etiqueta «dudosa».
- Los nombres están en inglés. Se traducen las 149 familias y las palabras corrientes de las variantes, y el buscador acepta los dos idiomas.

### Tres modos

- **Ver:** la lista de todas las aperturas, que son 125 al juntar las aceptadas y rehusadas con su gambito. De cada una se pasa a sus variantes y a sus líneas, con el tablero al lado, búsqueda y filtros. Poco texto: nombres grandes y como mucho un dato por fila.
- **Estudiar:** fichas en tres partes, que se ven de una en una, con la idea, el plan de cada bando, los errores típicos y entre 5 y 10 líneas.
- **Practicar:** guiada con una flecha, de memoria, o seguir jugando contra el rival al acabar la línea.

**Aprendidas:** se marcan a mano, con una casilla en cada apertura, variante y línea, y cada una por su cuenta. La lista dice cuántas van y se puede filtrar por aprendidas o pendientes.

Ver y practicar cubren todo el catálogo. Estudiar, solo las aperturas con ficha.

**Fichas:** dieciséis. Con blancas: italiana, española, escocesa, Londres y gambito de dama aceptado, y contra la siciliana, la francesa, la Caro-Kann, la escandinava, la Petrov, la eslava y la india de rey. Con negras: 1… e5, gambito de dama rehusado, nimzoindia y contra el gambito de rey.

**Repaso espaciado:** las líneas acertadas vuelven a los 1, 3, 7 y 21 días. Si se falla una, vuelve al primer plazo. Solo entran las que Fran añada. Falla quien pide una pista, juega una mala o se sale dos veces de la línea.

### Salirse de la línea no es equivocarse

| Jugada | Qué dice la aplicación |
| --- | --- |
| Lleva a otra apertura del catálogo | «Eso es otra apertura», con su nombre, y deja seguir por ella |
| No está, pero Stockfish la ve bien | «Es jugable, aunque no es la línea que practicas» |
| Stockfish la ve mala | Enseña la respuesta que la castiga y deja repetir |

Cada partida guardada indica qué apertura se jugó y en qué jugada se salió de ella.

**Se da por terminado cuando** se reconocen las 3865 líneas, también con otro orden de jugadas, y ninguna jugada que Stockfish vea bien se señala como error.

## 8. Bloque 3

- **Finales básicos:** mate con dos torres, con dama y con torre, coronar un peón y aguantar tablas contra un peón, con tres posiciones cada uno. La máquina juega la mejor defensa y se avisa en cuanto se escapa el resultado. Superarlo con pistas no cuenta.
- **Progreso:** resultados por nivel, errores por partida a lo largo del tiempo, capítulos del curso, retos superados, ejercicios resueltos, finales superados, líneas en repaso y aperturas aprendidas. Solo cuentan las partidas contra la máquina desde la posición inicial.
- **Exportar:** una partida o todas en PGN, el formato de Lichess y Chess.com.
- **Copia entre dispositivos:** se exporta un archivo en uno, se importa en el otro y se juntan las dos listas. Importar dos veces no duplica partidas. Incluye el curso, los retos, los finales, el repaso de aperturas y las aprendidas.

## 9. Más adelante: motor propio

Sustituirá a Stockfish en todo: rival, pistas y repaso. Al terminar, Stockfish se retira del proyecto. Para que el cambio sea sencillo, el resto del código no debe depender de detalles de Stockfish: todo lo suyo se queda en `src/engine/`.

El repaso es lo más exigente, así que Stockfish no se quita hasta que el motor propio cumpla el criterio de la sección 6.

Hay una primera versión en la rama `feat/motor-propio`, sin conectar a la aplicación. Entiende las mismas órdenes que Stockfish, así que cambiar uno por otro es cambiar el worker. Aún no cumple, medido en 560 jugadas de partidas entre niveles con Stockfish completo como árbitro:

- Señala como graves 5 de 388 jugadas buenas (1,3 %), y el límite es menos del 1 %.
- De 33 errores graves ve 10 como graves y 11 como errores. En las 280 primeras jugadas, con 22 graves, vio 5 y Stockfish ligero, 14.
- Con el doble de tiempo mejora, pero no alcanza a Stockfish ligero: lo que hay que mejorar es cómo valora la posición, sobre todo la seguridad del rey.
- Para jugar sí tiene nivel: ganó las ocho partidas de prueba contra los niveles 3 y 4.

## 10. Preguntas abiertas

1. Fran pidió «una sección donde pueda ver todas las partidas que he hecho, las…» y el mensaje se cortó. ¿Qué más quería ahí?
2. ¿Dónde se desplegará? Hace falta una dirección con HTTPS para instalarla en el móvil. De momento, Fran no quiere publicarla.
