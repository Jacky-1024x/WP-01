import { initPage, storage, toast } from '../../js/pwa.js';
import { play } from '../../js/sfx.js';
import * as game from './engine.js';

initPage();

const HEX = 10;
const metaStore = storage('h5.catchcat.meta', null);
const stateStore = storage('h5.catchcat.state', null);

const $ = (id) => document.getElementById(id);
const svg = $('board');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const CAT = `<g class="pet pet-cat">
  <ellipse class="shadow" cx="0" cy="4.6" rx="4.2" ry="1.3"/>
  <path class="tail" d="M-4.6 1.2c-1.6 1.8-.4 3.6 1.2 3.2"/>
  <ellipse class="body" cx="0" cy="1.6" rx="4.6" ry="3.5"/>
  <circle class="body" cx="0" cy="-2.1" r="3.3"/>
  <path class="ear" d="M-3.1-3.8-2.2-7.2-.4-4.2Z"/>
  <path class="ear" d="M3.1-3.8 2.2-7.2.4-4.2Z"/>
  <path class="inner" d="M-2.7-4.4-2.2-6.2-1.1-4.5Z"/>
  <path class="inner" d="M2.7-4.4 2.2-6.2 1.1-4.5Z"/>
  <circle class="eye" cx="-1.2" cy="-2.3" r=".5"/>
  <circle class="eye" cx="1.2" cy="-2.3" r=".5"/>
  <path class="nose" d="M0-1.4.8-.6H-.8Z"/>
</g>`;

const FOX = `<g class="pet pet-fox">
  <ellipse class="shadow" cx="0" cy="4.6" rx="4.2" ry="1.3"/>
  <path class="tail" d="M4.2 2.4c2.4 1.4 3.2-.4 1.6-1.6"/>
  <ellipse class="body" cx="0" cy="1.7" rx="4.4" ry="3.3"/>
  <circle class="body" cx="0" cy="-2" r="3.2"/>
  <path class="ear" d="M-2.8-3.6-3.4-8-.2-4.2Z"/>
  <path class="ear" d="M2.8-3.6 3.4-8 .2-4.2Z"/>
  <path class="inner" d="M-2.4-4.2-2.8-6.8-.8-4.4Z"/>
  <path class="inner" d="M2.4-4.2 2.8-6.8.8-4.4Z"/>
  <ellipse class="muzzle" cx="0" cy="-0.6" rx="1.7" ry="1.15"/>
  <circle class="eye" cx="-1.15" cy="-2.3" r=".48"/>
  <circle class="eye" cx="1.15" cy="-2.3" r=".48"/>
  <circle class="nose" cx="0" cy="-1" r=".38"/>
</g>`;

function loadMeta() {
  const raw = metaStore.get() || {};
  const meta = {
    skin: raw.skin === 'fox' ? 'fox' : 'cat',
    unlocked: clamp(raw.unlocked ?? 1, 1, game.LEVELS.length),
    best: {},
    helpSeen: !!raw.helpSeen,
  };
  if (raw.best && typeof raw.best === 'object') {
    for (let i = 0; i < game.LEVELS.length; i++) {
      const item = raw.best[String(i)];
      if (!item || !Number.isInteger(item.steps) || item.steps < 1) continue;
      if (item.stars !== game.starsFor(i, item.steps)) continue;
      meta.best[String(i)] = { steps: item.steps, stars: item.stars };
    }
  }
  return meta;
}

function clamp(n, min, max) {
  n = Number(n);
  if (!Number.isInteger(n)) return min;
  return Math.min(max, Math.max(min, n));
}

const meta = loadMeta();
let state = game.fromJSON(stateStore.get());
if (!state || state.level >= meta.unlocked || state.status !== 'play') {
  state = game.newGame(state && state.level < meta.unlocked ? state.level : 0);
}

let gen = 0;
let busy = false;
let winSnap = null;

function petName() {
  return meta.skin === 'fox' ? '小狐' : '小猫';
}

