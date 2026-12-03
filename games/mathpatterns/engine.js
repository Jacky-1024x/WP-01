// 数形找规律 · 纯逻辑（选题、判定、提示、存档校验）

import { LEVELS, LEVELS_VERSION, CHAPTERS } from './levels.js';

export { LEVELS, LEVELS_VERSION, CHAPTERS };

const STORAGE_KEY = 'h5-mathpatterns-v1';

export function totalLevels() {
  return LEVELS.length;
}

export function getLevel(index) {
  if (index < 0 || index >= LEVELS.length) return null;
  return { ...LEVELS[index], index };
}

export function checkAnswer(level, value) {
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n)) {
    return { ok: false, reason: '请输入整数' };
  }
  if (n === level.answer) return { ok: true };
  return { ok: false, reason: '还不对，再看看规律' };
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress();
    const data = JSON.parse(raw);
    if (!data || data.version !== LEVELS_VERSION) return defaultProgress();
    return {
      version: LEVELS_VERSION,
      current: clampIndex(data.current ?? 0),
      cleared: Array.isArray(data.cleared) ? data.cleared.filter((i) => i >= 0 && i < LEVELS.length) : [],
      bestMoves: data.bestMoves && typeof data.bestMoves === 'object' ? data.bestMoves : {},
    };
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(progress) {
  const payload = {
    version: LEVELS_VERSION,
    current: clampIndex(progress.current ?? 0),
    cleared: [...new Set(progress.cleared || [])].filter((i) => i >= 0 && i < LEVELS.length),
    bestMoves: progress.bestMoves || {},
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  return payload;
}

export function markCleared(progress, index, moves) {
  const cleared = new Set(progress.cleared || []);
  cleared.add(index);
  const bestMoves = { ...(progress.bestMoves || {}) };
  const key = String(index);
  if (bestMoves[key] == null || moves < bestMoves[key]) bestMoves[key] = moves;
  const next = clampIndex(Math.max(progress.current ?? 0, index + 1));
  return saveProgress({
    version: LEVELS_VERSION,
    current: Math.min(next, LEVELS.length - 1),
    cleared: [...cleared],
    bestMoves,
  });
}

function defaultProgress() {
  return { version: LEVELS_VERSION, current: 0, cleared: [], bestMoves: {} };
}

function clampIndex(i) {
  return Math.max(0, Math.min(LEVELS.length - 1, i | 0));
}

/** 把 slots 渲染成带坐标的格子，便于 UI 画几何图 */
export function layoutCells(level) {
  const s = level.slots;
  const shape = level.shape;
  if (shape === 'grid3') {
    return s.map((v, i) => ({ v, r: Math.floor(i / 3), c: i % 3, key: i }));
  }
  if (shape === 'row4') {
    return s.map((v, i) => ({ v, r: 0, c: i, key: i }));
  }
  if (shape === 'row3') {
    return s.map((v, i) => ({ v, r: 0, c: i, key: i }));
  }
  if (shape === 'cross') {
    // N E S W C
    const pos = [
      { r: 0, c: 1 },
      { r: 1, c: 2 },
      { r: 2, c: 1 },
      { r: 1, c: 0 },
      { r: 1, c: 1 },
    ];
    return s.map((v, i) => ({ v, ...pos[i], key: i }));
  }
  if (shape === 'ring4') {
    // top right bottom left
    const pos = [
      { r: 0, c: 1 },
      { r: 1, c: 2 },
      { r: 2, c: 1 },
      { r: 1, c: 0 },
    ];
    return s.map((v, i) => ({ v, ...pos[i], key: i }));
  }
  if (shape === 'pairs3') {
    // 3 rows × 2 cols
    return s.map((v, i) => ({ v, r: Math.floor(i / 2), c: i % 2, key: i }));
  }
  return s.map((v, i) => ({ v, r: 0, c: i, key: i }));
}

export function gridSize(level) {
  const shape = level.shape;
  if (shape === 'grid3' || shape === 'cross' || shape === 'ring4') return { rows: 3, cols: 3 };
  if (shape === 'pairs3') return { rows: 3, cols: 2 };
  if (shape === 'row4') return { rows: 1, cols: 4 };
  if (shape === 'row3') return { rows: 1, cols: 3 };
  return { rows: 1, cols: level.slots.length };
}
