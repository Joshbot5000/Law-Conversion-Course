# Law Revision app — notes for Claude

The owner's live app is at https://claude.ai/artifact/G4fkVJRbQpM1YVNqg5aAs3. Their whole library (cards, sources,
lecture notes, review progress, quiz levels) lives in that artifact's claude.ai database, not in this repo.

## Golden rules
- **Publish updates to the same URL** (Artifact publish with `url` = the link above). Never create a new artifact for
  the app and never delete it. Capabilities (sample, db with an owner-only rule, downloads, tts, assets, mcp for the studio) carry forward; leave them alone (omit `capabilities` on publish).
- **Never delete, overwrite or "reset" the owner's cards**, and never write to the artifact database unless asked.
  Any change to how entries are stored must keep old entries loading (see `sanitizeEntry` in `src/js_core.js`).
- **This repo is public.** Never commit the owner's library, exports, textbook text or lecture notes. Tests use only
  the made-up data in `tests/sample_seed.js` and `tests/fixtures/`.
- Accuracy matters more than anything: the app must only present law from the owner's own cards and sources
  (the notes-only rules in `src/js_ask.js` and the quiz prompt in `src/js_quiz.js`).
- The owner is not a programmer: explain changes in plain English, and send them the rebuilt offline copy
  (`law_revision_app.html`) after each published update.

## Friends' edition
- A second artifact, https://claude.ai/artifact/MQEG6zDGu7GzNpf1HoJUCd, for the owner's friends. Same code with
  `EDITION = 'friends'`: each friend's library is saved in their own browser (IndexedDB, `src/js_friends.js`),
  seeded on first open from a STARTER copy of the owner's library, published NEXT TO the page as `starter/part-<hash>-N.txt`
  (≈900 KB text parts of one JSON) and fetched once (`seedFromStarter`). It used to be built into the page, which made the page 6.7 MB
  and claude.ai's review for people outside the owner's account failed, so friends couldn't open it. Keep the page small.
  PRIVATE SYNCED STORAGE (owner asked): capabilities sample, tts, downloads, user, db with rules root read/write `owner` (nothing
  shared) + `data/users/{self}` read/write `interact`. `friendsStorage` probes a write to `data/users/me/app/meta/device` through
  `friendsDb` (prefixes every collection with `data/users/me/app/`) and, if it succeeds, runs the normal cloud store (`startCloud`)
  in that private area — synced across the friend's devices, private even from the owner. If the write is refused (outside people at
  Viewer/Commenter hold `view` and can't write, even their own subtree; they must be invited as EDITOR, and only while the artifact
  isn't shared by public link) it falls back to the browser (IndexedDB) as before. First cloud load (`maybeMigrate` → `friendsFill`):
  if the private area is empty, the browser library is moved in via `applyBackup` (everything a backup holds) or, for a new friend,
  the starter. The browser copy is left as it was. Claude features still run on each friend's own account.
  OWN STUDIO (owner asked: friends' Google voices must never use the owner's Claude usage or Google account): a friend who is an
  Editor can set up their own studio. Ratio FM shows "Set up your own studio" (`pcOwnHTML`/`pcOwnGuideHTML`): a message to paste
  into their own Claude Code, which follows `scripts/FRIEND_STUDIO_SETUP.md` (their own cloud environment + Google Cloud project +
  JWT-bearer network secret, a "Ratio FM studio" scheduled task in THEIR account running `scripts/FRIEND_STUDIO.md`), then writes
  `data/users/me/app/meta/studio` {on, trigger, schedule}. `pc.own` (meta snapshot) turns `pcStudioOn` on for that friend; episodes
  queue in their private area and the task records them, uploading to this artifact's assets (Editors can; outside Editors delete only
  their own; the 1 GB is shared by everyone). The page tries to wake their task through `mcp` (`fire_trigger` with their own trigger);
  people outside the owner's organization may get `null` there, so the task also runs on its schedule or with "Run now". No phone-in
  in the friends' edition (`pcCallsOn`). Capabilities now add assets and mcp (Claude Code Remote: fire_trigger).
  OWNER'S STUDIO, SHARED (owner asked, overriding the above for now): a friend without their own studio uses the OWNER'S Google
  account. `pcSharedOn` (cloud mode + `pc.uid` from the user capability): a queued episode's script is copied to
  `studioq/<friend id>/eps/<podcast id>` {podId, title, model, at, status, segs} (+ `studioq/<id>` {at}); rules `studioq` read/write
  owner + `studioq/{self}` read/write interact, so a friend writes only their own and only the owner reads them all — tell friends their
  studio scripts are visible to the owner. The task "Ratio FM studio (friends)" (trig_0112xqFhqFkpUkMA5rL7bzNX, model HAIKU at the
  owner's request, hourly 8am-10pm London, env law-conversion-course, fresh session) follows `scripts/FRIENDS_SHARED_STUDIO.md`: records,
  uploads to FRIENDS' assets, writes {status ready, url, durs, times, seconds, doneAt} back and deletes `segs`; `pcSharedSync` copies it into
  the friend's own episode. CAP 10 a week per friend (`PC_WEEK_CAP`, `pcWeek`/`pcCapped` in the app; the real count is the task's owner-only
  `studiolog/<friend id>` {times}). The page can't wake the owner's task (it's not the friend's), hence the schedule. The owner's OWN studio
  (trig_01H31…, STUDIO.md) is unchanged and keeps its model.
  GOOGLE COST METER (main app): the recorder writes `costUsd` (PRICE in studio_podcast.js: Gemini-TTS $ per M tokens, pro 1/20, flash
  0.5/10, audio 25 tokens/s, retakes counted) to its .json; both tasks add it to the MAIN db `gcost/total` {usd, episodes, josh{n,usd},
  friends{n,usd}, log (last 100), backfill} ("Cost log" in STUDIO.md). Ratio FM shows it (`pcGcostHTML`: $ of $300, ≈£ at 0.79, link to
  Google billing). Started at $5.55, an estimate for the 17 earlier recordings. Test: tests/gcost.js. Tests: tests/friends.js
  (view-only friend, browser), tests/friends_cloud.js (Editor friends: move-in, second device, new friend, privacy of paths).
  EXAM-QUESTION EPISODES + THEMES (both editions; `src/js_pcexam.js`, `src/js_pcthemes.js`; build order: pcthemes before podcast,
  pcexam AFTER podcast as it sets `pc.*` at top level). Ratio FM's third mode "An exam question": `#pcQ` + optional leads `#pcLeads`
  (treated as leads, never facts) → "PODCAST CARD PICK" (quick tier) picks cards and says `cover`/`needs` → if research is needed
  (`pcWillResearch`: auto/always/never) a record goes to the research desk OUTSIDE the page (CSP: no web): main → `pcres/<id>` +
  fire the studio task; a friend's own studio → `data/users/me/app/pcres`; friends on the owner's studio → `studioq/<uid>/eps/<id>`
  {kind:'research', rq} (counts once in the 10/week: studiolog `ids`). The studio follows scripts/RESEARCH_DESK.md (reputable
  sources only, every point opened, quoted and verified twice; academics attributed only from their own work) and writes
  `brief{points[{id r#,kind,text,who,work,title,url,quote}],unconfirmed[]}`. The open app then writes the show (`pcDraft`) from
  cards + brief only, runs "PODCAST FACT CHECK" (`pcFactCheck`: rewrite/cut unsupported lines; a failed check = no episode), cuts
  lines naming unchecked cases (`pcCoverage` strict), and stores theme, question, refs, unconfirmed, checked. Player tab "Sources".
  THEMES: football (Extra Time) is the owner-tuned original and its prompt text must stay word for word; pitwall, kitchen,
  mission, wild, gaming, villa, theatre swap the show name, Marcus's background, segment names and the analogy rules; sound by
  `amb` (crowd / room = no whistle, quieter crowd / quiet = none); studio_podcast.js reads `ep.theme` too. Test: tests/pcexam.js.
- Build: `python3 src/build.py --friends /path/outside/repo/starter.json /path/outside/repo/law-revision-friends.html`.
  It writes the parts to `starter/` beside the output; publish them with the page (`files`: {"starter/part-…txt": path}).
  starter.json is `{entries, sources:{meta, text}}` read from the owner's artifact database (lib, src, srctext;
  not progress, prefs or notes). **Never commit starter.json or a friends build** (both are gitignored).
- Republishing it (same URL) updates the app for everyone but never resets anyone's library: the starter is only used
  the first time a browser opens it. A new starter only reaches friends who haven't opened it yet.

## Workflow
1. Edit the parts in `src/` (match the existing style: plain ES5-style functions, `$()` helper, no frameworks).
2. `python3 src/build.py` then `python3 tests/wrap.py`.
3. Run the tests (`node tests/<name>.js`); all should print only `ok:` lines. Add or extend a test for new features.
4. Publish `law-revision-online.html` to the URL above.

## How it fits together
- Storage (`src/js_store.js`): cards are sharded into `lib/s00..s31 {e:{id: card}}` by an FNV-1a hash of the id;
  progress in `prog/p0..p7`; `meta/stats`, `meta/prefs`; sources in `src` + `srctext`; lecture notes in `notes/<id>`.
  Writes are merge-updates, so a removed nested key must be written explicitly (see `sanitizeFmt`).
