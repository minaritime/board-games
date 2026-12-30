// 대국 화면: 설정 고르기, 두기, 봇 부르기, 무르기
import { Bot } from './bot.js';
import { LEVELS } from './catalog.js';
import { el } from './dom.js';
import { createGame, replay } from './registry.js';
import { load, save } from './store.js';
import { Surface } from './surface.js';

const BOT_PAUSE = 380;
const RESIGN = 'resign';
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

export class Table {
  constructor(root, info) {
    this.info = info;
    this.view = info.view;
    this.bot = new Bot();
    this.round = 0; // 바뀌면 앞서 하던 생각·움직임은 버린다
    this.settings = this.readSettings();
    this.session = null;
    this.phase = 'setup'; // setup | play | busy | over
    this.ui = { config: {}, flipped: false, canMove: false, hover: null, selected: null, anim: null, aim: null, falling: null, frame: 0 };
    this.build(root);
    const saved = load(info.id, 'session');
    if (!this.resume(saved)) this.openSetup();
  }

  readSettings() {
    const saved = load(this.info.id, 'settings') ?? {};
    const options = {};
    for (const o of this.info.options) options[o.key] = o.values.some(([v]) => v === saved.options?.[o.key]) ? saved.options[o.key] : o.initial;
    return { level: LEVELS[saved.level] ? saved.level : 1, human: saved.human === 1 ? 1 : 0, options };
  }

