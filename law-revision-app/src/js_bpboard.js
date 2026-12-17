  /* ======================================================================
     BIG POSTER WHITEBOARD (owner, 16 Dec: "edit the big poster like you can
     do on a whiteboard app … the edits stay there … write and draw extra
     things … unlimited space around them … stickers, stars for important
     things, a fact checker for any points I add myself").
     Two halves:
     - `bigPosterWhiteboard` runs INSIDE the poster frame (stringified, uses
       nothing from the app) on top of `bigPosterEngine` (its `api`): tools
       (move, pen, highlighter, eraser, sticky note, text, stickers, arrow,
       box, 💡 explain), selection menu, undo/redo, hide, index "✎ Mine",
       the fact-check panel. Items are kept in POSTER coordinates, so they
       stay pinned to the poster at any zoom, and the space around grows with
       them. It talks to the app only by postMessage.
     - `bpbOpen` & co. (app side): stores every item as its own doc
       `bpboard/<cheat id>/items/<item id>` (owner's db; synced live across
       devices), and runs the Claude calls (fact check + review, explain).
     ====================================================================== */
  function bigPosterWhiteboard() {
    var d = document, win = window;
    win.__bpWb = function (api) {
      var board = api.board, vp = api.vp, view = api.view, esc = api.esc, txt = api.txt;
      var INK = { blue: '#0b6fb8', orange: '#ff6b1a', ink: '#16181d', red: '#d92d3a', green: '#1d9a58', purple: '#7a4fd0' };
      var HL = { yellow: '#ffe14d', orange: '#ffb38a', blue: '#9fd0f5', green: '#a8e6b8', pink: '#f7a8d0' };
      var NOTE = { yellow: '#fff2a8', orange: '#ffdcc7', blue: '#d7ebfa', green: '#d9f4df', pink: '#fbd9ea', white: '#ffffff' };
      var STK = [['star', '', 'Important'], ['must', '💯', 'Must know'], ['fire', '🔥', 'Exam favourite'], ['case', '📌', 'Key case'],
        ['trap', '⚠️', 'Trap!'], ['q', '❓', 'Don\'t get it'], ['ok', '✅', 'Got it'], ['brain', '🧠', 'Memorise'], ['link', '🔗', 'Links to…'], ['heart', '❤️', 'Love this']];
      var STKMAP = {}; STK.forEach(function (s) { STKMAP[s[0]] = s; });
      var PEN_W = [2, 4, 8], HL_W = [14, 24, 38];
      var TOOLS = [['move', '✋', 'Move & select (V)'], ['pen', '✏️', 'Pen (P)'], ['hl', '🖍️', 'Highlighter (H)'], ['erase', '🧽', 'Eraser (E)'],
        ['note', '✱', 'Note marker (N): a small mark, tap it to read the note'], ['text', '🔤', 'Text (T)'], ['stk', '⭐', 'Stickers & stars (S)'], ['arrow', '↗️', 'Arrow (A)'],
        ['box', '▭', 'Box (B)'], ['explain', '💡', 'Explain a point (X)']];
      var KEYS = { v: 'move', p: 'pen', h: 'hl', e: 'erase', n: 'note', t: 'text', s: 'stk', a: 'arrow', b: 'box', x: 'explain' };
      var items = {}, els = {}, tool = 'move', sel = null, editing = null, undo = [], redo = [], hidden = false, caps = { sample: true, cloud: true };
      // Note markers (owner, 16 Dec: "put a little marker (i.e. an asterix and different shapes for each new one) … type it separately
      // away from the poster … click on the little markers and then reveal the note … hidden again so no space is taken up").
      var MK = [['ast', 'Asterisk'], ['dot', 'Circle'], ['tri', 'Triangle'], ['sq', 'Square'], ['dia', 'Diamond'], ['star', 'Star'], ['heart', 'Heart'], ['plus', 'Cross'], ['hex', 'Hexagon'], ['moon', 'Moon']];
      var opt = { pen: { c: 'blue', w: 1 }, hl: { c: 'yellow', w: 1 }, shape: { c: 'orange' }, note: { c: 'yellow' }, text: { c: 'ink' }, stk: 'star', mk: { c: 'orange', m: '' } };
      try { var sv = JSON.parse(localStorage.getItem('lr-bp-wb-opt') || 'null'); if (sv && sv.pen) opt = sv; } catch (x) { /* sandbox */ }
      if (!opt.er || !/^(fine|big|lasso)$/.test(opt.er.m)) opt.er = { m: 'fine' };
      var ER_R = { fine: 7, big: 30 }; // eraser radius in SCREEN px (owner, 17 Dec: a precise one, a big one and a lasso)
      if (!opt.mk || typeof opt.mk !== 'object') opt.mk = { c: 'orange', m: '' };
      var mkEd = null, mkNew = null; // the marker whose note is being typed (in the box beside it, never on the poster)
      function saveOpt() { try { localStorage.setItem('lr-bp-wb-opt', JSON.stringify(opt)); } catch (x) { /* fine */ } }
      function k() { return view.k; }
      // a note marker's scale on the board: 22 board px (≈1.7 lines of poster text) → 22·k on screen, kept to 8-34 screen px
      var MK_BOARD = 22, MK_MIN = 8, MK_MAX = 34;
      var ARW_W = 1.6, ARW_HEAD = 7; // arrows: poster px (about the poster's own line weight; head ≈ a small letter)
      function mkScale() { var K = k(); return Math.min(MK_MAX, Math.max(MK_MIN, MK_BOARD * K)) / (26 * K); }
      function nid() { return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
      function clone(o) { return o ? JSON.parse(JSON.stringify(o)) : null; }
      function r1(v) { return Math.round(v * 10) / 10; }
      function $(s) { return d.getElementById(s); }

      /* ---------- styles + layers ---------- */
      var fl = d.createElement('link'); fl.rel = 'stylesheet'; fl.href = 'https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&display=swap'; d.head.appendChild(fl);
      var css = [
        '#wbLayer{position:absolute;left:0;top:0;width:0;height:0;overflow:visible}',
        '#wbSvg{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none}',
        '#wbSvg .hl{mix-blend-mode:multiply}',
        '#wbSvg .sel{filter:drop-shadow(0 0 2px #ff6b1a) drop-shadow(0 0 2px #ff6b1a)}',
        '.wb-hide #wbLayer,.wb-hide #wbSvg{display:none}',
        '.wb-it{position:absolute;box-sizing:border-box;touch-action:none}',
        '.wb-note{padding:.65em .8em .55em;border-radius:.25em;box-shadow:0 .25em .8em rgba(22,24,29,.22),0 .05em .15em rgba(22,24,29,.2);font:500 1em/1.32 "Archivo Narrow","Arial Narrow",sans-serif;color:#16181d;cursor:grab}',
        '.wb-text{padding:.15em .25em;font:700 1em/1.25 "Archivo Narrow","Arial Narrow",sans-serif;cursor:grab}',
        '.wb-it.hand{font-family:Caveat,"Archivo Narrow",cursive;font-weight:700;font-size:1.28em}',
        '.wb-tx{white-space:pre-wrap;overflow-wrap:anywhere;min-height:1.3em}',
        '.wb-tx:empty::before{content:"Type here…";opacity:.4}',
        '.wb-ed{display:block;width:100%;border:0;outline:0;background:transparent;font:inherit;color:inherit;resize:none;padding:0;margin:0;overflow:hidden;line-height:inherit}',
        '.wb-meta{display:flex;flex-wrap:wrap;gap:.3em;margin-top:.45em;font:600 .62em/1 Archivo,sans-serif}',
        '.wb-meta:empty{display:none}',
        '.wb-chk,.wb-ai{all:unset;cursor:pointer;border-radius:999px;padding:.35em .6em;border:1.5px solid currentColor;background:rgba(255,255,255,.7);white-space:nowrap}',
        '.wb-ai{cursor:default;color:#0b6fb8}',
        '.wb-chk.v-correct{color:#1d7a46}.wb-chk.v-partly{color:#c45200}.wb-chk.v-wrong{color:#c3202c}.wb-chk.v-unsure,.wb-chk.v-stale,.wb-chk.v-busy{color:#5b6170}',
        '.wb-it.sel{outline:2.5px solid #ff6b1a;outline-offset:3px}',
        '.wb-rs{position:absolute;right:-.6em;bottom:-.6em;width:1.1em;height:1.1em;border-radius:50%;background:#fff;border:2px solid #ff6b1a;cursor:nwse-resize;display:none}',
        '.wb-it.sel .wb-rs{display:block}',
        '.wb-stk{transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;cursor:grab;font-size:1em}',
        '.wb-stk .e{width:2.2em;height:2.2em;border-radius:50%;background:#fff;border:.12em solid #0b6fb8;box-shadow:.12em .1em 0 #ff6b1a;display:grid;place-items:center;font-size:1em;line-height:1}',
        '.wb-stk .e b{font-size:1.25em;font-weight:400}',
        '.wb-stk.star .e{background:none;border:0;box-shadow:none;width:2.6em;height:2.6em}',
        '.wb-stk .l{margin-top:.25em;font:400 .5em/1 "Archivo Black",sans-serif;color:#fff;background:#0b6fb8;border-radius:999px;padding:.35em .7em;white-space:nowrap;letter-spacing:.03em}',
        '.wb-stk.star .l{background:#ff6b1a}',
        '.wb-busy .wb-tx{opacity:.55}',
        /* live ink: the stroke being drawn goes on a canvas straight away; it becomes a saved drawing when the pen lifts */
        '#wbInk{position:absolute;left:0;top:0;pointer-events:none;z-index:1}',
        '#wbInk.hl{mix-blend-mode:multiply}',
        /* note markers: grow and shrink with the poster's text (about 1.7× a line of text), but never smaller than 8 px or
           bigger than 34 px on screen, so zooming out doesn't leave them huge and jumbled; a white disc and an orange glow
           make them easy to spot */
        '.wb-mk{width:26px;height:26px;margin:-13px 0 0 -13px;transform:scale(var(--mks,1));cursor:pointer}',
        '.wb-mk::before{content:"";position:absolute;inset:-8px;border-radius:50%;background:radial-gradient(circle,#fff 0 52%,rgba(255,107,26,.42) 56%,rgba(255,107,26,0) 72%);animation:wbMkGlow 2.6s ease-in-out infinite}',
        '@keyframes wbMkGlow{0%,100%{opacity:1}50%{opacity:.55}}',
        '@media (prefers-reduced-motion:reduce){.wb-mk::before{animation:none}}',
        '.wb-mk svg{position:relative;display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 1px 1.2px rgba(22,24,29,.4))}',
        '.wb-it.wb-mk.sel{outline:0}',
        '.wb-mk.sel::after{content:"";position:absolute;inset:-6px;border-radius:50%;border:2.5px solid #ff6b1a;background:rgba(255,107,26,.12)}',
        '.wb-mk .v{z-index:1;position:absolute;right:-4px;top:-4px;width:10px;height:10px;border-radius:50%;border:2px solid #fff;box-sizing:border-box}',
        '.wb-mk .v-correct{background:#1d7a46}.wb-mk .v-partly{background:#c45200}.wb-mk .v-wrong{background:#c3202c}.wb-mk .v-unsure,.wb-mk .v-stale,.wb-mk .v-busy{background:#8a909c}',
        '#wbPop{width:min(340px,calc(100vw - 16px));background:#fff;border:1.6px solid #16181d;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.25);z-index:5;font:500 14.5px/1.45 Archivo,system-ui,sans-serif;display:flex;flex-direction:column;max-height:min(62vh,480px)}',
        '#wbPop[hidden]{display:none}',
        '#wbPop .mh{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 12px;border-bottom:1.4px solid #e2ded7}',
        '#wbPop .mh .ic{width:20px;height:20px;flex:none}#wbPop .mh .ic svg{width:100%;height:100%;overflow:visible}',
        '#wbPop .mh b{flex:1;font:400 13px "Archivo Black",sans-serif;color:#0b6fb8;letter-spacing:.03em}',
        '#wbPop .mh button{all:unset;cursor:pointer;width:32px;height:32px;border-radius:8px;display:grid;place-items:center;font-size:16px}',
        '#wbPop .mh button:hover{background:#f3f1ed}',
        '#wbPop .mb{padding:10px 12px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;flex:1;min-height:2.6em;overscroll-behavior:contain}',
        '#wbPop .mb.empty{color:#8a909c}',
        '#wbPop .ck{padding:0 12px 8px}',
        '#wbPop textarea{display:block;width:100%;box-sizing:border-box;min-height:7.5em;max-height:38vh;border:1.4px solid #c3c8d2;border-radius:10px;padding:9px 10px;font:inherit;color:#16181d;resize:vertical;outline:0;white-space:pre-wrap}',
        '#wbPop textarea:focus{border-color:#0b6fb8}',
        '#wbPop .mf{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:6px 8px 8px;border-top:1.4px solid #e2ded7}',
        '#wbPop .mf button{all:unset;cursor:pointer;height:32px;min-width:32px;padding:0 9px;box-sizing:border-box;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;gap:4px;font:600 13px Archivo,sans-serif;color:#16181d;white-space:nowrap}',
        '#wbPop .mf button:hover{background:#f3f1ed}',
        '#wbPop .mf button.pri{background:#0b6fb8;color:#fff}',
        '#wbPop .mf .sw{width:20px;min-width:20px;height:20px;padding:0;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1.5px #c3c8d2}',
        '#wbPop .mf .sw.on{box-shadow:0 0 0 2.5px #ff6b1a}',
        '#wbOpts .shp{all:unset;cursor:pointer;width:30px;height:30px;border-radius:8px;display:grid;place-items:center}',
        '#wbOpts .shp svg{width:20px;height:20px;overflow:visible}',
        '#wbOpts .shp.on{background:#fff0e6;box-shadow:inset 0 0 0 2px #ff6b1a}',
        /* toolbar */
        '#wbBar{left:10px;top:70px;display:flex;flex-direction:column;gap:5px;background:#fff;border:1.6px solid #16181d;border-radius:14px;padding:5px;box-shadow:0 2px 10px rgba(0,0,0,.14);max-height:calc(100vh - 210px);overflow:auto;scrollbar-width:none}',
        '#wbBar button{all:unset;box-sizing:border-box;width:36px;height:36px;border-radius:10px;display:grid;place-items:center;font-size:18px;cursor:pointer;flex:none;position:relative;font-family:"Archivo Black",sans-serif;color:#16181d}',
        '#wbBar button:hover{background:#f3f1ed}',
        '#wbBar button.on{background:#fff0e6;box-shadow:inset 0 0 0 2px #ff6b1a}',
        '#wbBar button:disabled{opacity:.3;cursor:default}',
        '#wbBar hr{border:0;border-top:1.4px solid #e2ded7;margin:2px 4px;flex:none}',
        '#wbSave{font:600 10px/1.15 Archivo,sans-serif;color:#5b6170;text-align:center;padding:2px 0 3px;width:36px}',
        '#wbOpts{left:62px;top:70px;display:flex;flex-wrap:wrap;align-items:center;gap:6px;background:#fff;border:1.6px solid #16181d;border-radius:14px;padding:6px 8px;box-shadow:0 2px 10px rgba(0,0,0,.14);max-width:min(560px,calc(100vw - 80px))}',
        '#wbOpts:empty{display:none}',
        '#wbRing{position:fixed;z-index:30;pointer-events:none;border:1.6px solid #16181d;box-shadow:0 0 0 1.4px #fff,inset 0 0 0 1px #fff;border-radius:50%;background:rgba(255,107,26,.12);transform:translate(-50%,-50%);display:none}',
        '#wbSvg .lasso{fill:rgba(255,107,26,.08);stroke:#ff6b1a;stroke-dasharray:6 5;vector-effect:non-scaling-stroke;stroke-width:1.6}',
        '#wbOpts .sw{all:unset;cursor:pointer;width:26px;height:26px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1.5px #c3c8d2}',
        '#wbOpts .sw.on{box-shadow:0 0 0 2.5px #ff6b1a}',
        '#wbOpts .sz{all:unset;cursor:pointer;width:30px;height:30px;border-radius:8px;display:grid;place-items:center}',
        '#wbOpts .sz i{display:block;background:#16181d;border-radius:99px;width:18px}',
        '#wbOpts .sz.on{background:#fff0e6;box-shadow:inset 0 0 0 2px #ff6b1a}',
        '#wbOpts .st{all:unset;cursor:pointer;display:flex;align-items:center;gap:5px;padding:5px 9px;border-radius:999px;border:1.4px solid #c3c8d2;font:600 13px Archivo,sans-serif;white-space:nowrap}',
        '#wbOpts .st.on{border-color:#ff6b1a;background:#fff0e6}',
        '#wbOpts .tip{font:600 12.5px/1.3 Archivo,sans-serif;color:#5b6170;padding:0 4px}',
        '#wbOpts .gap{width:1px;height:22px;background:#e2ded7;margin:0 2px}',
        /* selection menu */
        '#wbMenu{display:flex;flex-wrap:wrap;gap:4px;align-items:center;background:#fff;border:1.6px solid #16181d;border-radius:14px;padding:5px;box-shadow:0 6px 22px rgba(0,0,0,.2);max-width:calc(100vw - 16px);z-index:5}',
        '#wbMenu[hidden]{display:none}',
        '#wbMenu button{all:unset;cursor:pointer;height:34px;min-width:34px;padding:0 9px;box-sizing:border-box;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;gap:5px;font:600 13px Archivo,sans-serif;color:#16181d;white-space:nowrap}',
        '#wbMenu button:hover{background:#f3f1ed}',
        '#wbMenu button.pri{background:#0b6fb8;color:#fff}',
        '#wbMenu .sw{width:22px;min-width:22px;height:22px;padding:0;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1.5px #c3c8d2}',
        '#wbMenu .sw.on{box-shadow:0 0 0 2.5px #ff6b1a}',
        /* fact-check panel */
        '#wbPanel{top:0;right:0;bottom:0;width:min(420px,100vw);background:#fff;box-shadow:-10px 0 40px rgba(0,0,0,.22);transform:translateX(105%);transition:transform .28s ease;display:flex;flex-direction:column;z-index:6;font:500 14.5px/1.45 Archivo,system-ui,sans-serif}',
        '#wbPanel.open{transform:none}',
        '#wbPanel .ph{display:flex;align-items:center;gap:8px;padding:12px;border-bottom:1.6px solid #16181d}',
        '#wbPanel .ph b{font:400 16px "Archivo Black",sans-serif;color:#0b6fb8;flex:1}',
        '#wbPBody{flex:1;overflow:auto;padding:14px 16px 28px;overscroll-behavior:contain}',
        '#wbPBody h4{font:400 12px "Archivo Black",sans-serif;letter-spacing:.06em;color:#0b6fb8;margin:16px 0 6px;text-transform:uppercase}',
        '#wbPBody blockquote{margin:0;padding:10px 12px;border-left:4px solid #ff6b1a;background:#faf8f5;border-radius:4px;white-space:pre-wrap}',
        '#wbPBody .vd{display:inline-flex;align-items:center;gap:8px;font:400 17px "Archivo Black",sans-serif;margin:14px 0 4px}',
        '#wbPBody .vd.v-correct{color:#1d7a46}#wbPBody .vd.v-partly{color:#c45200}#wbPBody .vd.v-wrong{color:#c3202c}#wbPBody .vd.v-unsure{color:#5b6170}',
        '#wbPBody .pr{border:1.4px solid #e2ded7;border-radius:10px;padding:9px 11px;margin:0 0 8px}',
        '#wbPBody .pr i{display:block;font-style:normal;color:#5b6170}',
        '#wbPBody .pr b{color:#1d7a46}',
        '#wbPBody .fx{background:#eef8f1;border:1.4px solid #1d7a46;border-radius:10px;padding:10px 12px;white-space:pre-wrap}',
        '#wbPBody .chips{display:flex;flex-wrap:wrap;gap:6px}',
        '#wbPBody .chips span{border:1.4px solid #c3c8d2;border-radius:999px;padding:3px 10px;font-size:13px}',
        '#wbPBody .small{font-size:12.5px;color:#5b6170;margin-top:16px}',
        '#wbPBody .row{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}',
        '#wbToast{left:50%;bottom:84px;transform:translateX(-50%);background:rgba(22,24,29,.9);color:#fff;border-radius:12px;padding:10px 16px;font-size:14px;max-width:min(520px,90vw);text-align:center;opacity:0;transition:opacity .3s;pointer-events:none;z-index:7}',
        '#wbToast.on{opacity:1}',
        '#bpVp.t-pen,#bpVp.t-hl,#bpVp.t-arrow,#bpVp.t-box{cursor:crosshair}',
        '#bpVp.t-erase{cursor:cell}#bpVp.t-note,#bpVp.t-text,#bpVp.t-stk,#bpVp.t-explain{cursor:copy}',
        '@media (max-width:700px){#wbBar{top:58px;left:8px;right:8px;flex-direction:row;max-height:none;overflow-x:auto;padding:4px;border-radius:12px}' +
          '#wbBar hr{border-top:0;border-left:1.4px solid #e2ded7;margin:4px 2px}#wbSave{width:auto;min-width:44px;align-self:center}' +
          '#wbOpts{left:8px;right:8px;top:106px;max-width:none;overflow-x:auto;flex-wrap:nowrap}#wbPanel{top:auto;height:min(78vh,640px);width:100vw;border-radius:16px 16px 0 0;transform:translateY(105%)}#wbPanel.open{transform:none}}'
      ].join('\n');
      var st = d.createElement('style'); st.textContent = css; d.head.appendChild(st);
      var layer = d.createElement('div'); layer.id = 'wbLayer';
      var svg = d.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.id = 'wbSvg'; svg.setAttribute('aria-hidden', 'true');
      board.appendChild(layer); board.appendChild(svg);
      var ink = d.createElement('canvas'); ink.id = 'wbInk'; ink.setAttribute('aria-hidden', 'true'); vp.appendChild(ink);
      var ui = d.createElement('div');
      ui.innerHTML = '<div id="wbBar" class="bp-ui" role="toolbar" aria-label="Whiteboard tools">' +
        TOOLS.map(function (t) { return '<button type="button" data-tool="' + t[0] + '" title="' + t[2] + '" aria-label="' + t[2] + '">' + t[1] + '</button>'; }).join('') +
        '<hr><button type="button" id="wbUndo" title="Undo (Ctrl+Z)" aria-label="Undo">↶</button><button type="button" id="wbRedo" title="Redo (Ctrl+Shift+Z)" aria-label="Redo">↷</button>' +
        '<button type="button" id="wbHide" title="Hide my notes and drawings" aria-label="Hide my notes and drawings">👁</button><div id="wbSave" aria-live="polite"></div></div>' +
        '<div id="wbOpts" class="bp-ui"></div><div id="wbMenu" class="bp-ui" hidden></div><div id="wbPop" class="bp-ui" hidden role="dialog" aria-label="Note"></div><div id="wbToast" class="bp-ui" role="status"></div>' +
        '<div id="wbPanel" class="bp-ui" aria-label="Fact check"><div class="ph"><b>🔎 Fact check</b><button type="button" class="bp-btn" id="wbPClose" aria-label="Close">✕</button></div><div id="wbPBody"></div></div>';
      while (ui.firstChild) d.body.appendChild(ui.firstChild);
      function layout() { var ph = api.phone(); api.topX = ph ? 48 : 0; api.leftX = ph ? 0 : 52; }
      layout(); win.addEventListener('resize', function () { layout(); placeMenu(); });
      var toastT = null;
      api.toast = function (m) { toast(m, 3500); };
      function toast(m, ms) { var t = $('wbToast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, ms || 3200); }

      /* ---------- drawing items ---------- */
      function pathD(p) {
        if (p.length < 4) return 'M' + p[0] + ' ' + p[1] + ' l0.01 0';
        var s = 'M' + r1(p[0]) + ' ' + r1(p[1]);
        for (var i = 2; i < p.length - 2; i += 2) s += ' Q' + r1(p[i]) + ' ' + r1(p[i + 1]) + ' ' + r1((p[i] + p[i + 2]) / 2) + ' ' + r1((p[i + 1] + p[i + 3]) / 2);
        return s + ' L' + r1(p[p.length - 2]) + ' ' + r1(p[p.length - 1]);
      }
      function simplify(p, eps) {
        var n = p.length / 2; if (n < 3) return p;
        var keep = new Array(n); keep[0] = keep[n - 1] = true;
        (function rdp(a, b) {
          var ax = p[a * 2], ay = p[a * 2 + 1], bx = p[b * 2], by = p[b * 2 + 1], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, mx = 0, mi = -1;
          for (var i = a + 1; i < b; i++) { var dd = Math.abs(dy * p[i * 2] - dx * p[i * 2 + 1] + bx * ay - by * ax) / L; if (dd > mx) { mx = dd; mi = i; } }
          if (mx > eps && mi > 0) { keep[mi] = true; rdp(a, mi); rdp(mi, b); }
        })(0, n - 1);
        var out = []; for (var i = 0; i < n; i++) if (keep[i]) out.push(r1(p[i * 2]), r1(p[i * 2 + 1]));
        return out;
      }
      /* ---------- live ink (owner, 16 Dec: "a lot more seamless … the delay … minimal so it feels like I am just writing with a
         normal pen") ----------
         While the pen is down nothing on the poster is rebuilt: every point the device reports (all the in-between ones too, via
         getCoalescedEvents, and pointerrawupdate where the browser has it) is drawn at once on a canvas laid over the poster (a
         low-latency "desynchronized" canvas where supported), plus a short predicted tip (getPredictedEvents) so the line keeps up
         with a fast pen. When the pen lifts the stroke becomes a normal saved drawing, drawn with the same curve, so nothing jumps. */
      var ictx = null, inkDpr = 1, inkClr = 0;
      function inkCtx() {
        if (!ictx) { try { ictx = ink.getContext('2d', { desynchronized: true, alpha: true }); } catch (x) { ictx = null; } if (!ictx) ictx = ink.getContext('2d'); }
        return ictx;
      }
      function inkSize() {
        var dpr = Math.min(win.devicePixelRatio || 1, 3), w = vp.clientWidth || api.W(), h = vp.clientHeight || api.H();
        if (ink.width !== Math.round(w * dpr) || ink.height !== Math.round(h * dpr)) { ink.width = Math.round(w * dpr); ink.height = Math.round(h * dpr); ink.style.width = w + 'px'; ink.style.height = h + 'px'; }
        inkDpr = dpr;
      }
      function inkClear() { var c = inkCtx(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, ink.width, ink.height); }
      function inkDraw() {
        var g = gx; if (!g || !g.ink) return;
        var c = inkCtx(), p = g.it.p, q = g.pred && g.pred.length ? p.concat(g.pred) : p, kk = view.k * inkDpr, i;
        inkClear();
        c.setTransform(kk, 0, 0, kk, view.x * inkDpr, view.y * inkDpr);
        c.lineWidth = g.it.w; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = g.col; c.globalAlpha = g.t === 'hl' ? .42 : 1;
        c.beginPath(); c.moveTo(q[0], q[1]);
        if (q.length < 4) c.lineTo(q[0] + .01, q[1]);
        else { for (i = 2; i < q.length - 2; i += 2) c.quadraticCurveTo(q[i], q[i + 1], (q[i] + q[i + 2]) / 2, (q[i + 1] + q[i + 3]) / 2); c.lineTo(q[q.length - 2], q[q.length - 1]); }
        c.stroke();
      }
      function inkPts(e) {
        var g = gx, list = null; if (!g || !g.ink) return false;
        try { list = e.getCoalescedEvents && e.getCoalescedEvents(); } catch (x) { list = null; }
        if (!list || !list.length) list = [e];
        var p = g.it.p, added = false;
        for (var i = 0; i < list.length; i++) {
          var ev = list[i], ts = ev.timeStamp || 0;
          if (ts && ts <= g.lt) continue; if (ts) g.lt = ts;
          var bp = api.toBoard(ev.clientX, ev.clientY), x = bp.x, y = bp.y, lx = p[p.length - 2], ly = p[p.length - 1];
          if (Math.hypot(x - lx, y - ly) * view.k < .6) continue;
          p.push(r1(x), r1(y)); added = true;
        }
        var pr = null; try { pr = e.getPredictedEvents && e.getPredictedEvents(); } catch (x) { pr = null; }
        g.pred = [];
        if (pr && pr.length) {
          var lx2 = p[p.length - 2], ly2 = p[p.length - 1];
          for (var j = 0; j < Math.min(2, pr.length); j++) {
            var pq = api.toBoard(pr[j].clientX, pr[j].clientY), px = pq.x, py = pq.y;
            if (Math.hypot(px - lx2, py - ly2) * view.k > 40) break; // ignore wild guesses
            g.pred.push(px, py);
          }
        }
        return added || g.pred.length > 0;
      }
      // After a tap on a touch screen the browser sends a pretend mouse press, which would pull the focus out of the note box
      // that tap just opened. The whiteboard already handles every press itself (pointer events), so that default is not needed.
      vp.addEventListener('mousedown', function (e) { if (!(e.target.closest && e.target.closest('textarea,input,select,[contenteditable]'))) e.preventDefault(); });
      if ('onpointerrawupdate' in win) vp.addEventListener('pointerrawupdate', function (e) { if (gx && gx.ink && e.pointerId === gx.pid && inkPts(e)) inkDraw(); });

      function mkIdx(m) { for (var i = 0; i < MK.length; i++) if (MK[i][0] === m) return i; return 0; }
      function mkSVG(m, col) {
        var f = ' fill="' + col + '" stroke="#fff" stroke-width="2.2" stroke-linejoin="round" paint-order="stroke"', h;
        var poly = function (n, r1_, r2_, rot) { var a = [], i; for (i = 0; i < n * (r2_ ? 2 : 1); i++) { var ang = rot + Math.PI * 2 / (n * (r2_ ? 2 : 1)) * i, r = r2_ && i % 2 ? r2_ : r1_; a.push((r * Math.cos(ang)).toFixed(2) + ',' + (r * Math.sin(ang)).toFixed(2)); } return '<polygon points="' + a.join(' ') + '"' + f + '/>'; };
        if (m === 'ast') h = '<g stroke-linecap="round"><path d="M0-8.5V8.5M-7.4-4.25 7.4 4.25M-7.4 4.25 7.4-4.25" stroke="#fff" stroke-width="7"/><path d="M0-8.5V8.5M-7.4-4.25 7.4 4.25M-7.4 4.25 7.4-4.25" stroke="' + col + '" stroke-width="3.8"/></g>';
        else if (m === 'dot') h = '<circle r="7.6"' + f + '/>';
        else if (m === 'tri') h = '<polygon points="0,-9 8.6,6.6 -8.6,6.6"' + f + '/>';
        else if (m === 'sq') h = '<rect x="-7" y="-7" width="14" height="14" rx="1.6"' + f + '/>';
        else if (m === 'dia') h = '<polygon points="0,-9.6 8,0 0,9.6 -8,0"' + f + '/>';
        else if (m === 'star') h = poly(5, 9.6, 4, -Math.PI / 2);
        else if (m === 'heart') h = '<path d="M0 8C-9.5 1.6-9-6.8-4.3-7.6-2-8-.5-6.4 0-4.9.5-6.4 2-8 4.3-7.6 9-6.8 9.5 1.6 0 8Z"' + f + '/>';
        else if (m === 'plus') h = '<path d="M-2.8-8.6h5.6v5.8h5.8v5.6h-5.8v5.8h-5.6V2.8h-5.8v-5.6h5.8Z"' + f + '/>';
        else if (m === 'hex') h = poly(6, 8.6, 0, 0);
        else if (m === 'moon') h = '<path d="M2.5-8.6A8.6 8.6 0 1 0 8.6 4.2 7 7 0 0 1 2.5-8.6Z"' + f + '/>';
        else if (m === 'bulb') h = '<circle r="9.4"' + f + '/><text y="4.6" text-anchor="middle" font-size="12.5">💡</text>';
        else h = '<circle r="7.6"' + f + '/>';
        return '<svg viewBox="-12 -12 24 24" aria-hidden="true">' + h + '</svg>';
      }
      function nextShape() {
        // a different shape for each new marker: the least-used one, starting after the newest marker's shape
        var cnt = MK.map(function () { return 0; }), newest = null;
        Object.keys(items).forEach(function (id) { var it = items[id]; if (it.t !== 'mk' || it.m === 'bulb') return; cnt[mkIdx(it.m)]++; if (!newest || (it.at || 0) >= (newest.at || 0)) newest = it; });
        var start = newest ? mkIdx(newest.m) + 1 : 0, best = -1;
        for (var i = 0; i < MK.length; i++) { var j = (start + i) % MK.length; if (best < 0 || cnt[j] < cnt[best]) best = j; }
        return MK[best][0];
      }
      function starSVG() {
        var pts = []; for (var i = 0; i < 10; i++) { var a = Math.PI / 5 * i - Math.PI / 2, r = i % 2 ? 19 : 46; pts.push((50 + r * Math.cos(a)).toFixed(1) + ',' + (52 + r * Math.sin(a)).toFixed(1)); }
        return '<svg viewBox="0 0 100 100" width="100%" height="100%"><polygon points="' + pts.join(' ') + '" transform="translate(5 4)" fill="#0b6fb8"/><polygon points="' + pts.join(' ') + '" fill="#ff6b1a" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>';
      }
      var CHK = { correct: '✓ Looks right', partly: '≈ Partly right', wrong: '✗ Not right', unsure: '? Couldn\'t confirm', busy: '⟳ Checking…', stale: '↻ Changed: check again' };
      function chkState(it) { if (!it.chk) return ''; if (it.chk.v === 'busy') return 'busy'; return it.chk.txt === it.s ? it.chk.v : 'stale'; }
      function render(it) {
        var el = els[it.id], isSvg = /^(pen|hl|arrow|box|ell)$/.test(it.t);
        if (el && (el.namespaceURI === 'http://www.w3.org/2000/svg') !== isSvg) { el.remove(); el = null; }
        if (isSvg) {
          if (!el) { el = d.createElementNS('http://www.w3.org/2000/svg', 'g'); el.setAttribute('data-id', it.id); svg.appendChild(el); els[it.id] = el; }
          var col = it.t === 'hl' ? HL[it.c] || HL.yellow : INK[it.c] || INK.blue, p = it.p, h = '';
          el.setAttribute('class', it.t === 'hl' ? 'hl' : '');
          if (it.t === 'pen' || it.t === 'hl') h = '<path d="' + pathD(p) + '" fill="none" stroke="' + col + '" stroke-width="' + it.w + '" stroke-linecap="round" stroke-linejoin="round"' + (it.t === 'hl' ? ' stroke-opacity=".42"' : '') + '/>';
          else if (it.t === 'arrow') {
            // ONE standard small size on the poster (owner: arrows "stay a standard small size so they don't block other parts"),
            // never taken from the zoom: the head was 10 screen px at whatever zoom it was drawn, huge on a zoomed-out phone.
            var a = Math.atan2(p[3] - p[1], p[2] - p[0]), alen = Math.hypot(p[2] - p[0], p[3] - p[1]),
              hl = Math.min(ARW_HEAD, alen * .4), hx = p[2] - Math.cos(a) * hl * .7, hy = p[3] - Math.sin(a) * hl * .7;
            h = '<path d="M' + r1(p[0]) + ' ' + r1(p[1]) + ' L' + r1(hx) + ' ' + r1(hy) + '" stroke="' + col + '" stroke-width="' + ARW_W + '" stroke-linecap="round" fill="none"/>' +
              '<path d="M' + r1(p[2]) + ' ' + r1(p[3]) + ' L' + r1(p[2] - hl * Math.cos(a - .42)) + ' ' + r1(p[3] - hl * Math.sin(a - .42)) + ' L' + r1(p[2] - hl * Math.cos(a + .42)) + ' ' + r1(p[3] - hl * Math.sin(a + .42)) + 'Z" fill="' + col + '" stroke="' + col + '" stroke-width="' + r1(ARW_W * .5) + '" stroke-linejoin="round"/>';
          } else {
            var x0 = Math.min(p[0], p[2]), y0 = Math.min(p[1], p[3]), w = Math.abs(p[2] - p[0]), hh = Math.abs(p[3] - p[1]);
            h = it.t === 'box' ? '<rect x="' + r1(x0) + '" y="' + r1(y0) + '" width="' + r1(w) + '" height="' + r1(hh) + '" rx="' + r1(Math.min(w, hh) * .08) + '" fill="none" stroke="' + col + '" stroke-width="' + it.w + '"/>'
              : '<ellipse cx="' + r1(x0 + w / 2) + '" cy="' + r1(y0 + hh / 2) + '" rx="' + r1(w / 2) + '" ry="' + r1(hh / 2) + '" fill="none" stroke="' + col + '" stroke-width="' + it.w + '"/>';
          }
          el.innerHTML = h;
          if (sel === it.id) el.classList.add('sel');
          return el;
        }
        if (!el) { el = d.createElement('div'); el.setAttribute('data-id', it.id); layer.appendChild(el); els[it.id] = el; }
        if (it.t === 'mk') {
          var mcs = chkState(it);
          el.style.cssText = 'left:' + it.x + 'px;top:' + it.y + 'px;z-index:' + (it.z || 0);
          el.className = 'wb-it wb-mk' + (sel === it.id ? ' sel' : '');
          el.title = it.ai ? 'Claude explains: tap to read' : 'Your note: tap to read';
          el.innerHTML = mkSVG(it.ai ? 'bulb' : it.m, INK[it.c] || INK.orange) + (mcs ? '<i class="v v-' + mcs + '"></i>' : '');
          return el;
        }
        el.removeAttribute('title');
        el.style.left = it.x + 'px'; el.style.top = it.y + 'px'; el.style.zIndex = it.z || 0;
        if (it.t === 'stk') {
          var s = STKMAP[it.k] || STKMAP.star;
          el.className = 'wb-it wb-stk ' + s[0] + (sel === it.id ? ' sel' : '');
          el.style.fontSize = it.sz + 'px';
          el.innerHTML = '<span class="e">' + (s[0] === 'star' ? starSVG() : '<b>' + s[1] + '</b>') + '</span><span class="l"></span><span class="wb-rs"></span>';
          el.querySelector('.l').textContent = it.lb || s[2];
          return el;
        }
        el.className = 'wb-it ' + (it.t === 'note' ? 'wb-note' : 'wb-text') + (it.f === 'h' ? ' hand' : '') + (sel === it.id ? ' sel' : '') + (it.chk && it.chk.v === 'busy' && !it.s ? ' wb-busy' : '');
        el.style.width = it.w + 'px'; el.style.fontSize = it.fs + 'px';
        el.style.background = it.t === 'note' ? (NOTE[it.c] || NOTE.yellow) : 'transparent';
        el.style.color = it.t === 'text' ? (INK[it.c] || INK.ink) : '#16181d';
        el.style.transform = it.t === 'note' ? 'rotate(' + (((parseInt(it.id.slice(-3), 36) || 0) % 15) / 10 - .7).toFixed(2) + 'deg)' : '';
        if (editing !== it.id) {
          el.innerHTML = '<div class="wb-tx"></div><div class="wb-meta"></div><span class="wb-rs"></span>';
          el.querySelector('.wb-tx').textContent = it.s || '';
          var meta = el.querySelector('.wb-meta'), cs = chkState(it);
          if (it.ai) { var ai = d.createElement('span'); ai.className = 'wb-ai'; ai.textContent = '💡 Claude explains'; meta.appendChild(ai); }
          if (cs) { var b = d.createElement('button'); b.type = 'button'; b.className = 'wb-chk v-' + cs; b.textContent = CHK[cs]; meta.appendChild(b); }
        }
        return el;
      }
      function unrender(id) { if (els[id]) { els[id].remove(); delete els[id]; } }

      /* ---------- geometry ---------- */
      function bbox(it) {
        if (it.p) {
          var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
          for (var i = 0; i < it.p.length; i += 2) { x0 = Math.min(x0, it.p[i]); x1 = Math.max(x1, it.p[i]); y0 = Math.min(y0, it.p[i + 1]); y1 = Math.max(y1, it.p[i + 1]); }
          var w = (it.t === 'arrow' ? ARW_HEAD : it.w || 2) / 2; return { x0: x0 - w, y0: y0 - w, x1: x1 + w, y1: y1 + w };
        }
        var el = els[it.id];
        if (it.t === 'mk') { var mr = 16 * mkScale(); return { x0: it.x - mr, y0: it.y - mr, x1: it.x + mr, y1: it.y + mr }; }
        if (it.t === 'stk') { var h = it.sz * 1.6; return { x0: it.x - h, y0: it.y - h, x1: it.x + h, y1: it.y + h }; }
        return { x0: it.x, y0: it.y, x1: it.x + (el ? el.offsetWidth : it.w), y1: it.y + (el ? el.offsetHeight : it.fs * 3) };
      }
      var bT = 0;
      api.refreshBounds = function () { bounds(); };
      function bounds() {
        if (bT) return; bT = requestAnimationFrame(function () {
          bT = 0;
          var c = { x0: 0, y0: 0, x1: api.BW, y1: api.BH }, fb = api.flBox;
          if (fb) c = { x0: Math.min(0, fb.x0), y0: Math.min(0, fb.y0), x1: Math.max(api.BW, fb.x1), y1: Math.max(api.BH, fb.y1) };
          Object.keys(items).forEach(function (id) { var b = bbox(items[id]); c.x0 = Math.min(c.x0, b.x0); c.y0 = Math.min(c.y0, b.y0); c.x1 = Math.max(c.x1, b.x1); c.y1 = Math.max(c.y1, b.y1); });
          // unlimited room: there is always more than a whole poster of free space beyond your furthest note
          var M = Math.max(api.BW, api.BH) * 1.2;
          api.cnt = c; api.bnd = { x0: c.x0 - M, y0: c.y0 - M, x1: c.x1 + M, y1: c.y1 + M };
        });
      }
      function segDist(px, py, ax, ay, bx, by) {
        var dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
        return Math.hypot(px - ax - t * dx, py - ay - t * dy);
      }
      function hit(it, x, y, r) {
        var p = it.p, w = (it.w || 2) / 2 + r, i;
        if (it.t === 'pen' || it.t === 'hl') { if (p.length === 2) return Math.hypot(x - p[0], y - p[1]) < w; for (i = 0; i < p.length - 2; i += 2) if (segDist(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) < w) return true; return false; }
        if (it.t === 'arrow') return segDist(x, y, p[0], p[1], p[2], p[3]) < ARW_W + r;
        if (it.t === 'box' || it.t === 'ell') {
          var x0 = Math.min(p[0], p[2]), y0 = Math.min(p[1], p[3]), x1 = Math.max(p[0], p[2]), y1 = Math.max(p[1], p[3]);
          if (it.t === 'box') return x > x0 - w && x < x1 + w && y > y0 - w && y < y1 + w && !(x > x0 + w && x < x1 - w && y > y0 + w && y < y1 - w);
          var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.max(1, (x1 - x0) / 2), ry = Math.max(1, (y1 - y0) / 2);
          return Math.abs(Math.sqrt(Math.pow((x - cx) / rx, 2) + Math.pow((y - cy) / ry, 2)) - 1) * Math.min(rx, ry) < w;
        }
        var b = bbox(it); return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
      }
      function topHit(x, y, r, svgOnly) {
        var ids = Object.keys(items).filter(function (id) { return (!svgOnly || items[id].p) && hit(items[id], x, y, r); });
        return ids.length ? ids[ids.length - 1] : null;
      }

      /* ---------- changes, undo, saving ---------- */
      var group = null, putT = {}, saving = 0, dead = {};
      function set(id, it, quiet) {
        // dead = items deleted on THIS device (when): a database snapshot sent before the delete was saved must not bring them back
        if (!quiet) { if (it) delete dead[id]; else dead[id] = Date.now(); }
        if (it) { items[id] = it; render(it); if (it.t === 'mk' && sel === id) pop(); } else { delete items[id]; unrender(id); if (sel === id) select(null); }
        bounds();
        if (!quiet) save(id);
        api.renderList();
      }
      function change(id, after, before) {
        var b = arguments.length > 2 ? before : clone(items[id]);
        if (after) after.at = Date.now();
        set(id, after);
        var op = [id, b, clone(after)];
        if (group) group.push(op); else { undo.push([op]); redo = []; }
        if (undo.length > 200) undo.shift();
        tools();
      }
      function begin() { group = []; }
      function end() { if (group && group.length) { undo.push(group); redo = []; } group = null; tools(); }
      function undoRedo(back) {
        var from = back ? undo : redo, to = back ? redo : undo, g = from.pop(); if (!g) return;
        (back ? g.slice().reverse() : g).forEach(function (op) { var it = clone(back ? op[1] : op[2]); if (it) it.at = Date.now(); set(op[0], it); });
        to.push(g); tools();
        toast(back ? 'Undone' : 'Redone', 1200);
      }
      function send(m) { try { win.parent.postMessage(m, '*'); } catch (x) { /* fine */ } }
      function save(id) {
        clearTimeout(putT[id]); saving++; status();
        putT[id] = setTimeout(function () {
          delete putT[id];
          if (items[id]) { var it = clone(items[id]); if (it.chk && it.chk.v === 'busy') delete it.chk; send({ bp: 'put', item: it }); }
          else send({ bp: 'del', id: id });
        }, 120);
      }
      // Send everything still waiting at once (the app asks before the poster closes; also when the page is hidden).
      api.flushWb = function () {
        if (editing) finishEdit();
        if (mkEd) mkSave();
        Object.keys(putT).forEach(function (id) {
          clearTimeout(putT[id]); delete putT[id];
          if (items[id]) { var it = clone(items[id]); if (it.chk && it.chk.v === 'busy') delete it.chk; send({ bp: 'put', item: it }); }
          else send({ bp: 'del', id: id });
        });
      };
      var saveState = '';
      function status(s) { if (s) saveState = s; var el = $('wbSave'); el.textContent = saveState === 'err' ? '⚠ Not saved' : Object.keys(putT).length || saveState === 'busy' ? 'Saving…' : saveState === 'ok' ? '✓ Saved' : ''; el.title = saveState === 'err' ? 'Your last change could not be saved. Check your connection; it will try again with your next change.' : ''; }

      /* ---------- tools + options ---------- */
      function tools() {
        [].slice.call(d.querySelectorAll('#wbBar [data-tool]')).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tool') === tool); b.disabled = hidden; });
        $('wbUndo').disabled = !undo.length || hidden; $('wbRedo').disabled = !redo.length || hidden;
        $('wbHide').classList.toggle('on', hidden); $('wbHide').textContent = hidden ? '🙈' : '👁';
        vp.className = vp.className.replace(/\bt-\w+/g, '').trim() + (tool !== 'move' ? ' t-' + tool : '');
      }
      function sw(cls, key, val, colr, on) { return '<button type="button" class="sw' + (on ? ' on' : '') + '" data-o="' + key + '" data-v="' + val + '" style="background:' + colr + '" title="' + val + '" aria-label="' + val + '"></button>'; }
      function opts() {
        var o = $('wbOpts'), h = '';
        if (tool === 'pen' || tool === 'arrow' || tool === 'box') {
          var key = tool === 'pen' ? 'pen' : 'shape', cur = opt[key];
          h = Object.keys(INK).map(function (c) { return sw('', key + '.c', c, INK[c], cur.c === c); }).join('');
          if (tool === 'pen') h += '<span class="gap"></span>' + PEN_W.map(function (w, i) { return '<button type="button" class="sz' + (cur.w === i ? ' on' : '') + '" data-o="pen.w" data-v="' + i + '" aria-label="Size ' + (i + 1) + '"><i style="height:' + (2 + i * 3) + 'px"></i></button>'; }).join('');
          if (tool === 'box') h += '<span class="gap"></span><button type="button" class="st' + (opt.shape.e ? '' : ' on') + '" data-o="shape.e" data-v="0">▭ Box</button><button type="button" class="st' + (opt.shape.e ? ' on' : '') + '" data-o="shape.e" data-v="1">◯ Circle</button>';
          h += '<span class="tip">' + (tool === 'pen' ? 'Draw or write. Two fingers still move and zoom.' : tool === 'arrow' ? 'Drag from one idea to another.' : 'Drag to draw round something.') + '</span>';
        } else if (tool === 'hl') {
          h = Object.keys(HL).map(function (c) { return sw('', 'hl.c', c, HL[c], opt.hl.c === c); }).join('') + '<span class="gap"></span>' +
            HL_W.map(function (w, i) { return '<button type="button" class="sz' + (opt.hl.w === i ? ' on' : '') + '" data-o="hl.w" data-v="' + i + '" aria-label="Size ' + (i + 1) + '"><i style="height:' + (5 + i * 4) + 'px;background:' + HL[opt.hl.c] + '"></i></button>'; }).join('') +
            '<span class="tip">Drag over the poster to highlight.</span>';
        } else if (tool === 'note') {
          h = Object.keys(INK).map(function (c) { return sw('', 'mk.c', c, INK[c], opt.mk.c === c); }).join('') + '<span class="gap"></span>' +
            '<button type="button" class="st' + (opt.mk.m ? '' : ' on') + '" data-o="mk.m" data-v="" title="A different shape for each new note">🎲 New shape each time</button>' +
            MK.map(function (m) { return '<button type="button" class="shp' + (opt.mk.m === m[0] ? ' on' : '') + '" data-o="mk.m" data-v="' + m[0] + '" title="' + m[1] + '" aria-label="' + m[1] + '">' + mkSVG(m[0], INK[opt.mk.c] || INK.orange) + '</button>'; }).join('') +
            '<span class="tip">Tap the exact spot the note is about. A small marker goes there and you type the note in a box beside it. Tap the marker any time to read it; tap anywhere else and it hides again.</span>';
          var big = Object.keys(items).filter(function (id) { return items[id].t === 'note'; }).length;
          if (big) h += '<button type="button" class="st" data-o="allmk" data-v="1">✱ Turn my ' + big + ' big sticky note' + (big > 1 ? 's' : '') + ' into markers</button>';
        } else if (tool === 'text') {
          h = Object.keys(INK).map(function (c) { return sw('', 'text.c', c, INK[c], opt.text.c === c); }).join('') + '<span class="tip">Tap anywhere to write.</span>';
        } else if (tool === 'stk') {
          h = STK.map(function (s) { return '<button type="button" class="st' + (opt.stk === s[0] ? ' on' : '') + '" data-o="stk" data-v="' + s[0] + '">' + (s[0] === 'star' ? '⭐' : s[1]) + ' ' + esc(s[2]) + '</button>'; }).join('') + '<span class="tip">Tap to stick it on.</span>';
        } else if (tool === 'erase') {
          h = [['fine', '🎯 Precise'], ['big', '🧽 Big'], ['lasso', '➰ Lasso']].map(function (m) { return '<button type="button" class="st' + (opt.er.m === m[0] ? ' on' : '') + '" data-o="er.m" data-v="' + m[0] + '">' + m[1] + '</button>'; }).join('') +
            '<span class="tip">' + (opt.er.m === 'lasso' ? 'Draw a loop round what you want gone: everything of yours inside it is removed (lines crossing the loop are cut at its edge).' :
              opt.er.m === 'big' ? 'A wide eraser: rub over an area to clear the parts of your lines under it.' :
              'A fine eraser: rub out just the bits of your lines it touches; arrows, boxes, notes and stickers go when touched.') + ' The poster itself can\'t be erased.</span>';
        }
        else if (tool === 'explain') h = '<span class="tip">💡 Tap any point on the poster and Claude explains it in plain English, using only your poster and cards. It is fact-checked too.</span>';
        o.innerHTML = h;
      }
      $('wbOpts').addEventListener('click', function (e) {
        var b = e.target.closest('[data-o]'); if (!b) return;
        var o = b.getAttribute('data-o'), v = b.getAttribute('data-v');
        if (o === 'allmk') return allToMarkers();
        if (o === 'stk') opt.stk = v; else { var p = o.split('.'); opt[p[0]][p[1]] = /^\d+$/.test(v) ? +v : v; }
        saveOpt(); opts();
      });
      function setTool(t) {
        if (hidden) return;
        if (editing) finishEdit();
        tool = t; select(null); tools(); opts(); api.hideHint(); ring(null);
      }
      [].slice.call(d.querySelectorAll('#wbBar [data-tool]')).forEach(function (b) { b.addEventListener('click', function () { setTool(b.getAttribute('data-tool') === tool && tool !== 'move' ? 'move' : b.getAttribute('data-tool')); }); });
      $('wbUndo').addEventListener('click', function () { undoRedo(true); });
      $('wbRedo').addEventListener('click', function () { undoRedo(false); });
      $('wbHide').addEventListener('click', function () {
        hidden = !hidden; if (hidden) { if (editing) finishEdit(); if (mkEd) mkSave(); select(null); tool = 'move'; opts(); }
        board.classList.toggle('wb-hide', hidden); tools();
        toast(hidden ? 'Your notes are hidden. Tap 🙈 to bring them back.' : 'Your notes are back.');
      });

      /* ---------- selection menu ---------- */
      function select(id) {
        if (mkEd && mkEd !== id) mkSave();
        if (sel && els[sel]) els[sel].classList.remove('sel');
        sel = id && items[id] ? id : null;
        if (sel) els[sel].classList.add('sel');
        menu();
      }
      function menu() {
        var m = $('wbMenu'); if (!sel) { m.hidden = true; pop(); return; }
        var it = items[sel], h = '';
        if (it.t === 'mk') { m.hidden = true; pop(); return; }
        $('wbPop').hidden = true;
        if (it.t === 'note' || it.t === 'text') {
          h += '<button type="button" data-m="edit">✎ Edit</button><button type="button" class="pri" data-m="check">🔎 Fact-check</button>';
          var pal = it.t === 'note' ? NOTE : INK;
          h += Object.keys(pal).map(function (c) { return '<button type="button" class="sw' + (it.c === c ? ' on' : '') + '" data-m="c" data-v="' + c + '" style="background:' + pal[c] + '" aria-label="' + c + '"></button>'; }).join('');
          h += '<button type="button" data-m="font" title="Neat or handwritten">' + (it.f === 'h' ? 'Aa Neat' : '✍ Handwritten') + '</button>';
          h += '<button type="button" data-m="smaller" aria-label="Smaller text">A−</button><button type="button" data-m="bigger" aria-label="Bigger text">A+</button>';
          if (it.t === 'note') h += '<button type="button" data-m="tomk" title="Shrink it to a small marker; tap the marker to read it">✱ Make it a marker</button>';
        } else if (it.t === 'stk') {
          h += '<button type="button" data-m="smaller">−</button><button type="button" data-m="bigger">＋</button><button type="button" data-m="label">✎ Label</button>';
        } else {
          var pl = it.t === 'hl' ? HL : INK;
          h += Object.keys(pl).map(function (c) { return '<button type="button" class="sw' + (it.c === c ? ' on' : '') + '" data-m="c" data-v="' + c + '" style="background:' + pl[c] + '" aria-label="' + c + '"></button>'; }).join('');
        }
        h += '<button type="button" data-m="dup" title="Duplicate">⧉</button><button type="button" data-m="front" title="Bring to front">⬆</button><button type="button" data-m="del" title="Delete (Del)" aria-label="Delete">🗑</button>';
        m.innerHTML = h; m.hidden = false; placeMenu();
      }
      function placeMenu() {
        var m = $('wbMenu'); if (m.hidden || !sel || !els[sel]) return;
        var r = els[sel].getBoundingClientRect(), W = api.W(), H = api.H(), mw = m.offsetWidth, mh = m.offsetHeight;
        var x = Math.max(8, Math.min(W - mw - 8, r.left + r.width / 2 - mw / 2)), y = r.bottom + 14;
        if (y + mh > H - api.botH()) y = r.top - mh - 14;
        y = Math.max(api.topH() + 8, Math.min(H - mh - 8, y));
        m.style.left = x + 'px'; m.style.top = y + 'px';
      }
      api.onApply.push(placeMenu);
      api.onApply.push(function () { layer.style.setProperty('--ik', (1 / k()).toFixed(5)); layer.style.setProperty('--mks', mkScale().toFixed(5)); });
      layer.style.setProperty('--ik', (1 / k()).toFixed(5)); layer.style.setProperty('--mks', mkScale().toFixed(5));

      /* ---------- note markers: the note opens in a box beside the marker, never on the poster ---------- */
      function toMarker(it) {
        var mk = { id: it.id, t: 'mk', c: INK[it.c] ? it.c : (it.ai ? 'blue' : 'orange'), m: it.ai ? 'bulb' : nextShape(), x: r1(it.x + 10 / k()), y: r1(it.y + 10 / k()), s: it.s || '', z: it.z || 0 };
        if (it.ai) { mk.ai = true; mk.src = it.src || ''; }
        if (it.chk) mk.chk = clone(it.chk);
        return mk;
      }
      function allToMarkers() {
        var ids = Object.keys(items).filter(function (id) { return items[id].t === 'note'; }); if (!ids.length) return;
        select(null); begin(); ids.forEach(function (id) { change(id, toMarker(items[id])); }); end(); opts();
        toast(ids.length + ' note' + (ids.length > 1 ? 's are' : ' is') + ' now small markers. Tap one to read it (↶ undoes this).', 4200);
      }
      function mkEdit(id, isNew) {
        if (!items[id]) return;
        if (mkEd && mkEd !== id) mkSave();
        if (editing) finishEdit();
        mkEd = id; if (isNew) mkNew = id;
        if (sel !== id) select(id); else pop();
      }
      function mkSave() {
        var id = mkEd; if (!id) return;
        var P = $('wbPop'), ta = P._ed === id ? P.querySelector('textarea') : null, it = items[id], isNew = mkNew === id;
        mkEd = null; mkNew = null; P._ed = null;
        if (!it) return;
        var val = (ta ? ta.value : it.s || '').replace(/\s+$/, '');
        if (!val.trim()) {
          if (isNew) { set(id, null, true); return; }
          change(id, null); toast('Note deleted (↶ brings it back).', 2400); return;
        }
        var after = clone(it); after.s = val.slice(0, 4000);
        if (isNew) { change(id, after, null); if (caps.sample) toast('Saved. Tap the marker any time to read it; 🔎 Fact-check checks it.', 3200); }
        else if (after.s !== it.s) change(id, after);
        if (sel === id) pop();
      }
      function pop() {
        var P = $('wbPop'), it = sel && items[sel];
        if (!it || it.t !== 'mk' || hidden) { P.hidden = true; P._ed = null; P._id = null; return; }
        var ed = mkEd === sel;
        if (ed && P._ed === sel && !P.hidden) return placePop(); // already typing in it: don't disturb
        var cs = chkState(it), col = INK[it.c] || INK.orange;
        var h = '<div class="mh"><span class="ic">' + mkSVG(it.ai ? 'bulb' : it.m, col) + '</span><b>' + (it.ai ? '💡 CLAUDE EXPLAINS' : 'MY NOTE') + '</b><button type="button" data-k="close" title="Hide (Esc)" aria-label="Hide the note">✕</button></div>';
        if (ed) h += '<div class="mb"><textarea aria-label="Your note" placeholder="Write your note… (you can fact-check it after)"></textarea></div>';
        else h += '<div class="mb' + (it.s ? '' : ' empty') + '"></div>' + (cs ? '<div class="ck"><button type="button" class="wb-chk v-' + cs + '" data-k="panel">' + esc(CHK[cs]) + '</button></div>' : '');
        h += '<div class="mf">' + (ed ? '<button type="button" class="pri" data-k="done">✓ Done</button>' : (it.ai && !it.s ? '' : '<button type="button" data-k="edit">✎ Edit</button><button type="button" class="pri" data-k="check">🔎 Fact-check</button>')) +
          Object.keys(INK).map(function (c) { return '<button type="button" class="sw' + (it.c === c ? ' on' : '') + '" data-k="c" data-v="' + c + '" style="background:' + INK[c] + '" aria-label="' + c + '"></button>'; }).join('') +
          (it.ai ? '' : '<button type="button" data-k="shape" title="Change the shape">⟳ Shape</button>') + '<button type="button" data-k="del" title="Delete" aria-label="Delete">🗑</button></div>';
        P.innerHTML = h; P.hidden = false; P._id = sel; P._ed = ed ? sel : null;
        if (ed) {
          var ta = P.querySelector('textarea'), id = sel; ta.value = it.s || '';
          ta.addEventListener('keydown', function (e) { if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); e.stopPropagation(); mkSave(); } });
          ta.addEventListener('blur', function () { setTimeout(function () { if (mkEd === id && d.activeElement !== ta) mkSave(); }, 0); });
          placePop();
          try { ta.focus({ preventScroll: true }); ta.setSelectionRange(ta.value.length, ta.value.length); } catch (x) { ta.focus(); }
          return;
        }
        P.querySelector('.mb').textContent = it.s || (it.ai && it.chk && it.chk.v === 'busy' ? '💡 Writing a plain-English explanation…' : 'No words yet. Tap ✎ Edit to write your note.');
        placePop();
      }
      function placePop() {
        var P = $('wbPop'); if (P.hidden || !sel || !els[sel]) return;
        var r = els[sel].getBoundingClientRect(), W = api.W(), H = api.H(), pw = P.offsetWidth, ph = P.offsetHeight, top = api.topH() + 6, bot = H - api.botH() - 6;
        var x = r.right + 12, y = r.top + r.height / 2 - 26;
        if (x + pw > W - 8) x = r.left - 12 - pw;
        if (x < 8 + api.leftX) { x = Math.max(8, Math.min(W - pw - 8, r.left + r.width / 2 - pw / 2)); y = r.bottom + 12; if (y + ph > bot) y = r.top - 12 - ph; }
        y = Math.max(top, Math.min(bot - ph, y));
        P.style.left = Math.round(x) + 'px'; P.style.top = Math.round(y) + 'px';
      }
      api.onApply.push(placePop);
      $('wbPop').addEventListener('mousedown', function (e) { if (e.target.closest('button')) e.preventDefault(); }); // keep the typing box focused
      $('wbPop').addEventListener('click', function (e) {
        var b = e.target.closest('[data-k]'); if (!b || !sel) return;
        var a = b.getAttribute('data-k'), id = sel;
        if (a === 'done') return mkSave();
        if (mkEd) mkSave();
        if (!items[id]) return;
        if (a === 'close') return select(null);
        if (a === 'edit') return mkEdit(id);
        if (a === 'check') return check(id);
        if (a === 'panel') return openPanel(id);
        if (a === 'del') { change(id, null); return toast('Note deleted (↶ brings it back).', 2400); }
        var it = clone(items[id]);
        if (a === 'c') it.c = b.getAttribute('data-v');
        else if (a === 'shape') it.m = MK[(mkIdx(it.m) + 1) % MK.length][0];
        else return;
        change(id, it);
      });
      $('wbMenu').addEventListener('click', function (e) {
        var b = e.target.closest('[data-m]'); if (!b || !sel) return;
        var a = b.getAttribute('data-m'), it = clone(items[sel]), id = sel;
        if (a === 'edit') return startEdit(id);
        if (a === 'check') return check(id);
        if (a === 'del') { change(id, null); return; }
        if (a === 'tomk') { change(id, toMarker(it)); select(null); toast('Now a small marker. Tap it to read the note.', 2600); return; }
        if (a === 'c') it.c = b.getAttribute('data-v');
        else if (a === 'font') it.f = it.f === 'h' ? 'n' : 'h';
        else if (a === 'smaller' || a === 'bigger') {
          var f = a === 'bigger' ? 1.2 : 1 / 1.2;
          if (it.t === 'stk') it.sz = r1(it.sz * f); else { it.fs = r1(it.fs * f); it.w = r1(it.w * f); }
        } else if (a === 'label') {
          var lb = win.prompt('Label for this sticker:', it.lb || (STKMAP[it.k] || STKMAP.star)[2]);
          if (lb == null) return; it.lb = lb.trim().slice(0, 40);
        } else if (a === 'dup') {
          var c2 = clone(it), off = 24 / k(); c2.id = nid(); delete c2.chk; c2.z = topZ();
          if (c2.p) c2.p = c2.p.map(function (v) { return r1(v + off); }); else { c2.x = r1(c2.x + off); c2.y = r1(c2.y + off); }
          if (it.chk && it.chk.txt === it.s) c2.chk = clone(it.chk);
          change(c2.id, c2); select(c2.id); return;
        } else if (a === 'front') { it.z = topZ(); if (it.p) { svg.appendChild(els[id]); } }
        change(id, it); menu();
      });
      function topZ() { var z = 0; Object.keys(items).forEach(function (i) { z = Math.max(z, items[i].z || 0); }); return z + 1; }

      /* ---------- editing text ---------- */
      function startEdit(id, isNew) {
        if (editing && editing !== id) finishEdit();
        var it = items[id], el = els[id]; if (!it || !el) return;
        select(null); $('wbMenu').hidden = true;
        editing = id; el._before = isNew ? null : clone(it);
        var tx = el.querySelector('.wb-tx'), ta = d.createElement('textarea');
        ta.className = 'wb-ed'; ta.value = it.s || ''; ta.rows = 1; ta.setAttribute('aria-label', 'Your note');
        ta.placeholder = it.t === 'note' ? 'Write your note… (fact-check it after)' : 'Write here…';
        tx.replaceWith(ta);
        function fit() { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }
        ta.addEventListener('input', fit);
        ta.addEventListener('keydown', function (e) { if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); e.stopPropagation(); finishEdit(); } });
        ta.addEventListener('blur', function () { setTimeout(function () { if (editing === id) finishEdit(); }, 0); });
        fit(); ta.focus();
        try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (x) { /* fine */ }
      }
      function finishEdit() {
        var id = editing; if (!id) return;
        var el = els[id], ta = el && el.querySelector('.wb-ed'), it = items[id];
        editing = null;
        if (!it) return;
        var before = el._before, val = ta ? ta.value.replace(/\s+$/, '') : it.s;
        if (!val.trim()) { if (before) change(id, null, before); else set(id, null, true); return; }
        var after = clone(it); after.s = val.slice(0, 4000);
        if (before && before.s === after.s) { render(it); return; }
        change(id, after, before);
        if (!before && it.t === 'note' && caps.sample) toast('Saved. Tap it, then 🔎 Fact-check to check it\'s right.');
      }

      /* ---------- gestures (the engine asks us first) ---------- */
      var gx = null;
      function sizeW(i) { return PEN_W[i] / k(); }
      api.hook = {
        down: function (e, pt) {
          if (hidden || e.button === 1) return false;
          if (e.target.closest && e.target.closest('[data-fl]')) return false; // textbook flowcharts and their tabs: the engine taps them
          if (editing) finishEdit();
          if (mkEd) mkSave();
          var itEl = e.target.closest && e.target.closest('.wb-it'), id = itEl && itEl.getAttribute('data-id');
          var t = tool; if (t === 'move' && e.pointerType === 'pen' && !itEl) t = 'pen'; // Apple Pencil writes straight away
          if (itEl && itEl.classList.contains('wb-mk') && t !== 'erase') t = 'move'; // a marker is always tapped (to read it) or dragged
          if (t !== 'move' && sel) select(null); // tapping anywhere else hides an open note
          gx = { t: t, sx: e.clientX, sy: e.clientY, p0: pt, moved: 0, target: e.target };
          if (t === 'move') {
            if (id && items[id]) {
              gx.id = id; gx.start = clone(items[id]);
              gx.chip = !!e.target.closest('.wb-chk'); gx.rs = !!e.target.closest('.wb-rs') && sel === id;
              return true;
            }
            if (sel && items[sel] && items[sel].p && hit(items[sel], pt.x, pt.y, 10 / k())) { gx.id = sel; gx.start = clone(items[sel]); return true; }
            gx = null; return false;
          }
          if (t === 'pen' || t === 'hl') {
            var o = opt[t];
            gx.it = { id: nid(), t: t, c: o.c, w: r1(t === 'pen' ? sizeW(o.w) : HL_W[o.w] / k()), p: [r1(pt.x), r1(pt.y)], z: 0 };
            gx.ink = true; gx.pid = e.pointerId; gx.lt = e.timeStamp || 0; gx.pred = [];
            gx.col = t === 'hl' ? HL[o.c] || HL.yellow : INK[o.c] || INK.blue;
            inkSize(); ink.className = t === 'hl' ? 'hl' : ''; inkDraw(); // the dot shows the moment the pen touches
            return true;
          }
          if (t === 'erase') { begin(); gx.er = opt.er.m; if (gx.er === 'lasso') { gx.loop = [pt.x, pt.y]; lassoDraw(gx.loop); } else { gx.last = pt; erase(pt, pt); ring(e); } return true; }
          if (t === 'arrow' || t === 'box') {
            gx.it = { id: nid(), t: t === 'box' && opt.shape.e ? 'ell' : t, c: opt.shape.c, w: t === 'arrow' ? ARW_W : r1(3 / k()), p: [r1(pt.x), r1(pt.y), r1(pt.x), r1(pt.y)] };
            return true;
          }
          return true; // note, text, stk, explain: placed on release
        },
        move: function (e, pt) {
          if (!gx) return;
          gx.moved = Math.max(gx.moved, Math.hypot(e.clientX - gx.sx, e.clientY - gx.sy));
          var dx = pt.x - gx.p0.x, dy = pt.y - gx.p0.y, it;
          if (gx.t === 'move' && gx.id) {
            if (gx.moved < 5) return;
            it = clone(gx.start);
            if (gx.rs) {
              if (it.t === 'stk') it.sz = r1(Math.max(6 / k(), gx.start.sz * (1 + (dx + dy) / (gx.start.sz * 4))));
              else if (it.t === 'text') { var f = Math.max(.3, (gx.start.w + dx) / gx.start.w); it.w = r1(gx.start.w * f); it.fs = r1(gx.start.fs * f); }
              else it.w = r1(Math.max(gx.start.fs * 5, gx.start.w + dx));
            } else if (it.p) it.p = gx.start.p.map(function (v, i) { return r1(v + (i % 2 ? dy : dx)); });
            else { it.x = r1(gx.start.x + dx); it.y = r1(gx.start.y + dy); }
            items[it.id] = it; render(it); placeMenu(); $('wbMenu').hidden = true; $('wbPop').hidden = true;
          } else if (gx.ink) {
            if (inkPts(e)) inkDraw();
          } else if (gx.t === 'erase') {
            if (gx.er === 'lasso') { var lp = gx.loop; if (Math.hypot(pt.x - lp[lp.length - 2], pt.y - lp[lp.length - 1]) * k() >= 2) { lp.push(r1(pt.x), r1(pt.y)); lassoDraw(lp); } }
            else { erase(gx.last, pt); gx.last = pt; ring(e); }
          }
          else if (gx.it) { gx.it.p[2] = r1(pt.x); gx.it.p[3] = r1(pt.y); if (gx.moved > 4) { items[gx.it.id] = gx.it; render(gx.it); } }
        },
        up: function (e, pt, cancelled) {
          var g = gx; gx = null; if (!g) return;
          if (cancelled) return api.hook.cancel(g);
          if (g.t === 'move' && g.id) {
            if (g.moved < 5) {
              items[g.id] = g.start; render(g.start);
              if (g.start.t === 'mk') return select(sel === g.id ? null : g.id); // tap = show the note; tap again = hide it
              if (g.chip) return openPanel(g.id);
              if (sel === g.id && /^(note|text)$/.test(g.start.t)) return startEdit(g.id);
              return select(g.id);
            }
            change(g.id, clone(items[g.id]), g.start); select(g.start.t === 'mk' ? null : g.id); return;
          }
          if (g.ink) {
            var it = g.it;
            if (e && e.clientX != null && !(e.timeStamp && e.timeStamp <= g.lt)) { var ux = r1(pt.x), uy = r1(pt.y); if (Math.hypot(ux - it.p[it.p.length - 2], uy - it.p[it.p.length - 1]) * k() >= .6) it.p.push(ux, uy); }
            if (it.p.length === 2) it.p.push(r1(it.p[0] + .4 / k()), r1(it.p[1]));
            it.p = simplify(it.p, .3 / k());
            change(it.id, it, null);
            // the saved drawing is on screen now; wipe the live ink a frame later (unless a new stroke has started)
            var ic = ++inkClr; requestAnimationFrame(function () { requestAnimationFrame(function () { if (ic === inkClr && !(gx && gx.ink)) inkClear(); }); });
            return;
          }
          if (g.t === 'erase') { if (g.er === 'lasso') { lassoDraw(null); lassoErase(g.loop); } ring(null); return end(); }
          if (g.t === 'arrow' || g.t === 'box') {
            if (g.moved < 8) { unrender(g.it.id); delete items[g.it.id]; return toast(g.t === 'arrow' ? 'Drag to draw an arrow.' : 'Drag to draw a box.', 1800); }
            delete items[g.it.id]; change(g.it.id, g.it, null); return;
          }
          if (g.moved > 12) return; // that was a drag, not a tap
          if (g.t === 'note') {
            var mk = { id: nid(), t: 'mk', c: opt.mk.c, m: opt.mk.m || nextShape(), x: r1(pt.x), y: r1(pt.y), s: '', z: topZ() };
            set(mk.id, mk, true); setTool('move'); mkEdit(mk.id, true); return;
          }
          if (g.t === 'text') {
            var n = { id: nid(), t: g.t, c: g.t === 'note' ? opt.note.c : opt.text.c, x: r1(pt.x), y: r1(pt.y), fs: r1(Math.max(4, 16 / k())), s: '', z: topZ() };
            n.w = r1(n.fs * (g.t === 'note' ? 14 : 16)); if (g.t === 'note') { n.x = r1(n.x - n.w / 2); n.y = r1(n.y - n.fs * 1.2); }
            set(n.id, n, true); setTool('move'); startEdit(n.id, true); return;
          }
          if (g.t === 'stk') {
            var s = { id: nid(), t: 'stk', k: opt.stk, x: r1(pt.x), y: r1(pt.y), sz: r1(Math.max(3, 18 / k())), z: topZ() };
            change(s.id, s, null); return;
          }
          if (g.t === 'explain') explainAt(g.target, pt);
        },
        cancel: function (g) {
          g = g || gx; gx = null; if (!g) return;
          if (g.ink) { inkClr++; inkClear(); return; }
          if (g.it) { unrender(g.it.id); delete items[g.it.id]; }
          if (g.t === 'move' && g.id && g.start) { items[g.id] = g.start; render(g.start); }
          if (g.t === 'erase') { lassoDraw(null); ring(null); end(); }
        },
        tap: function (target, pt) {
          if (hidden) return false;
          var id = topHit(pt.x, pt.y, 8 / k(), true);
          if (id) { select(id); return true; }
          if (sel) { select(null); return true; }
          return false;
        },
        key: function (e) {
          if (hidden && !(e.key === 'Escape')) return false;
          var mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
          if (mod && key === 'z') { e.preventDefault(); undoRedo(!e.shiftKey); return true; }
          if (mod && key === 'y') { e.preventDefault(); undoRedo(false); return true; }
          if (mod || e.altKey) return false;
          if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); change(sel, null); return true; }
          if (e.key === 'Enter' && sel && /^(note|text)$/.test(items[sel].t)) { e.preventDefault(); startEdit(sel); return true; }
          if (e.key === 'Enter' && sel && items[sel].t === 'mk' && !(items[sel].ai && !items[sel].s)) { e.preventDefault(); mkEdit(sel); return true; }
          if (KEYS[key]) { setTool(KEYS[key]); return true; }
          return false;
        },
        esc: function () {
          if ($('wbPanel').classList.contains('open')) { openPanel(null); return true; }
          if (editing) { finishEdit(); return true; }
          if (mkEd) { mkSave(); return true; }
          if (sel) { select(null); return true; }
          if (tool !== 'move') { setTool('move'); return true; }
          return false;
        }
      };
      /* ERASER (owner, 17 Dec: "a precise option to remove specific parts of things and then also a big version and then also a
         lasoo version"). Precise / Big rub out only the PARTS of pen and highlighter lines under the eraser (the line is split
         into the pieces that are left); anything else of yours that it touches (arrow, box, text, note, marker, sticker) is
         removed whole. The eraser sweeps the whole path between two pointer samples, so a quick rub misses nothing.
         Lasso: a loop; everything inside goes, lines crossing the edge are cut there. One undo step per rub / loop. */
      function erRad() { return (ER_R[opt.er.m] || ER_R.fine) / k(); }
      function dens(p, step, near) {
        // the line's points with extra points every `step` on segments where near(ax, ay, bx, by) says it matters
        var out = [p[0], p[1]];
        for (var i = 0; i < p.length - 2; i += 2) {
          var ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3], L = Math.hypot(bx - ax, by - ay);
          if (L > step && near(ax, ay, bx, by)) { var n = Math.min(400, Math.ceil(L / step)); for (var j = 1; j < n; j++) out.push(ax + (bx - ax) * j / n, ay + (by - ay) * j / n); }
          out.push(bx, by);
        }
        return out;
      }
      function cutLine(id, gone, step, box) {
        // gone(x, y) = true for points to remove; segments crossing `box` get points every `step` so the cut is exact;
        // keeps the runs that are left (pieces shorter than ~a dot are dropped)
        var it = items[id], p = dens(it.p, step, function (ax, ay, bx, by) { return Math.max(ax, bx) >= box.x0 && Math.min(ax, bx) <= box.x1 && Math.max(ay, by) >= box.y0 && Math.min(ay, by) <= box.y1; });
        var runs = [], cur = [], any = false, i;
        for (i = 0; i < p.length; i += 2) {
          if (gone(p[i], p[i + 1])) { any = true; if (cur.length) runs.push(cur); cur = []; }
          else cur.push(r1(p[i]), r1(p[i + 1]));
        }
        if (cur.length) runs.push(cur);
        if (!any) return false;
        var minLen = Math.max(it.w || 2, 1.5 / k());
        runs = runs.filter(function (r) { var L = 0; for (var q = 0; q < r.length - 2; q += 2) L += Math.hypot(r[q + 2] - r[q], r[q + 3] - r[q + 1]); return r.length >= 4 && L >= minLen; });
        if (!runs.length) { change(id, null); return true; }
        runs.forEach(function (r, n) {
          var piece = clone(it); piece.p = simplify(r, .25 / k());
          if (piece.p.length < 4) piece.p = r;
          if (n === 0) change(id, piece); else { piece.id = nid(); change(piece.id, piece, null); }
        });
        return true;
      }
      function erase(a, b) {
        var r = erRad(), steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (r / 2))), sx = [], i;
        for (i = 0; i <= steps; i++) sx.push({ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps });
        var x0 = Math.min(a.x, b.x) - r, y0 = Math.min(a.y, b.y) - r, x1 = Math.max(a.x, b.x) + r, y1 = Math.max(a.y, b.y) + r;
        Object.keys(items).forEach(function (id) {
          var it = items[id]; if (!it) return;
          var bb = bbox(it); if (bb.x1 < x0 - 40 / k() || bb.x0 > x1 + 40 / k() || bb.y1 < y0 - 40 / k() || bb.y0 > y1 + 40 / k()) return;
          if (it.t === 'pen' || it.t === 'hl') {
            var rr = r + (it.w || 2) / 2;
            cutLine(id, function (x, y) { return segDist(x, y, a.x, a.y, b.x, b.y) < rr; }, Math.max(r / 3, .3 / k()), { x0: x0 - rr, y0: y0 - rr, x1: x1 + rr, y1: y1 + rr });
          } else if (sx.some(function (q) { return hit(it, q.x, q.y, r); })) change(id, null);
        });
      }
      function inPoly(x, y, P) {
        var c = false;
        for (var i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
          if ((P[i + 1] > y) !== (P[j + 1] > y) && x < (P[j] - P[i]) * (y - P[i + 1]) / (P[j + 1] - P[i + 1]) + P[i]) c = !c;
        }
        return c;
      }
      function lassoErase(P) {
        if (!P || P.length < 6) return;
        var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, i;
        for (i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); }
        if ((x1 - x0) * k() < 6 && (y1 - y0) * k() < 6) return;
        var step = Math.max(Math.max(x1 - x0, y1 - y0) / 150, .5 / k()), n = 0;
        Object.keys(items).forEach(function (id) {
          var it = items[id]; if (!it) return;
          var bb = bbox(it); if (bb.x1 < x0 || bb.x0 > x1 || bb.y1 < y0 || bb.y0 > y1) return;
          if (it.t === 'pen' || it.t === 'hl') { if (cutLine(id, function (x, y) { return inPoly(x, y, P); }, step, { x0: x0, y0: y0, x1: x1, y1: y1 })) n++; }
          else if (inPoly((bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2, P)) { change(id, null); n++; }
        });
        toast(n ? 'Erased' : 'Nothing of yours inside the loop', 1200);
      }
      function lassoDraw(P) {
        var el = svg.querySelector('.lasso');
        if (!P) { if (el) el.remove(); return; }
        if (!el) { el = d.createElementNS('http://www.w3.org/2000/svg', 'path'); el.setAttribute('class', 'lasso'); svg.appendChild(el); }
        var dd = 'M' + P[0] + ' ' + P[1]; for (var i = 2; i < P.length; i += 2) dd += 'L' + P[i] + ' ' + P[i + 1];
        el.setAttribute('d', dd + 'Z');
      }
      var ringEl = null;
      function ring(e) {
        if (!ringEl) { ringEl = d.createElement('div'); ringEl.id = 'wbRing'; d.body.appendChild(ringEl); }
        if (!e || tool !== 'erase' || opt.er.m === 'lasso' || e.clientX == null) { ringEl.style.display = 'none'; return; }
        var dm = 2 * (ER_R[opt.er.m] || ER_R.fine);
        ringEl.style.cssText = 'display:block;left:' + e.clientX + 'px;top:' + e.clientY + 'px;width:' + dm + 'px;height:' + dm + 'px';
      }
      vp.addEventListener('pointermove', function (e) { if (tool === 'erase' && !gx && e.pointerType === 'mouse') ring(e); });
      vp.addEventListener('pointerleave', function () { if (!gx) ring(null); });

      /* ---------- fact check + explain (Claude runs in the app) ---------- */
      var blocks = null;
      function poster() {
        if (blocks) return blocks;
        blocks = [].slice.call(board.querySelectorAll('.sheet:not(.bp-hero) :is(li,p,.q,.acr,.ko>div,.pct,h3,.gate,.foot span)')).filter(function (el) {
          return !el.closest('#wbLayer') && !el.parentElement.closest('li,p,.q,.acr,.ko>div,.pct');
        }).map(function (el) {
          var sh = el.closest('.sheet'), col = el.closest('.col');
          return { el: el, t: txt(el), where: txt(sh.querySelector('h1')) + (col ? ' › ' + txt(col.querySelector('h2')) : '') };
        }).filter(function (b) { return b.t.length > 2; });
        return blocks;
      }
      var STOP = { that: 1, this: 1, with: 1, from: 1, have: 1, will: 1, there: 1, their: 1, which: 1, would: 1, could: 1, about: 1, into: 1, they: 1, them: 1, then: 1, when: 1, what: 1, where: 1, must: 1, only: 1, also: 1, does: 1, need: 1, case: 1, here: 1 };
      function contextFor(it, extra) {
        var b = poster(), bb = bbox(it), cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2;
        var words = (String(it.s || '') + ' ' + (extra || '')).toLowerCase().match(/[a-z0-9]{4,}/g) || [];
        var want = {}; words.forEach(function (w) { if (!STOP[w]) want[w] = 1; });
        var scored = b.map(function (x) {
          if (!x.r) x.r = api.rectOf([x.el]) || { x: 0, y: 0, w: 0, h: 0 };
          var dx = Math.max(x.r.x - cx, 0, cx - x.r.x - x.r.w), dy = Math.max(x.r.y - cy, 0, cy - x.r.y - x.r.h), dist = Math.hypot(dx, dy);
          var lw = x.t.toLowerCase(), hits = 0; Object.keys(want).forEach(function (w) { if (lw.indexOf(w) !== -1) hits++; });
          return { x: x, near: dist, hits: hits };
        });
        var near = scored.filter(function (s) { return s.near < 500; }).sort(function (a, b2) { return a.near - b2.near; }).slice(0, 6);
        var match = scored.filter(function (s) { return s.hits >= 2 || (s.hits >= 1 && Object.keys(want).length <= 3); }).sort(function (a, b2) { return b2.hits - a.hits; }).slice(0, 8);
        var seen = {}, out = [];
        near.concat(match).forEach(function (s) { if (seen[s.x.t]) return; seen[s.x.t] = 1; out.push('[' + s.x.where + '] ' + s.x.t); });
        return out.join('\n').slice(0, 4500);
      }
      function check(id) {
        var it = items[id]; if (!it) return;
        if (!it.s || !it.s.trim()) return toast('Write something in the note first.');
        if (!caps.sample) return toast('Fact-checking needs Claude, which isn\'t available here.');
        var n = clone(it); n.chk = { v: 'busy', txt: it.s }; set(id, n, true); menu();
        send({ bp: 'check', id: id, text: it.s, ctx: contextFor(it) });
        toast('Checking your note… this takes about 20 seconds.', 2600);
      }
      function explainAt(target, pt) {
        var el = target && target.closest && target.closest('.sheet:not(.bp-hero) :is(li,p,.q,.acr,.ko>div,.pct,h3,h2,.gate,.foot,.flow,.stamp)');
        if (!el) { var near = poster().map(function (b) { if (!b.r) b.r = api.rectOf([b.el]) || { x: 0, y: 0, w: 0, h: 0 }; return b; }).filter(function (b) { return pt.x >= b.r.x - 6 && pt.x <= b.r.x + b.r.w + 6 && pt.y >= b.r.y - 6 && pt.y <= b.r.y + b.r.h + 6; })[0]; el = near && near.el; }
        if (!el) return toast('Tap a point on the poster itself to explain it.');
        if (!caps.sample) return toast('Explaining needs Claude, which isn\'t available here.');
        var r = api.rectOf([el]), text = txt(el);
        // a 💡 marker beside the point; the explanation opens in the box beside it (no big note covering the poster)
        var n = { id: nid(), t: 'mk', c: 'blue', m: 'bulb', x: r1(r.x + r.w + 16 / k()), y: r1(r.y + 12 / k()), s: '', ai: true, src: text.slice(0, 120), z: topZ(), chk: { v: 'busy', txt: '' } };
        set(n.id, n); // saved now, so an explanation that arrives after the poster is closed still lands on it
        setTool('move'); select(n.id);
        send({ bp: 'explain', id: n.id, text: text.slice(0, 1500), ctx: contextFor({ s: text, x: r.x, y: r.y, w: r.w, fs: 1, t: 'note' }) });
      }
      function applyCheck(id, res, txtWas) {
        var it = items[id]; if (!it) return;
        var n = clone(it);
        if (it.s !== txtWas) { if (n.chk && n.chk.v === 'busy') delete n.chk; set(id, n, true); return; }
        n.chk = res; n.chk.txt = txtWas; n.chk.at = Date.now();
        set(id, n); // saved with the note
        if (sel === id) menu();
        var v = res.v, msg = v === 'correct' ? '✓ Your note looks right.' : v === 'partly' ? '≈ Partly right. Tap the badge to see what to change.' : v === 'wrong' ? '✗ Something in your note isn\'t right. Tap the badge.' : '? Claude couldn\'t confirm it. Tap the badge.';
        toast(msg, 4200);
        if ($('wbPanel').classList.contains('open') && panelId === id) openPanel(id);
      }
      win.addEventListener('message', function (e) {
        if (e.source !== win.parent) return;
        var m = e.data; if (!m || typeof m.bp !== 'string') return;
        if (m.bp === 'caps') { caps = { sample: !!m.sample, cloud: !!m.cloud }; if (!m.cloud) status('local'); }
        else if (m.bp === 'items') load(m.items || [], m.full);
        else if (m.bp === 'gone') (m.ids || []).forEach(function (id) { if (items[id] && id !== editing && id !== mkEd && !(gx && gx.id === id)) set(id, null, true); });
        else if (m.bp === 'saved') status('ok');
        else if (m.bp === 'saveerr') status('err');
        else if (m.bp === 'checked') applyCheck(m.id, m.res, m.text);
        else if (m.bp === 'checkfail') {
          var it = items[m.id]; if (it) { var n = clone(it); delete n.chk; if (it.ai && !it.s) { set(m.id, null); } else set(m.id, n, true); }
          toast(m.msg || 'The check didn\'t work this time. Try again.', 5000);
        } else if (m.bp === 'explained') {
          var x = items[m.id]; if (!x) return;
          var n2 = clone(x); n2.s = String(m.text || '').slice(0, 4000); delete n2.chk;
          change(m.id, n2, null);
          check(m.id);
        }
      });
      function load(list, full) {
        list.forEach(function (it) {
          var cur = items[it.id];
          if (it.id === editing || it.id === mkEd || (gx && gx.id === it.id)) return;
          if (!cur && dead[it.id] && (it.at || 0) <= dead[it.id]) return;
          if (!cur || (it.at || 0) > (cur.at || 0)) { if (cur && cur.chk && cur.chk.v === 'busy' && !(it.chk && it.chk.txt === cur.chk.txt)) it.chk = cur.chk; set(it.id, it, true); }
        });
        if (full) status(list.length ? 'ok' : '');
      }

      /* ---------- fact-check panel ---------- */
      var panelId = null;
      function openPanel(id) {
        var P = $('wbPanel'); panelId = id;
        if (!id || !items[id]) { P.classList.remove('open'); return; }
        var it = items[id], c = it.chk || {}, cs = chkState(it), h = '';
        h += '<h4>' + (it.ai ? 'Claude\'s explanation' : 'Your note') + '</h4><blockquote></blockquote>';
        if (cs === 'busy') h += '<div class="vd v-unsure">⟳ Checking…</div><p>This takes about 20 seconds. You can keep working.</p>';
        else if (cs === 'stale' || !cs) h += '<div class="vd v-unsure">' + (cs ? '↻ You changed it since the last check' : 'Not checked yet') + '</div><div class="row"><button type="button" class="bp-btn pri" data-p="again">🔎 Check it now</button></div>';
        else {
          h += '<div class="vd v-' + cs + '">' + esc(CHK[cs]) + '</div><p class="sum"></p>';
          if (c.probs && c.probs.length) h += '<h4>What to change</h4>' + c.probs.map(function (p, i) { return '<div class="pr" data-pi="' + i + '"><i></i><span></span><div><b>✓ </b><span class="rt"></span></div></div>'; }).join('');
          if (c.fix && c.fix !== it.s) h += '<h4>Corrected wording</h4><div class="fx"></div><div class="row"><button type="button" class="bp-btn pri" data-p="use">Use this wording</button></div>';
          var basis = (c.basis || []).map(function (b) { return b === 'poster' ? '📌 Your poster' : b === 'cards' ? '🗂 Your cards' : '🧠 Claude\'s general knowledge'; });
          if (basis.length) h += '<h4>Checked against</h4><div class="chips">' + basis.map(function (b) { return '<span>' + esc(b) + '</span>'; }).join('') + '</div>';
          if (c.refs && c.refs.length) h += '<h4>Authorities</h4><div class="chips">' + c.refs.map(function (r) { return '<span>' + esc(r) + '</span>'; }).join('') + '</div>';
          h += '<p class="small">' + (c.double ? 'Double-checked: a second, separate check reviewed the first.' : 'Checked once (the second check didn\'t finish).') +
            ' Claude can\'t browse the web from inside the app' + ((c.basis || []).indexOf('general') !== -1 ? ', so the points that rest on general knowledge are worth confirming in your textbook.' : '.') + '</p>' +
            '<div class="row"><button type="button" class="bp-btn" data-p="again">↻ Check again</button></div>';
        }
        $('wbPBody').innerHTML = h;
        var B = $('wbPBody');
        B.querySelector('blockquote').textContent = it.s || '';
        if (B.querySelector('.sum')) B.querySelector('.sum').textContent = c.sum || '';
        [].slice.call(B.querySelectorAll('.pr')).forEach(function (el) { var p = c.probs[+el.getAttribute('data-pi')]; el.querySelector('i').textContent = '“' + (p.claim || '') + '”'; el.querySelector('span').textContent = p.issue || ''; el.querySelector('.rt').textContent = p.right || ''; });
        if (B.querySelector('.fx')) B.querySelector('.fx').textContent = c.fix;
        P.classList.add('open'); $('wbToast').classList.remove('on');
      }
      $('wbPClose').addEventListener('click', function () { openPanel(null); });
      $('wbPBody').addEventListener('click', function (e) {
        var b = e.target.closest('[data-p]'); if (!b || !panelId || !items[panelId]) return;
        var a = b.getAttribute('data-p'), it = items[panelId];
        if (a === 'again') { check(panelId); openPanel(panelId); }
        else if (a === 'use' && it.chk && it.chk.fix) {
          var n = clone(it); n.s = it.chk.fix.slice(0, 4000);
          n.chk = { v: 'correct', sum: 'You used the checked wording.', probs: [], fix: '', basis: it.chk.basis || [], refs: it.chk.refs || [], double: !!it.chk.double, txt: n.s, at: Date.now() };
          change(panelId, n); openPanel(panelId); toast('Updated with the checked wording.');
        }
      });

      /* ---------- index: ✎ Mine ---------- */
      api.mineHTML = function () {
        var ids = Object.keys(items).filter(function (id) { return /^(note|text|stk|mk)$/.test(items[id].t); });
        if (!ids.length) return '<p style="padding:10px">Nothing yet. Use ✱ note markers, 🔤 text and ⭐ stickers from the toolbar; they will be listed here.</p>';
        var stars = ids.filter(function (id) { return items[id].t === 'stk'; }), notes = ids.filter(function (id) { return items[id].t !== 'stk'; });
        var row = function (id) {
          var it = items[id], cs = chkState(it), lab = it.t === 'stk' ? ((STKMAP[it.k] || STKMAP.star)[0] === 'star' ? '⭐ ' : (STKMAP[it.k] || STKMAP.star)[1] + ' ') + (it.lb || (STKMAP[it.k] || STKMAP.star)[2]) : (it.ai ? '💡 ' : it.t === 'mk' ? '✱ ' : '🗒️ ') + (it.s || '(empty)').slice(0, 90);
          return '<button type="button" data-mine="' + id + '">' + esc(lab) + (cs && cs !== 'busy' ? '<span class="cnt">' + esc(CHK[cs].split(' ')[0]) + '</span>' : '') + '</button>';
        };
        return (notes.length ? '<div class="g">Notes &amp; text (' + notes.length + ')</div>' + notes.map(row).join('') : '') + (stars.length ? '<div class="g">Stickers &amp; stars (' + stars.length + ')</div>' + stars.map(row).join('') : '');
      };
      api.goMine = function (id) {
        var it = items[id]; if (!it) return;
        var b = bbox(it), m = Math.max(b.x1 - b.x0, b.y1 - b.y0) * .6;
        api.setFocus(null); api.fly(api.viewFor({ x: b.x0 - m, y: b.y0 - m, w: b.x1 - b.x0 + 2 * m, h: b.y1 - b.y0 + 2 * m }), 0, function () { select(id); });
      };

      tools(); opts(); bounds();
      win.__bpwb = { items: items, tool: function () { return tool; }, setTool: setTool, sel: function () { return sel; }, select: select, check: check, openPanel: openPanel,
        undo: function () { undoRedo(true); }, redo: function () { undoRedo(false); }, hidden: function () { return hidden; }, startEdit: startEdit, finishEdit: finishEdit, contextFor: contextFor,
        mkEdit: mkEdit, mkSave: mkSave, nextShape: nextShape };
    };
  }

  /* ---------- app side: storage + Claude ---------- */
  var bpb = { c: null, frame: null };
  var BP_TYPES = ['pen', 'hl', 'arrow', 'box', 'ell', 'note', 'text', 'stk', 'mk'];
  function sanitizeBpItem(it) {
    if (!it || typeof it.id !== 'string' || !/^[a-z0-9]{4,40}$/i.test(it.id) || BP_TYPES.indexOf(it.t) === -1) return null;
    var num = function (v) { return typeof v === 'number' && isFinite(v) ? Math.round(v * 10) / 10 : 0; };
    var str = function (v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; };
    var o = { id: it.id, t: it.t, at: num(it.at), z: num(it.z) };
    if (typeof it.c === 'string' && /^[a-z]{2,12}$/.test(it.c)) o.c = it.c;
    if (/^(pen|hl|arrow|box|ell)$/.test(it.t)) {
      if (!Array.isArray(it.p) || it.p.length < 2) return null;
      o.p = it.p.slice(0, 8000).map(num); if (o.p.length % 2) o.p.pop();
      if ((it.t !== 'pen' && it.t !== 'hl') && o.p.length !== 4) return null;
      o.w = Math.max(0.05, num(it.w) || 2);
      return o;
    }
    o.x = num(it.x); o.y = num(it.y);
    if (it.t === 'stk') { o.k = str(it.k, 12) || 'star'; o.sz = Math.max(0.5, num(it.sz) || 15); if (it.lb) o.lb = str(it.lb, 40); return o; }
    if (it.t === 'mk') { o.m = typeof it.m === 'string' && /^[a-z]{2,8}$/.test(it.m) ? it.m : 'ast'; o.s = str(it.s, 4000); }
    else {
      o.w = Math.max(5, num(it.w) || 200); o.fs = Math.max(0.5, num(it.fs) || 16); o.s = str(it.s, 4000);
      if (it.f === 'h') o.f = 'h';
    }
    if (it.ai) { o.ai = true; o.src = str(it.src, 120); }
    var c = it.chk;
    if (c && typeof c === 'object' && /^(correct|partly|wrong|unsure)$/.test(c.v)) {
      o.chk = { v: c.v, sum: str(c.sum, 400), fix: str(c.fix, 4000), txt: str(c.txt, 4000), double: !!c.double, at: num(c.at),
        probs: (Array.isArray(c.probs) ? c.probs : []).slice(0, 8).map(function (p) { return { claim: str(p && p.claim, 300), issue: str(p && p.issue, 300), right: str(p && p.right, 400) }; }),
        basis: (Array.isArray(c.basis) ? c.basis : []).filter(function (b) { return /^(poster|cards|general)$/.test(b); }).slice(0, 3),
        refs: (Array.isArray(c.refs) ? c.refs : []).slice(0, 10).map(function (r) { return str(r, 120); }).filter(Boolean),
        cards: (Array.isArray(c.cards) ? c.cards : []).slice(0, 10).map(function (r) { return str(r, 80); }).filter(Boolean) };
    }
    return o;
  }
  function bpbKey(id) { return 'lawRevisionApp.v1.bpboard.' + id; }
  function bpbSend(m) {
    if (!bpb.frame) return;
    if (!bpb.ready) { bpb.q.push(m); return; }
    try { bpb.frame.contentWindow.postMessage(m, '*'); } catch (e) { /* closed */ }
  }
  function bpbOpen(c, frame) {
    bpbClose();
    bpb = { c: c, frame: frame, ready: false, q: [], known: {}, loaded: false, unsub: null, local: null };
    bpckOpen(c);
    bpflOpen(c);
    var db = ch.db;
    if (db) {
      try {
        bpb.unsub = db.collection('bpboard/' + c.id + '/items').onSnapshot(function (snap) {
          if (bpb.c !== c) return;
          var list = snap.docs.map(function (d) { return sanitizeBpItem(d.data()); }).filter(Boolean), ids = {};
          list.forEach(function (i) { ids[i.id] = 1; });
          var gone = Object.keys(bpb.known).filter(function (id) { return !ids[id]; });
          bpb.known = ids;
          bpbSend({ bp: 'items', items: list, full: !bpb.loaded }); bpb.loaded = true;
          if (gone.length) bpbSend({ bp: 'gone', ids: gone });
        }, function () { bpbSend({ bp: 'saveerr' }); });
      } catch (e) { bpbSend({ bp: 'saveerr' }); }
    } else {
      try { bpb.local = JSON.parse(localStorage.getItem(bpbKey(c.id)) || '{}') || {}; } catch (e) { bpb.local = {}; }
      bpbSend({ bp: 'items', items: Object.keys(bpb.local).map(function (k) { return sanitizeBpItem(bpb.local[k]); }).filter(Boolean), full: true });
    }
  }
  function bpbClose() {
    if (bpb.unsub && typeof bpb.unsub === 'function') try { bpb.unsub(); } catch (e) { /* fine */ }
    // Fact checks and explanations still running are NOT cancelled: they finish and are saved straight to the db (bpbLate).
    bpckStop(); bpflStop();
    bpb = { c: null, frame: null };
  }
  // Every change is written at once; a failed write is retried (2 s, 5 s, 15 s, 30 s…) unless a newer change to the same item has
  // been sent since. Retries keep going after the poster is closed.
  var bpbSeq = {};
  function bpbWrite(m, cc, tries) {
    var c = cc || bpb.c; if (!c) return;
    var it = m.bp === 'put' ? sanitizeBpItem(m.item) : null, id = m.bp === 'put' ? it && it.id : String(m.id || '');
    if (!id || !/^[a-z0-9]{4,40}$/i.test(id)) return;
    if (ch.db) {
      var key = c.id + '/' + id, n = tries || 0, seq = n ? bpbSeq[key] : (bpbSeq[key] = (bpbSeq[key] || 0) + 1);
      var ref = ch.db.collection('bpboard/' + c.id + '/items').doc(id);
      (it ? ref.set(it) : ref.delete()).then(function () { if (bpb.c === c) bpbSend({ bp: 'saved' }); }, function () {
        if (bpb.c === c) bpbSend({ bp: 'saveerr' });
        if (n < 8) setTimeout(function () { if (bpbSeq[key] === seq) bpbWrite(m, c, n + 1); }, [2000, 5000, 15000, 30000][Math.min(n, 3)]);
      });
    } else if (bpb.local) {
      if (it) bpb.local[id] = it; else delete bpb.local[id];
      try { localStorage.setItem(bpbKey(c.id), JSON.stringify(bpb.local)); bpbSend({ bp: 'saved' }); } catch (e) { bpbSend({ bp: 'saveerr' }); }
    }
  }
  function bpbCards(text) {
    var mod = bpb.c && bpb.c.module, hits = vdSearch(text);
    if (mod) hits = hits.filter(function (e) { return e.module === mod; }).concat(hits.filter(function (e) { return e.module !== mod; }));
    return hits.slice(0, 5);
  }
  function bpbCardText(cards) { return cards.length ? cards.map(function (e) { return '[' + e.id + ']\n' + entryNotes(e); }).join('\n\n') : '(none matched)'; }
  function bpbCheckPrompt(m, cards, first) {
    var mod = bpb.c && MODULE_LABEL[bpb.c.module] || 'law';
    var head = first ? 'POSTER NOTE FACT CHECK REVIEW\nA first checker has looked at a note a law student (England and Wales, ' + mod + ') added to their revision poster. Check the checker, strictly. The student will rely on this in an exam, so accuracy matters more than anything.'
      : 'POSTER NOTE FACT CHECK\nYou check a note that a law student (England and Wales, ' + mod + ') added to their own revision poster. They will rely on it in an exam, so accuracy matters more than anything.';
    return head + '\n\nTHE NOTE:\n"""\n' + m.text + '\n"""\n\nTHE POSTER NEAR THE NOTE (already verified against the legislation and case law, so treat it as reliable):\n"""\n' + (m.ctx || '(nothing nearby)') + '\n"""\n\nTHE STUDENT\'S OWN CARDS THAT MAY BE RELEVANT:\n' + bpbCardText(cards) +
      (first ? '\n\nTHE FIRST CHECK:\n' + JSON.stringify(first) + '\n\nHOW TO REVIEW\n- If the first check called something wrong that is in fact right, or missed something wrong, correct it.\n- "fix" must itself be fully correct and contain nothing invented. If you are not certain of a point, leave it out of "fix" and say so in problems.\n- The verdict may be "correct" only if every legal claim in the note is right.\n- Keep the same plain, kind tone.'
        : '\n\nHOW TO CHECK\n- Check every legal claim: rules, elements, tests, case names and what they decided, section numbers, dates, who must prove what, outcomes.\n- Use the poster and the cards first. Where they do not cover a point, use your own knowledge of the law of England and Wales ONLY where you are certain, and then include "general" in basis.\n- Never invent a case, section, quote or date. If you cannot be sure, say so and use "unsure".\n- Memory aids, abbreviations, questions to self and feelings ("I keep forgetting this") are fine and are not errors. Spelling only matters if a case or statute name is wrong.\n- A note that is right but leaves out an important limit or exception is "partly".\n- Be kind and plain: the student is not a lawyer yet.') +
      '\n\nReply with JSON only:\n{"verdict":"correct"|"partly"|"wrong"|"unsure","summary":"30 words at most, plain English","problems":[{"claim":"the words in the note","issue":"what is wrong or missing","right":"the correct position"}],"fix":"the note rewritten so every point is right, in the student\'s style and about the same length; \\"\\" if it is already right","basis":["poster","cards","general"],"refs":["the cases or sections that support your answer"],"cards":["ids of the cards you relied on"]' + (first ? ',"agree":true|false' : '') + '}';
  }
  function bpbNorm(r, cards) {
    r = r || {};
    var ids = {}; cards.forEach(function (e) { ids[e.id] = 1; });
    return sanitizeBpItem({ id: 'chk0', t: 'note', chk: { v: /^(correct|partly|wrong|unsure)$/.test(r.verdict) ? r.verdict : 'unsure', sum: String(r.summary || ''), fix: String(r.fix || ''),
      probs: Array.isArray(r.problems) ? r.problems : [], basis: r.basis, refs: r.refs, cards: (Array.isArray(r.cards) ? r.cards : []).filter(function (id) { return ids[id]; }) } }).chk;
  }
  function bpbSample(prompt, ctl) {
    return claudeCaps.sample.json(prompt, { cache: false, signal: ctl.signal });
  }
  // A result that arrives after the poster was closed goes straight onto the saved item.
  function bpbLate(c, id, fn, then) {
    var db = ch.db; if (!db || !id || !/^[a-z0-9]{4,40}$/i.test(String(id))) return;
    var ref = db.collection('bpboard/' + c.id + '/items').doc(String(id));
    ref.get().then(function (s) {
      if (!s || !s.exists) return;
      var it = fn(s.data() || {}); if (!it) return;
      it.at = Date.now(); it = sanitizeBpItem(it); if (!it) return;
      return ref.set(it).then(function () { if (then) then(); });
    }).then(null, function () { /* the next open shows the note as it was */ });
  }
  function bpbCheck(m, cc) {
    var c = cc || bpb.c;
    if (!claudeCaps.sample) return bpbSend({ bp: 'checkfail', id: m.id, msg: 'Fact-checking needs Claude, which isn\'t available here.' });
    var text = String(m.text || '').slice(0, 4000), mm = { text: text, ctx: String(m.ctx || '').slice(0, 5000) }, cards = bpbCards(text);
    var ctl = new AbortController(); (bpb.ctls = bpb.ctls || []).push(ctl);
    bpbSample(bpbCheckPrompt(mm, cards), ctl).then(function (r1) {
      var first = bpbNorm(r1, cards);
      return bpbSample(bpbCheckPrompt(mm, cards, r1), ctl).then(function (r2) { var f = bpbNorm(r2, cards); f.double = true; return f; }, function () { first.double = false; return first; });
    }).then(function (res) {
      if (bpb.c !== c) return bpbLate(c, m.id, function (it) { if (it.s !== text) return null; res.txt = text; res.at = Date.now(); it.chk = res; return it; });
      bpbSend({ bp: 'checked', id: m.id, text: text, res: res });
    }, function (err) {
      if (bpb.c !== c) return;
      var code = err && err.code;
      if (code === 'not_granted' || code === 'sampling_disabled') claudeCaps.sample = null;
      bpbSend({ bp: 'checkfail', id: m.id, msg: code === 'rate_limited' ? 'Claude is busy right now. Try the check again in a minute.' : 'The check didn\'t work this time. Try again.' });
    });
  }
  function bpbExplain(m) {
    var c = bpb.c, mod = c && MODULE_LABEL[c.module] || 'law';
    if (!claudeCaps.sample) return bpbSend({ bp: 'checkfail', id: m.id, msg: 'Explaining needs Claude, which isn\'t available here.' });
    var text = String(m.text || '').slice(0, 1500), cards = bpbCards(text);
    var p = 'POSTER EXPLAIN\nExplain this part of a law student\'s revision poster (England and Wales, ' + mod + ') in plain English, like a friendly tutor talking to a beginner.\n\nPART TO EXPLAIN:\n"""\n' + text + '\n"""\n\nAROUND IT ON THE POSTER:\n"""\n' + String(m.ctx || '').slice(0, 4000) + '\n"""\n\nTHE STUDENT\'S CARDS:\n' + bpbCardText(cards) +
      '\n\nRULES\n- Use ONLY what is in the poster text and the cards above. Do not add any rule, case, section, date or example of law that is not in them.\n- If it is an acronym, say what each letter means and how to use it in an answer.\n- 50-100 words. You may use a short everyday example, as long as it adds no new law.\n- End with one line starting "Exam tip:" taken from the poster or the cards.\n\nReply with JSON only: {"text":"…","cards":["ids of cards used"]}';
    var ctl = new AbortController(); (bpb.ctls = bpb.ctls || []).push(ctl);
    bpbSample(p, ctl).then(function (r) {
      var t = r && typeof r.text === 'string' ? r.text.trim() : '';
      if (bpb.c !== c) {
        // Closed while Claude was writing: put the explanation on the note it made, then check it as usual.
        if (t) bpbLate(c, m.id, function (it) { if (!it.ai || it.s) return null; it.s = t.slice(0, 2000); delete it.chk; return it; }, function () { bpbCheck({ id: m.id, text: t.slice(0, 2000), ctx: m.ctx }, c); });
        return;
      }
      if (!t) throw { code: 'empty' };
      bpbSend({ bp: 'explained', id: m.id, text: t.slice(0, 2000) });
    }).then(null, function (err) {
      if (bpb.c !== c) return;
      bpbSend({ bp: 'checkfail', id: m.id, msg: err && err.code === 'rate_limited' ? 'Claude is busy right now. Try again in a minute.' : 'The explanation didn\'t work this time. Try again.' });
    });
  }
  window.addEventListener('message', function (e) {
    if (!bpb.frame || e.source !== bpb.frame.contentWindow) return;
    var m = e.data; if (!m || typeof m.bp !== 'string') return;
    if (m.bp === 'ready') {
      bpb.ready = true;
      try { bpb.frame.contentWindow.postMessage({ bp: 'caps', sample: !!claudeCaps.sample, cloud: !!ch.db }, '*'); } catch (x) { /* closed */ }
      var q = bpb.q; bpb.q = []; q.forEach(bpbSend);
    } else if (m.bp === 'put' || m.bp === 'del') bpbWrite(m);
    else if (m.bp === 'tick') bpckTick(m);
    else if (m.bp === 'flushed') { if (bpb.onFlushed) bpb.onFlushed(); }
    else if (m.bp === 'check') bpbCheck(m);
    else if (m.bp === 'explain') bpbExplain(m);
  });
