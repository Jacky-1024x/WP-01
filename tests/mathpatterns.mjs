// 数形找规律测试：node tests/mathpatterns.mjs
import assert from 'node:assert/strict';
import {
  LEVELS,
  LEVELS_VERSION,
  CHAPTERS,
  checkAnswer,
  getLevel,
  gridSize,
  layoutCells,
  totalLevels,
} from '../games/mathpatterns/engine.js';

let passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  fn();
  passed++;
  console.log(`  ✓ ${name} (${Date.now() - t0}ms)`);
}

function fillBlank(slots, value) {
  return slots.map((v) => (v == null ? value : v));
}

function expectedFromTitle(level) {
  const s = fillBlank(level.slots, level.answer);
  const title = level.title;
  if (title === '同行相加') {
    for (let r = 0; r < 3; r++) {
      const a = s[r * 3];
      const b = s[r * 3 + 1];
      const c = s[r * 3 + 2];
      if (a + b !== c) return false;
    }
    return true;
  }
  if (title === '同行相乘') {
    for (let r = 0; r < 3; r++) {
      if (s[r * 3] * s[r * 3 + 1] !== s[r * 3 + 2]) return false;
    }
    return true;
  }
  if (title === '同行相减') {
    for (let r = 0; r < 3; r++) {
      if (s[r * 3] - s[r * 3 + 1] !== s[r * 3 + 2]) return false;
    }
    return true;
  }
  if (title === '等差数列') {
    const d1 = s[1] - s[0];
    const d2 = s[2] - s[1];
    const d3 = s[3] - s[2];
    return d1 === d2 && d2 === d3;
  }
  if (title === '等比数列') {
    return s[0] * s[2] === s[1] * s[1] && s[1] * s[3] === s[2] * s[2] && s[1] !== 0 && s[2] !== 0;
  }
  if (title === '连续平方') {
    const roots = s.map((n) => Math.round(Math.sqrt(n)));
    if (!roots.every((r, i) => r * r === s[i])) return false;
    return roots[1] === roots[0] + 1 && roots[2] === roots[1] + 1 && roots[3] === roots[2] + 1;
  }
  if (title === '十字求和') {
    // N E S W C
    return s[0] + s[1] + s[2] + s[3] === s[4];
  }
  if (title === '对角相平衡') {
    // top right bottom left
    return s[0] + s[2] === s[1] + s[3];
  }
  if (title === '奇妙运算') {
    for (let r = 0; r < 3; r++) {
      const a = s[r * 3];
      const b = s[r * 3 + 1];
      const c = s[r * 3 + 2];
      if (a + b + a * b !== c) return false;
    }
    return true;
  }
  if (title === '数位之和') {
    for (let i = 0; i < 3; i++) {
      const left = s[i * 2];
      const right = s[i * 2 + 1];
      const sum = String(left)
        .split('')
        .reduce((acc, ch) => acc + Number(ch), 0);
      if (sum !== right) return false;
    }
    return true;
  }
  throw new Error(`未知题型：${title}`);
}

console.log('数形找规律 · 题库');

test('至少 100 关，当前为 120 关', () => {
  assert.equal(totalLevels(), 120);
  assert.equal(LEVELS.length, 120);
  assert.equal(LEVELS_VERSION, 1);
  assert.deepEqual(CHAPTERS, ['入门', '进阶', '挑战', '精通', '大师']);
});

test('每关字段完整，恰好一个空位，答案为整数', () => {
  const ids = new Set();
  LEVELS.forEach((lv, i) => {
    assert.ok(lv.chapter && lv.title && lv.shape && lv.hint, `第 ${i + 1} 关缺字段`);
    assert.ok(Array.isArray(lv.slots), `第 ${i + 1} 关 slots`);
    assert.equal(lv.slots.filter((v) => v == null).length, 1, `第 ${i + 1} 关空位数量`);
    assert.equal(typeof lv.answer, 'number');
    assert.ok(Number.isInteger(lv.answer), `第 ${i + 1} 关答案非整数`);
    assert.equal(lv.id, i + 1);
    ids.add(lv.id);
  });
  assert.equal(ids.size, LEVELS.length);
});

test('每关答案满足对应规律', () => {
  LEVELS.forEach((lv, i) => {
    assert.ok(expectedFromTitle(lv), `第 ${i + 1} 关「${lv.title}」答案与规律不符`);
  });
});

test('判定：正确接受、错误拒绝、非整数拒绝', () => {
  const lv = getLevel(0);
  assert.equal(checkAnswer(lv, String(lv.answer)).ok, true);
  assert.equal(checkAnswer(lv, String(lv.answer + 1)).ok, false);
  assert.equal(checkAnswer(lv, '3.5').ok, false);
  assert.equal(checkAnswer(lv, 'abc').ok, false);
});

test('布局：各 shape 坐标落在网格内且不重叠', () => {
  const shapes = new Set();
  LEVELS.forEach((lv, i) => {
    shapes.add(lv.shape);
    const { rows, cols } = gridSize(lv);
    const cells = layoutCells(lv);
    assert.equal(cells.length, lv.slots.length, `第 ${i + 1} 关布局长度`);
    const seen = new Set();
    for (const c of cells) {
      assert.ok(c.r >= 0 && c.r < rows && c.c >= 0 && c.c < cols, `第 ${i + 1} 关坐标越界`);
      const key = `${c.r},${c.c}`;
      assert.ok(!seen.has(key), `第 ${i + 1} 关坐标重叠 ${key}`);
      seen.add(key);
    }
  });
  assert.deepEqual([...shapes].sort(), ['cross', 'grid3', 'pairs3', 'ring4', 'row4'].sort());
});

console.log(`\n全部 ${passed} 项通过`);