function starText(n) {
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

function persist() {
  metaStore.set(meta);
  stateStore.set(state && state.status === 'play' ? game.toJSON(state) : null);
}

function axial(q, r) {
  return {
    x: HEX * Math.sqrt(3) * (q + r / 2),
    y: HEX * 1.5 * r,
  };
}

function hexPoints(x, y) {
  const s = HEX * 0.92;
  let pts = '';
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    pts += `${x + s * Math.cos(a)},${y + s * Math.sin(a)} `;
  }
  return pts.trim();
}

function ensureBoard() {
  if (svg.dataset.radius === String(state.radius)) return false;
  const cells = game.allCells(state.radius);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const body = cells.map((c) => {
    const p = axial(c.q, c.r);
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
    return `<g class="cell" data-q="${c.q}" data-r="${c.r}">
      <polygon points="${hexPoints(p.x, p.y)}"/>
      <g class="fence" transform="translate(${p.x} ${p.y})">
        <line x1="-3.4" y1="2.1" x2="3.4" y2="2.1"/>
        <line x1="-2.6" y1="-3.1" x2="-2.6" y2="3.1"/>
        <line x1="2.6" y1="-3.1" x2="2.6" y2="3.1"/>
      </g>
    </g>`;
  }).join('');
  const pad = HEX * 1.4;
  const vbW = maxX - minX + pad * 2;
  const vbH = maxY - minY + pad * 2;
  svg.setAttribute('viewBox', `${minX - pad} ${minY - pad} ${vbW} ${vbH}`);
  svg.style.aspectRatio = `${vbW} / ${vbH}`;
  svg.innerHTML = `<g id="cells">${body}</g><g id="actor"></g>`;
  svg.dataset.radius = String(state.radius);
  return true;
}

function syncWalls(fresh) {
  for (const cell of svg.querySelectorAll('.cell')) {
    const k = game.key(Number(cell.dataset.q), Number(cell.dataset.r));
    const wall = state.walls.has(k);
    const edge = game.isEdge(Number(cell.dataset.q), Number(cell.dataset.r), state.radius);
    cell.classList.toggle('wall', wall);
    cell.classList.toggle('open', !wall);
    cell.classList.toggle('edge', edge && !wall);
    cell.classList.toggle('fresh', wall && fresh === k);
  }
}

