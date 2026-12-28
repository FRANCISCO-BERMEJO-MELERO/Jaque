import { applyMove, isCapture, isEnPassant, isInCheck, legalMoves } from '../rules/index.ts';
import type { Color, Move, Position, Square } from '../rules/index.ts';
import { FIGURES } from './arenas.ts';
import type { CameraStyle, CaptureStyle, MateStyle, MoveStyle } from './effects.ts';
import { add, clamp, lerp, smooth } from './math.ts';
import type { Pose, Vec } from './math.ts';
import { pieceOrigins } from './origins.ts';
import { Renderer } from './renderer.ts';
import type { Solid } from './renderer.ts';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
interface Unit { kind: string; readonly color: Color; readonly place: Mutable<Pose> & { x: number; y: number; z: number; s: number }; flash: number }
interface Chunk { readonly color: Color; readonly place: Mutable<Pose> & { x: number; y: number; z: number; s: number }; vx: number; vy: number; vz: number; spin: number; age: number }

/** Desde dónde se mira: giro, inclinación, cercanía y punto de mira. */
interface Shot { readonly yaw: number; readonly pitch: number; readonly zoom: number; readonly x: number; readonly z: number }
interface Tween { readonly start: number; readonly ms: number; readonly real: boolean; readonly run: (t: number) => void; readonly done: () => void }
/** Encuadre de un menú: inclinación, casillas que caben a lo ancho y a lo alto, y punto de mira. */
export interface Framing { readonly pitch: number; readonly width: number; readonly height: number; readonly x: number; readonly z: number }
/** Figura suelta que se enseña en un menú, en cualquier punto del tablero. */
export interface Extra { readonly kind: string; readonly color: Color; readonly x: number; readonly z: number }
/** Dónde pisa en la pantalla una figura de menú y cuánto mide ahí una casilla. */
export interface Spot { readonly x: number; readonly y: number; readonly cell: number }
export interface PlayOptions { readonly playable: boolean; readonly dropped?: boolean; /** Sin planos de cine, aunque estén activados. */ readonly plain?: boolean }

const PITCH = { seat: 1.1, top: Math.PI / 2, close: 0.52 } as const;

/** Qué se marca en cada casilla; los números los entiende el shader. */
const MARK = { last: 1, target: 2, selected: 3, capture: 4, check: 5 } as const;
const GOLD: Vec = [1, 0.36, 0.01];

const columnOf = (square: Square): number => (square & 7) - 3.5;
const depthOf = (square: Square): number => 3.5 - (square >> 3);
const cellOf = (square: Square): number => (7 - (square >> 3)) * 8 + (square & 7);
const heading = (color: Color): number => (color === 'w' ? 0 : Math.PI);
export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** El tablero jugable: figuras, señales, toques y animaciones. */
export class Stage {
  readonly renderer: Renderer;
  move: MoveStyle = 'caracter';
  capture: CaptureStyle = 'anicos';
  mate: MateStyle = 'onda';
  camera: CameraStyle = 'cine';
  /** Mientras es cierto, la cámara da vueltas despacio alrededor del tablero. */
  orbit = false;
  /** Hay una partida en marcha; en el menú los toques no hacen nada. */
  active = false;
  readonly #onMove: (moves: readonly Move[], dropped: boolean) => void;
  readonly #onCursor: (square: Square) => void;
  readonly #units = new Map<Square, Unit>();
  /** Las figuras de un menú. Mientras las hay, no hay posición en el tablero. */
  #cast: Unit[] = [];
  #chosen = -1;
  /** Se llama tras cada fotograma mientras haya reparto, para que los rótulos sigan a las figuras. */
  onCast: ((spots: readonly Spot[]) => void) | null = null;
  readonly #leaving = new Set<Unit>();
  readonly #chunks: Chunk[] = [];
  readonly #tweens = new Set<Tween>();
  #position: Position | null = null;
  #last: Move | null = null;
  #playable = false;
  #selected: Square | null = null;
  #moves: Move[] = [];
  #press: { id: number; x: number; y: number; square: Square | null; again: boolean; dragging: boolean; yaw: number } | null = null;
  /** El tiempo de las animaciones, que la cámara lenta frena, y el de verdad. */
  #clock = 0;
  #real = 0;
  #speed = 1;
  /** Alguien ha tocado durante un plano de cine: se pasa deprisa. */
  #rush = false;
  #filming = false;
  /** Cambia al colocar otra posición; lo que estuviera a medias se entera y se detiene. */
  #run = 0;
  #shot: Shot = { yaw: 0, pitch: PITCH.seat, zoom: 1, x: 0, z: 0 };
  #flight = 0;
  #seat: Color = 'w';
  #top = false;
  #cursor: Square | null = null;
  #hint: readonly Square[] = [];
  #wave: { at: Vec; start: number } | null = null;
  /** Lo que se ha girado la vista a mano. */
  #turn = 0;
  #eased = 0;
  /** Cuándo se dibujó el último fotograma, cuántos van lentos, cuánto llevan bien y cuánto se espera para volver a subir la resolución. */
  #frames = { last: 0, slow: 0, smooth: 0, patience: 5_000 };

