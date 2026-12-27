import { applyMove, isCapture, isEnPassant, isInCheck, legalMoves } from '../src/rules/index.ts';
import type { Color, Move, Position, Square } from '../src/rules/index.ts';
import { pieceOrigins } from '../src/ui/layout.ts';
import { FIGURES } from './arenas.ts';
import { add, clamp, lerp, smooth } from './math.ts';
import type { Pose, Vec } from './math.ts';
import { Renderer } from './renderer.ts';
import type { Solid } from './renderer.ts';

export type MoveStyle = 'caracter' | 'salto' | 'peso' | 'estela';
export type CaptureStyle = 'anicos' | 'polvo' | 'portal' | 'derribo';
export type MateStyle = 'onda' | 'rayo' | 'derrumbe';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
interface Unit { kind: string; readonly color: Color; readonly place: Mutable<Pose> & { x: number; y: number; z: number; s: number }; flash: number }
interface Chunk { readonly color: Color; readonly place: Mutable<Pose> & { x: number; y: number; z: number; s: number }; vx: number; vy: number; vz: number; spin: number; age: number }

/** Qué se marca en cada casilla; los números los entiende el shader. */
const MARK = { last: 1, target: 2, selected: 3, capture: 4, check: 5 } as const;
const GOLD: Vec = [1.5, 0.9, 0.2];

const columnOf = (square: Square): number => (square & 7) - 3.5;
const depthOf = (square: Square): number => 3.5 - (square >> 3);
const cellOf = (square: Square): number => (7 - (square >> 3)) * 8 + (square & 7);
const heading = (color: Color): number => (color === 'w' ? -1.2 : 0);
export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** El tablero jugable: figuras, señales, toques y animaciones. */
export class Stage {
  readonly renderer: Renderer;
  move: MoveStyle = 'caracter';
  capture: CaptureStyle = 'anicos';
  mate: MateStyle = 'onda';
  readonly #onMove: (move: Move, dropped: boolean) => void;
  readonly #onTouch: () => void;
  readonly #units = new Map<Square, Unit>();
  readonly #leaving = new Set<Unit>();
  readonly #chunks: Chunk[] = [];
  readonly #tweens = new Set<{ start: number; readonly ms: number; readonly run: (t: number) => void; readonly done: () => void }>();
  #position: Position | null = null;
  #last: Move | null = null;
  #playable = false;
  #selected: Square | null = null;
  #moves: Move[] = [];
  #press: { id: number; x: number; y: number; square: Square | null; again: boolean; dragging: boolean; yaw: number } | null = null;
  #clock = 0;
  #wave: { at: Vec; start: number } | null = null;
  #pitch = 0.78;
  #yaw = 0;
  #frames = { last: 0, slow: 0 };