- Offline copy uses localStorage instead (`lawRevisionApp.v1`).
- Claude calls go through `claudeCaps.sample` / `claudeCaps.sample.json` (no API keys; uses the owner's claude.ai usage).
- Card formatting (`src/js_richtext.js`): plain text stays in `facts/ratio/strategy`; sanitised HTML in `fmt`.
- Study memory (`src/js_memory.js`): `memory/perf` = `{c: {cardId: [quizN, quizRight, flashN, flashScore, lastWrongMs, lastMs]}, s: [recent sessions]}`;
  `mistakes/<id>` = every wrong quiz answer with the full question, `resolved` once got right twice in practice (or ticked off).
  Local/friends: one kv key `lawRevisionApp.v1.memory`. Topic quiz levels stay in `meta/prefs.qstats`. Both go in backups.
- Suggestions (`topicInsights`/`suggestions` in js_memory.js, UI in `src/js_progress.js`) combine quiz accuracy, open mistakes,
  quick-test misses, review lapses and exam dates. Quick test (`src/js_flash.js`) only shows the owner's own cards — never invented law.
- Quizzes (`src/js_quiz.js`): practice mode aims slots at mistakes (`qz.targets`), and `qz.sources` limits the pool to cards linked to or
  named in chosen sources, passing source extracts into the prompt. `qz.timed` = timed exam (102 s a question, clock pauses while
  questions are written, results recorded only on submit).
- Quick test (`src/js_flash.js`) modes: principle / case / statute flashcards (typed answers checked by Claude against the card only),
  distinguish two cases (same topic), fill in the blank (local check with typo tolerance). `fl.limit` caps a run (Today's session uses 5).
- Weekly summary: `perf.w` / `perf.wPrev` = weekly snapshots of topic scores, rolled on the first visit of a week (`maybeWeeklyRoll`).
- Revision posters (`src/js_posters.js`, window + storage in `src/js_revnotes.js`): REPLACED the long "Standard" notes at the owner's
  request (a 62-page set was "worse than the textbook"). Up to 6 landscape A4 DESK-REFERENCE sheets per set (owner: printed, on the desk in an open-book exam; must be clear,
  never cramped, low ink), layouts mixed per page
  (tiles / flow / mindmap / cases), no flashcards. Pipeline: INVENTORY (every point in the sources per ~110k-char chunk, each with
  type + priority must/should/detail + page ref) → PLAN (assign every id to a page; unassigned ids are placed locally) → PAGE
  (one call per page, ~300-420 words, every id must be cited in `ids`; also `recall` = in a nutshell, `plan` = answer
  plan, case `hook` = the memorable fact) → CHECK (separate strict pass vs points + source) → FIX →
  CHECK again → anything still missing is put back word for word in that page's "Also know" strip (`restored`); points still
  "wrong" are flagged → OUTCOMES. Our own check (`psFind`: id present, and for cases/statutes the name too) runs alongside Claude's.
  Every case is checked against the sources (`rnInSources`). The coverage report (in the app and as its own PDF) lists every point,
  its priority, source page and where it is. PDFs are drawn with pdfmake in a low-ink design (white,
  thin coloured rules and headings, no solid fills); `psFit` tries PS_SCALES 1.1→0.95 and NEVER goes below 0.95 (body 9.5pt):
  a sheet that still doesn't fit continues on another page with a "(continued)" header. Points are unbreakable. Shown in the
  app via pdf.js. Old posters re-render in the new design (without nutshell/hooks). Stored as `rdoc` (`kind: 'poster'`) + `rdocpart`.
  Older long-form notes (v1, no kind) still list under "Older long-form notes" and open/download with the old code.
  THREE WAYS IN (owner: "realistically I will only want specific concepts and topics rather than an entire chapter"): `rn.mode`
  'sources' (as above) / 'topic' (a card topic, `vdTopics`) / 'concept' (anything typed; "POSTER CARD PICK", quick tier, picks cards
  from `pcExamIndex(budget, text)`; changing the words clears the pick; "Make posters" picks first if needed). Card modes turn each card
  into a page `[C1]…` (`rnCardMaterial`) plus, if "Also use the pages of my sources" (`rn.useSrc`), the source pages in the cards'
  modules that mention it most (≤40k chars); every prompt gets a FOCUS line (`psFocus`); stored with `focus`, source "Your cards: …".
  MEMORY TRICKS (owner: "I really work well with acronyms"; they must be REAL words like FLED; IN A NUTSHELL must be a catchy memory
  trick; synonyms are allowed to make a word, principles never changed): its OWN step per sheet after the law on it is checked
  (`psMemorise`): "MEMORY TRICKS" writes `recall` (catchy line ≤30 words) + `memory` (≥1, ≤3 acronyms {kind, word, for,
  letters[{l, stands, means}]}; `means` = the item as the sheet states it when `stands` is a synonym) → `psMem` drops any whose letters
  don't spell the word → "MEMORY CHECK" (strict: dictionary word, same meaning IN LAW, no item missing/invented, order kept; nutshell
  accurate) → anything failed goes back ONCE with the reasons → only what passed is kept (an unconfirmed nutshell keeps the page's own).
  `content.tricks` marks a sheet that has been through it. Drawn in the top band (`psTopBand`: nutshell beside one memory word, else
  stacked; `psMemBox`: letters in one run, "(= item)" after a synonym). Older sets: "✨ Add memory tricks" in the poster view
  (`addPosterTricks`) runs the step on every sheet and re-saves the same set. (First version put tricks in the page/check prompts and
  required exact wording; the check removed every one on the owner's first real set.) The plan allows 6 sheets (it used to cut at 4).
- EXAM CHEAT SHEETS (`src/js_cheat.js`, MAIN edition only; owner, 15 Dec: "the ultimate cheat sheet poster … 1-3 pages of A4 …
  acronyms that are real words … flowcharts, colour … verified online"): hand-built by Claude Code (not generated in the app), one
  self-contained HTML page per module (3 A4 landscape sheets, two-ink "riso" style: blue #0b6fb8 + orange #ff6b1a on WHITE — the
  owner's printer can't do full-page colour; owner rejected pink). Stored in the owner's db as `cheatsheet/<id>` {id, title, module,
  pages, updatedAt, html}; the CONTENT is never committed here. Shown at the top of the Revision posters list ("📌 Exam cheat
  sheets"): View opens it in a sandboxed iframe (allow-scripts allow-modals; srcdoc + a postMessage 'lr-print' listener for 🖨 Print),
  ⬇ HTML saves the .html. PDF (owner: "I can't print an HTML file … must not affect the design"): each sheet is printed to
  PDF by headless Chromium from the SAME html (print media, preferCSSPageSize, printBackground, after fonts load; 3 A4 landscape
  pages), uploaded as an artifact ASSET and stored as `pdf: "/_blob/<id>"` on the doc (only that shape is accepted); "⬇ PDF"
  fetches it and saves it with downloads.save. To update a sheet: edit the HTML, check every sheet fits (no overflow, nothing
  under 9pt) and every point is verified online, then MAKE A NEW PDF, upload it, write html + pdf to the db doc (delete the old
  PDF asset). Test: tests/cheat.js. Sheets so far: cs-tort, cs-contract, cs-criminal, cs-tort-remedies (31 Dec, owner: the remedies unit was only a
  3-line box on cs-tort; 3 sheets R1 PI damages / R2 deductions, death, property / R3 other remedies + remedy-by-tort table; statutes checked
  on legislation.gov.uk incl. discount rate SI 2024/1261) (15 Dec; criminal verified on
  legislation.gov.uk: CJA 2009 ss 54-55, HA 1957 s 2, CAA 1981 s 1, TA 1968, CDA 1971, FA 2006, TA 1978 s 3, CJIA 2008 s 76, AAA 1861 s 8).
  BIG POSTER (owner, 15 Dec: "a massive interactive digital poster … combines all of the separate posters … zoom in on certain
  principles … exact same design … seamlessly on both my laptop and phone … one big thing"): "🔍 Big poster" (list + sheet view,
  `chbig`) → `openBigPoster` = full-screen `#bpOverlay` (✕ / Esc / 'bp-close' message) with a sandboxed frame (allow-scripts) whose
  srcdoc is the STORED sheet html + `bigPosterEngine` (`src/js_bigposter.js`, stringified, uses nothing from the app). The engine
  lifts the `.sheet`s onto one white board (grid: overview + sheets, 2×2 for 3) joined by the orange dashed road, and adds an
  OVERVIEW panel in the same style built from the sheets themselves (module name, a card per sheet with its gates/h2s, a word bank of
  every `.acr .w` and `.kl` acronym, the REMEMBER lines) — no new law is written, so nothing needs re-checking. Camera: drag (inertia),
  pinch, wheel (ctrl/mouse = zoom, trackpad = pan), keys (arrows, +/−, 0, /, Esc); TAP drills in sheet → column → h3 section →
  block (phones skip the sheet level), "◀ Out" steps back; smooth flights (log-zoom, pull-back on long hops); will-change only while
  moving so text stays crisp. Search (marks every hit, n of m, ▲▼/Enter), ☰ Index (Sections / Acronyms / Cases, cases cycle through
  their places), minimap. Updating a sheet updates its big poster automatically. Test hooks `window.__bp`, `__bpInstant`.
  Test: tests/bigposter.js (laptop + phone).
  WHITEBOARD (owner, 16 Dec: "edit the big poster like you can do on a whiteboard app … the edits stay there … write and draw …
  unlimited space … stickers, stars for important things, a fact checker for any points I add myself"; `src/js_bpboard.js`).
  `bigPosterWhiteboard` (stringified, injected BEFORE the engine; the engine calls `window.__bpWb(api)` at start) adds a toolbar
  (left on laptops, a row under the search on phones): ✋ move/select, ✏️ pen (6 inks, 3 sizes), 🖍️ highlighter, 🧽 eraser (only
  your own items), 🗒️ sticky note (6 colours), 🔤 text, ⭐ stickers (riso star "Important", 💯 🔥 📌 ⚠️ ❓ ✅ 🧠 🔗 ❤️, editable
  label), ↗️ arrow, ▭ box/circle, 💡 explain; ↶ ↷ undo/redo (200 steps), 👁 hide mine. Keys V P H E N T S A B X, Ctrl+Z/Y, Del,
  Enter = edit, Esc steps back (edit → selection → tool → focus → close). Apple Pencil (pointerType 'pen') draws in move mode; two
  fingers always pinch. Selecting an item shows a menu (edit, 🔎 fact-check, colours, ✍ handwritten font (Caveat), A−/A+,
  duplicate, to front, delete). Items live in POSTER coordinates (sizes set from the zoom they were made at); `api.cnt` = poster ∪
  items (zoom-out/fit), `api.bnd` = that + 1.2 posters of free space each side (unlimited room that grows). Index tab "✎ Mine".
  ENGINE HOOKS (js_bigposter.js `api`): `hook.down/move/up/cancel/tap/key/esc` see gestures first; `topX/leftX` make room for the
  toolbar; `onApply`; `mineHTML/goMine`; the dotted table moves with the camera. STORAGE: one db doc per item,
  `bpboard/<cheat id>/items/<item id>` {id, t pen|hl|arrow|box|ell|note|text|stk|mk, c, p | x y w fs s f ai src | k sz lb | m s, z, at, chk}
  (`sanitizeBpItem`), written ~120 ms after a change (frame → 'put'/'del' message → `bpbWrite`; a failed write is retried at 2/5/15/30 s unless a newer change to that item was sent); `onSnapshot` sends 'items' (merge by
  `at`) and 'gone' (deleted elsewhere), so devices stay in sync. No db → localStorage `lawRevisionApp.v1.bpboard.<id>`. Writing here is
  the owner's request. FACT CHECK (`bpbCheck`): "POSTER NOTE FACT CHECK" (note + the poster text near it and matching it
  (`contextFor`) + up to 5 cards from `vdSearch`) → "POSTER NOTE FACT CHECK REVIEW" (checks the checker) → {v correct|partly|wrong|
  unsure, sum, probs[{claim, issue, right}], fix, basis poster|cards|general, refs, cards (only ids sent), double}, kept on the note
  with `txt` (edit the note → "↻ Changed: check again"). Panel: what to change, corrected wording ("Use this wording"), what it
  was checked against, and a plain warning that general-knowledge points should be confirmed (the page can't browse). 💡 EXPLAIN
  (`bpbExplain`, "POSTER EXPLAIN"): tap a point → a blue note "💡 Claude explains" written ONLY from the poster + cards (50-100
  words, ends "Exam tip:"), then fact-checked like any note. Mock flags `__bpCheckFail`. Test: tests/bpboard.js (laptop + phone).
  ARROWS (owner, 16 Dec: on the phone they looked "very messy and muddled"; they must "stay a standard small size so they don't
  block other parts of the poster … make sure the arrows follow this formatting rule moving forward"): RULE — every arrow is drawn at
  ONE standard size in poster px, `ARW_W` 1.6 line + `ARW_HEAD` 7 head (≤ 40% of a short arrow), NEVER from the zoom. (The head used to
  be 10 SCREEN px at whatever zoom it was drawn or viewed: ~83 poster px on a zoomed-out phone.) The stored `w` is ignored for arrows
  (old saved arrows draw at the standard size); new ones save `w: 1.6`. Hit-testing and bounds use the same sizes. Don't add size
  options or zoom-based sizes for arrows. Test: the arrow checks in tests/bpboard.js (drawn zoomed out vs in, viewed zoomed out, old thick arrow).
  CALIBRATION (owner, 17 Dec: drawing/erasing landed "significantly above" the finger or mouse): every pointer position is
  turned into poster coordinates by `api.toBoard` ONLY, which subtracts the viewport's real offset on screen `vo` — measured by
  `vpOff()` (`#bpVp`'s getBoundingClientRect, after `unstick()` resets any page/body/viewport scroll to 0) at the start of every
  gesture and on resize, scroll, visualViewport resize/scroll and focusout (+60/400 ms, the phone keyboard closing). Live ink
  (`inkPts`) uses `api.toBoard` too. Never compute poster coords from clientX/Y without it. Test: "poster shifted on screen" in
  tests/bpboard.js (moves `#bpVp` up 120 px; the old code drew 120 px above the pointer).
  ERASER (owner, 17 Dec: "a precise option to remove specific parts … a big version … a lasso version"): `opt.er.m` fine | big |
  lasso (buttons 🎯 Precise / 🧽 Big / ➰ Lasso). Precise and Big (`ER_R` 7 / 30 SCREEN px radius, a `#wbRing` circle shows it
  under the mouse) sweep the path between samples (`erase(a, b)`) and CUT pen/highlighter lines (`cutLine`: densify, drop the
  points under the eraser, keep the remaining runs as pieces — the first keeps the id, others get new ids); any other item it
  touches is removed whole. Lasso: a dashed loop; lines are cut at its edge, other items go if their centre is inside. One undo
  step per rub / loop. Only the owner's own items, never the poster. SYNC FIX: items deleted on this device are remembered
  (`dead`), so a database snapshot sent before the delete was saved can't bring an erased piece back (it did in testing).
  NEVER LOSE AN EDIT (owner, 16 Dec: "any time I come back to the poster … it will remember the changes … they won't
  disappear"): `closeBigPoster` hides the overlay at once, posts {bp:'flush'}; the frame (`flushAll` in js_bpcheck.js: finishes a
  note being typed via `api.flushWb`, sends every waiting put/del and ticks) answers 'flushed' and only then is the frame removed
  (2 s fallback). Also flushed on pagehide / visibility hidden. Fact checks and 💡 explanations still running when the poster closes are
  NOT cancelled: `bpbLate` writes the result straight onto the saved item (check only if the note's text is unchanged).
  LIVE INK (owner, 16 Dec: "a lot more seamless … the delay of the writing appearing … minimal so it feels like I am just
  writing with a normal pen"): a pen/highlighter stroke is NOT built in the SVG while drawing. `inkPts` takes every point
  (getCoalescedEvents; also `pointerrawupdate` where it exists, de-duplicated by timeStamp; 0.6 screen-px minimum) and `inkDraw`
  redraws the stroke at once on `#wbInk` (a canvas over the poster, `desynchronized` 2D context, same quadratic curve as `pathD`)
  plus a predicted tip (getPredictedEvents, ≤2 points, ≤40 px). On lift it becomes the saved SVG item (RDP 0.3 px) and the canvas
  is cleared two frames later. A tap on the touch screen's follow-up mousedown is prevented on `#bpVp` (it stole focus from the
  note box). Test: the first checks in tests/bpboard.js (ink visible before the pen lifts).
  NOTE MARKERS (owner, 16 Dec: sticky notes "take up a lot of space … put a little marker (an asterix and different shapes for each
  new one) … type it separately away from the poster … click on the little markers and then reveal the note … hidden again so no
  space is taken up"): the ✱ tool (key N, was 🗒️ sticky note) places `t:'mk'` {x, y, c (INK), m shape, s, chk, ai, src}. Shapes
  `MK` (ast, dot, tri, sq, dia, star, heart, plus, hex, moon; 💡 'bulb' for Claude's explanations); a new marker takes the least-used
  shape after the newest one (`nextShape`) unless one is chosen in the tool options. Markers SCALE WITH THE TEXT (owner, 16 Dec: at a constant
  screen size they got "messy and jumbled" zoomed out): 22 board px (`mkScale`, `--mks`), kept to 8-34 px on screen, with a white
  disc + pulsing orange glow behind them so they stay noticeable. The note is typed and read in `#wbPop` (a box beside the marker, outside the poster): tap marker = open, tap
  again or anywhere else = hidden; Edit, 🔎 Fact-check, verdict chip → panel, colours, ⟳ Shape, 🗑. A verdict dot sits on the marker.
  `mkEdit`/`mkSave` (empty new = removed; emptied = deleted, undoable). 💡 Explain now makes a 💡 marker (saved at once, so a late
  explanation lands). Old big notes still load; their menu has "✱ Make it a marker" and the ✱ tool options offer "Turn my N big
  sticky notes into markers" (one undo step).
  TEXTBOOK FLOWCHARTS (owner, 16 Dec: "extract all of the flowcharts (only the ones relevant to the topics in my big posters) from
  each of these 3 textbooks … match the style of the posters … dot them around the edge … a little interactive marker next to where
  it discusses it … whisks me to the relevant flowchart … you must not change any of the content"; `src/js_bpflow.js`). CONTENT is
  the owner's textbook material: db only, `bpflow/<cheat id>/items/<id>` {id f0401, n, title, page, book, anchor (a poster heading),
  svg, w, h, at}, never in this repo. Each svg was redrawn by Claude Code from the PDF's own vector paths and text (PyMuPDF; every
  word copied character for character with its position, bold/italic/underline kept; only colours, line weights and font changed:
  blue boxes, orange lines/arrows, grey fills → white / pale orange / pale blue), and each one compared side by side with the page.
  68 placed (tort 16, contract 10, criminal 42); left out as not on the posters: tort 1.1, 5.2, 5.3, 6.1, contract 1.1, 4.2, 8.1,
  criminal 8.1, 10.2. `bigPosterFlows` (injected after the checklist; engine calls `window.__bpFl(api)`): cards (riso card, "FLOWCHART
  n", title, "From your … textbook, Figure n, p X · wording exactly as printed", "◀ Back to “heading”") in lanes around the board,
  each on the side nearest its heading (top/bottom lanes may run past the corners; lanes added until each fits; no overlaps); one
  small orange tab after each heading's words (badge on the heading's top corner if no room; "×n" when several share a heading →
  `#flPick` list). Tap → fly to the card (`api.preTap`, before the whiteboard; whiteboard `hook.down` ignores `[data-fl]`), Back →
  the exact view you came from. `api.flBox` widens `api.cnt`/`bnd` (`api.refreshBounds`). Index tab "▦ Flowcharts". Search skips
  `#flLayer`. svgs are sanitised in the frame (svg/path/text/g/tspan + drawing attributes only). App: `bpflOpen` (snapshot → 'fl'
  {list}, `bpflClean`). Test: tests/bpflow.js (made-up drawings).
  FLOWCHART POSTERS (owner, 16 Dec: "combine all of the flowcharts into one A4 printable document for each module … clear and
  easy to read and not covering each other … called "flowchart posters" … in the revision posters section"): db `cheatsheet/fp-tort`,
  `fp-contract`, `fp-criminal` with `kind: 'flow'` (same fields as a cheat sheet + kind; up to 80 pages, html ≤1.5 MB) and a PDF asset.
  Built by Claude Code from the SAME `bpflow` svgs (content unchanged). V2 (owner, 16 Dec: "ideally 1 (or 2 if absolutely necessary)
  A4 poster rather than one page per flowchart"; told that 1-2 pages meant 3.7-4.9 pt text, they chose "fewest pages, still readable"):
  Contract 1 sheet, Tort 3, Criminal 5 (A4 portrait). Each svg's viewBox is cropped to its drawing, every chart is scaled so its text is
  the same size (~5.2-6.3 pt), cards (number, title, textbook page, "poster: <heading>") are packed tightly (MaxRects) with the figures
  split into sheets in textbook order (boundaries balanced so the smallest text is as big as possible), each sheet then enlarged to fill;
  card titles (6 pt, own strip ABOVE the chart in normal flow, so a title can never sit on a chart) are measured in the
  browser with AND without the web fonts (the app's frame may fall back to Arial, which wrapped titles onto charts) and the taller used; checked for overflow, overlap and titles over charts. Listed in their own "▦ Flowchart
  posters" section under the cheat sheets (View / ⬇ PDF / ⬇ HTML; no Big poster). A db record holds at most 256 KB, so a bigger
  document keeps the rest of its html in `cheatpart/<id>-1 … -<more>` {id, i, html} with `more` on the main doc (`cheatFull` joins
  them on View / ⬇ HTML). When updating, rewrite every part (and delete parts no longer needed). CONTENT never in this repo. Test: tests/cheat.js.
  CHECKLIST (owner, 16 Dec: "a checklist for each topic within the module … key principles … key cases and statutes/key sections …
  drop down menu within the big posters … tick off each part … save … remembers what I have done"; `src/js_bpcheck.js`).
  `bigPosterChecklist` (stringified, injected after the whiteboard; the engine calls `window.__bpCk(api)`): "✅ Checklist" in the top
  bar (shows %; hidden when no list) → drawer `#ckDrawer`: overall progress, filter box, "Hide ticked", "Open all", a `<details>` per
  unit (Unit n · title · x/y + bar) with Key principles / Key cases / Key statutes & sections (x/y each), tick boxes (crossed through
  when ticked), "📍" for cases/statutes the poster mentions (`placeFor`: full name, name with year, "Surname [year]", first party;
  statutes: Act name or initials + year) → `api.search` (engine) finds and flies to it, "Untick this unit" (tap twice). Open units
  remembered (localStorage when allowed). CONTENT (owner's, never in this repo) = db `bpcheck/<cheat id>` {id, module, title,
  units[{id e.g. to1, n, title, p[{id to1p01, t}], c[{id to1c01, name, pt}], s[{id to1s01, name, pt}]}]} (`bpckClean`). Written by
  Claude Code from the verified cheat sheets + the owner's cards (units: tort = the owner's Units 1-8; contract = textbook ch 1-8;
  criminal = textbook ch 2-6, 9-15 as Units 1-12), statutes checked on legislation.gov.uk. Keep item ids stable when editing
  (ticks are keyed by them). TICKS = `bpticks/<cheat id>` {id, t:{itemId: true|false}, at}: merge `update`, and only if the doc
  is missing (`get` says so) a `set` — never overwrite ticks; queued and retried every 4 s; live via a `bpticks` collection snapshot
  (`ckt` message keeps ticks not yet saved). Messages: app → frame 'ck' {list, ticks}, 'ckt', 'cksaved', 'ckerr', 'flush'; frame →
  app 'tick' {t}, 'flushed'. Test hooks `window.__bpck`. Mock flags `__failSets` (bpboard sets fail), `__sampleDelay`.
  Test: tests/bpcheck.js (laptop + phone; made-up list).
  CORRECTION (16 Dec): the tort sheet said Harrison v Michelin was "not liable"; the employer WAS liable (larking about while doing
  the job). Fixed on the sheet (html + new PDF asset) and in the checklist.
- J.U.R.I.S. KNOWLEDGE HUB (`src/js_juris.js`, MAIN edition only, `jrOn`). "Judicial Understanding & Recall Intelligence
  System": toolbar "🧠 J.U.R.I.S." opens full-screen `#jrRoot`. V1 (15 Dec) was a 2D force-graph "spider-web brain"; the owner
  hated the shaking. V2 (owner, 15 Dec: "make the bubbles planets … the most high-definition cool looking 3D graphics … realistic
  … creative planet names based on the topic … alive, things moving between the planets along lines … a galaxy out of a sci-fi
  movie … fiddly clicking through loads of bubbles … a creative way of clearly and concisely bullet-pointing the information"):
  A GALAXY drawn with raw WebGL (no library, works offline): `#jrCanvas` = per-pixel shaders (`JR_FS_BG` nebula + parallax stars
  + module glows; `JR_FS_SUN` plasma suns; `JR_FS_PLANET` 10 procedural biomes `JR_BIOMES` with day/night lit from its sun,
  clouds, city lights, atmosphere, rings) on billboards; `#jrOver` (2D) draws hyperlanes, ships moving along them, labels (greedy,
  never overlapping), the core HUD. No WebGL (or `window.__jrNoGL`) → `jrFallbackDraw`. Slow chips: `jr.gq` steps the GL
  resolution down (never up) when frames average > 42 ms. Layout is deterministic (`jrLayout`): the core, each MODULE = a sun
  (star system), each AREA (topic before " – ") = a planet on orbit rings, each TOPIC = a moon (only around the focused planet).
  NOTHING SHAKES: planets stand still (only their surfaces spin); a grabbed planet springs home and snaps to exactly 0.
  NAMES (owner, 15 Dec: invented planet names "just confusing"): every planet is labelled with its topic's own name
  (`look.name = A.name`, wrapped to 2 lines by `jrWrap`) + "n cards"; `JR_THEMES` only picks the look (biome). The old
  "JURIS PLANET NAMES" call and `jrmeta/planets` are gone (an old doc there is simply unused). SPACING (owner: "more spread
  out and better formatted"): orbits from 340, +230 each, ~270 per planet; roomier console CSS. UI (two clicks to any card): click a planet → its console lists EVERY topic
  and card (`<details>` per topic, a filter box, 🎯 Test me); ☰ star map drawer (`#jrMap`: systems → planets → topics → cards);
  `/` search over planets, topics and cards; breadcrumbs; Esc steps back. BRIEFINGS (`jrBriefHTML`): THE GIST, KEY POINTS / THE
  PRINCIPLE / WHAT IT SAYS as labelled bullets, WHAT HAPPENED (cases), EXAM MOVE. First the card's own sentences word for word
  (`jrQuickBrief`), then "JURIS BRIEFING" (quick tier, a batch of the card + up to 5 siblings; HARD RULES: only the card) →
  "JURIS BRIEFING CHECK" (default tier, strict; fixes + missing points applied) → local guard (`jrBriefClean`: words clipped, a
  line naming an "X v Y" case or a section/article number not on the card is dropped) → saved `jrbrief/<id>` with `sig` (a changed
  card re-briefs) and `checked: true` (or localStorage `lawRevisionApp.v1.jrbriefs`). A failed check = shown "not double-checked
  yet", not saved. "📄 Full card" always shows the card verbatim. Test me (hide → Reveal → Knew/Partly/Didn't → `memoryFlash`),
  Prev/Next, Connected chips, read-aloud with the Claude `tts` capability only (never the device voice), memory-scan tint
  (`cardWeakness`), 🎲 surprise, idle whispers. MOTION (owner, 15 Dec: "fix the animations when clicking so everything flows
  better"): the 12 random screen transitions were REMOVED. Every move is one smooth camera flight (`jrFlyStart`/`jrFlyStep`,
  `jr.tw`: ease in-out; a long hop pulls back to show both ends, then glides in, 0.65-1.5 s) started by `jrFrameBox`; the panel
  has one calm transition (`jrPanelShow`: old contents fade, new rise in with a small stagger; `jrPanelHide`). No scrambled
  names. Test hooks (only when `window.__jrTest`): `__jr`, `__jrW2S`, `__jrHit`, `__jrClick`, `__jrCards`, `__jrGo`
  {planet, card, home}. Mock flags `__jrBadCase`, `__jrCheckFail`.
  Test: tests/juris.js (WebGL and fallback; SwiftShader is slow, so the run takes ~2-3 min).
- Explainer videos (`src/js_video.js` player/script/storage, `src/js_vdart.js` drawing): an ELI5 animated "video" on a topic (cards with
  that topic) or a typed concept (best-matching cards, max 40). ONE `sample.json` call (modelTier default) writes the whole script:
  scenes of kind title / hypo / principle / steps / case / roundup / compare / quiz / apply / recap, each with spoken `narration`, a short
  `heading`, `cards` ids and a `visual` spec (fixed icon list; characters carry a `mood`). The prompt asks for a calm, warm tutor
  (signposting, check-ins), every principle in layers (rule, analogy, why, when, sum-up) and every case as a full story; Refresher vs
  Full lesson (adds quiz check-ins). Art is drawn by the page as SVG in six styles (`VD_STYLES`: whiteboard, watercolour, papercraft,
  anime (chibi characters), retro print (halftone + misregistration), chalkboard), switchable while watching for free; style + pace are
  remembered in localStorage `lawRevisionApp.v1.videoPrefs`. Voice = the platform `tts` capability ONLY (natural Claude voice); each
  scene is spoken in short "breaths" (`vdChunks`, ≤260 chars, line ids `s<i>_<j>`; `onLine` on `_0` switches scene), default pace 0.85.
  The voice is FED A SCENE OR TWO AT A TIME (`speak` then `add`, topped up by `vd.ttsFeed` as scenes start): one whole long video in
  a single call exceeds the voice allowance and is refused whole ("voice stopped unexpectedly"). Any other voice failure falls back
  to captions (`vdCaptionsFrom`). Length budgets in the prompt (quiz scenes NOT counted): Refresher 550-750 words (~4-5 min),
  Full lesson 1,250-1,550 (≤12 min). `vdTeachSecs` measures the script at the 0.85 pace; if it's over `vdLimit` (12 / 6 min) ONE
  follow-up request (`vdShortenPrompt`, "EXPLAINER VIDEO SHORTEN") tightens it, keeping card ids, case names and quiz scenes.
  Quiz check-ins (Refresher 1, Full lesson 2-3) are INTERACTIVE: `visual` = {question, options, answer (index), explain}, applying the
  law to the made-up example. Playback stops after the next quiz scene (`vd.stopAt`, `vdSegmentEnd`), `vdAsk` shows the options
  under the picture, marks the answer, reads `explain` aloud, and Continue plays on. Ignore tts idle reasons 'replaced'/'stopped'
  (the app's own); never use a time-based guard for that (it swallowed real "completed" events).
  Script prompt = an expert lecturer persona with a teaching arc (hook → big picture → intuition → rule → cases as evidence of
  reasoning → edges/misconceptions → apply → takeaway), a "plan" field filled first, and STAY ON TOPIC with an "offTopic" id list
  (off-topic cards are left out of coverage and shown as "N off-topic cards left out"). Concept search (`vdConceptCards`) ignores
  filler words (`VD_FILLER`: "act", "law", "case"… — "misrepresentation act" used to pull in the Parliament Acts), stems words, needs
  every real word to match and keeps to the dominant topics; the form lists the cards with tick boxes (`vd.excluded`).
  Paces: Slow 0.7 / Tutor 0.78 (default) / Relaxed 0.88 / Brisk 1; breaths ≤170 chars. DRAWING FOLLOWS THE VOICE: `vdBeats` splits a
  scene's drawing order into one part per breath; only part 0 starts, `vdBeat(n)` runs part n when breath n starts (tts onLine
  `s<i>_<n>`, phone voice line start, or timers in captions mode), so pausing the voice stops the drawing (plus the `.paused` CSS).
  Platform pause/resume (onState paused/speaking) is mirrored into `vd.paused`. Extra kinds: diagram (flow/cycle/hub), scales,
  timeline, venn; case panels can hold a character with a mood and a speech bubble; principle `key` words on a highlighted tag.
  Chat bar (`src/js_vdchat.js`): "Search my cards" is free and local (`vdSearch`: stemmed tokens over all cards, name/topic weighted,
  video and scene cards boosted); "Explain it to me" = ONE quick-tier request with the question, the current narration and only
  those cards ("VIDEO TUTOR QUESTION"), optional read-aloud.
  No tts (Safari, mobile apps, outside-org viewers, offline copy) → a clear note and captions with timed auto-advance. The owner
  explicitly does NOT want the device/browser voice. Coverage check (free, local, `vdCoverage`): every card must appear — a case only
  counts if its name is said or shown; missing ones get scenes built from the card's facts/rule/exam use (`auto`), before the recap;
  "X v Y" names not in the library are flagged (`warn`). Stored as `video/<id>` or browser key `lawRevisionApp.v1.videos`; in backups.
- Phone voice (`src/js_pvoice.js`): where the Claude `tts` voice isn't offered (iPhone, Safari, phone apps), the owner can switch on a
  natural neural voice that runs ON THE DEVICE: Kokoro-82M int8 (Apache-2.0) via onnxruntime-web 1.20.1 (wasm, 1 thread) + phonemizer
  (eSpeak NG) in a blob module worker. The artifact CSP only lets the page fetch from its OWN address (connect-src 'self' blob:), so the
  model is published next to the page under `tts/` as files < 15 MB (`kokoro-int8-0..6.wasm`, `ort-wasm-1.20.1.wasm`, `voice-*.wasm` — the host only serves certain types, so data goes as .wasm;
  `manifest.json` with the phoneme vocab) — built by `scripts/make_phone_voice.py` into `libs/phone-voice` (never committed; ~105 MB;
  published in two Artifact publishes because one publish is capped at 64 MB; later page-only publishes keep them). The engine scripts
  load from jsDelivr (script-src allows it); the wasm binary is handed over as `wasmBinary`. Download kept in Cache Storage; made audio
  in IndexedDB `lr-phone-voice` per video/line/voice/pace; `pvPrepare` makes the whole video's voice in the background (priority from
  the current scene). Voices: Emma / George (British), Heart (American). Test: `tests/pvoice.js` (serves the app on https with the
  real CSP). The device's built-in voice is still never used.
- Podcasts — "Ratio FM" (`src/js_podcast.js` script/storage/player, `src/js_pcaudio.js` sound desk): "Extra Time with Jess & Marcus", a
  sports-radio talk show on a topic or concept (same card choice as videos: `vdTopics`/`vdConceptCards`). ONE `sample.json` call
  ("RADIO PODCAST SCRIPT", modelTier default) writes `segments` of kind cold / welcome / explain / tactics (football analogy, each
  step = one element) / live (cross to a reporter at a ground named after a leading case; `roar` lines) / case / phonein (`caller`)
  / var / quickfire (`pause` secs) / fulltime / outro; cast keys jess, marcus, dave, stuart, priya, caller (`PC_CAST`). Same accuracy
  rules as videos. Word budget by card count (`pcWords`: quick 900-1,300, full 1,700-2,700). The page adds the `ident` (theme +
  station ident) after the cold open, and `pcCoverage` adds "From the Notebook" (built from the cards) for anything missed and flags
  unknown "X v Y" names. Stored as `podcast/<id>` (script only) or `lawRevisionApp.v1.podcasts`; in backups.
  RECORDING: Kokoro on the device (pvSay with noStore, cast voices in `PV_CAST`, served from tts/ via `manifest-v2.json`), each
  sentence trimmed of silence (`pcTrim`), then each segment mixed in an OfflineAudioContext at 24 kHz (`pcMixSegment`: procedural
  theme/bed/stings/whistles/crowd, phone/ground EQ on reporters and callers, music ducking, compressor, ~-17 LUFS) and encoded to MP3
  (lamejs 1.2.1 from jsDelivr, 64 kbps CBR mono; WAV if it can't load). Segments play as they're made; the whole-episode file
  (joined MP3s) is kept in IndexedDB `lr-podcasts` (`ep:<pcSig>`; changing a voice re-records) and played in one <audio> (lock
  screen + MediaSession controls, chapters, ±15/30 s, speed, transcript follow-along, "Save audio", mini player when closed).
  SPEED: js_pvoice runs a POOL of Kokoro workers (`pvPoolSize`: cores-1, max 3; max 2 on phones; `window.__pvPool` overrides in tests)
  and the podcast asks for the next two segments' voices while mixing the current one (`pcSegClips`/`rec.clips`): a 133 s test
  episode records in ~110 s in the 4-core test container (was 265 s with one worker).
  NATURAL CHAT (owner chose free on-device voices over paid ElevenLabs, which needs an outside helper because the CSP blocks it):
  lines carry `over` (cuts in ~0.3 s early), `under` ("Mm-hm" said quietly mid-line, ≤40 chars, doesn't advance time) and `tone`
  (up ×1.07 / calm ×0.94 pace); pauses vary (seeded per segment); studio voices get warmth/presence EQ, compression and a small room.
  Kokoro cannot laugh: laughter is written as words ("Ha!"). Optional "Claude studio voices (live)" engine reads it with
  the tts capability (per-role voice picker; stings via WebAudio). Test: `tests/podcast.js` (real voices; PC_OUT=file saves the mp3).
- STUDIO (human-sounding podcasts, owner's choice after trying free voices): Google Gemini dialogue voices via Google Cloud
  Text-to-Speech (`texttospeech.googleapis.com`, models gemini-2.5-pro-tts / gemini-2.5-flash-tts, multi-speaker: both hosts in ONE
  request, like NotebookLM). The CSP stops the page calling Google, so episodes are recorded OUTSIDE the page by
  `scripts/studio_podcast.js` (curl to Google through the cloud environment's proxy → each segment mixed with js_pcaudio.js in headless
  Chromium → MP3 96 kbps + `<mp3>.json` {durs, times}). Auth: the `law-conversion-course` cloud environment has an OAuth 2.0 JWT bearer
  network secret (service account claude-podcast@gen-lang-client-0689305156, scope cloud-platform, roles Service Usage Consumer +
  Vertex AI User) for texttospeech.googleapis.com; billing = Google Cloud free trial.
  GOOGLE RETIREMENT (email, Dec 2026): the 2.5 voices stop on 15 June 2027 (from 28 Jan 2027 blocked for projects unused 90
  days). Replacements gemini-3.8-flash-tts / -lite-tts are on Vertex AI only (aiplatform.googleapis.com generateContent; a second
  JWT secret for that host was added 10 Dec 2026). The recorder has the route (`ENGINES` pro38/flash38, `--model pro38`; tests/
  studio.js covers it with the stand-in) but 'pro'/'flash' STAY on 2.5 until: (1) the owner upgrades from the free trial — Google
  refuses 3.8 with 403 "eligible paid billing account"; (2) the prompt layout is fixed: in the one real test 3.8 read the
  director's notes aloud. Check seconds of audio against the words before switching. NEVER record a whole episode twice to
  compare models (owner: it doubles the cost); at most a very short clip, and only if the owner agrees. Google has no 3.x Pro TTS
  (checked 10 Dec 2026: 3.8/3.5/3.1/3 pro-tts all 404); the owner wants Pro, so keep 2.5 pro until 15 June 2027 unless they decide. (The free AI Studio key route is impossible:
  network secrets can't send x-goog-api-key and the Gemini API refuses service accounts.)
  Flow: owner's app (`pcStudioOn`: main edition + cloud db only) queues new episodes as `studio: {status: 'queued', model}`
  (`pc.studioModel`, prefs `studio`: pro default / flash / off) and fires the scheduled task "Ratio FM studio"
  (trig_01H31C1DMzUm2bn3UKmkB2kw, fresh session per fire, env law-conversion-course) via the `mcp` capability → Claude Code Remote
  `fire_trigger` (`pcStudioPoke`). That session follows `scripts/STUDIO.md`: status recording → render → upload the MP3 as an artifact
  ASSET (page declares `assets`) → `studio: {status: 'ready', url, durs, times, seconds, model, at}`. The app's snapshot picks it up
  (`pcStudioLoad`: fetch once, cached in IndexedDB `lr-podcasts` 'studio:<url>'). Script lines may start with cues like [laughing],
  [sigh], [uhm], [short pause] (performed by Google; stripped by `pcSay` for Kokoro, Claude tts and the transcript).
  CUT-OFF WORDS (owner reported): trimming is by 10 ms loudness windows relative to the clip's peak with ~0.3 s kept after the last
  sound (`trim` in the recorder, `pcTrim` in the app) — the old sample-threshold trim clipped soft word endings. Google also stops early
  quite often: every request ends on a pause cue ([short pause] → [medium] → [long] on retakes) and `cutShort` (last 60 ms within 26 dB
  of the speech peak) asks again, up to twice (~6 of 14 blocks get retaken, +30-40% Google cost); then a 25 ms fade. 'over' lines no
  longer overlap the previous line's last word. STUDIO_DEBUG=1 prints what each trim removed.
  SPEED (owner: 15-20 min was too long, but not at the cost of quality): the recorder asks Google for 8 blocks at once
  (`STUDIO_WORKERS`, longest first; 429s back off) and mixes each segment on one of two headless pages as soon as its own voices are in,
  while the rest are still being made. Same requests, retakes, pace and mix. A 19-min episode: 387 s → 297 s (was 4 at once, mix after).
  The rest of the wait is Claude writing the script in the app (plus research and the fact-check for exam questions).
  SPEED 2 (owner, 9 Dec: "still takes like 15 mins"): the 8 Dec run took 16 min because ONE Google 502 page (HTML, not JSON)
  rejected the whole recording, twice (8 min lost), then the session patched the script and dropped to 4 workers. Now `curlJSON`
  never rejects: HTML/5xx/no reply/no audio → retried in `take` (3,6,12,20… s, 8 tries); only real errors (4xx) fail. Spare takes:
  each block still gets at most 3 takes (MAX_TAKES, same cue ladder), but once every block has started, idle workers start the
  next take of a LONG block still waiting (≥ STUDIO_SPARE_MIN 700 chars) and the first good take wins, so a long block that stops
  mid-word twice no longer costs three takes in a row. Finished voices are cached on disk (STUDIO_CACHE, /tmp/studio-cache,
  keyed by the exact request) so a rerun after a failure only asks for what's missing. STUDIO.md & friends' docs: rerun once,
  never edit the recorder or lower STUDIO_WORKERS. Test: tests/studio.js with tests/fakegoogle.js (STUDIO_CURL) — no Google use.
  VOICES (owner): every request carries who each speaker is (`WHO`: Marcus is ALWAYS a British London accent, never American; Jess
  London; Dave northern; Stuart Midlands; Priya London) and the pace (`PACE`: natural, steady radio pace, ~165 wpm, neither rushed nor
  slow; no "unhurried"). `wpm` measures each recording's speaking rate (see PACE below).
  CONSISTENT VOICES (owner): a block = one request = up to two speakers WHATEVER their place, so a live cross (host + reporter) or a
  phone-in (host + caller) is recorded in ONE go (the reporter's voice no longer changes after the host's question). `splitAt` then cuts
  the recording after hand-overs, quiz pauses and roars, in the silence nearest each line's expected end (by its share of the words),
  so reporters still get the ground EQ/crowd. The prompt keeps ONE host talking to the reporter for the whole cross.
  PACE is evened out in BOTH directions: each recording is moved into 155-178 wpm (target 165; ×0.8-×1.3 atempo, was ×1.18).
  SLOW INTROS (owner: the cold open was "REALLY slow", ~133 wpm): the cold mood used to say "Dramatic", and wpm() ignores pauses
  over 0.35 s, so long dramatic pauses passed. Now the cold/case moods ask for normal radio pace with no long pauses, and `squeeze`
  shortens any silence over 0.6 s inside a recording to 0.4 s BEFORE the pace check (quiz pauses/roars are added by the mixer, unaffected).
  SCRIPT RULES (owner): football analogies must be real football/match-day situations mapped logically onto the law (list in the
  prompt), the crowd only reacts to football moments, commentary never announces it's made up (only flags when facts ARE a real case),
  every line a finished sentence, and VAR is always spoken "V-A-R" (`pcSpell` in the app, `clean` in the recorder).
  Capabilities on the main artifact now: sample, tts, db (owner rule), downloads, assets, mcp (Claude Code Remote: fire_trigger).
- SHARING EPISODES WITH FRIENDS (`src/js_pcshare.js`; owner: "send my own podcasts to friends … listen straight away"):
  main app "📤 Share" (list + player, `pcShareOn` = main + cloud) → `podshare/<podId>` {podId, title, note, status queued|sent|
  failed|unshare|removed, at, sentAt, friendsUrl} + `pcStudioPoke(why)`. The page can't reach the friends' artifact, so the studio
  (STUDIO.md step 7 "Shares", trigger prompt updated) copies the recording (Artifact publish asset `from_url` + `asset_ids`:
  verified it works between the two artifacts) and writes FRIENDS `sharedpods/<podId>` (the episode, cardIds [], studio.url =
  the copy, from, note, sharedAt). No studio recording yet → it is queued for the studio first. Friends' edition
  (`pcInboxStart`, raw db, works for view-only friends too): "📨 From Josh" at the top of Ratio FM, a one-time pop-up with
  "▶ Listen now" (localStorage `lawRevisionApp.v1.pcInbox` {told, opened}), plays at once; no studio/share/delete on shared
  episodes. Friends' capabilities add rule {path: "sharedpods", read: "view", write: "owner"}. "Copy a message to send them"
  gives a ready text with the friends' link. Test: tests/pcshare.js.
  TWO WAYS (owner, 10 Dec: one friend's podcast must NOT go to everyone; "send them a way to access it personally", e.g.
  WhatsApp): Share first asks "📲 Send to one person" / "👥 Add for all my friends" (`pc.shareMode` '' | 'one' | 'all').
  'one' writes NOTHING: `pcShareFileFor` fetches the studio recording (IndexedDB 'studio:<url>' or /_blob/) — or this device's
  finished recording — as soon as it's chosen (share needs the tap's activation), as File "Ratio FM – <title>.m4a" audio/mp4
  (mp3 if it is one); `pcShareOne` → navigator.share({files, text}) (phone share sheet → WhatsApp), else (no share sheet in the
  artifact frame, or refused) `pcShareSaveFile`: downloads.save + steps for WhatsApp (＋/📎 → Document) + a wa.me link with the
  message. No recording → "Record it with the studio voices". 'sent' episodes offer "📲 Also send to one person".
  Asset store: 1 GB per artifact (~15 MB per 20-min episode at 96 kbps ≈ 65 episodes). Ratio FM's list shows a storage meter
  (`pcStorage`: assets.list().usage); deleting an episode deletes its /_blob/ recording too. Uploads must be video/mp4 (MP3 refused).
  "This device" line (`pcDevice`): sizes of IndexedDB lr-podcasts + lr-phone-voice and Cache Storage lr-phone-voice-v1 (Kokoro ~103 MB),
  plus navigator.storage.estimate(); "Clear downloads" (`pcClearDevice`) deletes only those three — never the library or friends' KV database.
  PHONE-IN (owner asked): "📞 Call the show" in the player writes `podcall/<id>` {podcastId, question, seg, pos, at, status} as
  "Josh from London" (`PC_CALLER`) and pokes the studio. STUDIO.md step 5 answers calls FIRST: the helper reads the episode + the owner's
  cards, writes a 45-120 s Jess/Marcus answer (hosts read the question out), VERIFIES every legal point online (WebSearch/WebFetch on
  legislation.gov.uk, BAILII, Find Case Law, judiciary/UKSC, reputable law schools) without mentioning it on air — the owner's explicit
  exception to the cards-only rule, for calls only — records it as one kind 'call' segment (phone ring sting) and sets
  {status: 'ready', url, dur, lines}. The app (`podcall` onSnapshot) plays it at the next segment break (`pc.callNext` in pcTick):
  pauses the show, plays the call in its own <audio>, resumes. The call can be PAUSED like the show (owner asked):
  "Pause call"/"End call" in the call row, and the main play/pause button, space bar, mini player and lock screen act on the call
  while it's on air (`pcCallToggle`, `pcCallEnd`). "＋ New episode" sits at the top of the episode list (`.pc-newtop`, sticky). Calls are listed under the episode with "Play my call".
  YOUR TURN CHECK-INS (owner: "quiz me as I go through… 30 seconds… the hosts should stop talking"): the script prompt adds kinds
  'check' (a host asks ONE question, `quiz` {q, a = model answer from the cards, cards}) and 'reveal' (straight after: the hosts give the
  answer); quick 2, full 3-4, each right after what it tests. The player stops at the end of a check (`pcTick`/'ended' → `pcQuizStop`;
  Claude live voices wait in `pcLivePlay`), shows `#pcQuiz` (30 s clock `PC_QUIZ_SECS`, Enter/Submit, Skip; the window reopens if you
  were on the mini player), then plays on into the reveal while "PODCAST CHECK-IN MARK" (quick tier, ONLY the model answer + your cards)
  marks it (knew/partly/missed → `memoryFlash` per card; no Claude → mark yourself). "Quiz me as I listen" (prefs `quiz`) turns stopping
  off. Exam-question fact-checks also check each model answer (line `s.l99`). Only NEW episodes have check-ins.
  LIVE VENUES (owner: "realistic noises… like they are actually reporting live"): each theme has a `venue` (stadium, track, arena,
  kitchen, mission, villa, theatre, wild) and `pcCrowd` builds its background (stadium: murmur, claps, distant shouts, drum; track: cars
  flying past with Doppler; arena: PA thump, air horn; kitchen clatter; mission beeps; villa cicadas; theatre applause; wild: wind, birds,
  a growl for a roar). COMMENTARY BUILDS: reporter lines carry `hype` 1-3; the background and the voice swell under them
  (`hypes` [[from, to, level]] per studio clip), the on-device voice speeds up a little, and the studio sends Google `[excited]` /
  `[shouting]` cues (tested: performed, not read out; ~+1 dB) plus a "commentary builds" note in the request.
  MARCUS'S ENERGY (owner: he sometimes sounded bored): the script prompt and the studio's `WHO`/`STYLE` say both hosts, Marcus above all,
  are high-energy on every line; Marcus never gets "tone": "calm". (The player's position update and the quiz clock tick were both
  called `pcTick`; the tick is now `pcClock`, so the quickfire clock is heard in on-device recordings again.)
- Revision checklists (`src/js_checklist.js`, MAIN edition only — owner asked, not in the friends' version): the owner's own checklists
  (e.g. "Criminal Law Oral Assessment: Revision Checklist", copied from their Claude Docs doc) stored privately as `checklist/<id>`
  {title, source, module, blocks: h / p / q (question line) / c (tick item {id, x, sub}) / tbl (rows {id, a, b}), ticks: {id: bool}}.
  The CONTENT is the owner's notes: put it in the database, never in this public repo. Sidebar "✅ Revision checklists": progress
  per checklist and section, priority filter ([Almost certain]/[Likely]/[Curveball] at the start of an item or its question),
  "Hide ticked", "Untick all". Ticks are merge-written in batches (false = unticked; the page db can't delete a field). In backups.
  Test: tests/checklist.js (made-up data).
- Past quizzes (`src/js_quizlog.js`, both editions): every SBAQ quiz (practice, timed exam, mistakes practice, Today's
  session) is kept as `quizlog/<id>` in claude.ai, or `lawRevisionApp.v1.quizlog` in this browser (last 60). Saved as you
  answer (debounced), when a timed exam is submitted and when results show, so closing part-way loses nothing. Each record
  keeps the mark, mode, time used, topics and EVERY question (scenario, options, your answer — null = not answered —, best
  answer, explanation, cards, mistakeId). "📚 Past quizzes" in the quiz window: list (newest first) → one quiz with per-topic
  marks, then ALL its questions in two groups (owner: "always store all of the questions"): "To go over" (wrong or not
  answered, open) first, then "Got right" (a collapsed group). Reuses `reviewItemHTML`. "Practise these mistakes", Delete. In backups (`quizlog`).
  The owner's 27/30 tort exam of 8 Dec 2026 was saved before this existed: its record (`partial: true`, with a `note`) holds
  the mark, topics and the 3 wrong questions recovered from `mistakes/`; the 27 right ones were never stored.
  Tests: tests/quizlog.js, and the end of tests/quiztest.js.
- PAST MOCK EXAMS (`src/js_mocklog.js`, both editions; owner, 15 Dec: "make sure any mock exams I do and the feedback I get
  from them is stored … so they don't get lost", like Past quizzes). Before this, the problem-question answer lived only in
  this browser's view settings (`settings.mock.answer`) and the marking feedback was NEVER kept. Now each attempt is
  `mocklog/<id>` in claude.ai (friends: their private area) or `lawRevisionApp.v1.mocklog` (last 60): {title, module, topic,
  text (question), issues, keywords, cardIds, scenarioId, answer, words, note, marks[{at, text, mark (parsed "xx/100"),
  status done|partial|pasted}]}. `settings.mock.logId` ties the box to its record. Saved as you type (1.5 s debounce), on
  close, before a new question replaces it (`confirmClearAnswer`), and when "Grade my answer" is pressed; the feedback is
  added when it arrives (a stop/error keeps what came back as 'partial'). Marking again ADDS an entry, never overwrites.
  RESCUE (`mocklogRescue`): on first load, a draft waiting in `settings.mock` with no logId is saved once with a note (this
  is how the owner's Brannock Ltd / Priya & Tom answer got in; its earlier feedback was never stored). "📚 Past mock exams"
  in the mock window (`#mocklogModal`): list (mark, band, words) → one attempt (question, issues, answer, every feedback)
  with "✓ Mark it now/again", "📋 Add feedback I copied", "✎ Carry on with it", Delete. In backups (`mocklog`). Test: tests/mocklog.js.
- SORT IT (`src/js_sort.js`, MAIN edition only — owner asked, not in the friends' version; `sortOn`): quick-fire categorising
  game (owner: "difficult to identify what term/principle is applicable to a certain situation … like a sorting game … all of my
  modules"). Toolbar "🗂 Sort it" → module + topics + optional distinction ("pure v consequential economic loss") + items 10-40 +
  clock (fast 8 s / steady 14 s / none). "SORTING GAME" (default tier, ≤45 cards via entryNotes, typed-distinction cards first)
  writes 1-3 sorts {title, question, cats 2-4} the CARDS define + items {sort, text ≤22 words, cat, why ≤25 words, cards};
  "SORTING GAME CHECK" (separate strict pass) lists bad items → dropped (and any with no real card id); <4 left = no game.
  Play: tap or keys 1-4, right → auto-next 1.1 s, wrong/timeout → right category + why + card tags, Enter/Next. Each answer →
  `memoryFlash(card, 1|0)`; a round → memorySession('flash'). Results: score, best run, misses ("Replay the N I missed"),
  "Play this set again". Sets saved as `sortset/<id>` {title, module, topics, focus, sorts, items, dropped, createdAt, plays[≤20]}
  (or localStorage `lawRevisionApp.v1.sortsets`); replaying is free. Not in backups. Test: tests/sort.js.
  V2 (owner, 11 Dec: rounds ignored the ticked topics and always said "from 45 cards" — the cap took the first 45 cards in
  library order, and a typed focus padded with unrelated cards; wants "endless possibilities" and umbrella topics):
  `sortTopicGroups` groups topics by the part before " – " (apostrophes normalised): tick a whole AREA (`data-sogroup`, e.g.
  Theft = all 6 parts) or open "Pick parts". `sortCards(cfg)`: ONLY the chosen topics, ≤40 cards spread round-robin across
  them, random each round, least-used cards first (`soUsage` over saved sets); nothing ticked + typed focus → the topics whose
  NAMES match most of the words ("s20" → s 20 topic, "dishonesty in theft" → Theft – Dishonesty), else matching cards only.
  "Kind of round" (`so.style`, SO_STYLES: which one / does it count / what's missing / liable or not / defence or remedy /
  which case is it like; default 🎲 mix = 2-3 at random), 2-5 categories, random scene settings, earlier items on those cards
  listed as "do not repeat", prompt + check both name the chosen topics and reject off-topic items; cards are sent as
  `[id] (topic: …)`. ENDLESS: halfway through a fresh round `sortPrefetch` writes the next one (same `set.cfg`), and
  "✦ Next round" plays it at once (or writes one). Saved rounds are under a collapsed "Your earlier rounds".
  V3 (owner, 12 Dec: asked for 25 and got 4 — the check dropped 20 and nothing topped it up; wants up to 40 items, to press
  Next themselves even when right, and EVERY card of a topic used — Product Liability has 62): items 10-40; no auto-advance
  (✓ shows why + card tags, Next/Enter). `sortCards` returns ALL chosen cards, least-tested first; `sortWrite` splits them
  into parts of ≤30 (`SO_PART`; tests shrink it with window.__soPart), as many parts as the items allow (≥4 each), ≤3
  written at once (`soWritePart` = write + check), each asked for ~1.3× its share; then up to 4 top-ups from cards with no
  item yet (earlier items listed to avoid) until the round has n. Check is calibrated (fail only wrong/arguable/off-topic/
  law not on cards) and can FIX a bad "why" instead of dropping; card ids are matched case-insensitively.
  SPEED (owner, 15 Dec: "takes way too long … more than 15 questions … a lot quicker … do not compromise quality"): a round is
  written in BATCHES of ≤ `SO_PER` 8 items (`soPer`, tests: window.__soPer), up to `SO_LANES` 6 at once, each written + checked
  by the same strict check as soon as it lands (`run` in sortWrite). When cards are few, batches share the cards but each gets
  a "lead" list (prompt: "one batch of a bigger round … base your items on THESE cards") so they don't overlap; `soSame`
  drops near-identical items (word overlap ≥ 0.8). Top-ups also run as parallel batches (≤ 4 rounds). `onPart(set)` fires
  per checked batch: `sortMake` starts the game once `SO_START` 6 items are in (`set.loading` true), `sortGrow` slots later
  items in at random among those still to come, and reaching the end early shows "The next questions are being checked…"
  (`run.wait`) until more arrive. The set is saved when complete. Untested cards are
  marked ★ in the prompt. Drop reasons are kept (`reasons`) and listed under the results. Coverage: "tested on X of Y"
  (setup) and a bar on the results (`soCoverage`: cards in rounds that were played).
  CASE QUESTIONS (owner, 14 Dec: "stop asking which case is relevant to an issue" for Contract and ELS; much rarer for Criminal
  and Tort): `SO_CASES` contract/els 'never' (option hidden, saved 'caselike' → mix), criminal/tort 'rare' (mix adds it only
  `SO_CASE_RARE` 12% of calls; choosing it yourself still works); other modules as before (50%). Rounds without it tell Claude
  "NO CASE-MATCHING", and `soDropCaseSorts` removes any classification whose categories are case names (" v ", "Re ", "R (")
  or that asks "which case" (top-ups refill). Tests fix the roll with window.__soCaseRnd; mock flag __sortCaseSort.
- PAST PAPERS (`src/js_papers.js`, both editions; owner, 17 Dec: "put them into the law revision app … its own section like
  JURIS, the quick tests, sort it"): toolbar "📜 Past papers" → `#ppModal`. The CONTENT is the hub's own practice papers in
  `law-conversion-hub/past-papers/<module>/` (README + paper-N/1-advance-documentation, 2-question-paper, 3-mark-scheme .md;
  written by Claude Code, quotes verified, labelled not official ULaw). `src/make_papers.py` (run by build.py) turns them into
  `src/papers_data.js` (`PP_DATA` {modules[{key, label, readme, papers[{n, map (Part A/B1/B2 cells of the README's paper map),
  ad, qp, qpTail, ms}]}], sched}); the question paper's Schedule (which repeats the pre-reading) is stored as head + tail and
  `ppQuestionPaper` puts the pre-reading back (demoted headings), checked byte for byte at build time. Edit papers in the hub,
  never in papers_data.js. Add a module by adding it to `MODULES` in make_papers.py. Shown with a small escaped Markdown
  renderer (`ppMd`: headings with ids, lists (nested by indent), tables, blockquotes, hr, bold/italic/code, links: paper files
  → that paper's tab, README#anchor → the guide, https → new tab, others plain text). NOTHING goes to Claude or the database:
  per paper (localStorage `lawRevisionApp.v1.pastpapers` {"tort-N": {a, b, bq B1|B2, started, since, used, finished, toldUp,
  marks[{at, a /60, b /40, bq, words}] (last 20)}}) — tabs Pre-reading / Question paper / Mark scheme / My answer (paper beside
  the two answer boxes, live word count vs 3,500). "⏱ Start a timed attempt": 2 h clock from timestamps (keeps running when the
  window is closed), ⏸ pause, "Time is up" toast, mark scheme LOCKED (🔒) until "✓ Finish"; then "Mark yourself" (Part A /60 +
  Part B /40 saved). A new attempt clears the answer (asks first), never the marks. Test: tests/papers.js (laptop + phone).
  Toolbar spacing is tightened between 641 and 1500 px so the extra button doesn't wrap the toolbar at 1280 px.
- ESSAY BANK (`src/js_essays.js`, both editions; owner, 17 Dec: predicted essay questions for Tort Units 1, 3, 5, 7, "at least 3
  solid points for and 3 points against … click on a particular essay question and it will drop down … for on the left in green and
  against on the right in red … in a clear sort of table structure"): toolbar "🎯 Essay bank" → `#ebModal`. CONTENT =
  `law-conversion-hub/past-papers/<module>/essay-bank.md` (Claude Code's own wording from the owner's unit checklist and cards; no
  card or textbook text copied; unverified claims left out), parsed by `essays()` in make_papers.py into `PP_DATA.modules[i].essays`
  {intro, qs[{id, unit, likely, title, q, testing, forH, fors[], agH, ags[], concl, edge, auth[]}]}. Each question is a `### n.n Title`
  (or `### X.n Title` with `**Unit:** Cross-unit (…)` → unit 'X', its own "Cross-unit" tab; owner, 19 Dec: 9 predicted questions added, 30 in all)
  block with fixed lines (Unit/Likelihood, `> question`, What it's testing, `**For — …**` + bullets, `**Against — …**` + bullets,
  A conclusion you could reach, optional `**Sharp angle:**` (amber box `.eb-edge`), Key authorities `;`-separated); the build FAILS on a bad block or fewer than 3 points a side. Edit
  the .md, never papers_data.js. UI: unit tabs, search (opens matches), Open/Close all, `<details>` per question with a two-column
  green/red grid (stacks under 760 px), conclusion, authority chips, "I could write this one" ticks (localStorage
  `lawRevisionApp.v1.essaybank`; nothing to Claude or the db). Toolbar spacing between 641 and 1500 px was tightened again (6 px
  padding, 13.5 px) so 10 buttons fit on one row at 1280 px. Test: tests/essays.js (laptop + phone).
- PROBLEM BANK (`src/js_problems.js`, both editions; owner, 31 Dec: "an array of problem questions that cover all of the topics …
  a comprehensive mark scheme with easy to read and understand bullet points"): toolbar "🧩 Problem bank" → `#pbModal`. CONTENT =
  `law-conversion-hub/past-papers/<module>/problem-bank.md` (15 tort IRAC questions P1-P15 covering Units 1-8, written by Claude Code from
  the owner's textbook + cards, statutes/judgments checked on legislation.gov.uk / Find Case Law; points beyond the textbook flagged; no
  textbook text — a 16-word overlap scan was run). `problems()` in make_papers.py parses each `### P<n>. Title` block (Units · Topics ·
  Likelihood · Time line, `> ` facts, `#### Answer plan / Mark scheme / Where answers go wrong / What if…? / Key authorities`; scheme items
  `**Heading (n marks)**` + bullets) into `PP_DATA.modules[i].problems`; the build FAILS if a block is malformed or marks ≠ 40.
  V2 (owner, 31 Dec: easy-to-read bullets, a MODEL ANSWER to see what they missed, accurate law at ULaw PGDL level): scheme items use
  Issue / Rule (one rule per sub-bullet, authority last) / Apply (For: / Against: sub-bullets) / Conclude; optional `#### Model answer`
  (after Mark scheme; ~1,300-1,700 words of exam prose) → `model`, shown as `details.pb-model` beside the student's answer (`.pb-two`,
  stacks under 760 px). Every case/statute on the owner's tort unit checklist (`bpcheck/cs-tort`) appears in the bank; each question was
  rewritten, then checked by a separate reviewer (law vs textbook + primary sources, ULaw standard, scheme = model answer).
  V3 (owner, 31 Dec: "I do mini IRACs within the IRAC for establishing the claim as a whole … realistic … 45ish minute"): every question is
  sized like a real Part B (≤400 words of facts, 2-3 claims, `**Time:** 45 minutes (about 1,400 words)`); cut claims live on as What if…
  bullets so the checklist stays covered. Mark scheme grouped by claim: a line `##### Claim 1 — A v B (tort)` sets `g` on the items after
  it (shown as `.pb-group` headers with the claim's marks); per claim "Setting up the claim (1)" → one mini-IRAC item per element →
  "Conclusion on the claim (1)". Model answers (1,200-1,450 words) follow the same order. Each question carries `sig` (crc of the item
  headings): `pbFresh` clears saved ticks when the scheme changes, so a tick never lands on a different point (scores are kept). UI: unit tabs,
  search, cards with best score; a question = facts, optional 45-min clock, answer box, "Show the mark scheme" → plan, tick-off items
  (score /40, "Save this score"), traps, what-ifs, authority chips. localStorage `lawRevisionApp.v1.problembank` {"tort-P1": {a, shown,
  ticks, scores[≤20], start}}; nothing to Claude or the db. Toolbar at 641-1500 px uses short labels (Papers / Essays / Problems,
  `.lbl-long`/`.lbl-short`) and 4 px padding so 12 buttons + the Run-in badge fit at 1280 px. Test: tests/problems.js.
- SBAQ FEEDBACK (owner, 11 Dec: feedback said "option 0-4" and mixed them up — the options are SHUFFLED after writing, so
  Claude's numbers pointed at the wrong ones): the prompt forbids letters/numbers for options and asks for "explanation" (key point,
  40-80 words) + "why" (5 beginner-level reasons in options order: why the best is right, why each wrong one is wrong + the trap).
  `cleanQuestion` keeps `why` and `qzNameOptions` turns any leftover "Option 1"/"answer B" into the option's own words;
  `shuffleOptions` moves `why` with the options. Practice feedback (`qzWhyHTML`) lists A-E with ✓/✗ and "your answer";
  `reviewItemHTML` (timed results, Past quizzes, mistakes) shows each reason under its option. Saved in quizlog + mistakes.
  Older questions have no `why` and keep their single explanation. Test: tests/quiztest.js.
- TIMED SBAQ PAUSE (owner): "⏸ Pause" by the clock (`qz.paused`): the clock stops, the scenario/question/options are NOT in the
  page until "▶ Resume" (answers, keys and Next/Submit do nothing while paused). Test: tests/quizlog.js.
- Modules: Constitutional / Administrative ('public') was merged into English Legal System ('els') at the owner's request
  (it is one module). `MODULE_ALIAS`/`modId` in `src/data.js` read anything still stored as 'public' as 'els' (cards, sources,
  notes, posters, videos, quiz levels `public|topic`, exam dates). The live library was migrated too. Don't re-add 'public'.
- Today's session (`src/js_session.js`): reviews → topic quiz → mistakes → quick test; closing a step's window ends that step
  (hook `sessionModalClosed` in `closeModal`).
- THE RUN-IN SUITE (MAIN edition only, `mxOn`; owner, 24 Dec: "level up the app … so I learn everything 100% effectively … never
  forget things"; the old card Review failed because "140 things to review in one day … is just stupid"). ONE memory per verified
  principle, shared by every tool. CORE `src/js_mastery.js` (prefix mx): lists = db `bpcheck/lexicon-contract`, `lexicon-tort`,
  `cs-criminal` (items {id, t, h headword, d definition, a authorities, x}); memory `mxmem/<list id>` {t:{id:[S,D,last,due,reps,lapses,g]}}
  + `mxmem/_days` {d:{day:[graded,right,ms,planned]}, cfg:{min}} (local: `lawRevisionApp.v1.mastery`). FSRS-style recall
  R=(1+t/9S)^-1; every due date is capped at 08:00 the day before that module's exam. DAILY SET (`mxDayPlan`): a FIXED size per day
  = minutes a day (`mxSetMinutes`, default 30) × 2 items, most at risk first, new items fed at the pace needed per module; the rest
  waits quietly and is NEVER shown as a backlog; `behind` = honest "N minutes a day would cover it". Grades only via
  `mxGrade(id, g 0-3, src)`. Shared UI: `mxStage` (full-screen, z 1500), riso tokens in `mxBaseCss`.
  "NAIL IT DOWN" `x` (owner: "stated in their clearest and most atomic level form … e.g. Hedley Byrne"): {plain, steps[], muddle,
  eg (made up), book[{t "Textbook §4.2.2.3 …", q ≤40-word quote}], more[] (verified points BEYOND the textbook), src[{t,u https}]}.
  TEXTBOOK FIRST (owner, 24 Dec: "the sources and textbook chapters i have uploaded … are what you are basing your knowledge on …
  other verified sources … to expand on those"): every d/a/x was verified online (legislation.gov.uk, Find Case Law, UKSC, judiciary)
  and then reconciled against the owner's ULaw 2026/27 textbooks + cards; the textbook wins unless a primary source post-dates it
  (1 May 2026) or a statute's text plainly differs; external-only points go in `more`. Rendered by `mxAtomHtml` / `mxBookMoreHtml`.
  Keep item ids stable (ticks and memory are keyed by them). TOOLS (each its own file, onDone once per visit):
  Run-in hub `js_runin.js` (toolbar first button, countdown tickets, Today's run chaining the tools, road to the exams, Living
  Lexicon wall + detail panel, home strip in renderToday); Define it `js_define.js` (define / elements / name it / who said it /
  mixed; Claude marking against that card only + local guard); Brain dump `js_dump.js` (timed free recall of a unit, quotes must be
  the owner's own words, `mxdump/<id>`); Spot the issues `js_spot.js` (Part A scenario with exact-quote triggers + strict check,
  `mxspot/<id>`); "How sure?" in SBAQ quizzes (`qc*` in js_quiz.js, on by default, `lawRevisionApp.v1.qcAsk`; blind spots = sure
  but wrong, first in practice; lucky guesses `memory/perf.lk`). Tests: mastery, runin, define, dump, spot, confidence.
  LEVELLING THE FIELD (owner, 25 Dec: "track the things I'm getting wrong … subtly give me more of the types of questions I'm getting
  wrong … a level playing field"): `memory/perf.wk` {key: [asked, right, lastWrongMs]} — "q:<QZ_TYPES index>" (SBAQ shape; `qt` on each
  question; a right guess isn't counted right), "d:<Define it kind>", "t:<tool>" (mxGrade's src). `wkWeakest(prefix, ids, min)` = kinds
  ≥10 points below your average (smoothed (r+3)/(n+4)). FED BACK: `qzTypeBag` puts the 2 weakest shapes in the quiz bag twice;
  `cardPriority` adds `cardWeakness` (all modes); Define it mixed gives the weakest kind every 3rd card where it fits; a principle graded
  ≤2 anywhere marks its cards (`mxCards`) wrong (`cardSlip`) so quizzes use them more; a WRONG SBAQ answer nudges the principles behind
  its cards (`mxSlipCards` → `_days.cfg.nudge` {id: ms}, 14 days, until next graded): due today / first of the new ones, same set size.
  Run-in "Levelling the field" panel (`riWeakHTML`). Test: tests/weak.js.
- SBAQ ANSWER CHECK (owner, 28 Dec: a friend's question keyed a legally wrong answer and its explanation contradicted it — "you
  cannot be getting anything wrong … absolutely no excuses"). `qzVerify` in js_quiz.js runs on every batch after cleanQuestion/giveaway
  repair: (1) "SBAQ BLIND SOLVE" (default tier) sees the cards + stem/question/options WITHOUT the key or feedback and must pick the keyed
  option, be sure, find no other defensible option, need nothing off the cards and doubt no card; (2) "SBAQ FEEDBACK CHECK" (default
  tier) sees the key + explanation + every why and rewrites any line that misstates the cards, contradicts the key, describes another
  option or names options by letter/number; keyWrong/cardsDoubt = dropped. Then `QZ_LETTER_RE` drops anything still naming options
  by letter. Failing/unchecked questions are never shown; a batch with none left writes another. Checked questions carry `checked: 2`
  (shown "✓ Answer confirmed…"; kept in quizlog and mistakes). OLDER saved questions often name options by their pre-shuffle letter:
  `qzStaleNote` warns on those unless `audited`. AUDIT 28 Dec: all 171 saved questions (quizlog + mistakes) checked against the
  textbooks by Claude Code; 65 corrected IN THE DB at the owner's request (explanation/why rewritten, `audited`, `auditNote`; 2 wrong
  keys fixed with `keyFixed`, the mistake marked resolved as the owner had been right). Mock flags `__blindDisagree`,
  `__feedbackFix`, `__feedbackKeyWrong`, `__feedbackLetters`. Test: tests/sbaqcheck.js.
