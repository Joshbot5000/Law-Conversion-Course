# Builds src/papers_data.js from the practice papers in ../law-conversion-hub/past-papers/<module>/ (run by build.py).
# The papers are the owner's own practice papers (written for the hub, all quotes from public judgments and statutes).
# The question paper repeats the pre-reading in its Schedule; to keep the app small that repeat is NOT stored twice:
# the question paper is stored as head + tail, and the app puts the pre-reading back between them (checked below).
import zlib, os, re, json
D = os.path.dirname(os.path.abspath(__file__)) + '/'
HUB = os.path.normpath(D + '../../law-conversion-hub/past-papers') + '/'
OUT = D + 'papers_data.js'
MODULES = [('tort', 'Tort')]
SCHED = ('\n## SCHEDULE\n\n### Document A — Tort examination, Part A: Advance Documentation (repeated)\n\n'
         '*This is the same documentation as [1-advance-documentation.md](1-advance-documentation.md), repeated here as it is in the real question paper.*\n\n')

def demote(md):
    return re.sub(r'^(#{1,5}) ', lambda m: '#' + m.group(1) + ' ', md, flags=re.M)

def essays(path):
    # The essay bank (law-conversion-hub/past-papers/<module>/essay-bank.md) → {intro, qs[{id, unit, likely, title, q, testing,
    # forH, fors[], agH, ags[], concl, edge, auth[]}]}; unit is a number or 'X' (cross-unit). Each question is a '### n.n Title' block in a fixed layout; checked here.
    if not os.path.exists(path):
        return None
    md = open(path).read()
    head, _, rest = md.partition('\n---\n')
    intro = re.sub(r'^# .*\n+', '', head).strip()
    qs = []
    for blk in re.split(r'\n---\n', rest):
        blk = blk.strip()
        if not blk:
            continue
        m = re.match(r'### (\d+\.\d+|X\.\d+) (.+)\n\*\*Unit:\*\* (\d+|Cross-unit[^·]*?) · \*\*Likelihood:\*\* (.+)\n', blk)
        assert m, 'essay bank: bad heading in ' + blk[:60]
        def grab(label):
            g = re.search(r'^\*\*' + label + r':\*\* (.+)$', blk, re.M)
            assert g, 'essay bank ' + m.group(1) + ': missing ' + label
            return g.group(1).strip()
        def side(word):
            g = re.search(r'^\*\*' + word + r' — (.+?)\*\*\n((?:- .+\n?)+)', blk, re.M)
            assert g, 'essay bank ' + m.group(1) + ': missing ' + word
            items = [l[2:].strip() for l in g.group(2).strip().split('\n')]
            assert len(items) >= 3, 'essay bank ' + m.group(1) + ': fewer than 3 ' + word + ' points'
            return g.group(1).strip(), items
        q = re.search(r'^> (.+)$', blk, re.M)
        assert q, 'essay bank ' + m.group(1) + ': missing question'
        fh, fs = side('For'); ah, as_ = side('Against')
        e = re.search(r'^\*\*Sharp angle:\*\* (.+)$', blk, re.M)  # optional
        edge = e.group(1).strip() if e else ''
        qs.append({'id': m.group(1), 'title': m.group(2).strip(), 'unit': int(m.group(3)) if m.group(3).isdigit() else 'X', 'likely': m.group(4).strip(),
                   'q': q.group(1).strip(), 'testing': grab("What it's testing"), 'forH': fh, 'fors': fs, 'agH': ah, 'ags': as_,
                   'concl': grab('A conclusion you could reach'), 'edge': edge, 'auth': [a.strip() for a in grab('Key authorities').split(';')]})
    return {'intro': intro, 'qs': qs}

