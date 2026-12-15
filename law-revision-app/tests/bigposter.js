// Big poster: a stored cheat sheet (made-up, 3 sheets) opens as one zoomable board, full screen, on a laptop and a phone.
const { chromium } = require('playwright');
const path = require('path');
const T = __dirname;
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
function sheet(n, name, acr) {
  const col = (j) => '<div class="col"><h2>Part ' + n + '.' + j + ' question?</h2><p>Opening rule for part ' + j + ' of ' + name + '.</p>' +
    '<h3 class="t">Sub-point ' + j + '</h3><ul><li><b class="c">Madeup v Example ' + n + '</b> <span class="y">[2001]</span>: a made-up holding.</li>' +
    '<li>Second line about <b class="c">Pretend Ltd v Nobody</b>.</li></ul>' +
    (j === 2 ? '<div class="acr"><span class="w">' + acr + '</span>' + acr.split('').map(l => '<b>' + l + '</b><span>' + l + 'xample item</span>').join('') + '</div>' : '') +
    '<h3 class="t">Another bit ' + j + '</h3><p>More words here, including zebracrossing' + n + j + '.</p></div>';
  return '<div class="fit"><div class="sheet"><header class="mast"><h1>' + name + '</h1><div class="sub">Made-up subtitle ' + n + '</div><div class="pg">' + n + '</div></header>' +
    '<div class="road"><div class="gates"><span class="gate"><i>1</i>GATE A</span><span class="gate"><i>2</i>GATE B</span><span class="gate"><i>3</i>GATE C</span></div></div>' +
    '<div class="cols" style="display:grid;grid-template-columns:1fr 1fr 1fr">' + col(1) + col(2) + col(3) + '</div>' +
    '<div class="foot"><span class="k">REMEMBER</span><span>Made-up reminder ' + n + '.</span></div></div></div>';
}
const HTML = '<!doctype html><html><head><title>Made-up sheet</title><style>.sheet{width:297mm;height:210mm;padding:7mm;box-sizing:border-box;background:#fff;overflow:hidden}.cols{gap:4mm}</style></head><body><div class="bar">bar</div><div class="viewer">' +
  sheet(1, 'MADE-UP ONE', 'FLED') + sheet(2, 'MADE-UP TWO', 'CRAB') + sheet(3, 'MADE-UP THREE', 'MOST') + '</div></body></html>';
