/*
 * Writes a sample ~/LawInterviewTrainer folder in the format Law Interview
 * Trainer 2 used (progress.json plus recordings/), for the import tests.
 * Usage: require('./legacy-fixture').write(dir)  -> returns the store object.
 */
'use strict';
const fs = require('fs');
const path = require('path');

function grade(o, head) {
  return { scores: { structure: o, evidence: o - 1, relevance: o + 1, insight: o - 1, delivery: o }, overall: o, headline: head, strengths: ['Named a specific situation'], weaknesses: ['No measurable result'], missing: ['A number'], better_answer: 'When I was a paralegal, [add the date]...', drill: 'Retell it in 90 seconds with a number.' };
}

const STORE = {
  v: 1,
  settings: { model: 'sonnet', speak: true, showTranscript: false, record: true, typed: false },
  profile: { name: 'Josh', stage: 'Vacation scheme', background: 'PGDL at the University of Law; chemistry degree', experiences: 'Paralegal at a high street firm' },
  lastSetup: null,
  asked: { integrity_1: 1 },
  sessions: [
    {
      id: 'k1abc', startedAt: Date.UTC(2026, 10, 12, 18, 0), status: 'complete',
      firm: { id: 'mishcon', name: 'Mishcon de Reya', tier: 'City / Private wealth' },
      type: 'adaptive', typeName: 'AI adaptive interview', stage: 'Vacation scheme', pressure: 'realistic', prepSec: 30, answerSec: 120, followups: 2, topics: 2,
      turns: [
        { kind: 'main', cat: 'integrity', bankId: 'integrity_1', question: 'Tell me about a time your integrity was tested.', answered: true, transcript: 'When I was a paralegal a senior colleague asked me to backdate a file note and I refused.', input: 'voice', durationSec: 64.2, startDelaySec: 2.1, words: 19, wpm: 118, fillers: 2, recording: 'k1abc_0.webm', grade: grade(6, 'A real dilemma, but thin on what it cost you.') },
        { kind: 'followup', cat: 'integrity', bankId: null, question: 'What did refusing cost you?', probing: 'Tests the cost of integrity', answered: true, transcript: 'It made the next week awkward with the team.', input: 'voice', durationSec: 21, startDelaySec: 1.2, words: 9, wpm: 26, fillers: 0, grade: grade(5, 'Vague about the consequence.') },
        { kind: 'main', cat: 'commercial_news', bankId: 'commercial_news_1', question: 'What business story have you been following?', answered: true, transcript: 'The Bank of England held interest rates at four per cent.', input: 'typed', durationSec: 0, startDelaySec: null, words: 11, wpm: 0, fillers: 0, grade: grade(5, 'Headline only; no client angle.') }
      ],
      score: 54,
      report: { one_line: 'Would be rejected: sound instincts, little depth.', summary: 'You chose real examples but stopped short of results and client impact.', strengths: ['Real examples', 'Calm', 'Honest'], priorities: [{ title: 'Finish every story with a result', why: 'Your integrity answer had no outcome.', how: 'Add one number to each story.' }], on_your_feet: 'You held up under the follow-up but repeated yourself.', next_focus: 'Commercial awareness grilling.' }
    },
    {
      id: 'k2def', startedAt: Date.UTC(2026, 10, 14, 9, 30), status: 'incomplete',
      firm: { id: 'clyde', name: 'Clyde & Co', tier: 'International' },
      type: 'rapid', typeName: 'Curveball rapid-fire drill', stage: 'Training contract', pressure: 'brutal', prepSec: 5, answerSec: 60, followups: 0, topics: 3,
      turns: [
        { kind: 'main', cat: 'curveball', bankId: 'curveball_3', question: 'Sell me this pen.', answered: true, transcript: 'This pen never runs out when you need to sign a deal.', input: 'voice', durationSec: 15, startDelaySec: 3.4, words: 12, wpm: 48, fillers: 1 },
        { kind: 'main', cat: 'curveball', bankId: 'curveball_4', question: 'What is the last book you read?', answered: false }
      ],
      score: null, report: null
    },
    {
      id: 'k3ghi', startedAt: Date.UTC(2026, 10, 15, 9, 30), status: 'incomplete',
      firm: { id: 'generic_city', name: 'A typical City commercial firm', tier: 'Generic' },
      type: 'oneway', typeName: 'Classic recorded video interview', stage: 'Training contract', pressure: 'supportive', prepSec: 30, answerSec: 120, followups: 0, topics: 5,
      turns: [{ kind: 'main', cat: 'why_law', bankId: 'why_law_1', question: 'Why do you want to be a solicitor?', answered: false }],
      score: null, report: null
    }
  ]
};

function write(dir) {
  fs.mkdirSync(path.join(dir, 'recordings'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'progress.json'), JSON.stringify(STORE));
  // A small stand-in recording (bytes only; the tests check serving and ranges).
  fs.writeFileSync(path.join(dir, 'recordings', 'k1abc_0.webm'), Buffer.from(Array.from({ length: 4096 }, (_, i) => i % 256)));
  return STORE;
}

module.exports = { write, STORE };