def problems(path):
    # The problem bank (law-conversion-hub/past-papers/<module>/problem-bank.md) → {intro, qs[{id, title, units, topics, likely, time,
    # q, plan, scheme[{h, marks, md}], model, wrong, whatif, auth[]}]}; 'Model answer' is optional. Each question is a '### P<n>. Title' block in a fixed layout (checked here);
    # the mark-scheme items are '**Heading (n marks)**' followed by bullets, and must add up to 40.
    if not os.path.exists(path):
        return None
    md = open(path).read()
    head, _, rest = md.partition('\n---\n')
    intro = re.sub(r'^# .*\n+', '', head).strip()
    qs = []
    for blk in re.split(r'\n---\n', rest):
        blk = blk.strip()
        if not blk:
            continue
        m = re.match(r'### (P\d+)\. (.+)\n\*\*Units:\*\* (.+?) · \*\*Topics:\*\* (.+?) · \*\*Likelihood:\*\* (.+?) · \*\*Time:\*\* (.+)\n', blk)
        assert m, 'problem bank: bad heading in ' + blk[:60]
        pid = m.group(1)
        secs = re.split(r'^#### ', blk[m.end():], flags=re.M)
        q = '\n'.join(re.sub(r'^> ?', '', l) for l in secs[0].strip().split('\n'))
        assert q.strip(), pid + ': no scenario'
        parts = {}
        for sec in secs[1:]:
            name, _, body = sec.partition('\n')
            parts[name.strip().split(' (')[0].rstrip('…?.').strip()] = body.strip()
        for need in ('Answer plan', 'Mark scheme', 'Where answers go wrong', 'What if', 'Key authorities'):
            assert need in parts, pid + ': missing section ' + need + ' (have ' + ', '.join(parts) + ')'
        scheme, group = [], ''
        # optional claim groups: a line '##### Claim 1 — A v B (negligence)' starts a group; its items carry 'g'
        for it in re.split(r'^(?=\*\*[^*\n]+\((?:\d+) marks?\)\*\*\s*$|##### )', parts['Mark scheme'], flags=re.M):
            it = it.strip()
            if not it:
                continue
            if it.startswith('##### '):
                group = it[6:].strip()
                assert '\n' not in group, pid + ': text after a claim heading: ' + group[:60]
                continue
            h = re.match(r'\*\*([^*\n]+?)\s*\((\d+) marks?\)\*\*\s*\n', it)
            assert h, pid + ': mark-scheme text outside an item: ' + it[:60]
            scheme.append({'h': h.group(1).strip(), 'marks': int(h.group(2)), 'md': it[h.end():].strip(), 'g': group})
        total = sum(x['marks'] for x in scheme)
        assert total == 40, pid + ': marks add up to %d, not 40' % total
        qs.append({'id': pid, 'title': m.group(2).strip(), 'units': m.group(3).strip(), 'topics': m.group(4).strip(),
                   'likely': m.group(5).strip(), 'time': m.group(6).strip(), 'q': q.strip(), 'plan': parts['Answer plan'],
                   'scheme': scheme, 'model': parts.get('Model answer', ''), 'wrong': parts['Where answers go wrong'], 'whatif': parts['What if'],
                   'auth': [a.strip() for a in parts['Key authorities'].split(';') if a.strip()],
                   'sig': '%08x' % (zlib.crc32('|'.join(x['g'] + '/' + x['h'] for x in scheme).encode()) & 0xffffffff)})
    return {'intro': intro, 'qs': qs}

def build():
    if not os.path.isdir(HUB):
        return False
    mods = []
    for key, label in MODULES:
        base = HUB + key + '/'
        if not os.path.isdir(base):
            continue
        readme = open(base + 'README.md').read()
        rows = {}
        for line in readme.split('\n'):
            m = re.match(r'^\| \[(\d+)\]\([^)]*\) \| (.*) \|\s*$', line)
            if m:
                rows[int(m.group(1))] = [c.strip() for c in m.group(2).split(' | ')]
        papers = []
        n = 1
        while os.path.isdir(base + 'paper-%d' % n):
            p = base + 'paper-%d/' % n
            ad = open(p + '1-advance-documentation.md').read()
            qp = open(p + '2-question-paper.md').read()
            ms = open(p + '3-mark-scheme.md').read()
            i = qp.find(SCHED)
            j = ad.find('## Contents')
            rep = demote(ad[j:]).rstrip('\n')
            k = qp.find(rep, i) if i >= 0 and j >= 0 else -1
            if i >= 0 and k == i + len(SCHED):
                head, tail = qp[:i], qp[k + len(rep):]
                assert head + SCHED + rep + tail == qp
            else:
                head, tail = qp, None   # the schedule didn't match: keep the paper whole
            title = re.search(r'^# (.*)$', ad, re.M).group(1)
            title = re.sub(r'^Tort practice paper \d+ — ', '', title)
            papers.append({'n': n, 'map': rows.get(n, []), 'ad': ad, 'qp': head, 'qpTail': tail, 'ms': ms})
            n += 1
        mods.append({'key': key, 'label': label, 'readme': readme, 'papers': papers, 'essays': essays(base + 'essay-bank.md'),
                     'problems': problems(base + 'problem-bank.md')})
    blob = json.dumps({'modules': mods, 'sched': SCHED}, ensure_ascii=False, separators=(',', ':'))
    blob = blob.replace('<', '\\u003c')
    js = ('  /* Practice past papers (generated by src/make_papers.py from law-conversion-hub/past-papers — edit the papers there, '
          'then run build.py). */\n  var PP_DATA = ' + blob + ';\n')
    old = open(OUT).read() if os.path.exists(OUT) else ''
    if old != js:
        open(OUT, 'w').write(js)
    return True

if __name__ == '__main__':
    print('papers built' if build() else 'no papers folder')
