// 围住小猫纯逻辑：六边形棋盘、开局围栏、最短路逃跑、过关与撤销。
// 不依赖 DOM。猫每步沿广度优先找到的最短出路跳一格；没有出路即胜，踩到边缘即负。
// 邻居顺序固定，所以同样的棋盘上，最短路的选择是确定的。

export const DIRS = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

// 先把棋盘从 9 格宽放到 13 格宽，围栏保持 16 道；再在大棋盘上把开局围栏减到 8 道。
// stars：[三星步数上限, 二星步数上限]，超过二星线但过关仍是一星。undo 是每局可撤销的次数。
export const LEVELS = [
  { name: '暖窝', radius: 4, walls: 16, undo: 1, stars: [8, 14] },
  { name: '庭院', radius: 5, walls: 16, undo: 1, stars: [10, 16] },
  { name: '大院', radius: 6, walls: 16, undo: 1, stars: [12, 20] },
  { name: '疏篱', radius: 6, walls: 12, undo: 0, stars: [14, 22] },
  { name: '旷野', radius: 6, walls: 8, undo: 0, stars: [16, 26] },
];

export function key(q, r) {
  return `${q},${r}`;
}

export function inBoard(q, r, radius) {
  const s = -q - r;
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) <= radius;
}

export function isEdge(q, r, radius) {
  const s = -q - r;
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) === radius;
}

export function allCells(radius) {
  const cells = [];
  for (let q = -radius; q <= radius; q++) {
    for (let r = -radius; r <= radius; r++) {
      if (inBoard(q, r, radius)) cells.push({ q, r });
    }
  }
  return cells;
}

export function diameter(radius) {
  return radius * 2 + 1;
}

// 从猫所在格走到最近的边缘格。distance 是还要走的步数；无路则 trapped。
// move 是下一步。猫已经站在边缘上时 distance 为 0、move 为 null。
export function look(cat, walls, radius) {
  if (isEdge(cat.q, cat.r, radius)) return { trapped: false, distance: 0, move: null };
  const start = key(cat.q, cat.r);
  const queue = [cat];
  const prev = new Map([[start, null]]);
  let found = null;
  for (let i = 0; i < queue.length && !found; i++) {
    const cur = queue[i];
    for (const [dq, dr] of DIRS) {
      const q = cur.q + dq;
      const r = cur.r + dr;
      if (!inBoard(q, r, radius)) continue;
      const k = key(q, r);
      if (walls.has(k) || prev.has(k)) continue;
      prev.set(k, cur);
      if (isEdge(q, r, radius)) {
        found = { q, r };
        break;
      }
      queue.push({ q, r });
    }
  }
  if (!found) return { trapped: true, distance: null, move: null };
  let dist = 0;
  let step = found;
  let parent = prev.get(key(step.q, step.r));
  while (parent) {
    dist += 1;
    if (key(parent.q, parent.r) === start) return { trapped: false, distance: dist, move: step };
    step = parent;
    parent = prev.get(key(step.q, step.r));
  }
  return { trapped: false, distance: dist, move: step };
}

function shuffle(list, rng) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function pickWalls(radius, count, rng) {
  const cells = allCells(radius).filter((c) => c.q !== 0 || c.r !== 0);
  for (let n = count; n >= 0; n--) {
    const tries = n === count ? 40 : 8;
    for (let attempt = 0; attempt < tries; attempt++) {
      const picked = shuffle(cells, rng).slice(0, n);
      const walls = new Set(picked.map((c) => key(c.q, c.r)));
      if (!look({ q: 0, r: 0 }, walls, radius).trapped) return [...walls];
    }
  }
  return [];
}

export function create(options = {}) {
  const level = options.level ?? 0;
  const lv = LEVELS[level];
  if (!lv) throw new Error('unknown level');
  const radius = options.radius ?? lv.radius;
  const opening = (options.walls ?? []).slice();
  return {
    level,
    radius,
    cat: { q: options.cat?.q ?? 0, r: options.cat?.r ?? 0 },
    walls: new Set(opening),
    opening,
    steps: options.steps ?? 0,
    undoLeft: options.undoLeft ?? lv.undo,
    past: null,
    status: options.status ?? 'play',
  };
}

export function newGame(level, rng = Math.random) {
  const lv = LEVELS[level];
  if (!lv) throw new Error('unknown level');
  return create({ level, walls: pickWalls(lv.radius, lv.walls, rng) });
}

export function restart(state) {
  state.cat = { q: 0, r: 0 };
  state.walls = new Set(state.opening);
  state.steps = 0;
  state.undoLeft = LEVELS[state.level].undo;
  state.past = null;
  state.status = 'play';
  return state;
}

