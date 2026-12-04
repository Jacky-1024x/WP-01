// 围住小猫测试：node tests/catchcat.mjs
import assert from 'node:assert/strict';
import * as game from '../games/catchcat/engine.js';

let passed = 0;
function test(name, fn) {
  const t0 = Date.now();
  fn();
  passed++;
  console.log(`  ✓ ${name} (${Date.now() - t0}ms)`);
}

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

console.log('围住小猫');

test('棋盘格数与边缘格数符合六边形', () => {
  assert.deepEqual(game.LEVELS.map((lv) => game.diameter(lv.radius)), [9, 11, 13, 13, 13]);
  assert.deepEqual(game.LEVELS.map((lv) => lv.walls), [16, 16, 16, 12, 8]);
  assert.deepEqual(game.LEVELS.map((lv) => lv.undo), [1, 1, 1, 0, 0]);
  for (const [r, n] of [[1, 7], [2, 19], [4, 61], [5, 91], [6, 127]]) {
    assert.equal(game.allCells(r).length, n);
    assert.equal(game.allCells(r).filter((c) => game.isEdge(c.q, c.r, r)).length, 6 * r);
  }
});

test('空棋盘上猫朝固定方向走最短路，距离等于半径', () => {
  const plan = game.look({ q: 0, r: 0 }, new Set(), 4);
  assert.equal(plan.trapped, false);
  assert.equal(plan.distance, 4);
  assert.deepEqual(plan.move, { q: 1, r: 0 });
  assert.deepEqual(game.look({ q: 4, r: 0 }, new Set(), 4), { trapped: false, distance: 0, move: null });
});

test('堵住正东后改走下一条最短路；六邻都堵死则无路', () => {
  const plan = game.look({ q: 0, r: 0 }, new Set([game.key(1, 0)]), 2);
  assert.deepEqual(plan.move, { q: 1, r: -1 });
  assert.equal(plan.distance, 2);
  const trapped = game.look({ q: 0, r: 0 }, new Set(game.DIRS.map(([q, r]) => game.key(q, r))), 4);
  assert.equal(trapped.trapped, true);
  assert.equal(trapped.move, null);
});

test('封上最后一条邻格立即获胜，猫留在原地', () => {
  const last = game.DIRS[5];
  const state = game.create({ walls: game.DIRS.slice(0, 5).map(([q, r]) => game.key(q, r)) });
  const res = game.place(state, last[0], last[1]);
  assert.equal(res.status, 'win');
  assert.deepEqual(state.cat, { q: 0, r: 0 });
  assert.equal(state.steps, 1);
  assert.equal(game.undo(state), true);
  assert.equal(state.status, 'play');
  assert.equal(state.steps, 0);
  assert.equal(state.walls.has(game.key(last[0], last[1])), false);
  assert.equal(game.undo(state), false);
});

test('猫沿最短路跳到边缘则输；不能点猫或已有围栏', () => {
  const state = game.create({ radius: 1 });
  assert.equal(game.place(state, 0, 0).reason, 'cat');
  assert.equal(state.steps, 0);
  const res = game.place(state, -1, 0);
  assert.equal(res.status, 'lose');
  assert.deepEqual(state.cat, { q: 1, r: 0 });
  assert.equal(game.isEdge(state.cat.q, state.cat.r, 1), true);
  assert.equal(game.place(state, 0, -1).reason, 'over');
});

test('撤销只收回最近一步，没有撤销次数的关卡撤不回', () => {
  const state = game.create({ radius: 3, undoLeft: 1 });
  assert.equal(game.place(state, 0, 3).status, 'play');
  assert.deepEqual(state.cat, { q: 1, r: 0 });
  assert.equal(game.place(state, 3, -1).ok, true);
  assert.equal(game.undo(state), true);
  assert.equal(state.status, 'play');
  assert.deepEqual(state.cat, { q: 1, r: 0 });
  assert.equal(state.walls.has('0,3'), true);
  assert.equal(state.walls.has('3,-1'), false);
  assert.equal(state.steps, 1);

  const hard = game.create({ level: 3, radius: 2 });
  game.place(hard, 0, 1);
  assert.equal(game.undo(hard), false);
  assert.equal(hard.undoLeft, 0);
});

