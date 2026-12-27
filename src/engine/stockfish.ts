/** Valoración desde el punto de vista de quien mueve. */
export type Score =
  | { readonly kind: 'centipawns'; readonly value: number }
  /** Jugadas hasta el mate: positivas si lo da quien mueve, negativas si lo recibe. */
  | { readonly kind: 'mate'; readonly value: number };

export interface Line {
  readonly score: Score;
  /** Jugadas en notación UCI; la primera es la que se valora. */
  readonly moves: readonly string[];
}

export interface Request {
  readonly startFen: string;
  readonly moves: readonly string[];
  readonly limit: { readonly depth: number } | { readonly milliseconds: number };
  /** Cuántas jugadas distintas valorar. */
  readonly lines: number;
}

/** Lo que el motor necesita de un Web Worker; así las pruebas pueden usar otro. */
export interface WorkerLike {
  postMessage(command: string): void;
  terminate(): void;
  onmessage: ((event: MessageEvent<string>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
}

/** Lee una línea «info» con una valoración definitiva. */
export function parseInfo(text: string): { readonly rank: number; readonly line: Line } | null {
  const match = /^info .*?\bscore (cp|mate) (-?\d+)(?! (?:lower|upper)bound)\b.*? pv (.+)$/.exec(text);
  if (!match) return null;
  const [, kind, value, moves = ''] = match;
  return {
    rank: Number(/ multipv (\d+)/.exec(text)?.[1] ?? 1),
    line: {
      score: { kind: kind === 'cp' ? 'centipawns' : 'mate', value: Number(value) },
      moves: moves.trim().split(' '),
    },
  };
}

/** Stockfish en su propio hilo. Atiende las peticiones de una en una. */
export class Stockfish {
  readonly #createWorker: () => WorkerLike;
  #worker: WorkerLike | null = null;
  #onLine: (text: string) => void = () => {};
  #onFailure: (error: Error) => void = () => {};
  #queue: Promise<unknown> = Promise.resolve();

  constructor(createWorker: () => WorkerLike) {
    this.#createWorker = createWorker;
  }

  /** Valora las mejores jugadas, de mejor a peor. Al cancelar `signal`, se rechaza. */
  analyse(request: Request, signal?: AbortSignal): Promise<Line[]> {
    const result = this.#queue.then(() => this.#run(request, signal));
    this.#queue = result.catch(() => {});
    return result;
  }

  async #run(request: Request, signal?: AbortSignal): Promise<Line[]> {
    signal?.throwIfAborted();
    const worker = this.#worker ?? (await this.#start());
    signal?.throwIfAborted();

    const lines: Line[] = [];
    const stop = (): void => worker.postMessage('stop');
    signal?.addEventListener('abort', stop, { once: true });
    try {
      const { startFen, moves, limit } = request;
      await this.#converse(
        [
          `setoption name MultiPV value ${request.lines}`,
          `position fen ${startFen}${moves.length > 0 ? ` moves ${moves.join(' ')}` : ''}`,
          'depth' in limit ? `go depth ${limit.depth}` : `go movetime ${limit.milliseconds}`,
        ],
        (text) => {
          const info = parseInfo(text);
          if (info) lines[info.rank - 1] = info.line;
          return text.startsWith('bestmove');
        },
      );
    } finally {
      signal?.removeEventListener('abort', stop);
    }
    // El motor tiene que terminar la búsqueda detenida antes de aceptar otra.
    signal?.throwIfAborted();
    return lines.filter(Boolean);
  }

  async #start(): Promise<WorkerLike> {
    const worker = this.#createWorker();
    this.#worker = worker;
    worker.onmessage = (event) => this.#onLine(event.data);
    worker.onerror = () => {
      // Se descarta para que el siguiente intento arranque uno nuevo.
      worker.terminate();
      this.#worker = null;
      this.#onFailure(new Error('Stockfish no ha podido arrancar'));
    };
    await this.#converse(['uci'], (text) => text === 'uciok');
    await this.#converse(['isready'], (text) => text === 'readyok');
    return worker;
  }

  /** Envía órdenes y espera hasta que `isLast` reconozca la última respuesta. */
  #converse(commands: readonly string[], isLast: (text: string) => boolean): Promise<void> {
    return new Promise((resolve, reject) => {
      this.#onFailure = reject;
      this.#onLine = (text) => {
        if (isLast(text)) resolve();
      };
      for (const command of commands) this.#worker?.postMessage(command);
    });
  }
}
