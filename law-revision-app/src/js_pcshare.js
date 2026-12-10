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
     TWO WAYS TO SHARE (owner: "if only one of my friends wants a podcast I don't want it … added to the friends version for
     everyone … send them a way to access it personally", e.g. WhatsApp):
       'one' → the recording ITSELF as an audio file (Ratio FM – <title>.m4a), through the phone's share sheet (WhatsApp etc.)
               where the page may use it, else saved with the downloads capability plus steps to attach it in WhatsApp.
               Nothing is written anywhere: only the people it's sent to get it, and it plays in the chat with no app.
       'all' → the friends' edition for everyone (above).
     The file is fetched as soon as "Send to one person" is chosen, so the share sheet opens straight from the tap (phones
     only allow it straight from a tap).
     ------------------------------------------------------------------ */
  var PC_FRIENDS_URL = 'https://claude.ai/artifact/MQEG6zDGu7GzNpf1HoJUCd';
  var PC_INBOX_KEY = 'lawRevisionApp.v1.pcInbox';
  pc.shares = {}; pc.inbox = []; pc.shareOpen = false; pc.shareMode = ''; pc.shareFile = null;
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
  function pcShareFileName(p) { return 'Ratio FM – ' + String(p.title).replace(/[\\/:*?"<>|]+/g, '').slice(0, 90) + '.m4a'; }
  function pcShareOneMsg(p, note) {
    var mins = p.studio && p.studio.seconds ? Math.max(1, Math.round(p.studio.seconds / 60)) : 0;
    return (note ? note + '\n\n' : '') + '🎧 A Ratio FM podcast for you: “' + p.title + '”' + (mins ? ' (' + mins + ' min)' : '') + '. Tap the file to listen.';
  }
  // The recording as a file for one person: the studio recording (as .m4a audio), or this device's own finished recording.
  function pcShareFileFor(p) {
    var f = pc.shareFile;
    if (f && f.id === p.id) return f;
    f = pc.shareFile = { id: p.id, file: null, error: '', busy: true };
    var done = function (blob) {
      if (pc.shareFile !== f) return;
      var mp3 = /mpeg/.test(blob.type || '');
      var name = mp3 ? pcShareFileName(p).replace(/\.m4a$/, '.mp3') : pcShareFileName(p);
      try { f.file = new File([blob], name, { type: mp3 ? 'audio/mpeg' : 'audio/mp4' }); } catch (e) { f.file = new Blob([blob], { type: mp3 ? 'audio/mpeg' : 'audio/mp4' }); f.file.name = name; }
      f.busy = false; pcShareUI(true);
    };
    var fail = function () { if (pc.shareFile !== f) return; f.busy = false; f.error = 'The recording couldn\'t be downloaded. Check your signal and try again.'; pcShareUI(true); };
    if (pcStudioReady(p)) {
      var sig = 'studio:' + p.studio.url;
      if (pc.rec && pc.rec.sig === sig && pc.rec.full) { setTimeout(function () { done(pc.rec.full); }, 0); return f; }
      pcIdb('get', sig).then(function (hit) {
        if (hit && hit.blob) return hit.blob;
        return fetch(p.studio.url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); });
      }).then(done, fail);
    } else if (pc.rec && pc.rec.p && pc.rec.p.id === p.id && pc.rec.done && pc.rec.full && !pc.rec.studio) {
      setTimeout(function () { done(pc.rec.full); }, 0);
    } else { f.busy = false; f.none = true; }
    return f;
  }
  function pcShareOne(p) {
    var f = pc.shareFile; if (!f || f.id !== p.id || !f.file) return;
    var noteEl = $('#pcShareNote'), text = pcShareOneMsg(p, noteEl ? noteEl.value.trim().slice(0, 500) : '');
    var data = { files: [f.file], title: p.title, text: text };
    var canShare = false;
    try { canShare = !!(navigator.share && navigator.canShare && navigator.canShare(data)); } catch (e) { canShare = false; }
    if (canShare) {
      navigator.share(data).then(function () { toast('Sent. They can play it straight from the chat.', { type: 'success' }); }, function (err) {
        if (err && err.name === 'AbortError') return;   // they closed the share sheet
        pcShareSaveFile(p, f.file, text);
      });
      return;
    }
    pcShareSaveFile(p, f.file, text);
  }
  // Where this page can't open the share sheet: save the file, then show how to attach it in WhatsApp.
  function pcShareSaveFile(p, file, text) {
    var shown = function () { pc.shareSaved = { id: p.id, text: text }; pcShareUI(true); };
    if (claudeCaps.downloads) {
      claudeCaps.downloads.save({ filename: file.name, data: file }).then(shown, function (err) { if (err && (err.code === 'cancelled' || err.code === 'declined')) return; toast('The file couldn\'t be saved.', { type: 'error' }); });
      return;
    }
    var a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    shown();
  }
  function pcShareOneHTML(p) {
    var f = pcShareFileFor(p), saved = pc.shareSaved && pc.shareSaved.id === p.id;
    var h = '<p class="muted">Sends the episode itself as an audio file, for example on WhatsApp. Only the people you send it to get it, and they can play it straight from the chat, without the app. (No chapters or transcript: just the audio.)</p>';
    if (f.none) return h + '<p class="warn">This episode needs a recording first.</p><div class="pc-share-row"><button type="button" class="btn btn-sm" data-pc="shareBack">Back</button>' +
      (pcStudioOn() && !(p.studio && (p.studio.status === 'queued' || p.studio.status === 'recording')) ? '<button type="button" class="btn btn-sm btn-primary" data-pc="shareRecord">🎙 Record it with the studio voices</button>' : '') + '</div>' +
      (p.studio && (p.studio.status === 'queued' || p.studio.status === 'recording') ? '<small class="muted">The studio is recording it. Come back here when it\'s ready.</small>' : '');
    h += '<label class="lbl" for="pcShareNote">Your message <span class="muted">(optional)</span></label><textarea class="input" id="pcShareNote" rows="2" maxlength="500" placeholder="e.g. This one really helped me with occupiers\' liability!"></textarea>';
    if (f.error) h += '<p class="warn">' + esc(f.error) + '</p>';
    h += '<div class="pc-share-row"><button type="button" class="btn btn-sm" data-pc="shareBack">Back</button>' + (f.error ? '<button type="button" class="btn btn-sm btn-primary" data-pc="shareRetry">Try again</button>' :
      '<button type="button" class="btn btn-sm btn-primary" data-pc="shareOneGo"' + (f.file ? '' : ' disabled') + '>' + (f.file ? '📲 Send…' : 'Getting the file ready…') + '</button>') + '</div>';
    if (saved) h += '<div class="pc-share ok"><b>Saved as “' + esc(f.file ? f.file.name : '') + '”.</b> Now in WhatsApp: open the chat with your friend, tap <b>＋</b> (iPhone) or <b>📎</b> (Android), choose <b>Document</b>, and pick the file from your Downloads (Files). They tap it to listen.' +
      '<div class="pc-share-row"><a class="btn btn-sm" href="https://wa.me/?text=' + encodeURIComponent(pc.shareSaved.text) + '" target="_blank" rel="noopener">Open WhatsApp with the message</a></div></div>';
    return h;
  }
  function pcShareMsg(p) { return 'I\'ve sent you a Ratio FM podcast: “' + p.title + '”. Open the law revision app and it\'s at the top of Ratio FM under From Josh: ' + PC_FRIENDS_URL; }
  function pcShareHTML(p) {
    if (!p || p.shared || !pcShareOn()) return '';
    var s = pc.shares[p.id], ready = pcStudioReady(p);
    if (s && s.status === 'queued') return '<div class="pc-share">📤 <b>Sending to your friends…</b> ' + (ready ? 'The studio is copying it across; it usually takes a couple of minutes.' : 'It goes as soon as its studio recording is ready.') + '</div>';
    if (s && s.status === 'unshare') return '<div class="pc-share">📤 Taking it back from your friends…</div>';
    if (pc.shareOpen && pc.shareMode === 'one') return '<div class="pc-share"><b>📲 Send to one person</b>' + pcShareOneHTML(p) + '</div>';
    if (pc.shareOpen && !pc.shareMode) return '<div class="pc-share"><b>📤 Share this episode</b><p class="muted">How do you want to send it?</p><div class="pc-share-pick">' +
      '<button type="button" class="pc-share-opt" data-pc="shareOne"><b>📲 Send to one person</b><span>The audio file itself, e.g. on WhatsApp. Only the people you send it to get it.</span></button>' +
      (s && s.status === 'sent' ? '' : '<button type="button" class="pc-share-opt" data-pc="shareAll"><b>👥 Add for all my friends</b><span>It appears in Ratio FM for <b>everyone</b> using your friends\' version of the app.</span></button>') +
      '</div><div class="pc-share-row"><button type="button" class="btn btn-sm" data-pc="shareCancel">Cancel</button></div></div>';
    if (pc.shareOpen) return '<div class="pc-share"><b>👥 Add for all my friends</b><p class="muted">It appears at the top of Ratio FM for <b>everyone</b> using your friends\' version of the app, with the studio voices, and plays straight away. They get a pop-up the next time they open the app.' + (ready ? '' : ' It goes to the studio first to be recorded with Google\'s voices.') + '</p>' +
      '<label class="lbl" for="pcShareNote">Add a message <span class="muted">(optional)</span></label><textarea class="input" id="pcShareNote" rows="2" maxlength="500" placeholder="e.g. This one really helped me with occupiers\' liability!"></textarea>' +
      '<div class="pc-share-row"><button type="button" class="btn btn-sm" data-pc="shareBack">Back</button><button type="button" class="btn btn-sm btn-primary" data-pc="shareSend">Add for all my friends</button></div></div>';
    if (s && s.status === 'sent') return '<div class="pc-share ok">📤 <b>Shared with your friends</b>' + (s.sentAt ? ' on ' + esc(new Date(s.sentAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })) : '') + '. It\'s at the top of their Ratio FM, ready to play.' +
      '<div class="pc-share-row"><button type="button" class="btn btn-sm btn-primary" data-pc="shareCopy">Copy a message to send them</button><button type="button" class="btn btn-sm" data-pc="share">📲 Also send to one person</button><button type="button" class="btn btn-sm btn-ghost" data-pc="shareStop">Stop sharing</button></div>' +
      '<textarea class="input pc-share-msg" id="pcShareMsg" rows="3" readonly hidden>' + esc(pcShareMsg(p)) + '</textarea></div>';
    return '<div class="pc-share">' + (s && s.status === 'failed' ? '<span class="warn">It couldn\'t be shared' + (s.error ? ': ' + esc(s.error) : '') + '.</span> ' : '') + '<button type="button" class="btn btn-sm btn-primary" data-pc="share">📤 ' + (s && s.status === 'failed' ? 'Try again' : 'Share') + '</button></div>';
  }
  function pcShareUI(force) {
    var el = $('#pcShare'); if (!el || !(force || !$('#pcShareNote'))) return;
    var n = $('#pcShareNote'), keep = n ? n.value : '';   // a re-draw (e.g. the file is ready) keeps what you typed
    el.innerHTML = pcShareHTML(pc.cur);
    n = $('#pcShareNote'); if (n && keep) n.value = keep;
  }
  function pcShareSend(p) {
    if (!p || !pcShareOn()) return;
    var noteEl = $('#pcShareNote'), note = noteEl ? noteEl.value.trim().slice(0, 500) : '';
    if (!pcStudioReady(p) && !(p.studio && (p.studio.status === 'queued' || p.studio.status === 'recording'))) pcStudioQueue(p);
    claudeCaps.db.collection('podshare').doc(p.id).set({ podId: p.id, title: p.title, note: note, status: 'queued', at: nowISO() }).then(function () {
      pc.shareOpen = false; pc.shareMode = ''; pc.shares[p.id] = pcShareClean({ podId: p.id, title: p.title, note: note, status: 'queued', at: nowISO() });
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
    if (a === 'share') { pc.shareOpen = true; pc.shareMode = ''; pc.shareSaved = null; pcShareUI(true); }
    else if (a === 'shareFrom') { var p = state.podcasts.filter(function (x) { return x.id === id; })[0]; if (!p) return true; pcOpen(p); pc.shareOpen = true; pc.shareMode = ''; pc.shareSaved = null; pcShareUI(true); var sh = $('#pcShare'); if (sh && sh.scrollIntoView) sh.scrollIntoView({ block: 'center' }); }
    else if (a === 'shareCancel') { pc.shareOpen = false; pc.shareMode = ''; pcShareUI(true); }
    else if (a === 'shareBack') { pc.shareMode = ''; pc.shareSaved = null; pcShareUI(true); }
    else if (a === 'shareOne') { pc.shareMode = 'one'; pcShareUI(true); }
    else if (a === 'shareAll') { pc.shareMode = 'all'; pcShareUI(true); var n = $('#pcShareNote'); if (n) n.focus(); }
    else if (a === 'shareOneGo') { if (pc.cur) pcShareOne(pc.cur); }
    else if (a === 'shareRetry') { pc.shareFile = null; pcShareUI(true); }
    else if (a === 'shareRecord') { if (pc.cur) { pcStudioQueue(pc.cur); pcStudioPoke(); pc.shareFile = null; toast('Sent to the studio. Come back to Share when it\'s recorded.', { timeout: 6000 }); pcShareUI(true); } }
    else if (a === 'shareSend') pcShareSend(pc.cur);
    else if (a === 'shareStop') { if (pc.cur && pc.shares[pc.cur.id]) pcShareStop(pc.cur); }
    else if (a === 'shareCopy') { if (pc.cur) pcShareCopy(pc.cur); }
    else if (a === 'inOpen') pcInboxPlay(id);
    else return false;
    return true;
  }
