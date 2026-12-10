  /* ------------------------------------------------------------------
     RATIO FM: SHARE AN EPISODE WITH FRIENDS (owner: "send my own podcasts to friends … so they can access them easily
     and listen straight away"). The owner's app can't write into the friends' edition (a separate artifact with its own
     database and storage), so the owner's studio does the hand-over:
       owner's app  → podshare/<podcast id> {podId, title, note, status: 'queued', at}  and wakes the studio
       studio       → copies the studio recording into the friends' edition's storage and writes sharedpods/<podcast id>
                      there (the episode, the new recording url, from, note, sharedAt), then podshare → 'sent'
                      ('unshare' → it deletes sharedpods/<id> and the copy → 'removed'). scripts/STUDIO.md "Shares".
       friends      → Ratio FM shows "From Josh" at the top (rule: sharedpods readable by everyone, written by the owner),
                      a pop-up with "▶ Listen now" the first time, and the episode plays straight away (Google voices).
     Only episodes with a studio recording can be shared: one without is sent to the studio first.
     ------------------------------------------------------------------ */
  var PC_FRIENDS_URL = 'https://claude.ai/artifact/MQEG6zDGu7GzNpf1HoJUCd';
  var PC_INBOX_KEY = 'lawRevisionApp.v1.pcInbox';
  pc.shares = {}; pc.inbox = []; pc.shareOpen = false;
  function pcShareOn() { return EDITION !== 'friends' && pcStudioOn(); }
  function pcShareClean(x) {
    if (!x || typeof x !== 'object' || typeof x.podId !== 'string') return null;
    var st = ['queued', 'sent', 'failed', 'unshare', 'removed'].indexOf(x.status) === -1 ? 'failed' : x.status;
    return { podId: x.podId.slice(0, 80), title: s_(x.title, 120), note: s_(x.note, 500), status: st, at: s_(x.at, 40), sentAt: s_(x.sentAt, 40), error: s_(x.error, 300) };
  }
  function pcShareStart(db) {
    db.collection('podshare').onSnapshot(function (snap) {
      var before = pc.shares; pc.shares = {};
      snap.docs.forEach(function (d) { var s = pcShareClean(d.data()); if (s) pc.shares[s.podId] = s; });
      Object.keys(pc.shares).forEach(function (id) { var s = pc.shares[id], b = before[id]; if (b && b.status === 'queued' && s.status === 'sent') toast('“' + s.title + '” is now with your friends in Ratio FM.', { type: 'success', timeout: 6000 }); });
      if ($('#pcModal').hidden) return;
      if (pc.view === 'list') renderPodcast(); else if (pc.view === 'play') pcShareUI(true);
    }, function () { /* no sharing */ });
  }
  function pcShareMsg(p) { return 'I\'ve sent you a Ratio FM podcast: “' + p.title + '”. Open the law revision app and it\'s at the top of Ratio FM under From Josh: ' + PC_FRIENDS_URL; }
  function pcShareHTML(p) {
    if (!p || p.shared || !pcShareOn()) return '';
    var s = pc.shares[p.id], ready = pcStudioReady(p);
    if (s && s.status === 'queued') return '<div class="pc-share">📤 <b>Sending to your friends…</b> ' + (ready ? 'The studio is copying it across; it usually takes a couple of minutes.' : 'It goes as soon as its studio recording is ready.') + '</div>';
    if (s && s.status === 'unshare') return '<div class="pc-share">📤 Taking it back from your friends…</div>';
    if (s && s.status === 'sent') return '<div class="pc-share ok">📤 <b>Shared with your friends</b>' + (s.sentAt ? ' on ' + esc(new Date(s.sentAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })) : '') + '. It\'s at the top of their Ratio FM, ready to play.' +
      '<div class="pc-share-row"><button type="button" class="btn btn-sm btn-primary" data-pc="shareCopy">Copy a message to send them</button><button type="button" class="btn btn-sm btn-ghost" data-pc="shareStop">Stop sharing</button></div>' +
      '<textarea class="input pc-share-msg" id="pcShareMsg" rows="3" readonly hidden>' + esc(pcShareMsg(p)) + '</textarea></div>';
    if (pc.shareOpen) return '<div class="pc-share"><b>📤 Share with your friends</b><p class="muted">It appears at the top of Ratio FM in their version of the app, with the studio voices, and plays straight away. They get a pop-up the next time they open the app.' + (ready ? '' : ' It goes to the studio first to be recorded with Google\'s voices.') + '</p>' +
      '<label class="lbl" for="pcShareNote">Add a message <span class="muted">(optional)</span></label><textarea class="input" id="pcShareNote" rows="2" maxlength="500" placeholder="e.g. This one really helped me with occupiers\' liability!"></textarea>' +
      '<div class="pc-share-row"><button type="button" class="btn btn-sm" data-pc="shareCancel">Cancel</button><button type="button" class="btn btn-sm btn-primary" data-pc="shareSend">Send to my friends</button></div></div>';
    return '<div class="pc-share">' + (s && s.status === 'failed' ? '<span class="warn">It couldn\'t be shared' + (s.error ? ': ' + esc(s.error) : '') + '.</span> ' : '') + '<button type="button" class="btn btn-sm btn-primary" data-pc="share">📤 ' + (s && s.status === 'failed' ? 'Try again' : 'Share with friends') + '</button></div>';
  }
  function pcShareUI(force) { var el = $('#pcShare'); if (el && (force || !$('#pcShareNote'))) el.innerHTML = pcShareHTML(pc.cur); }
  function pcShareSend(p) {
    if (!p || !pcShareOn()) return;
    var noteEl = $('#pcShareNote'), note = noteEl ? noteEl.value.trim().slice(0, 500) : '';
    if (!pcStudioReady(p) && !(p.studio && (p.studio.status === 'queued' || p.studio.status === 'recording'))) pcStudioQueue(p);
    claudeCaps.db.collection('podshare').doc(p.id).set({ podId: p.id, title: p.title, note: note, status: 'queued', at: nowISO() }).then(function () {
      pc.shareOpen = false; pc.shares[p.id] = pcShareClean({ podId: p.id, title: p.title, note: note, status: 'queued', at: nowISO() });
      pcShareUI(true); pcStudioPoke('An episode was just shared with friends: do the Shares step.');
      toast('Sending “' + p.title + '” to your friends. You\'ll see here when it\'s with them.', { timeout: 6000 });
    }, function () { toast('It couldn\'t be shared. Try again.', { type: 'error' }); });
  }
  function pcShareStop(p) {
    dialog({ title: 'Stop sharing “' + p.title + '”?', message: 'It is taken out of your friends\' Ratio FM. Your own copy is not affected.', buttons: [{ label: 'Cancel', value: false }, { label: 'Stop sharing', value: true, style: 'btn-danger' }] }).then(function (yes) {
      if (!yes) return;
      claudeCaps.db.collection('podshare').doc(p.id).update({ status: 'unshare', at: nowISO() }).then(function () { pc.shares[p.id].status = 'unshare'; pcShareUI(true); pcStudioPoke('An episode was just un-shared: do the Shares step.'); }, function () { toast('That didn\'t work. Try again.', { type: 'error' }); });
    });
  }
  function pcShareCopy(p) {
    var txt = pcShareMsg(p), ta = $('#pcShareMsg'), copied = function () { toast('Copied. Paste it into WhatsApp, a text or an email.', { type: 'success' }); };
    var fallback = function () { if (ta) { ta.hidden = false; ta.focus(); ta.select(); try { if (document.execCommand('copy')) { copied(); return; } } catch (e) { /* below */ } } toast('Select the message and copy it.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(copied, fallback); else fallback();
  }

  /* ---- friends' edition: the episodes the owner has shared ---- */
  function pcInboxClean(x) {
    var p = sanitizePodcast(x);
    if (!p || !pcStudioReady(p)) return null;
    p.cardIds = []; p.shared = { from: s_(x.from, 40) || PC_CALLER.name, note: s_(x.note, 500), at: s_(x.sharedAt, 40) || p.createdAt };
    return p;
  }
  function pcInboxSeen() { try { var d = JSON.parse(localStorage.getItem(PC_INBOX_KEY) || '{}'); return { told: d.told || {}, opened: d.opened || {} }; } catch (e) { return { told: {}, opened: {} }; } }
  function pcInboxMark(kind, id) { try { var d = pcInboxSeen(); d[kind][id] = 1; localStorage.setItem(PC_INBOX_KEY, JSON.stringify(d)); } catch (e) { /* ignore */ } }
  function pcInboxStart() {
    if (EDITION !== 'friends' || !window.claude || typeof window.claude.use !== 'function') return;
    window.claude.use('db').then(function (db) {
      if (!db) return;
      db.collection('sharedpods').onSnapshot(function (snap) {
        pc.inbox = snap.docs.map(function (d) { return pcInboxClean(d.data()); }).filter(Boolean).sort(function (a, b) { return a.shared.at < b.shared.at ? 1 : -1; });
        renderPodcastCount();
        // A pop-up for anything new (once each), so it's one tap to start listening.
        var seen = pcInboxSeen(), fresh = pc.inbox.filter(function (p) { return !seen.told[p.id] && !seen.opened[p.id] && Date.now() - new Date(p.shared.at).getTime() < 30 * 864e5; });
        fresh.slice(0, 2).forEach(function (p, k) {
          setTimeout(function () { toast('📨 ' + p.shared.from + ' sent you a podcast: “' + p.title + '”', { actionLabel: '▶ Listen now', onAction: function () { pcInboxPlay(p.id); }, timeout: 20000 }); }, 1500 + k * 400);
          pcInboxMark('told', p.id);
        });
        if (!$('#pcModal').hidden && pc.view === 'list') renderPodcast();
        if (pc.cur && pc.cur.shared && !pc.inbox.some(function (p) { return p.id === pc.cur.id; }) && pc.view === 'play' && !$('#pcModal').hidden) { pcStop(); pc.cur = null; pc.view = 'list'; renderPodcast(); }
      }, function () { /* nothing shared */ });
    }, function () { /* no database */ });
  }
  function pcInboxPlay(id) {
    var p = pc.inbox.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    pcInboxMark('opened', id);
    if (pc.engine === 'claude') pc.engine = 'record';   // shared episodes come with their studio recording
    if ($('#pcModal').hidden) openPodcast();
    pcOpen(p);
    if (!pc.playing) pcPlayAt(0);   // plays as soon as the recording has downloaded
  }
  function pcInboxHTML() {
    if (EDITION !== 'friends' || !pc.inbox.length) return '';
    var seen = pcInboxSeen();
    return '<div class="pc-inbox"><h4>📨 From ' + esc(pc.inbox[0].shared.from) + '</h4><div class="rn-list">' + pc.inbox.map(function (p) {
      var mins = Math.max(1, Math.round((p.studio.seconds || p.studio.durs.reduce(function (a, v) { return a + v; }, 0)) / 60));
      return '<div class="rn-item pc-item"><div class="pc-thumb">' + pcCover(p) + '</div><div class="rn-item-text"><b>' + esc(p.title) + (seen.opened[p.id] ? '' : ' <span class="chip pc-new">New</span>') + '</b><span>' + PC_THEMES[pcThemeOf(p)].icon + ' ' + esc(pcT(p).show) + ' · ' + (p.module ? esc(MODULE_LABEL[p.module]) + ' · ' : '') + mins + ' min · studio voices · sent ' +
        new Date(p.shared.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + '</span>' + (p.shared.note ? '<small class="pc-note">“' + esc(p.shared.note) + '”</small>' : '<small>' + esc(p.question ? vdClip(p.question, 160) : p.topic) + '</small>') + '</div>' +
        '<div class="rn-item-tools"><button type="button" class="btn btn-sm btn-primary" data-pc="inOpen" data-id="' + esc(p.id) + '">▶ Listen</button></div></div>';
    }).join('') + '</div></div>';
  }
  // Returns true when it handled the action.
  function pcShareAction(a, el) {
    var id = el && el.getAttribute('data-id');
    if (a === 'share') { pc.shareOpen = true; pcShareUI(true); var n = $('#pcShareNote'); if (n) n.focus(); }
    else if (a === 'shareFrom') { var p = state.podcasts.filter(function (x) { return x.id === id; })[0]; if (!p) return true; pcOpen(p); pc.shareOpen = !pc.shares[id] || pc.shares[id].status === 'failed' || pc.shares[id].status === 'removed'; pcShareUI(true); var sh = $('#pcShare'); if (sh && sh.scrollIntoView) sh.scrollIntoView({ block: 'center' }); }
    else if (a === 'shareCancel') { pc.shareOpen = false; pcShareUI(true); }
    else if (a === 'shareSend') pcShareSend(pc.cur);
    else if (a === 'shareStop') { if (pc.cur && pc.shares[pc.cur.id]) pcShareStop(pc.cur); }
    else if (a === 'shareCopy') { if (pc.cur) pcShareCopy(pc.cur); }
    else if (a === 'inOpen') pcInboxPlay(id);
    else return false;
    return true;
  }