function moveActor(x, y, animate) {
  const actor = svg.querySelector('#actor');
  if (!actor) return;
  if (actor.dataset.skin !== meta.skin) {
    actor.innerHTML = meta.skin === 'fox' ? FOX : CAT;
    actor.dataset.skin = meta.skin;
    actor.setAttribute('aria-label', petName());
  }
  const fromX = actor.dataset.x === undefined ? x : Number(actor.dataset.x);
  const fromY = actor.dataset.y === undefined ? y : Number(actor.dataset.y);
  actor.dataset.x = String(x);
  actor.dataset.y = String(y);
  const id = ++moveActor.token;
  if (!animate || reduceMotion) {
    actor.setAttribute('transform', `translate(${x} ${y})`);
    return;
  }
  const t0 = performance.now();
  const dur = 200;
  const frame = (now) => {
    if (id !== moveActor.token) return;
    const p = Math.min(1, (now - t0) / dur);
    const e = 1 - (1 - p) ** 3;
    const hop = Math.sin(p * Math.PI) * 3.2;
    const cx = fromX + (x - fromX) * e;
    const cy = fromY + (y - fromY) * e - hop;
    actor.setAttribute('transform', `translate(${cx} ${cy})`);
    if (p < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
moveActor.token = 0;

function render(opts = {}) {
  const rebuilt = ensureBoard();
  syncWalls(opts.fresh || null);
  const shown = opts.catAt || state.cat;
  const point = axial(shown.q, shown.r);
  let dest = point;
  if (opts.run) {
    const len = Math.hypot(point.x, point.y) || 1;
    dest = {
      x: point.x + (point.x / len) * HEX * 1.8,
      y: point.y + (point.y / len) * HEX * 1.8,
    };
  }
  moveActor(dest.x, dest.y, !rebuilt && !!opts.animate);
  updateHud(shown);
  renderLevels();
}

function updateHud(cat) {
  const lv = game.LEVELS[state.level];
  $('steps').textContent = String(state.steps);
  $('par').textContent = `${lv.stars[0]} 步`;
  const plan = game.look(cat, state.walls, state.radius);
  const exit = $('exit');
  const exitStat = $('exitStat');
  exitStat.classList.remove('warn');
  if (plan.trapped) {
    exit.textContent = '无路';
  } else if (plan.distance === 0) {
    exit.textContent = '跑了';
  } else {
    exit.textContent = `${plan.distance} 步`;
    if (plan.distance === 1) exitStat.classList.add('warn');
  }
  const best = meta.best[String(state.level)];
  const d = game.diameter(state.radius);
  $('sub').textContent = `${lv.name} · ${d}×${d} · 开局 ${lv.walls} 道围栏${best ? ` · 最佳 ${best.steps} 步` : ''}`;
  const count = $('undoCount');
  if (lv.undo > 0) {
    count.hidden = false;
    count.textContent = String(state.undoLeft);
  } else {
    count.hidden = true;
  }
  $('undoBtn').disabled = !(state.undoLeft > 0 && state.past);
  $('skinLabel').textContent = meta.skin === 'fox' ? '小猫' : '小狐';
  $('skinBtn').setAttribute('aria-label', meta.skin === 'fox' ? '换成小猫' : '换成小狐');
}

function renderLevels() {
  $('levels').innerHTML = game.LEVELS.map((lv, i) => {
    const locked = i >= meta.unlocked;
    const best = meta.best[String(i)];
    const mark = locked ? '未解锁' : best ? starText(best.stars) : '未过';
    const d = game.diameter(lv.radius);
    return `<button type="button" class="level-btn${locked ? ' locked' : ''}" data-level="${i}" role="tab" aria-pressed="${i === state.level}" ${locked ? 'aria-disabled="true"' : ''}>
      <b>${lv.name}</b><small>${d}×${d}</small><small class="stars">${mark}</small>
    </button>`;
  }).join('');
}

function begin(next) {
  gen += 1;
  busy = false;
  winSnap = null;
  state = next;
  persist();
  $('resultModal').hidden = true;
  render();
}

function onCell(q, r) {
  if (busy || state.status !== 'play') return;
  const from = { q: state.cat.q, r: state.cat.r };
  const res = game.place(state, q, r);
  if (!res.ok) {
    play('error');
    if (res.reason === 'cat') toast(`${petName()}正站在这里`);
    else if (res.reason === 'wall') toast('这里已经有围栏了');
    return;
  }
  play('place');
  persist();
  const my = gen;
  const fresh = game.key(q, r);
  if (res.status === 'win') {
    render({ fresh });
    busy = true;
    setTimeout(() => {
      if (my !== gen) return;
      busy = false;
      finish('win');
    }, 200);
    return;
  }
  render({ fresh, catAt: from });
  busy = true;
  setTimeout(() => {
    if (my !== gen) return;
    render({ animate: true, run: res.status === 'lose' });
    play(res.status === 'lose' ? 'lose' : 'move');
    setTimeout(() => {
      if (my !== gen) return;
      busy = false;
      if (res.status === 'lose') finish('lose');
    }, res.status === 'lose' ? 280 : 180);
  }, 130);
}

function finish(kind) {
  let stars = 0;
  let record = false;
  if (kind === 'win') {
    winSnap = { best: structuredClone(meta.best), unlocked: meta.unlocked };
    const noted = game.commitWin(meta.best, state.level, state.steps);
    stars = noted.stars;
    record = noted.record;
    meta.unlocked = game.unlockCount(meta.unlocked, state.level);
    play('win');
  } else {
    winSnap = null;
  }
  persist();
  render(kind === 'lose' ? { run: true } : {});
  const best = meta.best[String(state.level)];
  $('resultTitle').textContent = kind === 'win' ? '围住了' : '跑掉了';
  $('resultDetail').textContent = kind === 'win'
    ? `${petName()}已经无路可走，用了 ${state.steps} 步。`
    : `${petName()}踩到了边缘，溜出去了。`;
  $('resultRecord').hidden = !record;
  $('resultStars').textContent = kind === 'win' ? starText(stars) : '';
  $('resultStats').innerHTML = kind === 'win'
    ? `<div><b>${state.steps}</b><span>步数</span></div><div><b>${starText(stars)}</b><span>本局</span></div><div><b>${best ? best.steps : '—'}</b><span>最佳</span></div>`
    : `<div><b>${state.steps}</b><span>步数</span></div><div><b>${game.LEVELS[state.level].name}</b><span>关卡</span></div>`;
  const hasNext = kind === 'win' && state.level + 1 < game.LEVELS.length;
  $('sameBtn').hidden = kind !== 'lose';
  $('againBtn').hidden = kind !== 'win';
  $('nextBtn').hidden = !hasNext;
  $('lookBtn').hidden = false;
  $('resultModal').hidden = false;
}

function onUndo() {
  if (busy && state.status === 'play') {
    // 猫还在跳时也允许收回刚落下的围栏
  }
  const terminal = state.status !== 'play';
  if (!game.undo(state)) {
    play('error');
    toast(game.LEVELS[state.level].undo ? '这局的撤销已经用过了' : '这一关不能撤销');
    return;
  }
  if (terminal && winSnap) {
    meta.best = winSnap.best;
    meta.unlocked = winSnap.unlocked;
  }
  winSnap = null;
  gen += 1;
  busy = false;
  play('move');
  persist();
  $('resultModal').hidden = true;
  render();
}

$('levels').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-level]');
  if (!btn || busy) return;
  const i = Number(btn.dataset.level);
  if (i >= meta.unlocked) {
    play('error');
    toast('先通过上一关');
    return;
  }
  if (i === state.level && state.status === 'play' && state.steps === 0) return;
  begin(game.newGame(i));
});

