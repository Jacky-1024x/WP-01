import { initPage, toast } from '../../js/pwa.js';
import { play as sfx } from '../../js/sfx.js';
import {
  checkAnswer,
  getLevel,
  gridSize,
  layoutCells,
  loadProgress,
  markCleared,
  saveProgress,
  totalLevels,
} from './engine.js';

const $ = (id) => document.getElementById(id);

const ui = {
  chapter: $('chapter'),
  progress: $('progress'),
  title: $('levelTitle'),
  subtitle: $('levelSub'),
  board: $('board'),
  inputView: $('inputView'),
  hintBox: $('hintBox'),
  hintText: $('hintText'),
  levelSheet: $('levelSheet'),
  levelList: $('levelList'),
  resultModal: $('resultModal'),
  resultTitle: $('resultTitle'),
  resultDetail: $('resultDetail'),
  resultStats: $('resultStats'),
  helpModal: $('helpModal'),
};

let progress = loadProgress();
let levelIndex = progress.current || 0;
let level = null;
let input = '';
let attempts = 0;
let hintShown = false;
let clearedFlash = false;

function boot() {
  initPage();
  $('levelsBtn').addEventListener('click', () => openLevels());
  $('closeLevels').addEventListener('click', () => closeLevels());
  $('levelSheet').addEventListener('click', (e) => {
    if (e.target === ui.levelSheet) closeLevels();
  });
  $('helpBtn').addEventListener('click', () => {
    ui.helpModal.hidden = false;
  });
  $('helpClose').addEventListener('click', () => {
    ui.helpModal.hidden = true;
  });
  ui.helpModal.addEventListener('click', (e) => {
    if (e.target === ui.helpModal) ui.helpModal.hidden = true;
  });
  $('hintBtn').addEventListener('click', showHint);
  $('clearBtn').addEventListener('click', () => {
    input = '';
    clearedFlash = false;
    renderInput();
    sfx('select');
  });
  $('submitBtn').addEventListener('click', submit);
  $('nextBtn').addEventListener('click', () => {
    ui.resultModal.hidden = true;
    goLevel(Math.min(levelIndex + 1, totalLevels() - 1));
  });
  $('retryBtn').addEventListener('click', () => {
    ui.resultModal.hidden = true;
    goLevel(levelIndex);
  });

  document.querySelectorAll('.numpad [data-key]').forEach((btn) => {
    btn.addEventListener('click', () => onKey(btn.dataset.key));
  });

  window.addEventListener('keydown', (e) => {
    if (e.key >= '0' && e.key <= '9') onKey(e.key);
    else if (e.key === 'Backspace') onKey('back');
    else if (e.key === 'Enter') submit();
    else if (e.key === 'Escape') {
      closeLevels();
      ui.helpModal.hidden = true;
    }
  });

  goLevel(levelIndex);
}

function goLevel(index) {
  levelIndex = index;
  level = getLevel(index);
  input = '';
  attempts = 0;
  hintShown = false;
  clearedFlash = false;
  ui.hintBox.hidden = true;
  progress.current = index;
  saveProgress(progress);
  renderMeta();
  renderBoard();
  renderInput();
}

function renderMeta() {
  ui.chapter.textContent = level.chapter;
  ui.progress.textContent = `${levelIndex + 1} / ${totalLevels()}`;
  ui.title.textContent = `第 ${levelIndex + 1} 关 · ${level.title}`;
  ui.subtitle.textContent = '找出数字规律，填出问号里的数';
}

function renderBoard() {
  const { rows, cols } = gridSize(level);
  const cells = layoutCells(level);
  const card = ui.board.parentElement;
  if (card) {
    if (rows === 1) card.style.aspectRatio = `${Math.max(cols, 2)} / 1.15`;
    else if (cols === 2) card.style.aspectRatio = '2 / 3';
    else card.style.aspectRatio = '1';
  }
  ui.board.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  ui.board.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
  ui.board.innerHTML = '';

  const map = new Map(cells.map((c) => [`${c.r},${c.c}`, c]));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const el = document.createElement('div');
      const hit = map.get(`${r},${c}`);
      if (!hit) {
        el.className = 'cell empty';
        el.setAttribute('aria-hidden', 'true');
      } else if (hit.v == null) {
        el.className = 'cell blank';
        el.id = 'blankCell';
        el.textContent = input === '' ? '?' : input;
      } else {
        el.className = 'cell';
        el.textContent = String(hit.v);
      }
      ui.board.appendChild(el);
    }
  }
}

function renderInput() {
  const blank = $('blankCell');
  if (blank) {
    blank.textContent = input === '' ? '?' : input;
    blank.classList.toggle('wrong', false);
    blank.classList.toggle('ok', clearedFlash);
  }
  ui.inputView.textContent = input === '' ? '输入答案' : input;
}

function onKey(key) {
  if (clearedFlash) return;
  if (key === 'back') {
    input = input.slice(0, -1);
  } else if (key === '-') {
    if (input.startsWith('-')) input = input.slice(1);
    else input = '-' + input;
  } else {
    if (input.replace('-', '').length >= 4) return;
    if (input === '0') input = key;
    else if (input === '-0') input = '-' + key;
    else input += key;
  }
  renderInput();
  sfx('select');
}

function showHint() {
  hintShown = true;
  ui.hintBox.hidden = false;
  ui.hintText.textContent = level.hint;
  sfx('select');
}

function submit() {
  if (clearedFlash) return;
  if (input === '' || input === '-') {
    toast('先输入一个整数');
    return;
  }
  attempts += 1;
  const result = checkAnswer(level, input);
  const blank = $('blankCell');
  if (!result.ok) {
    if (blank) {
      blank.classList.remove('ok');
      blank.classList.add('wrong');
      setTimeout(() => blank && blank.classList.remove('wrong'), 350);
    }
    sfx('error');
    toast(result.reason || '再试试');
    return;
  }

  clearedFlash = true;
  if (blank) {
    blank.classList.remove('wrong');
    blank.classList.add('ok');
    blank.textContent = String(level.answer);
  }
  sfx('win');
  progress = markCleared(progress, levelIndex, attempts);

  ui.resultTitle.textContent = '找对规律了！';
  ui.resultDetail.textContent = hintShown
    ? `第 ${levelIndex + 1} 关完成（使用了提示）`
    : `第 ${levelIndex + 1} 关完成`;
  ui.resultStats.textContent = `尝试 ${attempts} 次 · 已通关 ${progress.cleared.length} / ${totalLevels()}`;
  ui.resultModal.hidden = false;
  $('nextBtn').hidden = levelIndex >= totalLevels() - 1;
}

function openLevels() {
  ui.levelList.innerHTML = '';
  const cleared = new Set(progress.cleared || []);
  for (let i = 0; i < totalLevels(); i++) {
    const btn = document.createElement('button');
    btn.textContent = String(i + 1);
    if (cleared.has(i)) btn.classList.add('cleared');
    if (i === levelIndex) btn.classList.add('current');
    btn.addEventListener('click', () => {
      closeLevels();
      goLevel(i);
      sfx('select');
    });
    ui.levelList.appendChild(btn);
  }
  ui.levelSheet.hidden = false;
}

function closeLevels() {
  ui.levelSheet.hidden = true;
}

boot();