test('重来回到同一组开局围栏', () => {
  const state = game.newGame(0, mulberry32(4));
  const opening = state.opening.slice();
  const cell = game.allCells(state.radius).find((c) => (c.q || c.r) && !state.walls.has(game.key(c.q, c.r)));
  game.place(state, cell.q, cell.r);
  game.restart(state);
  assert.equal(state.steps, 0);
  assert.deepEqual(state.cat, { q: 0, r: 0 });
  assert.equal(state.status, 'play');
  assert.deepEqual([...state.walls].sort(), opening.slice().sort());
});

test('五个关卡的随机开局都有出路，且围栏数量正确', () => {
  for (let level = 0; level < game.LEVELS.length; level++) {
    for (let seed = 1; seed <= 20; seed++) {
      const state = game.newGame(level, mulberry32(seed * 17 + level));
      const lv = game.LEVELS[level];
      assert.equal(state.opening.length, lv.walls);
      assert.equal(state.opening.includes('0,0'), false);
      assert.equal(state.walls.has('0,0'), false);
      assert.deepEqual(state.cat, { q: 0, r: 0 });
      assert.equal(state.undoLeft, lv.undo);
      const plan = game.look(state.cat, state.walls, state.radius);
      assert.equal(plan.trapped, false);
      assert.ok(plan.distance > 0);
    }
  }
});

test('一直封住下一步也不会踩进围栏，胜负与规则一致', () => {
  for (let level = 0; level < game.LEVELS.length; level++) {
    const state = game.newGame(level, mulberry32(80 + level));
    for (let i = 0; i < 200 && state.status === 'play'; i++) {
      const plan = game.look(state.cat, state.walls, state.radius);
      assert.equal(plan.trapped, false);
      const res = game.place(state, plan.move.q, plan.move.r);
      assert.equal(res.ok, true);
      assert.equal(state.walls.has(game.key(state.cat.q, state.cat.r)), false);
      if (state.status === 'lose') assert.equal(game.isEdge(state.cat.q, state.cat.r, state.radius), true);
      if (state.status === 'win') assert.equal(game.look(state.cat, state.walls, state.radius).trapped, true);
    }
    assert.notEqual(state.status, 'play');
  }
});

test('星级、纪录与解锁', () => {
  assert.equal(game.starsFor(0, 8), 3);
  assert.equal(game.starsFor(0, 9), 2);
  assert.equal(game.starsFor(0, 14), 2);
  assert.equal(game.starsFor(0, 15), 1);
  const best = {};
  const first = game.commitWin(best, 0, 10);
  assert.equal(first.record, true);
  assert.equal(first.stars, 2);
  assert.equal(game.commitWin(best, 0, 12).record, false);
  assert.equal(best['0'].steps, 10);
  assert.equal(game.commitWin(best, 0, 7).stars, 3);
  assert.equal(best['0'].steps, 7);
  assert.equal(game.unlockCount(1, 0), 2);
  assert.equal(game.unlockCount(2, 0), 2);
  assert.equal(game.unlockCount(4, 4), 5);
});

test('存档往返后仍可撤销；不合法的终局会被丢掉', () => {
  const state = game.newGame(1, mulberry32(9));
  const cell = game.allCells(state.radius).find((c) => (c.q || c.r) && !state.walls.has(game.key(c.q, c.r)));
  game.place(state, cell.q, cell.r);
  const back = game.fromJSON(game.toJSON(state));
  assert.equal(back.radius, state.radius);
  assert.equal(back.steps, state.steps);
  assert.deepEqual(back.cat, state.cat);
  assert.deepEqual([...back.walls].sort(), [...state.walls].sort());
  assert.equal(back.status, state.status);
  if (state.past) {
    assert.equal(game.undo(back), true);
    assert.equal(back.steps, state.steps - 1);
  }
  const bad = game.toJSON(game.newGame(0, mulberry32(2)));
  bad.status = 'lose';
  assert.equal(game.fromJSON(bad), null);
  assert.equal(game.fromJSON(null), null);
});

console.log(`\n${passed} 项通过`);