const DOC = { id: 'cs-test', title: 'Made-up cheat sheet', module: 'tort', pages: 3, updatedAt: '2026-01-01T00:00:00Z', html: HTML };
(async () => {
  const b = await chromium.launch();
  for (const [tag, opt] of [['laptop', { viewport: { width: 1360, height: 900 } }], ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    const ctx = await b.newContext(opt);
    await ctx.route(/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.g/, r => r.abort());
    await ctx.addInitScript({ path: path.join(T, 'sample_seed.js') });
    await ctx.addInitScript({ path: path.join(T, 'mockclaude.js') });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto('file://' + path.join(T, 'online_wrapped.html'));
    await page.evaluate(() => { sessionStorage.removeItem('__mockdb'); });
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#statTotal').textContent !== '0');
    await page.evaluate(async (d) => { const db = await window.claude.use('db'); await db.collection('cheatsheet').doc(d.id).set(d); }, DOC);
    await page.evaluate(() => document.querySelector('#rnBtn').click());
    await page.waitForSelector('#rnBody [data-rn="chbig"]', { timeout: 5000 });
    ok(true, tag + ': the list offers 🔍 Big poster');
    await page.evaluate(() => document.querySelector('#rnBody [data-rn="chbig"]').click());
    await page.waitForSelector('#bpOverlay #bpFrame');
    ok(await page.getAttribute('#bpFrame', 'sandbox') === 'allow-scripts', tag + ': it runs sandboxed');
    const fr = page.frame({ url: /about:srcdoc/ }) || page.frames()[1];
    await fr.waitForFunction(() => window.__bp, null, { timeout: 8000 });
    await fr.evaluate(() => { window.__bpInstant = 1; });
    const info = await fr.evaluate(() => ({ tiles: __bp.tiles, acrs: __bp.acrs, cases: __bp.cases(), k: __bp.view.k, BW: __bp.BW, W: innerWidth,
      words: [].map.call(document.querySelectorAll('.bp-w .w'), e => e.textContent), cards: document.querySelectorAll('.bp-card').length,
      rem: document.querySelector('.bp-rem').textContent, fits: [].map.call(document.querySelectorAll('.fit,.bar'), e => e.isConnected).length }));
    ok(info.tiles === 4 && info.cards === 3, tag + ': 3 sheets + the overview on one board');
    ok(info.words.join() === 'FLED,CRAB,MOST', tag + ': the word bank lists every acronym ' + info.words);
    ok(/Made-up reminder 1/.test(info.rem) && /Made-up reminder 3/.test(info.rem), tag + ': the REMEMBER lines are on the overview');
    ok(info.cases === 4, tag + ': the index finds each case once (' + info.cases + ')');
    ok(info.k * info.BW <= info.W, tag + ': it starts showing the whole poster');
    // Tap = drill in; Out = step back.
    const k0 = info.k;
    await fr.evaluate(() => __bp.tap('.sheet[data-bp-id="s2"] .col:nth-child(2) h3'));
    await fr.waitForTimeout(80); const k1 = await fr.evaluate(() => __bp.view.k);
    await fr.evaluate(() => __bp.tap('.sheet[data-bp-id="s2"] .col:nth-child(2) h3'));
    await fr.waitForTimeout(80); const k2 = await fr.evaluate(() => __bp.view.k);
    // (on a phone a column already fills the width, so deeper taps frame a smaller part at the same zoom)
    ok(k1 > k0 && (tag === 'phone' ? k2 >= k1 - 1e-6 : k2 > k1), tag + ': each tap zooms closer ' + [k0, k1, k2].map(x => x.toFixed(2)));
    ok(/MADE-UP TWO|Part 2\.2/.test(await fr.evaluate(() => __bp.where())), tag + ': it says where you are');
    const w2 = await fr.evaluate(() => __bp.where());
    await fr.click('#bpBack'); await fr.waitForTimeout(80);
    const w3 = await fr.evaluate(() => __bp.where());
    ok(w3.split('›').length < w2.split('›').length && (tag === 'phone' || await fr.evaluate(() => __bp.view.k) < k2), tag + ': ◀ Out steps back (' + w3 + ')');
    // Word bank → jumps to the acronym.
    await fr.evaluate(() => { __bp.fitAll(); }); await fr.waitForTimeout(50);
    await fr.evaluate(() => __bp.goTo('acr-1'));
    ok(/CRAB/.test(await fr.evaluate(() => __bp.where())), tag + ': a word in the word bank flies to that acronym');
    // Search.
    await fr.fill('#bpQ', 'zebracrossing3'); await fr.press('#bpQ', 'Enter'); await fr.waitForTimeout(100);
    ok(await fr.evaluate(() => __bp.hits()) === 3 && /1 of 3/.test(await fr.textContent('#bpCount')), tag + ': search finds every match and shows "1 of 3"');
    ok(await fr.evaluate(() => document.querySelector('mark.bp-hit.on').closest('[data-bp-id]').getAttribute('data-bp-id')) === 's3-c1', tag + ': and goes to the first one');
    await fr.fill('#bpQ', ''); await fr.waitForTimeout(300);
    ok(await fr.evaluate(() => document.querySelectorAll('mark.bp-hit').length) === 0, tag + ': clearing the search removes the highlights');
    // Index: cases cycle through their places.
    await fr.click('#bpIdx'); await fr.click('.bp-tabs [data-tab="case"]');
    const names = await fr.evaluate(() => [].map.call(document.querySelectorAll('#bpList button'), e => e.textContent));
    ok(names.some(n => /Pretend Ltd v Nobody.*9 places/.test(n)), tag + ': the case index lists each case and how often it appears');
    await fr.click('#bpList button:has-text("Pretend Ltd")');
    ok(/Pretend Ltd v Nobody \(1 of 9\)/.test(await fr.evaluate(() => __bp.where())), tag + ': a case flies to its first place');
    // Drag pans; wheel / pinch zooms.
    if (tag === 'laptop') {
      await fr.evaluate(() => __bp.fitAll()); await fr.waitForTimeout(50);
      const v0 = await fr.evaluate(() => ({ x: __bp.view.x, k: __bp.view.k }));
      await page.mouse.move(700, 450); await page.mouse.wheel(0, -300); await page.waitForTimeout(50);
      const v1 = await fr.evaluate(() => ({ x: __bp.view.x, k: __bp.view.k }));
      ok(v1.k > v0.k, tag + ': the mouse wheel zooms');
      await page.mouse.move(700, 450); await page.mouse.down(); await page.mouse.move(600, 420, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(50);
      const v2 = await fr.evaluate(() => ({ x: __bp.view.x, k: __bp.view.k }));
      ok(v2.x < v1.x && Math.abs(v2.k - v1.k) < 1e-6, tag + ': dragging moves the poster');
    } else {
      const cdp = await ctx.newCDPSession(page);
      await fr.waitForTimeout(80);
      const k0p = await fr.evaluate(() => __bp.view.k);
      const tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i })) });
      await tp('touchStart', [[150, 400], [240, 400]]);
      for (let i = 1; i <= 6; i++) await tp('touchMove', [[150 - i * 12, 400], [240 + i * 12, 400]]);
      await tp('touchEnd', []); await page.waitForTimeout(50);
      const k1p = await fr.evaluate(() => __bp.view.k); ok(k1p > k0p * 1.3, tag + ': pinching zooms in ' + k0p.toFixed(2) + '→' + k1p.toFixed(2));
      const bar = await fr.evaluate(() => { const r = document.querySelector('#bpQ').getBoundingClientRect(); return r.width; });
      ok(bar > 120, tag + ': the search box has room on a phone (' + Math.round(bar) + 'px)');
    }
    // Close: ✕, and Esc.
    await page.click('#bpClose');
    ok(!(await page.$('#bpOverlay')) && !(await page.evaluate(() => document.documentElement.classList.contains('bp-lock'))), tag + ': ✕ closes it');
    await page.evaluate(() => document.querySelector('#rnBody [data-rn="chbig"]').click()); await page.waitForSelector('#bpFrame');
    const fr2 = page.frames().find(f => f !== page.mainFrame());
    await fr2.waitForFunction(() => window.__bp, null, { timeout: 8000 });
    await fr2.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    await page.waitForTimeout(100);
    ok(!(await page.$('#bpOverlay')), tag + ': Esc at the top closes it');
    ok(await page.isVisible('#rnModal'), tag + ': back in the posters window');
    ok(errs.length === 0, tag + ': no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close();
})();
