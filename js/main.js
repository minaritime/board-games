import { findGame, GAMES } from './catalog.js';
import { el } from './dom.js';
import { createGame, replay } from './registry.js';
import { Surface } from './surface.js';
import { Table } from './table.js';

const HUB = 'https://minaritime.github.io/';
const app = document.getElementById('app');
let leave = () => {};

function sampleGame({ id, sample }) {
  if (sample.moves !== 'first12') return replay(id, sample.config, sample.moves);
  const g = createGame(id, {});
  for (let i = 0; i < 14; i += 1) { const m = g.legalMoves(); g.play(m[(i * 7 + 3) % m.length]); }
  return g;
}

function showHome() {
  document.title = '보드게임';
  const cards = GAMES.map((g) => {
    const canvas = el('canvas');
    const box = el('span', { class: 'mini' }, canvas);
    return { g, canvas, box, node: el('a', { class: `card card-${g.id}`, href: `#${g.id}` }, box, el('span', { class: 'card-name' }, g.name)) };
  });
  app.className = 'home';
  app.replaceChildren(
    el('header', { class: 'home-top' }, el('h1', {}, '보드게임'), el('a', { class: 'link', href: HUB }, '메인화면')),
    el('nav', { class: 'cards', 'aria-label': '게임' }, cards.map((c) => c.node)),
  );
  const draw = () => {
    for (const { g, canvas, box } of cards) {
      const surface = new Surface(canvas, box);
      const config = g.sample.config ?? {};
      surface.fit(g.view.size(config));
      const ui = { config, flipped: false, canMove: false, hover: null, selected: null, anim: null };
      surface.paint((ctx) => g.view.draw(ctx, sampleGame(g), ui));
    }
  };
  draw();
  window.addEventListener('resize', draw);
  leave = () => window.removeEventListener('resize', draw);
}

function route() {
  leave();
  leave = () => {};
  const game = findGame(location.hash.slice(1));
  if (!game) { showHome(); return; }
  document.title = game.name;
  const table = new Table(app, game);
  leave = () => table.destroy();
}

window.addEventListener('hashchange', route);
route();