  build(root) {
    this.canvas = el('canvas', { 'aria-label': `${this.info.name} 판` });
    this.box = el('div', { class: 'board-box' }, this.canvas);
    this.panel = el('aside', { class: 'panel' });
    this.choice = el('div', { class: 'choice', hidden: true });
    root.className = `table table-${this.info.id}${this.view.bare ? ' is-bare' : ''}`;
    root.replaceChildren(
      el('header', { class: 'table-top' }, el('a', { class: 'link', href: '#' }, '목록'), el('h1', {}, this.info.name)),
      this.box, this.panel, this.choice,
    );
    this.surface = new Surface(this.canvas, this.box);
    this.canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    this.canvas.addEventListener('pointermove', (e) => this.onMove(e));
    this.canvas.addEventListener('pointerup', (e) => this.onUp(e));
    this.canvas.addEventListener('pointercancel', () => this.clearPointer());
    this.canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !this.ui.aim) this.clearPointer(); });
    this.resizer = new ResizeObserver(() => { this.fit(); this.repaint(); });
    this.resizer.observe(this.box);
  }

  destroy() {
    this.round += 1;
    this.bot.cancel();
    cancelAnimationFrame(this.ui.frame);
    this.resizer.disconnect();
  }

  /* ---------- 상태 바꾸기 ---------- */
  setUi(patch) { this.ui = { ...this.ui, ...patch }; }

  stop() {
    this.round += 1;
    this.bot.cancel();
    cancelAnimationFrame(this.ui.frame);
    this.choice.hidden = true;
    this.setUi({ anim: null, aim: null, falling: null, selected: null, hover: null, canMove: false });
    return this.round;
  }

  openSetup() {
    this.stop();
    this.phase = 'setup';
    this.session = null;
    save(this.info.id, 'session', null);
    this.previewSetup();
    this.renderPanel();
  }

  previewSetup() {
    const { human, options } = this.settings;
    const config = this.info.toConfig(options, human);
    this.game = createGame(this.info.id, config);
    this.setUi({ config, flipped: human === 1 });
    this.fit();
    this.repaint();
  }

  start() {
    const { level, human, options } = this.settings;
    save(this.info.id, 'settings', this.settings);
    this.stop();
    this.enter({ level, human, config: this.info.toConfig(options, human), moves: [] });
  }

  resume(saved) {
    if (!saved?.moves || !LEVELS[saved.level]) return false;
    try { this.enter(saved); return true; } catch (e) { console.error('저장된 판을 읽지 못함', e); return false; }
  }

  /** 판(session)을 펼치고 이어서 진행한다. */
  enter(session) {
    this.session = session;
    this.game = this.rebuild(session.moves);
    this.setUi({ config: session.config, flipped: session.human === 1 });
    this.fit();
    this.next();
  }

  rebuild(moves) { return replay(this.info.id, this.session.config, moves.filter((m) => m !== RESIGN)); }

  outcome() {
    if (this.session.moves.at(-1) === RESIGN) return { winner: this.session.human, note: '불계' };
    return this.game.result();
  }

  /** 지금 차례에 맞춰 사람을 기다리거나 봇을 부른다. */
  next() {
    save(this.info.id, 'session', this.session);
    const { human } = this.session;
    if (this.outcome()) { this.phase = 'over'; this.settle(false); return; }
    if (this.game.needsScore) { this.askBot('judge'); return; }
    const forced = this.view.forced?.(this.game);
    if (forced) { this.commit(forced); return; }
    if (this.game.turn !== human) { this.askBot('move'); return; }
    this.phase = 'play';
    this.settle(true);
  }

  settle(canMove) {
    this.setUi({ canMove, selected: null });
    this.repaint();
    this.renderPanel();
  }

  async askBot(kind) {
    this.phase = 'busy';
    this.settle(false);
    const round = this.round;
    const { level, config, moves } = this.session;
    try {
      const [move] = await Promise.all([this.bot[kind]({ game: this.info.id, level, config, moves }), wait(BOT_PAUSE)]);
      if (round !== this.round) return;
      if (move !== RESIGN && !this.game.legal(move)) throw new Error(`둘 수 없는 수: ${JSON.stringify(move)}`);
      this.commit(move);
    } catch (e) {
      if (round !== this.round) return;
      console.error('봇 오류', e);
      this.phase = 'error';
      this.renderPanel();
    }
  }

  async commit(move) {
    const round = this.round;
    this.phase = 'busy';
    this.setUi({ canMove: false, selected: null, hover: null, aim: null });
    if (this.view.animate && move !== RESIGN) {
      this.renderPanel();
      await this.view.animate(this.game, move, this.ui, (g) => this.repaint(g));
      if (round !== this.round) return;
    }
    this.session = { ...this.session, moves: [...this.session.moves, move] };
    if (move !== RESIGN) this.game.play(move);
    if (!this.view.animate && move !== RESIGN) {
      this.renderPanel();
      await this.tween(round);
      if (round !== this.round) return;
    }
    this.next();
  }

  /** 방금 둔 수를 부드럽게 보여 준다. */
  tween(round) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
    return new Promise((done) => {
      const begin = performance.now();
      const frame = (now) => {
        if (round !== this.round) { done(); return; }
        const t = Math.max(0, Math.min(1, (now - begin) / this.view.duration));
        this.setUi({ anim: t < 1 ? { t } : null });
        this.repaint();
        if (t < 1) this.ui.frame = requestAnimationFrame(frame);
        else done();
      };
      this.setUi({ anim: { t: 0 } });
      this.ui.frame = requestAnimationFrame(frame);
    });
  }

  /** 내가 두기 직전으로 돌아갈 수 있는 수의 개수. 없으면 -1 */
  undoPoint() {
    if (!this.session) return -1;
    const moves = this.session.moves.filter((m) => m !== RESIGN);
    const g = createGame(this.info.id, this.session.config);
    let point = -1;
    moves.forEach((m, i) => {
      if (g.turn === this.session.human && !g.needsScore && !this.view.forced?.(g)) point = i;
      g.play(m);
    });
    return point;
  }

  undo() {
    const point = this.undoPoint();
    if (point < 0) return;
    this.stop();
    this.enter({ ...this.session, moves: this.session.moves.slice(0, point) });
  }

  /* ---------- 누르기 ---------- */
  cellAt(event) {
    const { x, y } = this.surface.toUnit(event);
    return this.view.hit(x, y, this.game, this.ui);
  }

  onDown(event) {
    if (!this.ui.canMove || event.button > 0) return;
    this.canvas.setPointerCapture(event.pointerId);
    const cell = this.cellAt(event);
    this.setUi({ hover: cell, aim: this.view.drag && cell !== null ? { i: cell, power: 0 } : null });
    this.repaint();
  }

  onMove(event) {
    if (!this.ui.canMove) return;
    if (this.ui.aim) {
      const { x, y } = this.surface.toUnit(event);
      this.setUi({ aim: this.view.aim(this.ui.aim.i, x, y, this.game, this.ui) });
      this.repaint();
      return;
    }
    const cell = this.cellAt(event);
    if (cell === this.ui.hover) return;
    this.setUi({ hover: cell });
    this.repaint();
  }

  onUp(event) {
    if (!this.ui.canMove) return;
    if (this.view.drag) {
      const shot = this.ui.aim && this.view.release(this.ui.aim);
      this.clearPointer();
      if (shot) this.commit(shot);
      return;
    }
    const act = this.view.click(this.cellAt(event), this.game, this.ui);
    if (event.pointerType !== 'mouse') this.setUi({ hover: null });
    if (act.move !== undefined) this.commit(act.move);
    else if (act.choose) this.askChoice(act.choose);
    else { this.setUi({ selected: act.select ?? null }); this.repaint(); }
  }

  clearPointer() {
    this.setUi({ hover: null, aim: null });
    this.repaint();
  }

  /** 승격할 말 고르기 */
  askChoice(moves) {
    const buttons = moves.map((m) => {
      const canvas = el('canvas', { width: 144, height: 144 });
      const ctx = canvas.getContext('2d');
      ctx.scale(144, 144);
      this.view.drawChoice(ctx, m, this.game.turn);
      return el('button', { type: 'button', 'aria-label': this.view.choiceName(m), onclick: () => { this.choice.hidden = true; this.commit(m); } }, canvas);
    });
    this.choice.replaceChildren(el('div', { class: 'choice-row' }, buttons));
    this.choice.hidden = false;
    buttons[0].focus();
  }

  /* ---------- 그리기 ---------- */
  fit() { if (this.game) this.surface.fit(this.view.size(this.ui.config)); }

  repaint(game = this.game) {
    if (!game) return;
    this.surface.paint((ctx) => this.view.draw(ctx, game, this.ui));
    this.canvas.classList.toggle('can-press', this.ui.canMove && this.ui.hover !== null);
  }

  renderPanel() {
    if (this.phase === 'setup') this.panel.replaceChildren(...this.setupPanel());
    else this.panel.replaceChildren(...this.playPanel());
  }

  setupPanel() {
    const { sides, options } = this.info;
    const s = this.settings;
    const change = (patch) => { this.settings = { ...this.settings, ...patch }; this.previewSetup(); this.renderPanel(); };
    return [
      group('난이도', LEVELS.map((name, i) => [i, name]), s.level, (level) => change({ level }), 'levels'),
      group('내 편', sides.map((name, i) => [i, name]), s.human, (human) => change({ human })),
      ...options.map((o) => group(o.label, o.values, s.options[o.key], (v) => change({ options: { ...s.options, [o.key]: v } }), values4(o))),
      el('button', { type: 'button', class: 'main-button', onclick: () => this.start() }, '시작'),
    ];
  }

  playPanel() {
    const { human, level } = this.session;
    const end = this.outcome();
    const notes = this.info.info?.(this.game) ?? ['', ''];
    const row = (side, name) => el('div', { class: `player${!end && this.game.turn === side ? ' is-turn' : ''}` },
      el('i', { class: `chip chip-${this.info.id}-${side}` }), el('b', {}, name), el('span', {}, notes[side]));
    const out = [el('div', { class: 'players' }, row(human ^ 1, LEVELS[level]), row(human, '나'))];
    if (end) {
      const word = end.winner === -1 ? '무승부' : end.winner === human ? '승리' : '패배';
      out.push(el('p', { class: `result ${end.winner === human ? 'is-win' : ''}`, role: 'status' }, el('strong', {}, word), end.note ? el('span', {}, end.note) : null));
    }
    if (this.phase === 'error') out.push(el('button', { type: 'button', class: 'main-button', onclick: () => { this.stop(); this.next(); } }, '봇 다시 부르기'));
    if (end) out.push(el('button', { type: 'button', class: 'main-button', onclick: () => this.start() }, '다시 하기'));
    const { skip } = this.view;
    out.push(el('div', { class: 'tools' },
      el('button', { type: 'button', disabled: this.undoPoint() < 0, onclick: () => this.undo() }, '무르기'),
      skip && !end ? el('button', { type: 'button', disabled: this.phase !== 'play' || !this.game.legal(skip.move), onclick: () => this.commit(skip.move) }, skip.label) : null,
      el('button', { type: 'button', onclick: () => this.openSetup() }, '새 게임')));
    return out;
  }
}

const values4 = (o) => (o.values.length === 4 ? 'pairs' : '');

function group(label, values, now, onPick, extra = '') {
  return el('div', { class: `group ${extra}`, role: 'group', 'aria-label': label },
    el('span', { class: 'group-label' }, label),
    el('div', { class: 'segments' }, values.map(([v, name]) => el('button', { type: 'button', 'aria-pressed': String(v === now), onclick: () => onPick(v) }, name))));
}