svg.addEventListener('pointerdown', (e) => {
  const cell = e.target.closest?.('[data-q]');
  if (!cell) return;
  onCell(Number(cell.dataset.q), Number(cell.dataset.r));
});

$('undoBtn').addEventListener('click', onUndo);
$('restartBtn').addEventListener('click', () => {
  if (busy) return;
  begin(game.restart(state));
});
$('newBtn').addEventListener('click', () => {
  if (busy) return;
  begin(game.newGame(state.level));
});
$('skinBtn').addEventListener('click', () => {
  meta.skin = meta.skin === 'fox' ? 'cat' : 'fox';
  persist();
  const actor = svg.querySelector('#actor');
  if (actor) actor.dataset.skin = '';
  render(state.status === 'lose' ? { run: true } : {});
});
$('helpBtn').addEventListener('click', () => {
  $('helpModal').hidden = false;
});
$('helpClose').addEventListener('click', () => {
  $('helpModal').hidden = true;
});
$('helpModal').addEventListener('click', (e) => {
  if (e.target === $('helpModal')) $('helpModal').hidden = true;
});
$('lookBtn').addEventListener('click', () => {
  $('resultModal').hidden = true;
});
$('sameBtn').addEventListener('click', () => begin(game.restart(state)));
$('againBtn').addEventListener('click', () => begin(game.newGame(state.level)));
$('nextBtn').addEventListener('click', () => {
  const n = state.level + 1;
  if (n < game.LEVELS.length && n < meta.unlocked) begin(game.newGame(n));
});
$('resultModal').addEventListener('click', (e) => {
  if (e.target === $('resultModal')) $('resultModal').hidden = true;
});

render();
persist();

if (!meta.helpSeen) {
  meta.helpSeen = true;
  persist();
  $('helpModal').hidden = false;
}