  constructor(renderer: Renderer, onMove: (move: Move, dropped: boolean) => void, onTouch: () => void) {
    this.renderer = renderer;
    this.#onMove = onMove;
    this.#onTouch = onTouch;
    const { canvas } = renderer;
    canvas.addEventListener('pointerdown', (event) => this.#down(event));
    canvas.addEventListener('pointermove', (event) => this.#drag(event));
    canvas.addEventListener('pointerup', (event) => this.#up(event));
    canvas.addEventListener('pointercancel', () => this.#release());
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    requestAnimationFrame((now) => this.#frame(now));
  }

  // Posición

  /** Coloca una posición de golpe; con `entrance`, las figuras caen del cielo. */
  set(position: Position, last: Move | null, playable: boolean, entrance = false): void {
    this.#tweens.forEach(({ done }) => done());
    this.#tweens.clear();
    this.#units.clear();
    this.#leaving.clear();
    this.#chunks.length = 0;
    this.#wave = null;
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

  #unit(kind: string, color: Color, square: Square): Unit {
    return { kind, color, place: { x: columnOf(square), y: 0, z: depthOf(square), s: 1, ry: kind === 'n' ? heading(color) : 0 }, flash: 0 };
  }

  #settle(position: Position, last: Move | null, playable: boolean): void {
    this.#position = position;
    this.#last = last;
    this.#playable = playable;
    this.#select(null);
  }

  /** Anima una jugada legal desde la posición que se ve. */
  async play(move: Move, playable: boolean, dropped: boolean): Promise<void> {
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
    await Promise.all(travels.map(({ to, unit }) => this.#travel(unit, to, dropped && to === move.to)));
    if (move.promotion) this.#crown(this.#units.get(move.to)!, move.promotion);
    if (victim) {
      const push: Vec = [Math.sign(columnOf(move.to) - columnOf(move.from)), 0, Math.sign(depthOf(move.to) - depthOf(move.from))];
      this.#take(victim, push);
      await this.#tween(260, () => {});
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
    const [, king] = entry;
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
      }
    }
    const fall = async (unit: Unit, wait: number, side: number): Promise<void> => {
      const { place } = unit;
      await this.#tween(520, (t) => { place.rz = -side * 0.14 * Math.sin(Math.PI * 2 * t) * t; }, wait);
      await this.#tween(480, (t) => { place.rz = side * 1.5 * t ** 2.4; place.y = 0.24 * t * t; });
      this.#dust(place.x - side * 0.6, place.z, 12, 1);
      this.renderer.shake = 0.05;
      await this.#tween(260, (t) => { place.rz = side * (1.5 - 0.16 * Math.sin(Math.PI * t)); });
    };
    if (this.mate === 'derrumbe') for (const unit of this.#units.values()) {
      if (unit.color === loser && unit !== king) void fall(unit, 600 + 170 * Math.hypot(unit.place.x - at[0], unit.place.z - at[2]), Math.random() < 0.5 ? -1 : 1);
    }
    await fall(king, this.mate === 'onda' ? 500 : 0, 1);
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

  #tween(ms: number, run: (t: number) => void, wait = 0): Promise<void> {
    if (calm()) {
      run(1);
      return Promise.resolve();
    }
    return new Promise((done) => { this.#tweens.add({ start: this.#clock + wait, ms, run, done }); });
  }

  #frame(now: number): void {
    requestAnimationFrame((next) => this.#frame(next));
    const gap = now - this.#frames.last;
    this.#frames.last = now;
    // Si el dispositivo no llega, se dibuja con menos resolución.
    this.#frames.slow = gap > 30 && gap < 400 ? this.#frames.slow + 1 : Math.max(0, this.#frames.slow - 0.4);
    if (this.#frames.slow > 24 && this.renderer.quality > 0.5) {
      this.renderer.quality *= 0.82;
      this.#frames.slow = 0;
    }
    const step = Math.min(gap, 60) / 1000;
    this.#clock += step * 1000;
    for (const tween of [...this.#tweens]) {
      if (this.#clock < tween.start) continue;
      const t = clamp((this.#clock - tween.start) / tween.ms);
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
    const ease = 1 - Math.exp(-step * 6);
    this.renderer.pitch += (this.#pitch - this.renderer.pitch) * ease;
    this.renderer.yaw += (this.#yaw - this.renderer.yaw) * ease;
    this.renderer.zoom += (1 - this.renderer.zoom) * ease * 0.45;
    this.#paintWave();
    const solids = [...this.#units, ...[...this.#leaving].map((unit) => [-1, unit] as const)].map(([square, { kind, color, place, flash }]): Solid =>
      ({ kind, color, place, flash, ...(square === this.#selected ? { hint: GOLD } : {}) }));
    this.renderer.draw(calm() ? 0 : step, solids, this.#chunks.map(({ color, place }) => ({ kind: '', color, place })));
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

  view(top: boolean): void {
    this.#pitch = top ? 1.42 : 0.78;
    this.#yaw = 0;
  }

  /** Acercamiento de cine al estrenar escenario. */
  sweep(): void {
    if (calm()) return;
    this.renderer.zoom = 1.38;
    this.renderer.yaw = 0.42;
  }

  // Señales y toques

  #select(square: Square | null): void {
    this.#selected = square;
    const position = this.#position!;
    this.#moves = square === null ? [] : legalMoves(position, square);
    const { marks } = this.renderer;
    const mark = (at: Square, value: number): void => { marks[cellOf(at) * 4] = value; };
    for (let i = 0; i < 64; i++) marks[i * 4] = 0;
    if (this.#last) for (const at of [this.#last.from, this.#last.to]) mark(at, MARK.last);
    if (isInCheck(position)) mark(position.board.findIndex((piece) => piece?.type === 'k' && piece.color === position.turn), MARK.check);
    if (square !== null) mark(square, MARK.selected);
    for (const move of this.#moves) mark(move.to, isCapture(position, move) ? MARK.capture : MARK.target);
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
    const { from, to } = this.renderer.ray(event.clientX, event.clientY);
    let found: { square: Square; far: number } | null = null;
    for (const [square, { color, kind, place }] of this.#units) {
      if (!this.#playable || color !== this.#position!.turn) continue;
      const tall = { p: 0.8, r: 0.95, n: 1.1, b: 1.2, q: 1.3, k: 1.55 }[kind] ?? 1;
      for (let y = 0.1; y < tall; y += 0.12) {
        const k = (y - from[1]) / to[1];
        const [x, , z] = add(from, to, k);
        if (Math.hypot(x - place.x, z - place.z) < (y < 0.25 ? 0.36 : 0.24) && (!found || k < found.far)) found = { square, far: k };
      }
    }
    return found?.square ?? null;
  }

  #down(event: PointerEvent): void {
    if (!this.#position || this.#press || !event.isPrimary || event.button !== 0) return;
    this.#onTouch();
    const floor = this.#squareUnder(event);
    const target = floor !== null && this.#moves.some(({ to }) => to === floor);
    // Una figura alta puede tapar la casilla de otra: si la que se ve no puede mover, vale la de detrás.
    const seen = [this.#figureUnder(event), floor].filter((square) => square !== null);
    const under = target ? null : seen.find((square) => legalMoves(this.#position!, square).length > 0) ?? seen[0] ?? null;
    const own = under !== null && this.#playable && this.#position.board[under]?.color === this.#position.turn;
    this.#press = {
      id: event.pointerId, x: event.clientX, y: event.clientY, square: target ? floor : own ? under : null,
      again: own && under === this.#selected, dragging: false, yaw: this.#yaw,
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
      this.#yaw = clamp(press.yaw - (event.clientX - press.x) * 0.0035, -0.65, 0.65);
    }
  }

  #up(event: PointerEvent): void {
    const press = this.#press;
    if (!press || press.id !== event.pointerId) return;
    const dragged = press.dragging && press.square === this.#selected;
    const square = this.#squareUnder(event, dragged ? 0.45 : 0);
    const move = this.#moves.find(({ to }) => to === square);
    this.#press = null;
    if (move && (dragged || square === press.square)) {
      // Aquí se corona siempre dama: es una muestra, no la partida.
      this.#onMove(this.#moves.find(({ to, promotion }) => to === square && (!promotion || promotion === 'q')) ?? move, dragged);
      return;
    }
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