  constructor(renderer: Renderer, onMove: (moves: readonly Move[], dropped: boolean) => void, onCursor: (square: Square) => void) {
    this.renderer = renderer;
    this.#onMove = onMove;
    this.#onCursor = onCursor;
    const { canvas } = renderer;
    canvas.addEventListener('pointerdown', (event) => this.#down(event));
    canvas.addEventListener('pointermove', (event) => this.#drag(event));
    canvas.addEventListener('pointerup', (event) => this.#up(event));
    canvas.addEventListener('pointercancel', () => this.#release());
    canvas.addEventListener('keydown', (event) => this.#key(event));
    canvas.addEventListener('blur', () => { this.#cursor = null; this.#mark(); });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    requestAnimationFrame((now) => this.#frame(now));
  }

  // Posición

  /** Coloca una posición de golpe; con `entrance`, las figuras caen del cielo. */
  set(position: Position, last: Move | null, playable: boolean, entrance = false): void {
    this.#halt();
    this.#units.clear();
    this.#cast = [];
    this.#chunks.length = 0;
    position.board.forEach((piece, square) => {
      if (piece) this.#units.set(square, this.#unit(piece.type, piece.color, square));
    });
    this.#settle(position, last, playable);
    if (!entrance || calm()) return;
    for (const [square, { place }] of this.#units) {
      const wait = 260 + ((square & 7) * 55 + Math.min(square >> 3, 7 - (square >> 3)) * 110);
      place.y = 9;
      void this.#tween(430, (t) => { place.y = 9 * (1 - t * t); }, wait).then(() => {
        this.#dust(place.x, place.z, 5, 0.6);
        return this.#tween(200, (t) => { place.y = 0.16 * Math.sin(Math.PI * t); });
      });
    }
  }

  /** Vacía el tablero y coloca las figuras de un menú, con la cámara baja y cerca. */
  gather(extras: readonly Extra[], shot: Framing, drop = true): void {
    this.#halt();
    this.#units.clear();
    this.#chunks.length = 0;
    this.#position = null;
    this.#selected = this.#last = null;
    this.#moves = [];
    this.renderer.marks.fill(0);
    this.#chosen = -1;
    this.#cast = extras.map(({ kind, color, x, z }) => ({ kind, color, place: { x, y: 0, z, s: 1, ry: 0 }, flash: 0 }));
    if (drop) this.#cast.forEach(({ place }, i) => void this.#tween(320, (t) => { place.y = 2.4 * (1 - t) ** 2; place.s = 0.4 + 0.6 * t; }, i * 70));
    const turn = Math.round(this.#shot.yaw / (2 * Math.PI)) * 2 * Math.PI;
    void this.#fly({ yaw: turn, pitch: shot.pitch, zoom: this.renderer.zoomFor(shot.pitch, shot.width, shot.height), x: shot.x, z: shot.z }, 700);
  }

  /** Destaca una figura del menú y hace que dé un saltito. */
  choose(index: number): void {
    if (index === this.#chosen) return;
    this.#chosen = index;
    this.renderer.marks.fill(0);
    const place = this.#cast[index]?.place;
    if (!place) return;
    this.renderer.marks[(Math.floor(place.z + 4) * 8 + Math.floor(place.x + 4)) * 4] = MARK.selected;
    void this.#tween(340, (t) => { place.y = 0.42 * Math.sin(Math.PI * t); });
  }

  /** Pasa a otra posición sin efectos, llevando cada figura a su sitio: para deshacer y repetir. */
  go(position: Position, last: Move | null, playable: boolean): void {
    const before = this.#position!;
    this.#halt();
    const travels = [...pieceOrigins(before, position)].map(([to, from]) => ({ to, unit: this.#units.get(from)!, from }));
    for (const { from } of travels) this.#units.delete(from);
    const moved = new Map(travels.map(({ to, unit }) => [to, unit]));
    position.board.forEach((piece, square) => {
      const here = this.#units.get(square);
      if (!piece) this.#units.delete(square);
      else if (moved.has(square)) {
        const unit = moved.get(square)!;
        unit.kind = piece.type;
        this.#units.set(square, unit);
        void this.#travel(unit, square, true);
      } else if (here?.color !== piece.color || here.kind !== piece.type) {
        const unit = this.#unit(piece.type, piece.color, square);
        this.#units.set(square, unit);
        void this.#tween(220, (t) => { unit.place.s = t; });
      }
    });
    this.#settle(position, last, playable);
  }

  /** Corta lo que esté a medias y deja cada figura en su casilla. */
  #halt(): void {
    this.#run++;
    const pending = [...this.#tweens];
    this.#tweens.clear();
    for (const { done } of pending) done();
    this.#leaving.clear();
    this.#wave = null;
    this.#speed = 1;
    this.#rush = this.#filming = this.orbit = false;
    for (const [square, unit] of this.#units) {
      unit.kind = this.#position?.board[square]?.type ?? unit.kind;
      unit.flash = 0;
      Object.assign(unit.place, { rx: 0, rz: 0 }, this.#unit(unit.kind, unit.color, square).place);
    }
  }

  #unit(kind: string, color: Color, square: Square): Unit {
    return { kind, color, place: { x: columnOf(square), y: 0, z: depthOf(square), s: 1, ry: kind === 'n' ? heading(color) : 0 }, flash: 0 };
  }

  #settle(position: Position, last: Move | null, playable: boolean): void {
    this.#position = position;
    this.#last = last;
    this.#playable = playable;
    this.#hint = [];
    this.#select(null);
  }

  /** Anima una jugada legal desde la posición que se ve. */
  async play(move: Move, { playable, dropped = false, plain = false }: PlayOptions): Promise<void> {
    this.#halt();
    const run = this.#run;
    const before = this.#position!;
    const after = applyMove(before, move);
    const taken = isEnPassant(before, move) ? move.to + (before.turn === 'w' ? -8 : 8) : move.to;
    const victim = isCapture(before, move) ? this.#units.get(taken) : undefined;
    if (victim) {
      this.#units.delete(taken);
      this.#leaving.add(victim);
    }
    const travels = [...pieceOrigins(before, after)].map(([to, from]) => ({ to, from, unit: this.#units.get(from)! }));
    for (const { from } of travels) this.#units.delete(from);
    for (const { to, unit } of travels) this.#units.set(to, unit);
    this.#settle(after, move, playable);

    const cinema = this.camera === 'cine' && !plain && !calm() && !this.#top;
    const check = isInCheck(after);
    const close = cinema && Boolean(victim || move.promotion);
    if (close) {
      this.#filming = true;
      void this.#fly(this.#closeUp(move.to), 650);
      if (!dropped) await this.#hold(300);
      if (run !== this.#run) return;
    }
    await Promise.all(travels.map(({ to, unit }) => this.#travel(unit, to, dropped && to === move.to)));
    if (run !== this.#run) return;
    if (close && dropped) await this.#hold(420);
    if (run !== this.#run) return;
    if (move.promotion) this.#crown(this.#units.get(move.to)!, move.promotion);
    if (victim) {
      const push: Vec = [Math.sign(columnOf(move.to) - columnOf(move.from)), 0, Math.sign(depthOf(move.to) - depthOf(move.from))];
      this.#take(victim, push);
      if (!close) await this.#tween(260, () => {});
    }
    if (close) {
      this.#speed = 0.28;
      await this.#hold(520);
      if (run !== this.#run) return;
      this.#speed = 1;
      await this.#hold(420);
    }
    if (cinema && check && run === this.#run) {
      this.#filming = true;
      const king = after.board.findIndex((piece) => piece?.type === 'k' && piece.color === after.turn);
      await this.#fly({ ...this.#closeUp(king), zoom: 0.6 }, 480);
      if (run === this.#run) await this.#hold(420);
    }
  }

  #crown(unit: Unit, kind: string): void {
    unit.kind = kind;
    unit.place.ry = kind === 'n' ? heading(unit.color) : 0;
    this.#burst(unit.place.x, unit.place.z, [1.4, 0.95, 0.3], 60);
    void this.#tween(700, (t) => { unit.flash = (1 - t) * 1.2; unit.place.s = 1 + 0.25 * Math.sin(Math.PI * t); });
  }

  // Movimiento

  #travel(unit: Unit, to: Square, dropped: boolean): Promise<void> {
    const { place } = unit;
    const [x, y, z] = [place.x, place.y, place.z];
    const [tx, tz] = [columnOf(to), depthOf(to)];
    const far = Math.hypot(tx - x, tz - z);
    if (dropped) return this.#tween(120, (t) => { place.x = lerp(x, tx, t); place.z = lerp(z, tz, t); place.y = lerp(y, 0, t * t); });

    const go = (t: number): void => { place.x = lerp(x, tx, t); place.z = lerp(z, tz, t); };
    const jump = (ms: number, height: number): Promise<void> => this.#tween(ms, (t) => {
      go(smooth(0, 1, t));
      place.y = height * 4 * t * (1 - t);
    }).then(() => this.#dust(tx, tz, 4, 0.5));
    const slam = (): Promise<void> => this.#tween(620, (t) => {
      go(smooth(0.15, 0.7, t));
      place.y = 1.15 * smooth(0, 0.35, t) * (1 - smooth(0.76, 1, t) ** 2);
      place.s = 1 + 0.08 * smooth(0, 0.3, t) * (1 - smooth(0.8, 1, t));
    }).then(() => { this.#dust(tx, tz, 26, 1.5); this.renderer.shake = 0.07; });
    const trail = (): Promise<void> => this.#tween(320 + far * 45, (t) => {
      go(smooth(0, 1, t));
      place.y = 0.22 * Math.sin(Math.PI * t);
      const { color } = FIGURES[this.renderer.figures][unit.color];
      for (let i = 0; i < 5; i++) this.renderer.spawn({
        x: place.x + (Math.random() - 0.5) * 0.35, y: place.y + Math.random() * 1.1, z: place.z + (Math.random() - 0.5) * 0.35,
        vy: 0.25, life: 0.45 + Math.random() * 0.35, size: 0.2, color: [color[0] * 0.5 + 0.35, color[1] * 0.5 + 0.25, color[2] * 0.5 + 0.12], grow: -0.6,
      });
    });
    const charge = (): Promise<void> => this.#tween(260 + far * 45, (t) => {
      go(t * t * (2.2 - 1.2 * t));
      const lean = 0.2 * Math.sin(Math.PI * Math.min(1, t * 1.15));
      place.rx = ((tz - z) / (far || 1)) * lean;
      place.rz = (-(tx - x) / (far || 1)) * lean;
      if (Math.random() < 0.7) this.#dust(place.x, place.z, 1, 0.4);
    }).then(() => { place.rx = place.rz = 0; this.#dust(tx, tz, 14, 1); this.renderer.shake = 0.03; });
    const glide = (): Promise<void> => this.#tween(320 + far * 40, (t) => {
      go(smooth(0, 1, t));
      place.rz = -Math.sign(tx - x) * 0.26 * Math.sin(Math.PI * t) + 0.09 * Math.sin(Math.PI * 2 * t) * (1 - t);
    }).then(() => { place.rz = 0; });

    if (this.move === 'salto') return jump(320 + far * 26, 0.55 + far * 0.08);
    if (this.move === 'peso') return slam();
    if (this.move === 'estela') return trail();
    const natural: Record<string, () => Promise<void>> = { p: () => jump(230 + far * 50, 0.2), n: () => jump(520, 1.5), b: glide, r: charge, q: trail, k: slam };
    return natural[unit.kind]!();
  }

  // Capturas

  #take(unit: Unit, push: Vec): void {
    const { place, color, kind } = unit;
    const gone = (): void => { this.#leaving.delete(unit); };
    const { color: tone } = FIGURES[this.renderer.figures][color];
    const metal = FIGURES[this.renderer.figures].metal;
    if (calm()) return gone();
    if (this.capture === 'anicos') {
      gone();
      this.renderer.shake = 0.06;
      this.#burst(place.x, place.z, [1.2, 1, 0.75], 16);
      for (const { at } of this.renderer.surface(kind, 34)) this.#chunks.push({
        color, place: { x: place.x + at[0], y: at[1], z: place.z + at[2], s: 0.05 + Math.random() * 0.085, rx: Math.random() * 6, ry: Math.random() * 6 },
        vx: at[0] * 5 + push[0] * (1.2 + Math.random() * 2.4), vy: 1.6 + Math.random() * 3.6, vz: at[2] * 5 + push[2] * (1.2 + Math.random() * 2.4), spin: (Math.random() - 0.5) * 18, age: 0,
      });
    } else if (this.capture === 'polvo') {
      gone();
      for (const { at, brass } of this.renderer.surface(kind, 620)) this.renderer.spawn({
        x: place.x + at[0], y: at[1], z: place.z + at[2], vx: 0.7 + push[0] * 0.8 + Math.random() * 0.8, vy: 0.5 + Math.random() * 0.9, vz: push[2] * 0.7 + (Math.random() - 0.5) * 0.9,
        age: -0.45 * (1 - at[1] / 1.5) - Math.random() * 0.08, life: 0.7 + Math.random() * 0.7, size: 0.075, color: brass ? metal : [tone[0] * 1.1 + 0.02, tone[1] * 1.1 + 0.02, tone[2] * 1.1 + 0.02], solid: 1, drag: 0.7, grow: -0.4,
      });
    } else if (this.capture === 'portal') {
      void this.#tween(950, (t) => {
        place.y = -2.1 * t ** 3 + 0.25 * Math.sin(Math.PI * Math.min(1, t * 2));
        place.ry = 14 * t * t;
        place.s = 1 - 0.75 * t * t;
        unit.flash = t * 0.7;
        for (let i = 0; i < 9; i++) {
          const a = Math.random() * 6.28;
          const r = 0.52 * smooth(0, 0.2, t) * (1 - smooth(0.85, 1, t));
          this.renderer.spawn({ x: place.x + r * Math.cos(a), y: 0.05, z: place.z + r * Math.sin(a), vx: -Math.sin(a) * 1.4, vz: Math.cos(a) * 1.4, vy: 0.2 + Math.random() * 0.5, life: 0.35, size: 0.17, color: [0.18, 0.55, 1.7], drag: 1 });
        }
      }).then(gone);
    } else {
      const angle = Math.atan2(push[0], push[2]);
      const [x, z] = [place.x, place.z];
      place.ry = angle;
      void this.#tween(900, (t) => {
        place.rx = Math.min(1.62, 3.4 * t * t + 0.7 * t);
        const slide = 1 - (1 - t) ** 2;
        place.x = x + push[0] * slide * 1.1;
        place.z = z + push[2] * slide * 1.1;
        place.y = 0.45 * Math.sin(Math.PI * Math.min(1, t * 1.8)) + 0.16 * smooth(0.3, 0.6, t);
      }).then(() => { this.#dust(place.x, place.z, 10, 1); return this.#tween(260, (t) => { place.s = 1 - t; }); }).then(gone);
    }
  }

  // Mate

  async finish(loser: Color): Promise<void> {
    if (calm()) return;
    const entry = [...this.#units].find(([, unit]) => unit.color === loser && unit.kind === 'k');
    if (!entry) return;
    const [square, king] = entry;
    const run = this.#run;
    const cinema = this.camera === 'cine' && !this.#top;
    if (cinema) {
      this.#filming = true;
      await this.#fly({ ...this.#closeUp(square), zoom: 0.55 }, 700);
      if (run !== this.#run) return;
    }
    const at: Vec = [king.place.x, 0, king.place.z];
    if (this.mate === 'onda') {
      this.#wave = { at, start: this.#clock };
      for (const { place } of this.#units.values()) {
        if (place === king.place) continue;
        const far = Math.hypot(place.x - at[0], place.z - at[2]);
        void this.#tween(420, (t) => { place.y = 0.55 * Math.sin(Math.PI * t); }, far * 105);
      }
    }
    if (this.mate === 'rayo') {
      for (let strike = 0; strike < 3; strike++) {
        let [x, z] = [at[0] + (Math.random() - 0.5) * 2, at[2] + (Math.random() - 0.5) * 2];
        for (let y = 9; y > 0; y -= 0.07) {
          const pull = 0.035 + 0.1 * (1 - y / 9);
          x += (at[0] - x) * pull + (Math.random() - 0.5) * 0.2;
          z += (at[2] - z) * pull + (Math.random() - 0.5) * 0.2;
          this.renderer.spawn({ x, y, z, life: 0.3 + Math.random() * 0.25, size: 0.3, color: [0.9, 1.3, 2.6], grow: -0.8, age: 0 });
        }
        this.renderer.shake = 0.13;
        this.#burst(at[0], at[2], [0.7, 1.1, 2.4], 44);
        king.flash = 1.6;
        await this.#tween(230, (t) => { king.flash = 1.6 * (1 - t); });
        if (run !== this.#run) return;
      }
    }
    const fall = async (unit: Unit, wait: number, side: number): Promise<void> => {
      const { place } = unit;
      await this.#tween(520, (t) => { place.rz = -side * 0.14 * Math.sin(Math.PI * 2 * t) * t; }, wait);
      if (run !== this.#run) return;
      await this.#tween(480, (t) => { place.rz = side * 1.5 * t ** 2.4; place.y = 0.24 * t * t; });
      if (run !== this.#run) return;
      this.#dust(place.x - side * 0.6, place.z, 12, 1);
      this.renderer.shake = 0.05;
      await this.#tween(260, (t) => { place.rz = side * (1.5 - 0.16 * Math.sin(Math.PI * t)); });
    };
    if (this.mate === 'derrumbe') for (const unit of this.#units.values()) {
      if (unit.color === loser && unit !== king) void fall(unit, 600 + 170 * Math.hypot(unit.place.x - at[0], unit.place.z - at[2]), Math.random() < 0.5 ? -1 : 1);
    }
    if (cinema) this.#speed = 0.6;
    await fall(king, this.mate === 'onda' ? 500 : 0, 1);
    if (run !== this.#run) return;
    this.#speed = 1;
    this.#filming = false;
    if (this.camera === 'fija') return;
    await this.#fly({ ...this.#seated(), pitch: 0.55, zoom: 0.92 }, 1500);
    if (run === this.#run) this.orbit = true;
  }

  // Partículas

  #dust(x: number, z: number, count: number, force: number): void {
    if (calm()) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.28;
      const speed = force * (0.5 + Math.random());
      this.renderer.spawn({ x: x + 0.28 * Math.cos(a), y: 0.05, z: z + 0.28 * Math.sin(a), vx: Math.cos(a) * speed, vy: 0.3 + Math.random() * 0.5 * force, vz: Math.sin(a) * speed, life: 0.5 + Math.random() * 0.4, size: 0.2, color: [0.42, 0.37, 0.3], solid: 0.5, drag: 3.5, grow: 1.2 });
    }
  }

  #burst(x: number, z: number, color: Vec, count: number): void {
    if (calm()) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.28;
      const speed = 1 + Math.random() * 3;
      this.renderer.spawn({ x, y: 0.5, z, vx: Math.cos(a) * speed, vy: 1 + Math.random() * 3.6, vz: Math.sin(a) * speed, life: 0.5 + Math.random() * 0.5, size: 0.11, color, gravity: 6, drag: 1.2 });
    }
  }

  // Tiempo

  #tween(ms: number, run: (t: number) => void, wait = 0, real = false): Promise<void> {
    if (calm()) {
      run(1);
      return Promise.resolve();
    }
    return new Promise((done) => { this.#tweens.add({ start: (real ? this.#real : this.#clock) + wait, ms, real, run, done }); });
  }

  /** Espera en tiempo de verdad, sin que la frene la cámara lenta. */
  #hold(ms: number): Promise<void> {
    return this.#tween(ms, () => {}, 0, true);
  }

  #frame(now: number): void {
    requestAnimationFrame((next) => this.#frame(next));
    const gap = now - this.#frames.last;
    // Por encima de unos 75 por segundo no se nota y se gasta batería: las pantallas de 120 y 144 se saltan uno de cada dos.
    if (gap < 9) return;
    this.#frames.last = now;
    this.#adapt(gap);
    const real = (Math.min(gap, 60) / 1000) * (this.#rush ? 7 : 1);
    const step = real * this.#speed;
    this.#real += real * 1000;
    this.#clock += step * 1000;
    for (const tween of [...this.#tweens]) {
      const now = tween.real ? this.#real : this.#clock;
      // Una animación anterior de este mismo fotograma puede haber cortado las demás.
      if (now < tween.start || !this.#tweens.has(tween)) continue;
      const t = clamp((now - tween.start) / tween.ms);
      tween.run(t);
      if (t === 1 && this.#tweens.delete(tween)) tween.done();
    }
    for (let i = this.#chunks.length - 1; i >= 0; i--) {
      const chunk = this.#chunks[i]!;
      const { place } = chunk;
      chunk.age += step;
      chunk.vy -= 11 * step;
      place.x += chunk.vx * step;
      place.y += chunk.vy * step;
      place.z += chunk.vz * step;
      place.rx = (place.rx ?? 0) + chunk.spin * step;
      if (place.y < place.s * 0.6 && chunk.vy < 0) {
        place.y = place.s * 0.6;
        chunk.vy *= -0.34;
        chunk.vx *= 0.55;
        chunk.vz *= 0.55;
        chunk.spin *= 0.5;
      }
      if (chunk.age > 1.3) place.s *= Math.exp(-step * 7);
      if (chunk.age > 1.9) this.#chunks.splice(i, 1);
    }
    if (this.orbit && !calm()) this.#shot = { ...this.#shot, yaw: this.#shot.yaw + real * 0.07 };
    this.#eased += (this.#turn - this.#eased) * (1 - Math.exp(-real * 9));
    Object.assign(this.renderer, { yaw: this.#shot.yaw + this.#eased, pitch: this.#shot.pitch, zoom: this.#shot.zoom, lookX: this.#shot.x, lookZ: this.#shot.z });
    this.renderer.canvas.toggleAttribute('data-film', this.#filming);
    this.#paintWave();
    const solids = [...this.#units, ...[...this.#leaving].map((unit) => [-1, unit] as const)].map(([square, { kind, color, place, flash }]): Solid =>
      ({ kind, color, place, flash, ...(square === this.#selected ? { hint: GOLD } : {}) }));
    this.#cast.forEach(({ kind, color, place, flash }, i) => solids.push({ kind, color, place, flash, ...(i === this.#chosen ? { hint: GOLD } : {}) }));
    this.renderer.draw(calm() ? 0 : step, solids, this.#chunks.map(({ color, place }) => ({ kind: '', color, place })));
    this.#label();
  }

  #label(): void {
    if (this.#cast.length > 0) this.onCast?.(this.#cast.map(({ place }) => {
      const [[left, y], [right]] = [-0.5, 0.5].map((side) => this.renderer.project([place.x + side, 0, place.z])) as [readonly [number, number], readonly [number, number]];
      return { x: (left + right) / 2, y, cell: right - left };
    }));
  }

  /** Si el dispositivo no llega a 50 por segundo, baja la resolución; si después va sobrado, prueba a subirla. */
  #adapt(gap: number): void {
    const { renderer } = this;
    const frames = this.#frames;
    if (gap >= 400) return;
    frames.slow = gap > 20 ? frames.slow + 1 : Math.max(0, frames.slow - 0.4);
    frames.smooth = frames.slow < 4 ? frames.smooth + gap : 0;
    if (frames.slow > 40 && renderer.quality > 0.6) {
      renderer.quality *= 0.82;
      // Cada bajada dobla la espera, para no estar subiendo y bajando.
      frames.patience *= 2;
      frames.slow = frames.smooth = 0;
    } else if (frames.smooth > frames.patience && renderer.quality < 1) {
      renderer.quality = Math.min(1, renderer.quality / 0.82);
      frames.smooth = 0;
    }
  }

  #paintWave(): void {
    const { marks } = this.renderer;
    const age = this.#wave ? (this.#clock - this.#wave.start) / 1000 : 9;
    for (let i = 0; i < 64; i++) {
      const far = this.#wave ? Math.hypot((i & 7) - 3.5 - this.#wave.at[0], (i >> 3) - 3.5 - this.#wave.at[2]) : 0;
      const glow = [0, 0.9].reduce((sum, late) => sum + Math.exp(-(((age - late) * 9 - far) ** 2) * 0.7), 0);
      marks[i * 4 + 1] = Math.round(255 * clamp(age < 4 ? glow : 0));
    }
  }

  // Cámara

  get filming(): boolean {
    return this.#filming;
  }

  /** El plano de quien juega con ese color, por el camino más corto desde donde esté la cámara. */
  #seated(): Shot {
    const goal = this.#seat === 'w' ? 0 : Math.PI;
    const turn = ((((goal - this.#shot.yaw) % (Math.PI * 2)) + Math.PI * 3 - 1e-6) % (Math.PI * 2)) - Math.PI + 1e-6;
    return { yaw: this.#shot.yaw + turn, pitch: this.#top ? PITCH.top : PITCH.seat, zoom: 1, x: 0, z: 0 };
  }

  /** Plano corto de una casilla, un poco de lado para que se vea entre las figuras. */
  #closeUp(square: Square): Shot {
    const [x, z] = [columnOf(square), depthOf(square)];
    const side = (Math.cos(this.#shot.yaw) > 0 ? x : -x) > 0 ? 1 : -1;
    return { yaw: this.#shot.yaw + side * 0.5, pitch: PITCH.close, zoom: 0.47, x: x * 0.9, z: z * 0.9 };
  }

  /** Lleva la cámara a un plano; `swoop` la baja y la acerca a mitad de vuelo. */
  #fly(to: Shot, ms: number, swoop = 0): Promise<void> {
    const from = { ...this.#shot, yaw: this.#shot.yaw + this.#eased };
    const flight = ++this.#flight;
    this.#turn = this.#eased = 0;
    return this.#tween(ms, (t) => {
      if (flight !== this.#flight) return;
      const k = t * t * t * (t * (t * 6 - 15) + 10);
      const arc = Math.sin(Math.PI * k) * swoop;
      this.#shot = {
        yaw: lerp(from.yaw, to.yaw, k), pitch: lerp(from.pitch, to.pitch, k) - arc * 0.34, zoom: lerp(from.zoom, to.zoom, k) - arc * 0.16,
        x: lerp(from.x, to.x, k), z: lerp(from.z, to.z, k),
      };
    }, 0, true);
  }

  /** Sienta la cámara detrás de un color; si hay que cruzar el tablero, lo hace volando bajo. */
  async sit(color: Color): Promise<void> {
    const run = this.#run;
    this.#seat = color;
    this.orbit = false;
    const to = this.#seated();
    const across = Math.abs(to.yaw - this.#shot.yaw) > 1.5;
    const still = Math.abs(to.yaw - this.#shot.yaw - this.#eased) + Math.abs(to.zoom - this.#shot.zoom) + Math.abs(to.pitch - this.#shot.pitch) < 0.01;
    if (!still) {
      this.#filming = across;
      await this.#fly(to, across ? 1750 : 700, across && !this.#top ? 1 : 0);
    }
    if (run === this.#run) this.#rush = this.#filming = false;
  }

  /** Entrada de una partida: la cámara baja desde lejos hasta su sitio. */
  async arrive(color: Color): Promise<void> {
    this.#seat = color;
    this.orbit = false;
    this.#shot = { ...this.#seated() };
    this.#shot = { yaw: this.#shot.yaw - 1.5, pitch: 0.42, zoom: 1.25, x: 0, z: 0 };
    this.#filming = true;
    const run = this.#run;
    await this.#fly(this.#seated(), 2400);
    if (run === this.#run) this.#rush = this.#filming = false;
  }

  /** Plano del menú: más bajo y dando vueltas. */
  wander(): void {
    const run = this.#run;
    void this.#fly({ yaw: this.#shot.yaw + 0.5, pitch: 0.5, zoom: 0.95, x: 0, z: 0 }, 1600).then(() => { if (run === this.#run) this.orbit = true; });
  }

  view(top: boolean): void {
    this.#top = top;
    void this.sit(this.#seat);
  }

  /** Señala la figura que conviene mover y, si se da, también el destino. */
  hint(...squares: Square[]): void {
    this.#select(null);
    this.#hint = squares;
    this.#mark();
  }

  // Señales y toques

  #select(square: Square | null): void {
    this.#selected = square;
    this.#moves = square === null ? [] : legalMoves(this.#position!, square);
    if (square !== null) this.#hint = [];
    this.#mark();
  }

  #mark(): void {
    const position = this.#position;
    if (!position) return;
    const { marks } = this.renderer;
    const mark = (at: Square, value: number): void => { marks[cellOf(at) * 4] = value; };
    for (let i = 0; i < 64; i++) marks[i * 4] = marks[i * 4 + 2] = 0;
    if (this.#last) for (const at of [this.#last.from, this.#last.to]) mark(at, MARK.last);
    if (isInCheck(position)) mark(position.board.findIndex((piece) => piece?.type === 'k' && piece.color === position.turn), MARK.check);
    this.#hint.forEach((at, i) => mark(at, i === 0 ? MARK.selected : MARK.target));
    if (this.#selected !== null) mark(this.#selected, MARK.selected);
    for (const move of this.#moves) mark(move.to, isCapture(position, move) ? MARK.capture : MARK.target);
    if (this.#cursor !== null) marks[cellOf(this.#cursor) * 4 + 2] = 255;
  }

  /** Juega a esa casilla si se puede. Al coronar hay varias jugadas y elige la interfaz. */
  #attempt(to: Square | null, dropped: boolean): boolean {
    const moves = this.#moves.filter((move) => move.to === to);
    if (moves.length === 0) return false;
    if (moves.length > 1 && dropped) this.#return(moves[0]!.from);
    this.#onMove(moves, dropped && moves.length === 1);
    return true;
  }

  #owns(square: Square | null): square is Square {
    return square !== null && this.#playable && this.#position?.board[square]?.color === this.#position?.turn;
  }

  #key(event: KeyboardEvent): void {
    if (!this.active) return;
    const step = { ArrowUp: 8, ArrowDown: -8, ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step !== undefined) {
      event.preventDefault();
      const [from, way] = [this.#cursor, this.#seat === 'w' ? step : -step];
      if (from === null) this.#cursor = this.#seat === 'w' ? 12 : 52;
      else if (from + way >= 0 && from + way < 64 && (Math.abs(way) === 8 || from >> 3 === (from + way) >> 3)) this.#cursor = from + way;
      this.#mark();
      this.#onCursor(this.#cursor!);
    } else if ((event.key === 'Enter' || event.key === ' ') && this.#cursor !== null) {
      event.preventDefault();
      if (this.#filming) this.#rush = true;
      else if (!this.#attempt(this.#cursor, false)) this.#select(this.#owns(this.#cursor) && this.#cursor !== this.#selected ? this.#cursor : null);
    } else if (event.key === 'Escape') this.#select(null);
  }

  #floor(event: PointerEvent, height = 0): Vec {
    const { from, to } = this.renderer.ray(event.clientX, event.clientY);
    return add(from, to, (height - from[1]) / to[1]);
  }

  #squareUnder(event: PointerEvent, height = 0): Square | null {
    const [x, , z] = this.#floor(event, height);
    const [file, row] = [Math.floor(x + 4), Math.floor(z + 4)];
    return file >= 0 && file < 8 && row >= 0 && row < 8 ? (7 - row) * 8 + file : null;
  }

  /** La figura propia que se ve bajo el puntero, aunque asome sobre la casilla de detrás. */
  #figureUnder(event: PointerEvent): Square | null {
    // Desde arriba cada figura es plana y no se sale de su casilla.
    if (this.#top) return this.#squareUnder(event);
    const { from, to } = this.renderer.ray(event.clientX, event.clientY);
    let found: { square: Square; far: number } | null = null;
    for (const [square, { color, kind, place }] of this.#units) {
      if (!this.#playable || color !== this.#position!.turn) continue;
      const tall = { p: 0.62, r: 0.8, n: 1, b: 1, q: 0.98, k: 1.25 }[kind] ?? 1;
      for (let y = 0.1; y < tall; y += 0.12) {
        const k = (y - from[1]) / to[1];
        const [x, , z] = add(from, to, k);
        if (Math.hypot(x - place.x, z - place.z) < (y < 0.25 ? 0.36 : 0.24) && (!found || k < found.far)) found = { square, far: k };
      }
    }
    return found?.square ?? null;
  }

  #down(event: PointerEvent): void {
    if (!this.active || !this.#position || this.#press || !event.isPrimary || event.button !== 0) return;
    if (this.#filming) {
      this.#rush = true;
      return;
    }
    if (this.#cursor !== null) this.#cursor = null;
    const floor = this.#squareUnder(event);
    const target = floor !== null && this.#moves.some(({ to }) => to === floor);
    // Una figura alta puede tapar la casilla de otra: si la que se ve no puede mover, vale la de detrás.
    const seen = [this.#figureUnder(event), floor].filter((square) => square !== null);
    const under = target ? null : seen.find((square) => legalMoves(this.#position!, square).length > 0) ?? seen[0] ?? null;
    const own = this.#owns(under);
    this.#press = {
      id: event.pointerId, x: event.clientX, y: event.clientY, square: target ? floor : own ? under : null,
      again: own && under === this.#selected, dragging: false, yaw: this.#turn,
    };
    if (own) this.#select(under);
    else if (!target) this.#select(null);
    this.renderer.canvas.setPointerCapture(event.pointerId);
  }

  #drag(event: PointerEvent): void {
    const press = this.#press;
    if (!press || press.id !== event.pointerId) return;
    if (!press.dragging && Math.hypot(event.clientX - press.x, event.clientY - press.y) < (event.pointerType === 'mouse' ? 5 : 10)) return;
    press.dragging = true;
    const unit = press.square !== null && press.square === this.#selected ? this.#units.get(press.square) : undefined;
    if (unit) {
      const [x, , z] = this.#floor(event, 0.55);
      Object.assign(unit.place, { x: clamp(x, -5, 5), z: clamp(z, -5, 5), y: 0.45 });
    } else if (press.square === null) {
      this.#turn = clamp(press.yaw - (event.clientX - press.x) * 0.0035, -0.65, 0.65);
    }
  }

  #up(event: PointerEvent): void {
    const press = this.#press;
    if (!press || press.id !== event.pointerId) return;
    const dragged = press.dragging && press.square === this.#selected;
    const square = this.#squareUnder(event, dragged ? 0.45 : 0);
    this.#press = null;
    if ((dragged || square === press.square) && this.#attempt(square, dragged)) return;
    this.#return(press.square);
    if (press.again && !press.dragging) this.#select(null);
  }

  #release(): void {
    const square = this.#press?.square ?? null;
    this.#press = null;
    this.#return(square);
  }

  #return(square: Square | null): void {
    const unit = square === null ? undefined : this.#units.get(square);
    if (unit && square !== null) void this.#travel(unit, square, true);
  }
}
