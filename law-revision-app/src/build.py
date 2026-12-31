import re
import os
D=os.path.dirname(os.path.abspath(__file__))+'/'
OUT=os.path.join(D,'..')+'/'
import make_papers; make_papers.build()
head=open(D+'head.html').read(); body=open(D+'body.html').read()
parts=['data.js','js_core.js','js_friends.js','js_store.js','js_render.js','js_actions.js','js_sources.js','js_ask.js','js_quiz.js','js_quizlog.js','js_quiz_mock.js','js_mocklog.js','js_tools.js','js_notes.js','js_richtext.js','js_memory.js','js_flash.js','js_progress.js','js_session.js','js_revnotes.js', 'js_posters.js', 'js_video.js', 'js_vdart.js', 'js_vdchat.js', 'js_pvoice.js','js_pcaudio.js','js_pcthemes.js','js_podcast.js','js_pcexam.js','js_pcshare.js','js_checklist.js','js_cheat.js','js_bigposter.js','js_bpboard.js','js_bpcheck.js','js_bpflow.js','js_juris.js','js_sort.js','papers_data.js','js_papers.js','js_essays.js','js_problems.js','js_mastery.js','js_define.js','js_dump.js','js_spot.js','js_runin.js','js_events.js']
js="<script>\n/* ======================================================================\n   LAW REVISION — APPLICATION LOGIC (vanilla JavaScript)\n   ====================================================================== */\n(function () {\n  'use strict';\n\n" + ''.join(open(D+p).read().rstrip('\n')+'\n\n' for p in parts) + "</script>\n"
open(D+'app.js','w').write(js.replace('<script>','',1).replace('</script>\n',''))
comment='''<!--
  ======================================================================
  LAW REVISION REPOSITORY & ACTIVE RECALL
  ----------------------------------------------------------------------
  Offline copy. Double-click to open it in your browser; everything is
  saved in this browser only. Your main copy lives in claude.ai, where it
  syncs to your account and the Claude features (Ask, drafting cards from
  notes, quizzes, marking) work. Move data between the two with
  Export / Import.
  ======================================================================
-->
'''
offline='<!DOCTYPE html>\n'+comment+'<html lang="en-GB">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'+head+'</head>\n<body>\n'+body+js+'</body>\n</html>\n'
open(OUT+'law_revision_app.html','w').write(offline)
online=head+body+js
open(OUT+'law-revision-online.html','w').write(online)
print(len(offline), len(online))

# Friends' edition: python3 src/build.py --friends STARTER.json [OUTPUT.html]
# STARTER.json ({entries, sources:{meta, text}}) is the owner's library: keep it OUT of this public repo.
import sys, json
if '--friends' in sys.argv:
    i = sys.argv.index('--friends')
    starter = json.load(open(sys.argv[i + 1]))
    out = sys.argv[i + 2] if len(sys.argv) > i + 2 else OUT + 'law-revision-friends.html'
    # The starter library is NOT built into the page (a 6+ MB page fails claude.ai's check for people outside the owner's
    # account): it is written next to the page as text parts under starter/, published with the page and downloaded the first
    # time a friend opens it. Part names carry a hash, so a new starter never mixes with an old one.
    import hashlib
    blob = json.dumps({'entries': starter['entries'], 'sources': starter['sources']}, ensure_ascii=False, separators=(',', ':'))
    tag = hashlib.sha256(blob.encode('utf-8')).hexdigest()[:10]
    sdir = os.path.join(os.path.dirname(os.path.abspath(out)), 'starter')
    os.makedirs(sdir, exist_ok=True)
    for old in os.listdir(sdir):
        os.remove(os.path.join(sdir, old))
    PART = 900_000
    names = []
    for i in range(0, len(blob), PART):
        name = 'part-%s-%d.txt' % (tag, i // PART)
        open(os.path.join(sdir, name), 'w', encoding='utf-8').write(blob[i:i + PART])
        names.append('starter/' + name)
    fjs = js.replace("  var EDITION = 'main';\n  var STARTER = null;\n", "  var EDITION = 'friends';\n  var STARTER = " + json.dumps({'parts': names, 'cards': len(starter['entries'])}) + ";\n", 1)
    assert fjs != js, 'edition marker not found in data.js'
    fhead = head.replace('<title>Law Revision Repository</title>', "<title>Law Revision – Friends</title>", 1)
    open(out, 'w').write(fhead + body + fjs)
    print('friends edition:', out, len(fhead + body + fjs), '+', len(names), 'starter parts in', sdir)
