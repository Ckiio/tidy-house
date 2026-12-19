const { chromium } = require('playwright-core');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 420, height: 820 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

  await page.goto('http://localhost:8123/index.html?debug=1', { waitUntil: 'networkidle' });
  await page.waitForSelector('.cat', { timeout: 5000 });

  // Verifica distribuição das posições dos itens (espalhados no cenário)
  const layout = await page.evaluate(() => {
    const board = document.getElementById('board').getBoundingClientRect();
    const tops = [...document.querySelectorAll('.item.top')];
    const xs = [], ys = [];
    tops.forEach((el) => {
      const r = el.getBoundingClientRect();
      xs.push((r.left + r.width / 2 - board.left) / board.width);
      ys.push((r.top + r.height / 2 - board.top) / board.height);
    });
    const uniq = (a) => new Set(a.map((v) => v.toFixed(2))).size;
    return { n: tops.length, xRange: [Math.min(...xs).toFixed(2), Math.max(...xs).toFixed(2)],
             yRange: [Math.min(...ys).toFixed(2), Math.max(...ys).toFixed(2)],
             uniqX: uniq(xs), uniqY: uniq(ys) };
  });
  console.log('Itens no tabuleiro:', layout.n);
  console.log('Faixa X (0-1):', layout.xRange, '| posições X distintas:', layout.uniqX);
  console.log('Faixa Y (0-1):', layout.yRange, '| posições Y distintas:', layout.uniqY);

  // Joga a fase 0 até vencer
  let won = false, steps = 0;
  await page.evaluate(() => window.__tidy.go(0));
  for (let k = 0; k < 300; k++) {
    const best = await page.evaluate(() => window.__tidy.best());
    if (best < 0) break;
    await page.evaluate((c) => window.__tidy.tap(c), best);
    steps++;
    await page.waitForTimeout(540);
    won = await page.evaluate(() => {
      const o = document.getElementById('overlay');
      return !o.classList.contains('hidden') && o.textContent.includes('organizado');
    });
    if (won) break;
  }
  console.log('Fase 0 vencida:', won, '| passos:', steps);
  if (errors.length) { console.log('ERROS:'); errors.forEach(e => console.log(' ', e)); }

  const spreadOK = layout.uniqX > 3 && layout.uniqY > 2 && parseFloat(layout.yRange[1]) - parseFloat(layout.yRange[0]) > 0.3;
  console.log('\nObjetos espalhados no cenário (não grid rígido):', spreadOK);
  console.log('RESULTADO FINAL:', won && errors.length === 0 && spreadOK);
  await browser.close();
  process.exit(won && errors.length === 0 && spreadOK ? 0 : 1);
})();