export function place(state, q, r) {
  if (!state || state.status !== 'play') return { ok: false, reason: 'over' };
  if (!Number.isInteger(q) || !Number.isInteger(r) || !inBoard(q, r, state.radius)) {
    return { ok: false, reason: 'out' };
  }
  if (state.cat.q === q && state.cat.r === r) return { ok: false, reason: 'cat' };
  const k = key(q, r);
  if (state.walls.has(k)) return { ok: false, reason: 'wall' };

  if (state.undoLeft > 0) {
    state.past = { cat: { ...state.cat }, walls: [...state.walls], steps: state.steps };
  } else {
    state.past = null;
  }
  state.walls.add(k);
  state.steps += 1;

  // 围栏落下后先看还有没有出路。没有就立刻获胜，猫不再跳。
  const before = look(state.cat, state.walls, state.radius);
  if (before.trapped) {
    state.status = 'win';
    return { ok: true, status: 'win' };
  }
  state.cat = { q: before.move.q, r: before.move.r };
  if (isEdge(state.cat.q, state.cat.r, state.radius)) {
    state.status = 'lose';
    return { ok: true, status: 'lose' };
  }
  return { ok: true, status: 'play' };
}

export function undo(state) {
  if (!state?.past || state.undoLeft <= 0) return false;
  state.cat = { ...state.past.cat };
  state.walls = new Set(state.past.walls);
  state.steps = state.past.steps;
  state.past = null;
  state.undoLeft -= 1;
  state.status = 'play';
  return true;
}

export function starsFor(level, steps) {
  const [three, two] = LEVELS[level].stars;
  if (steps <= three) return 3;
  if (steps <= two) return 2;
  return 1;
}

export function commitWin(best, level, steps) {
  const stars = starsFor(level, steps);
  const id = String(level);
  const prev = best[id];
  const record = !prev || steps < prev.steps;
  if (record) best[id] = { steps, stars };
  return { stars, record };
}

export function unlockCount(unlocked, levelJustWon) {
  const n = Number.isInteger(unlocked) ? unlocked : 1;
  return Math.max(n, Math.min(LEVELS.length, levelJustWon + 2));
}

export function toJSON(state) {
  return {
    level: state.level,
    cat: { ...state.cat },
    walls: [...state.walls],
    opening: state.opening.slice(),
    steps: state.steps,
    undoLeft: state.undoLeft,
    past: state.past
      ? { cat: { ...state.past.cat }, walls: state.past.walls.slice(), steps: state.past.steps }
      : null,
    status: state.status,
  };
}

function parseCell(value, radius) {
  if (!value || !Number.isInteger(value.q) || !Number.isInteger(value.r)) return null;
  if (!inBoard(value.q, value.r, radius)) return null;
  return { q: value.q, r: value.r };
}

function parseWalls(list, radius, blocked) {
  if (!Array.isArray(list) || list.length > 200) return null;
  const out = [];
  const seen = new Set();
  for (const item of list) {
    if (typeof item !== 'string' || seen.has(item)) return null;
    const parts = item.split(',');
    if (parts.length !== 2 || !/^-?\d+$/.test(parts[0]) || !/^-?\d+$/.test(parts[1])) return null;
    const q = Number(parts[0]);
    const r = Number(parts[1]);
    if (!inBoard(q, r, radius) || item === blocked) return null;
    seen.add(item);
    out.push(item);
  }
  return out;
}

export function fromJSON(data) {
  if (!data || typeof data !== 'object') return null;
  if (!Number.isInteger(data.level) || !LEVELS[data.level]) return null;
  const radius = LEVELS[data.level].radius;
  const cat = parseCell(data.cat, radius);
  if (!cat) return null;
  const walls = parseWalls(data.walls, radius, key(cat.q, cat.r));
  const opening = parseWalls(data.opening, radius, '0,0');
  if (!walls || !opening) return null;
  if (!Number.isInteger(data.steps) || data.steps < 0) return null;
  if (!Number.isInteger(data.undoLeft) || data.undoLeft < 0 || data.undoLeft > LEVELS[data.level].undo) return null;
  if (data.status !== 'play' && data.status !== 'win' && data.status !== 'lose') return null;

  const plan = look(cat, new Set(walls), radius);
  if (data.status === 'play' && (plan.trapped || plan.distance === 0)) return null;
  if (data.status === 'win' && !plan.trapped) return null;
  if (data.status === 'lose' && plan.distance !== 0) return null;

  let past = null;
  if (data.past && data.undoLeft > 0) {
    const pastCat = parseCell(data.past.cat, radius);
    const pastWalls = pastCat && parseWalls(data.past.walls, radius, key(pastCat.q, pastCat.r));
    if (pastCat && pastWalls && Number.isInteger(data.past.steps) && data.past.steps === data.steps - 1) {
      past = { cat: pastCat, walls: pastWalls, steps: data.past.steps };
    }
  }

  const state = create({
    level: data.level,
    walls: opening,
    cat,
    steps: data.steps,
    undoLeft: data.undoLeft,
    status: data.status,
  });
  state.walls = new Set(walls);
  state.past = past;
  return state;
}
