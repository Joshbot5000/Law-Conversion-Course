// Made-up principle lists for the mastery tests (NOT the owner's content). Shaped like bpcheck/<id> docs.
window.__MX_LISTS = {
  'lexicon-contract': { id: 'lexicon-contract', module: 'contract', title: 'Lexicon: contract', units: [
    { id: 'lxc1', n: 1, title: 'Making a deal', p: [
      { id: 'lxc1p01', t: 'Zorbing offer: A made-up promise shown by a green flag. (Alpha v Beta)', h: 'Zorbing offer', d: 'A made-up promise shown by a green flag.', a: 'Alpha v Beta' },
      { id: 'lxc1p02', t: 'Blue acceptance: Saying yes in blue ink only. (Gamma v Delta; Epsilon Act 2001 s 3)', h: 'Blue acceptance', d: 'Saying yes in blue ink only.', a: 'Gamma v Delta; Epsilon Act 2001 s 3' },
      { id: 'lxc1p03', t: 'Quiet rule: Silence counts on Tuesdays.', h: 'Quiet rule', d: 'Silence counts on Tuesdays.', a: '' } ],
      c: [{ id: 'lxc1c01', name: 'Alpha v Beta', pt: 'made up' }], s: [] },
    { id: 'lxc2', n: 2, title: 'Paying for it', p: [
      { id: 'lxc2p01', t: 'Pebble price: Any pebble is enough value. (Zeta v Eta)', h: 'Pebble price', d: 'Any pebble is enough value.', a: 'Zeta v Eta' },
      { id: 'lxc2p02', t: 'Old favour: A favour done last year cannot pay for a new promise.', h: 'Old favour', d: 'A favour done last year cannot pay for a new promise.', a: '' } ], c: [], s: [] } ] },
  'lexicon-tort': { id: 'lexicon-tort', module: 'tort', title: 'Lexicon: tort', units: [
    { id: 'lxt1', n: 1, title: 'Being careful', p: [
      { id: 'lxt1p01', t: 'Purple duty: Everyone owes care to purple neighbours. (Theta v Iota)', h: 'Purple duty', d: 'Everyone owes care to purple neighbours.', a: 'Theta v Iota' },
      { id: 'lxt1p02', t: 'Snail test: Would a sensible snail have seen it coming?', h: 'Snail test', d: 'Would a sensible snail have seen it coming?', a: '' } ], c: [], s: [] } ] },
  'cs-criminal': { id: 'cs-criminal', module: 'criminal', title: 'Criminal', units: [
    { id: 'cr1', n: 1, title: 'Guilty acts', p: [
      { id: 'cr1p01', t: 'Wobble act: a made-up act done while wobbling' },
      { id: 'cr1p02', t: 'Hats must be voluntary – a sneeze is not a hat' } ], c: [], s: [] } ] }
};
window.__mxSeed = async function () {
  const db = await window.claude.use('db');
  for (const k of Object.keys(window.__MX_LISTS)) await db.collection('bpcheck').doc(k).set(window.__MX_LISTS[k]);
};
