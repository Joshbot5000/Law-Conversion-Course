/*
 * application.js: your written application to a firm.
 *
 * Upload the application you sent (PDF, Word .docx, HTML, or plain text) and
 * the interviewer questions you on it, the way Bright Apply does: it opens
 * with what you wrote, asks you to go further, and checks you can back it up.
 *
 * - read(file): extracts the text in the browser. Nothing is uploaded anywhere.
 *   PDFs use pdf.js and Word files use mammoth, both loaded only when needed.
 * - Saved per firm in the app's storage; you can correct the extracted text.
 * - topics(): turns an application into interview questions without AI, by
 *   finding the experiences and reasons you wrote about.
 */
(function (g) {
  'use strict';
  const IT = g.IT = g.IT || {};
  const MAX_CHARS = 60000;
  const MAX_BYTES = 15 * 1024 * 1024;
  const PDFJS = 'vendor/pdf-6.5.438.min.js';
  const PDFJS_WORKER = 'vendor/pdf-6.5.438.worker.min.js';
  const MAMMOTH = 'vendor/mammoth-1.13.0.browser.min.js';

  const clean = t => String(t || '').replace(/\r\n?/g, '\n').replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const words = t => (String(t).match(/\S+/g) || []).length;

  function kindOf(file) {
    const n = String(file.name || '').toLowerCase();
    const t = String(file.type || '').toLowerCase();
    if (n.endsWith('.pdf') || t === 'application/pdf') return 'pdf';
    if (n.endsWith('.docx') || t.includes('officedocument.wordprocessingml')) return 'docx';
    if (n.endsWith('.doc') || t === 'application/msword') return 'doc';
    if (/\.(html?|xhtml)$/.test(n) || t.includes('html')) return 'html';
    if (/\.(txt|md|text|rtf)$/.test(n) || t.startsWith('text/')) return n.endsWith('.rtf') ? 'rtf' : 'text';
    if (n.endsWith('.pages')) return 'pages';
    return 'unknown';
  }

  let mammothP = null;
  function loadMammoth() {
    if (g.mammoth) return Promise.resolve(g.mammoth);
    if (!mammothP) {
      mammothP = new Promise((resolve, reject) => {
        const s = g.document.createElement('script');
        s.src = MAMMOTH;
        s.onload = () => g.mammoth ? resolve(g.mammoth) : reject(new Error('The Word reader did not load.'));
        s.onerror = () => reject(new Error('The Word reader could not be loaded. Check your connection and reload the app.'));
        g.document.head.appendChild(s);
      });
      mammothP.catch(() => { mammothP = null; });
    }
    return mammothP;
  }

  async function readPdf(buf) {
    let pdfjs;
    try { pdfjs = await import(new URL(PDFJS, g.location.href).href); }
    catch (e) { throw new Error('The PDF reader could not be loaded' + (g.location.protocol === 'file:' ? ' when the app is opened as a file. Open it from its web address (or the desktop launcher) instead' : '') + '. You can paste the text instead.'); }
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(PDFJS_WORKER, g.location.href).href;
    let doc;
    try { doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, enableXfa: false }).promise; }
    catch (e) {
      if (e && e.name === 'PasswordException') throw new Error('This PDF is password-protected. Save a copy without a password, or paste the text.');
      throw new Error('This PDF could not be read (' + ((e && e.message) || 'unknown error') + '). Try saving it again, or paste the text.');
    }
    const out = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      let line = '';
      tc.items.forEach(it => {
        if (typeof it.str !== 'string') return;
        line += it.str;
        if (it.hasEOL) { out.push(line); line = ''; }
      });
      if (line) out.push(line);
      out.push('');
    }
    const pages = doc.numPages;
    try { await doc.destroy(); } catch (e) { /* ignore */ }
    return { text: out.join('\n'), pages };
  }

  function readHtml(html) {
    const doc = new g.DOMParser().parseFromString(html, 'text/html'); // parsed, never run
    doc.querySelectorAll('script, style, noscript, template, iframe, object, svg, head').forEach(el => el.remove());
    doc.querySelectorAll('br').forEach(el => el.replaceWith('\n'));
    doc.querySelectorAll('p, div, li, h1, h2, h3, h4, h5, h6, tr, section, article, blockquote, dt, dd, header, footer, table').forEach(el => el.append('\n'));
    doc.querySelectorAll('li').forEach(el => el.prepend('• '));
    return (doc.body || doc.documentElement).textContent || '';
  }

  /* Read a File into { name, kind, text, words, chars, pages? }. */
  async function read(file) {
    if (!file) throw new Error('No file chosen.');
    if (file.size > MAX_BYTES) throw new Error('That file is over 15 MB. Applications are usually much smaller: save it as a PDF without images, or paste the text.');
    const kind = kindOf(file);
    let text = '', pages;
    if (kind === 'pdf') { const r = await readPdf(await file.arrayBuffer()); text = r.text; pages = r.pages; }
    else if (kind === 'docx') {
      const m = await loadMammoth();
      try { text = (await m.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value; }
      catch (e) { throw new Error('This Word file could not be read. Save it again as .docx or PDF, or paste the text.'); }
    }
    else if (kind === 'html') text = readHtml(await file.text());
    else if (kind === 'text') text = await file.text();
    else if (kind === 'doc') throw new Error('Old Word files (.doc) cannot be read. In Word, choose File > Save As > Word Document (.docx) or PDF, then upload that.');
    else if (kind === 'pages') throw new Error('Pages files cannot be read. In Pages, choose File > Export To > Word or PDF, then upload that.');
    else if (kind === 'rtf') throw new Error('RTF files cannot be read. Save as .docx or PDF, or paste the text.');
    else throw new Error('Upload a PDF, Word (.docx), HTML or text file.');
    text = clean(text);
    if (text.length < 80) {
      throw new Error(kind === 'pdf'
        ? 'Almost no text was found in this PDF. It may be a scan or a picture of the page. Upload the Word version, or copy the text from your application portal and paste it.'
        : 'Almost no text was found in this file. Check it is your application, or paste the text instead.');
    }
    const truncated = text.length > MAX_CHARS;
    if (truncated) text = text.slice(0, MAX_CHARS);
    return { name: file.name, kind, text, words: words(text), chars: text.length, pages, truncated };
  }

  /* ---------------- stored per firm ---------------- */
  const all = () => { const s = IT.store.state; if (!s.applications) s.applications = {}; return s.applications; };
  function get(firmId) { const a = all()[firmId]; return a && a.text ? a : null; }
  function set(firmId, rec) {
    all()[firmId] = { name: rec.name || 'Pasted text', kind: rec.kind || 'text', text: clean(rec.text).slice(0, MAX_CHARS), words: words(rec.text), addedAt: Date.now() };
    return IT.store.save();
  }
  function remove(firmId) { delete all()[firmId]; IT.store.save(); }

  /* ---------------- questions from the application, without AI ---------------- */
  const EXPERIENCE = /\b(?:i|my)\b[^.!?]{0,60}\b(?:led|lead|organis|organiz|founded|set up|started|managed|ran|run|coordinat|volunteer|work(?:ed)?|intern|shadow|assist|research|wrote|written|develop|built|create|negotiat|present|mentor|tutor|captain|president|treasurer|secretary|chair|represent|raised|fundrais|launched|completed|achiev|won|awarded|competed|trained|taught|supervis|handled|resolved|improved|introduced)/i;
  const MOTIVE = /\b(?:attract|interest|appeal|drawn|excit|motivat|why|want to|keen|passion|inspir|reason|because|stood out|impressed|particularly)\b/i;
  /* Sentences the candidate wrote. PDFs break lines mid-sentence, so a single line
     break only ends a sentence after end punctuation or a short heading-like line. */
  function sentencesOf(text) {
    const paras = String(text).split(/\n{2,}/).map(p => {
      const lines = p.split('\n').map(l => l.trim()).filter(Boolean);
      return lines.map((l, i) => {
        const shortLine = l.split(/\s+/).length < 7 && i < lines.length - 1 && !/[,;]$/.test(l) && /^[A-Z0-9•\-–]/.test(lines[i + 1] || '');
        return l + (/[.!?:]$/.test(l) || shortLine ? ' \u2029 ' : ' ');
      }).join('');
    });
    return paras.join(' \u2029 ').split(/\u2029|(?<=[.!?])\s+(?=[A-Z0-9"“‘(])/)
      .map(s => s.replace(/\s+/g, ' ').replace(/^[\s.•\-–]+|[\s.]+$/g, '').trim())
      .filter(s => !/\?$/.test(s) && !/^(?:tell us|tell me|describe|explain|give (?:us |me )?an example|please|outline|discuss|in no more than|word (?:count|limit))\b/i.test(s) && s.split(/\s+/).length >= 8 && s.split(/\s+/).length <= 80);
  }
  function shorten(s, n) {
    const w = s.split(/\s+/);
    return w.length <= n ? s : w.slice(0, n).join(' ') + '…';
  }

  function topics(text, firm, n, rng) {
    const r = rng || Math.random;
    const key = String(firm && firm.name || '').replace(/^A\s+/, '').split(/\s+/)[0] || '';
    const ss = sentencesOf(text);
    const usedSent = new Set();
    const out = [];
    const take = (pred, make) => {
      const pool = ss.filter(s => !usedSent.has(s) && pred(s));
      if (!pool.length) return false;
      // Prefer sentences with detail: numbers, names, longer.
      pool.sort((a, b) => score(b) - score(a) + (r() - 0.5) * 2);
      const s = pool[0];
      usedSent.add(s);
      out.push(make(s));
      return true;
    };
    const score = s => (/\d/.test(s) ? 3 : 0) + (/[A-Z][a-z]+\s[A-Z]/.test(s.slice(1)) ? 1 : 0) + Math.min(3, s.split(/\s+/).length / 12);
    const firmRe = key && !/^city$/i.test(key) ? new RegExp('\\b' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null;
    // 1. Why this firm, from what they wrote about the firm.
    take(s => (firmRe && firmRe.test(s)) && MOTIVE.test(s), s => ({ sub: 'why-firm', anchor: s, text: 'In your application you wrote: "' + shorten(s, 28) + '" Tell me more about that. What exactly drew you to ' + (firm && !firm.generic && firm.id !== 'generic' ? firm.name : 'us') + ', and what have you done to find out more?' }));
    // 2-4. Experiences they described.
    const PROBES = [
      s => 'Your application says: "' + shorten(s, 28) + '" Take me through that in more detail: what did you personally do, and what was the result?',
      s => 'You wrote: "' + shorten(s, 28) + '" What was the hardest part of that, and how did you handle it?',
      s => 'I would like to hear more about this from your application: "' + shorten(s, 28) + '" What did you learn from it that you would bring to a training contract?'
    ];
    for (let i = 0; i < 3 && out.length < n; i++) {
      take(s => EXPERIENCE.test(s), s => ({ sub: subFor(s), anchor: s, text: PROBES[i % PROBES.length](s) }));
    }
    // 5. Motivation for law, from what they wrote.
    if (out.length < n) take(s => /\b(?:law|legal|lawyer|solicitor|commercial)\b/i.test(s) && MOTIVE.test(s), s => ({ sub: 'why-law', anchor: s, text: 'You wrote: "' + shorten(s, 28) + '" Why does that matter so much to you, and how have you tested it?' }));
    // Fill with general Bright Apply-style prompts.
    const fill = [
      { sub: 'about-you', anchor: '', text: 'What is something important about you that you did not have space to include in your written application?' },
      { sub: 'news', anchor: '', text: 'Which recent commercial news story have you been following, and how might it affect ' + (firm && !firm.generic && firm.id !== 'generic' ? firm.name : 'the firm') + '\'s clients?' },
      { sub: 'strengths', anchor: '', text: 'Looking back at your application, which strength do you think you showed most clearly, and where else have you used it?' }
    ];
    for (const f of fill) { if (out.length >= n) break; out.push(f); }
    return out.slice(0, n);
  }
  function subFor(s) {
    const t = s.toLowerCase();
    if (/\b(?:led|lead|captain|president|chair|managed|ran)\b/.test(t)) return 'leadership';
    if (/\bteam\b/.test(t)) return 'teamwork';
    if (/\b(?:negotiat|persuad|represent)/.test(t)) return 'persuasion';
    if (/\b(?:client|customer)/.test(t)) return 'client';
    if (/\b(?:research|wrote|written|dissertation|analys)/.test(t)) return 'problem';
    if (/\b(?:volunteer|fundrais|raised|founded|set up|started|launched|introduced)\b/.test(t)) return 'initiative';
    return 'initiative';
  }

  IT.application = { read, get, set, remove, topics, kindOf, clean, words, MAX_CHARS, _readHtml: readHtml, _sentences: sentencesOf };
})(typeof window !== 'undefined' ? window : globalThis);
