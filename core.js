/* =====================================================================
 * Tidy House — Núcleo do jogo (lógica pura, sem DOM)
 * Contém: tipos de itens, geração de fases e verificador de solvibilidade.
 * Usado tanto no navegador (window.TH) quanto em testes Node (module.exports).
 * ===================================================================== */
(function () {
  'use strict';

  // ---- Gerador pseudoaleatório determinístico (mulberry32) ----
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- Catálogo de itens (emoji + nome PT + cor pastel) ----
  const ITEM_TYPES = {
    shirt:   { emoji: '👕', name: 'Camisa',     color: '#ffd1dc' },
    phone:   { emoji: '📱', name: 'Telefone',  color: '#cfe8ff' },
    snack:   { emoji: '🍫', name: 'Salgadinho', color: '#ffe0b3' },
    hat:     { emoji: '🎩', name: 'Chapéu',    color: '#d7c4ff' },
    sock:    { emoji: '🧦', name: 'Meia',      color: '#c5f5d8' },
    book:    { emoji: '📚', name: 'Livro',     color: '#ffd9a0' },
    mug:     { emoji: '☕', name: 'Caneca',    color: '#ffc9c9' },
    key:     { emoji: '🔑', name: 'Chave',     color: '#fff1a8' },
    glasses: { emoji: '👓', name: 'Óculos',    color: '#d9f0ff' },
    teddy:   { emoji: '🧸', name: 'Ursinho',   color: '#f3d9b1' },
    bag:     { emoji: '👜', name: 'Bolsa',     color: '#ffd6e7' },
    bottle:  { emoji: '🧴', name: 'Frasco',    color: '#d6ffea' },
    apple:   { emoji: '🍎', name: 'Maçã',      color: '#ffc4c4' },
    game:    { emoji: '🎮', name: 'Videogame', color: '#d9d2ff' },
    laptop:  { emoji: '💻', name: 'Notebook',  color: '#cfe0ff' },
    pen:     { emoji: '🖊️', name: 'Caneta',    color: '#ffe6a8' },
    cup:     { emoji: '🥤', name: 'Copo',      color: '#d0f0ff' },
    ball:    { emoji: '⚽', name: 'Bola',      color: '#e8ffe0' },
    flower:  { emoji: '🌸', name: 'Flor',      color: '#ffd6ef' },
    candle:  { emoji: '🕯️', name: 'Vela',      color: '#fff0c8' }
  };

  // ---- Configuração das fases (dificuldade crescente) ----
  const LEVELS = [
    {
      name: 'Estudo',
      rows: 3, cols: 4,
      targets: [
        { type: 'shirt', need: 4 },
        { type: 'phone', need: 3 },
        { type: 'snack', need: 3 }
      ],
      decoyTypes: ['hat', 'sock'],
      maxCover: 1, extraDecoyPiles: 1, pileMax: 3
    },
    {
      name: 'Quarto',
      rows: 3, cols: 4,
      targets: [
        { type: 'shirt', need: 5 },
        { type: 'book',  need: 4 },
        { type: 'sock',  need: 4 }
      ],
      decoyTypes: ['hat', 'glasses', 'mug'],
      maxCover: 2, extraDecoyPiles: 2, pileMax: 3
    },
    {
      name: 'Sala',
      rows: 4, cols: 4,
      targets: [
        { type: 'phone', need: 5 },
        { type: 'snack', need: 4 },
        { type: 'book',  need: 4 }
      ],
      decoyTypes: ['key', 'bag', 'apple'],
      maxCover: 3, extraDecoyPiles: 3, pileMax: 3
    },
    {
      name: 'Cozinha',
      rows: 4, cols: 4,
      targets: [
        { type: 'mug',    need: 5 },
        { type: 'bottle', need: 4 },
        { type: 'apple',  need: 4 }
      ],
      decoyTypes: ['cup', 'pen', 'flower'],
      maxCover: 3, extraDecoyPiles: 4, pileMax: 3
    },
    {
      name: 'Escritório',
      rows: 4, cols: 5,
      targets: [
        { type: 'laptop', need: 5 },
        { type: 'pen',    need: 4 },
        { type: 'phone',  need: 4 }
      ],
      decoyTypes: ['book', 'glasses', 'game'],
      maxCover: 4, extraDecoyPiles: 5, pileMax: 3
    }
  ];

  function getConfig(i) {
    if (i < LEVELS.length) return LEVELS[i];
    // Fases infinitas além das 5: variação determinística e um pouco mais difícil
    const rng = mulberry32(9999 + i);
    const types = Object.keys(ITEM_TYPES);
    shuffle(types, rng);
    const targets = types.slice(0, 3).map((t) => ({ type: t, need: 5 + Math.floor(rng() * 2) }));
    const decoys = types.slice(3, 7);
    return {
      name: 'Fase ' + (i + 1),
      rows: 4, cols: 5,
      targets, decoyTypes: decoys,
      maxCover: 4, extraDecoyPiles: 5, pileMax: 3
    };
  }

  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function randint(n, rng) { return Math.floor(rng() * n); }
  function pick(arr, rng) { return arr[randint(arr.length, rng)]; }

  // ---- Monta uma fase a partir de uma configuração + seed ----
  function tryBuild(cfg, rng) {
    const n = cfg.rows * cfg.cols;
    const piles = Array.from({ length: n }, () => []);
    let idc = 1;

    // 1) distribui os itens-alvo como base das pilhas
    const targets = [];
    cfg.targets.forEach((t) => {
      for (let k = 0; k < t.need; k++) targets.push({ kind: 'target', type: t.type });
    });
    const cells = shuffle([...Array(n).keys()], rng);
    let ci = 0;
    targets.forEach((it) => {
      const c = cells[ci++ % n];
      piles[c].push({ id: idc++, kind: it.kind, type: it.type });
    });

    // 2) decoys "tampando" itens-alvo (criam a dificuldade estratégica)
    let coverAdded = 0, tries = 0;
    while (coverAdded < cfg.maxCover && tries < 80) {
      tries++;
      const c = randint(n, rng);
      if (piles[c].length > 0 && piles[c].length < cfg.pileMax) {
        piles[c].push({ id: idc++, kind: 'decoy', type: pick(cfg.decoyTypes, rng) });
        coverAdded++;
      }
    }

    // 3) pilhas extras só de decoys (opcionais de remover) — NUNCA tampando
    //    itens-alvo, para não criar mais "tampas" do que o limite da bandeja.
    for (let k = 0; k < cfg.extraDecoyPiles; k++) {
      let c = -1;
      for (let t = 0; t < 30; t++) {
        const cand = randint(n, rng);
        const hasTarget = piles[cand].some((it) => it.kind === 'target');
        if (!hasTarget && piles[cand].length < cfg.pileMax) { c = cand; break; }
      }
      if (c < 0) continue;
      const cnt = 1 + (rng() < 0.5 ? 1 : 0);
      for (let j = 0; j < cnt && piles[c].length < cfg.pileMax; j++) {
        piles[c].push({ id: idc++, kind: 'decoy', type: pick(cfg.decoyTypes, rng) });
      }
    }

    const needByType = {};
    cfg.targets.forEach((t) => { needByType[t.type] = t.need; });
    const categories = cfg.targets.map((t) => ({
      type: t.type,
      emoji: ITEM_TYPES[t.type].emoji,
      name: ITEM_TYPES[t.type].name,
      color: ITEM_TYPES[t.type].color,
      need: t.need
    }));

    return { name: cfg.name, rows: cfg.rows, cols: cfg.cols, categories, piles, needByType };
  }

  // ---- Verifica se a fase é solucionável (solver guloso) ----
  // Regra: sempre recolhe um alvo acessível; só guarda decoy na bandeja
  // quando ele tampa um alvo ainda necessário. Se a bandeja (máx 5) estoura,
  // a fase é considerada não-solucionável.
  function simulateSolve(level) {
    const TRAY_CAP = 5;
    const piles = level.piles.map((p) => p.slice());
    const remaining = Object.assign({}, level.needByType);
    let tray = 0;

    const allDone = () => Object.keys(remaining).every((k) => remaining[k] <= 0);

    // eslint-disable-next-line no-constant-condition
    while (true) {
      // (a) alvo acessível?
      let moved = false;
      for (let c = 0; c < piles.length; c++) {
        const p = piles[c];
        if (p.length) {
          const top = p[p.length - 1];
          if (top.kind === 'target' && remaining[top.type] > 0) {
            p.pop();
            remaining[top.type]--;
            moved = true;
            break;
          }
        }
      }
      if (moved) continue;

      // (b) decoy tampando um alvo necessário?
      if (tray < TRAY_CAP) {
        for (let c = 0; c < piles.length; c++) {
          const p = piles[c];
          if (p.length >= 2 && p[p.length - 1].kind === 'decoy') {
            const needs = p.slice(0, -1).some((it) => it.kind === 'target' && remaining[it.type] > 0);
            if (needs) {
              p.pop();
              tray++;
              moved = true;
              break;
            }
          }
        }
      }
      if (moved) continue;

      // (c) nada útil a fazer
      if (allDone()) return { win: true, tray };
      return { win: false, tray };
    }
  }

  // ---- Gera uma fase garantidamente solucionável ----
  function generateLevel(levelIndex) {
    const cfg = getConfig(levelIndex);
    let last = null;
    for (let attempt = 0; attempt < 500; attempt++) {
      const seed = (levelIndex + 1) * 1000 + attempt;
      const rng = mulberry32(seed);
      const level = tryBuild(cfg, rng);
      last = level;
      if (simulateSolve(level).win) return level;
    }
    return last;
  }

  const api = { ITEM_TYPES, LEVELS, generateLevel, simulateSolve, getConfig };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.TH = api;
})();
