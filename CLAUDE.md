# Jaque

Lee @PROYECTO.md antes de trabajar: reúne las decisiones, el diseño y los bloques.

## Forma de trabajar

- Habla siempre en español de España. Sé crítico sin ser borde.
- Haz solo el bloque que se te pida. Lo marcado como «sin confirmar» se pregunta antes de construirlo; los detalles menores los decides tú y los cuentas.
- Si una decisión o el diseño cambian, actualiza `PROYECTO.md` en el mismo commit. Describe cómo es el proyecto ahora, no su historia.
- Antes de tocar un módulo, lee su parte en `docs/arquitectura.md`; para el decorado, `docs/escenarios.md`. Si cambia lo que cuentan, o lo que ve quien juega (`docs/uso.md`), actualízalos en el mismo commit.

## Código

- Interfaz y comentarios en español; nombres de código en inglés. Los comentarios explican el porqué, no el qué.
- Los imports relativos llevan la extensión `.ts`, porque las pruebas se ejecutan con Node sin compilar. Por lo mismo, nada de `enum`, `namespace` ni propiedades declaradas en el constructor.
- Lo más simple que resuelva el problema, sin abstracciones «por si acaso».
- `src/rules/` y `src/engine/` no dependen de la interfaz, y la interfaz no repite reglas del ajedrez: se las pide a `src/rules/`.
- Stockfish es la única dependencia de ejecución, y es provisional. Lo demás, incluidos la interfaz y el tablero, se hace aquí. Lo específico de Stockfish no sale de `src/engine/`, para poder sustituirlo.

## Pruebas

- Se prueba lo que puede romperse de verdad: reglas, motor, guardado de partidas y fallos ya corregidos. No hace falta probar estilos ni componentes que solo pintan.
- Las pruebas no dependen del azar ni de Stockfish real: se les pasa un `random` fijo y un worker simulado.

## Commits

- [Conventional Commits](https://www.conventionalcommits.org/) en español, con el verbo en presente, en minúscula y sin punto final: `feat(tablero): marca las jugadas legales`.
- Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`. El ámbito es opcional: `reglas`, `motor`, `rival`, `tablero`, `partidas`, `aperturas`…
- Un commit por cambio con sentido propio, con sus pruebas dentro. El cuerpo, solo si hay que explicar el porqué.
- Sin `Co-Authored-By`, «Generated with» ni menciones a Claude o a la IA en commits y PR.
- Puedes hacer commit al terminar un cambio, con las comprobaciones en verde. El `push`, solo cuando Fran lo pida.

## Ramas

- `main` es solo para desplegar: no se trabaja en ella. Recibe `develop`, con `--no-ff`, únicamente cuando Fran lo pida.
- `develop` es la rama de trabajo y siempre funciona. No lleva commits directos: todo cambio, también los pequeños, sale de ella en su propia rama (`feat/tablero`, `fix/captura-al-paso`).
- Cuando la rama está terminada, se fusiona en `develop` con `--no-ff` y después se borra.
- No se reescribe historia que ya esté en GitHub.

## Terminado significa

- Pasan `npm test` y `npm run typecheck`. Si falta `tsc`, ejecuta antes `npm ci`.
- Si toca la interfaz, se ha visto funcionando a tamaño de móvil y de ordenador.
- Se ha dicho claramente lo que no se ha podido comprobar.
