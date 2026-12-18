/* =====================================================================
 * Tidy House — Interface / controle do jogo (navegador)
 * Depende de core.js (window.TH).
 * ===================================================================== */
(function () {
  'use strict';

  const TH = window.TH;
  const TRAY_CAP = 5;
  const HINT_IDLE_MS = 6000;

  // ---------- Estado ----------
  let levelIndex = 0;
  let level = null;        // fase gerada (imutável)
  let work = null;         // pilhas mutáveis (cópia de level.piles)
  let tray = [];           // itens na bandeja temporária
  let collected = {};      // tipo -> quantidade coletada
  let history = [];        // pilha de jogadas p/ desfazer
  let timer = 0, timerId = null, running = false;
  let muted = false;
  let idleTimer = null;
  let audioCtx = null;

  // ---------- Elementos ----------
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const levelNameEl = $('levelName');
  const timerEl = $('timer');
  const categoriesEl = $('categories');
  const boardEl = $('board');
  const trayEl = $('tray');
  const overlayEl = $('overlay');

  // ---------- Áudio (WebAudio simples) ----------
  function ensureAudio() {
    if (!audioCtx) {
      try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) { audioCtx = null; }
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }
  function tone(freq, dur, type, vol) {
    if (muted || !audioCtx) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  function sfxCollect() { tone(660, 0.12, 'triangle', 0.14); setTimeout(() => tone(880, 0.12, 'triangle', 0.12), 70); }
  function sfxTray() { tone(330, 0.14, 'square', 0.08); }
  function sfxWin() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.14), i * 110)); }
  function sfxLose() { [440, 349, 262].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'sawtooth', 0.1), i * 130)); }

  // ---------- Util ----------
  function fmtTime(s) {
    const m = Math.floor(s / 60), sec = s % 60;
    return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
  }
  function topOf(cell) {
    const p = work[cell];
    return p.length ? p[p.length - 1] : null;
  }
  function isTargetItem(item) {
    if (!item || item.kind !== 'target') return false;
    const cat = level.categories.find((c) => c.type === item.type);
    return cat && (collected[item.type] || 0) < cat.need;
  }
  function allCollected() {
    return level.categories.every((c) => collected[c.type] >= c.need);
  }
  function hasAccessibleTarget() {
    for (let c = 0; c < work.length; c++) {
      const it = topOf(c);
      if (isTargetItem(it)) return true;
    }
    return false;
  }

  // ---------- Timer ----------
  function startTimer() {
    stopTimer();
    timer = 0; timerEl.textContent = '00:00';
    running = true;
    timerId = setInterval(() => {
      if (!running) return;
      timer++; timerEl.textContent = fmtTime(timer);
    }, 1000);
  }
  function stopTimer() { running = false; if (timerId) { clearInterval(timerId); timerId = null; } }

  // ---------- Dica (idle) ----------
  function resetIdle() {
    clearHint();
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(showHint, HINT_IDLE_MS);
  }
  function clearHint() {
    document.querySelectorAll('.item.hint').forEach((e) => e.classList.remove('hint'));
  }
  function showHint() {
    let any = false;
    for (let c = 0; c < work.length; c++) {
      const it = topOf(c);
      if (isTargetItem(it)) {
        const el = boardEl.querySelector('.cell[data-cell="' + c + '"] .item.top');
        if (el) { el.classList.add('hint'); any = true; }
      }
    }
    return any;
  }

  // ---------- Render ----------
  function renderCategories() {
    categoriesEl.innerHTML = '';
    level.categories.forEach((cat) => {
      const got = collected[cat.type] || 0;
      const pct = Math.min(100, (got / cat.need) * 100);
      const card = document.createElement('div');
      card.className = 'cat' + (got >= cat.need ? ' done' : '');
      card.dataset.type = cat.type;
      card.style.setProperty('--c', cat.color);
      card.innerHTML =
        '<div class="cat-emoji">' + cat.emoji + '</div>' +
        '<div class="cat-name">' + cat.name + '</div>' +
        '<div class="cat-count"><span class="got">' + got + '</span>/' + cat.need + '</div>' +
        '<div class="cat-bar"><div class="cat-fill" style="width:' + pct + '%"></div></div>';
      categoriesEl.appendChild(card);
    });
  }

  function renderBoard() {
    boardEl.style.setProperty('--cols', level.cols);
    boardEl.innerHTML = '';
    for (let c = 0; c < work.length; c++) {
      const pile = work[c];
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.cell = c;
      pile.forEach((item, idx) => {
        const info = TH.ITEM_TYPES[item.type];
        const el = document.createElement('div');
        el.className = 'item' + (idx === pile.length - 1 ? ' top' : '');
        el.style.bottom = (idx * 13) + 'px';
        el.style.zIndex = idx + 1;
        el.style.setProperty('--bg', info.color);
        el.textContent = info.emoji;
        if (idx === pile.length - 1) {
          el.addEventListener('click', () => onTap(c));
        }
        cell.appendChild(el);
      });
      boardEl.appendChild(cell);
    }
  }

  function renderTray() {
    trayEl.innerHTML = '';
    for (let i = 0; i < TRAY_CAP; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const item = tray[i];
      if (item) {
        const info = TH.ITEM_TYPES[item.type];
        slot.classList.add('filled');
        slot.style.setProperty('--bg', info.color);
        slot.textContent = info.emoji;
        if (i === tray.length - 1) slot.classList.add('pop');
      }
      trayEl.appendChild(slot);
    }
    const left = TRAY_CAP - tray.length;
    trayEl.parentElement.querySelector('.tray-left').textContent = left;
  }

  // ---------- Animação de voo (coleta) ----------
  function flyToRect(a, b, emoji, color, cb) {
    if (!a || !b) { cb && cb(); return; }
    const fly = document.createElement('div');
    fly.className = 'fly';
    fly.textContent = emoji;
    fly.style.setProperty('--bg', color);
    fly.style.left = a.left + 'px';
    fly.style.top = a.top + 'px';
    fly.style.width = a.width + 'px';
    fly.style.height = a.height + 'px';
    document.body.appendChild(fly);
    requestAnimationFrame(() => {
      fly.style.transform = 'translate(' + (b.left + b.width / 2 - a.left - a.width / 2) + 'px,' +
        (b.top + b.height / 2 - a.top - a.height / 2) + 'px) scale(0.35)';
      fly.style.opacity = '0.5';
    });
    setTimeout(() => { fly.remove(); cb && cb(); }, 460);
  }

  // ---------- Interação ----------
  function onTap(cell) {
    if (!running) return;
    ensureAudio();
    const pile = work[cell];
    if (!pile.length) return;
    const item = pile[pile.length - 1];

    if (isTargetItem(item)) {
      const cat = level.categories.find((c) => c.type === item.type);
      const fromEl = boardEl.querySelector('.cell[data-cell="' + cell + '"] .item.top');
      const toEl = categoriesEl.querySelector('.cat[data-type="' + item.type + '"]');
      const fromRect = fromEl ? fromEl.getBoundingClientRect() : null;
      const toRect = toEl ? toEl.getBoundingClientRect() : null;
      pile.pop();
      history.push({ kind: 'collect', cell: cell, item: item, type: item.type });
      collected[item.type] = (collected[item.type] || 0) + 1;
      renderBoard();              // remove o item do tabuleiro já
      clearHint();
      flyToRect(fromRect, toRect, TH.ITEM_TYPES[item.type].emoji, TH.ITEM_TYPES[item.type].color, () => {
        renderCategories();
        if (allCollected()) win();
      });
      sfxCollect();
      resetIdle();
      return;
    }

    // Não é alvo (decoy ou excedente): vai para a bandeja
    if (tray.length >= TRAY_CAP) {
      lose();
      return;
    }
    pile.pop();
    tray.push(item);
    history.push({ kind: 'tray', cell: cell, item: item, slot: tray.length - 1 });
    renderBoard();
    renderTray();
    sfxTray();
    resetIdle();

    // Se a bandeja encheu e não há mais alvo acessível -> derrota
    if (tray.length >= TRAY_CAP && !hasAccessibleTarget() && !allCollected()) {
      lose();
    }
  }

  function undo() {
    if (!history.length) return;
    const last = history.pop();
    if (last.kind === 'collect') {
      work[last.cell].push(last.item);
      collected[last.type] = Math.max(0, (collected[last.type] || 0) - 1);
      renderCategories();
    } else {
      work[last.cell].push(last.item);
      tray.splice(last.slot, 1);
      renderTray();
    }
    renderBoard();
    clearHint();
    resetIdle();
    // se o undo tirou da tela de derrota, esconde overlay
    if (overlayEl.dataset.kind === 'lose') hideOverlay();
  }

  // ---------- Fim de jogo ----------
  function win() {
    stopTimer();
    clearHint();
    sfxWin();
    showOverlay('win',
      '<div class="big">🎉</div>' +
      '<h2>Quarto organizado!</h2>' +
      '<div class="stars">⭐⭐⭐</div>' +
      '<p class="sub">Tempo: <b>' + fmtTime(timer) + '</b></p>' +
      '<div class="ov-btns">' +
      '<button class="btn primary" id="nextBtn">Próxima fase →</button>' +
      '<button class="btn" id="replayBtn">Reiniciar fase</button>' +
      '</div>');
    $('nextBtn').addEventListener('click', () => { hideOverlay(); initLevel(levelIndex + 1); });
    $('replayBtn').addEventListener('click', () => { hideOverlay(); initLevel(levelIndex); });
  }

  function lose() {
    stopTimer();
    clearHint();
    sfxLose();
    const canUndo = history.length > 0;
    showOverlay('lose',
      '<div class="big">😵</div>' +
      '<h2>Armazenamento cheio!</h2>' +
      '<p class="sub">A bandeja temporária encheu e não dá para guardar mais itens.</p>' +
      '<div class="ov-btns">' +
      (canUndo ? '<button class="btn" id="undoBtn2">↩️ Desfazer última</button>' : '') +
      '<button class="btn primary" id="retryBtn">Tentar de novo</button>' +
      '</div>');
    if (canUndo) $('undoBtn2').addEventListener('click', undo);
    $('retryBtn').addEventListener('click', () => { hideOverlay(); initLevel(levelIndex); });
  }

  function showOverlay(kind, html) {
    overlayEl.dataset.kind = kind;
    overlayEl.innerHTML = '<div class="ov-card">' + html + '</div>';
    overlayEl.classList.remove('hidden');
  }
  function hideOverlay() { overlayEl.classList.add('hidden'); overlayEl.innerHTML = ''; overlayEl.dataset.kind = ''; }

  // ---------- Inicialização de fase ----------
  function initLevel(i) {
    levelIndex = i;
    level = TH.generateLevel(i);
    work = level.piles.map((p) => p.slice());
    tray = [];
    collected = {};
    history = [];
    levelNameEl.textContent = level.name;
    hideOverlay();
    renderCategories();
    renderBoard();
    renderTray();
    startTimer();
    resetIdle();
  }

  // ---------- Controles ----------
  $('hintBtn').addEventListener('click', () => { if (!showHint()) resetIdle(); });
  $('undoBtn').addEventListener('click', undo);
  $('restartBtn').addEventListener('click', () => initLevel(levelIndex));
  $('muteBtn').addEventListener('click', () => {
    muted = !muted;
    $('muteBtn').textContent = muted ? '🔇' : '🔊';
  });

  // ---------- Melhor jogada (usada só pelo teste automatizado) ----------
  function bestMove() {
    for (let c = 0; c < work.length; c++) {
      if (isTargetItem(topOf(c))) return c;
    }
    if (tray.length < TRAY_CAP) {
      for (let c = 0; c < work.length; c++) {
        const p = work[c];
        if (p.length >= 2 && p[p.length - 1].kind === 'decoy') {
          const needs = p.slice(0, -1).some((it) => {
            if (it.kind !== 'target') return false;
            const cat = level.categories.find((cc) => cc.type === it.type);
            return (collected[it.type] || 0) < cat.need;
          });
          if (needs) return c;
        }
      }
    }
    return -1;
  }

  // ---------- Start ----------
  initLevel(0);

  // Hook de depuração (apenas com ?debug=1 na URL) — não afeta o jogo normal.
  if (location.search.indexOf('debug') !== -1) {
    window.__tidy = {
      tap: (c) => onTap(c),
      best: () => bestMove(),
      go: (i) => initLevel(i),
      state: () => ({
        level: levelIndex,
        collected: Object.assign({}, collected),
        tray: tray.length,
        trayCap: TRAY_CAP,
        running: running,
        remaining: level.categories.map((c) => ({ type: c.type, need: c.need, got: collected[c.type] || 0 }))
      })
    };
  }
})();
