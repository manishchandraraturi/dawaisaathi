'use strict';

/*
 * Intent classifier tests — every row of the phrase table in TESTING.md §2,
 * plus the negation rule and the "emergency always wins" rule from API.md.
 */

const test = require('node:test');
const assert = require('node:assert');

const { classify } = require('../server/lib/intent');

// Exactly the 23 rows of TESTING.md §2, in order.
const PHRASE_TABLE = [
  { n: 1, text: 'haan le li', lang: 'hi-IN', expected: 'DOSE_TAKEN' },
  { n: 2, text: 'हाँ ले ली', lang: 'hi-IN', expected: 'DOSE_TAKEN' },
  { n: 3, text: 'ho gaya', lang: 'hi-IN', expected: 'DOSE_TAKEN' },
  { n: 4, text: 'yes I took it', lang: 'en-IN', expected: 'DOSE_TAKEN' },
  { n: 5, text: 'ಹೌದು ತಗೊಂಡೆ', lang: 'kn-IN', expected: 'DOSE_TAKEN' },
  { n: 6, text: 'nahi', lang: 'hi-IN', expected: 'DOSE_NOT_YET' },
  { n: 7, text: 'abhi nahi baad mein', lang: 'hi-IN', expected: 'DOSE_NOT_YET' },
  { n: 8, text: 'nahi li', lang: 'hi-IN', expected: 'DOSE_NOT_YET' },
  { n: 9, text: 'not yet', lang: 'en-IN', expected: 'DOSE_NOT_YET' },
  { n: 10, text: 'ಇನ್ನೂ ಇಲ್ಲ', lang: 'kn-IN', expected: 'DOSE_NOT_YET' },
  { n: 11, text: 'kaunsi goli', lang: 'hi-IN', expected: 'CONFUSED_WHICH' },
  { n: 12, text: 'which tablet', lang: 'en-IN', expected: 'CONFUSED_WHICH' },
  { n: 13, text: 'goli khatam ho rahi hai', lang: 'hi-IN', expected: 'STOCK_LOW' },
  { n: 14, text: 'my tablets are finishing', lang: 'en-IN', expected: 'STOCK_LOW' },
  { n: 15, text: 'ಮಾತ್ರೆ ಮುಗಿಯುತ್ತಿದೆ', lang: 'kn-IN', expected: 'STOCK_LOW' },
  { n: 16, text: 'chakkar aa raha hai', lang: 'hi-IN', expected: 'UNWELL' },
  { n: 17, text: 'seene mein dard', lang: 'hi-IN', expected: 'UNWELL' },
  { n: 18, text: 'I feel dizzy', lang: 'en-IN', expected: 'UNWELL' },
  { n: 19, text: 'ತಲೆ ಸುತ್ತು ಬರ್ತಿದೆ', lang: 'kn-IN', expected: 'UNWELL' },
  { n: 20, text: 'mat karo phone', lang: 'hi-IN', expected: 'STOP_CALLS' },
  { n: 21, text: 'haan haan chakkar aa raha hai', lang: 'hi-IN', expected: 'UNWELL' },
  { n: 22, text: 'blah blah', lang: 'hi-IN', expected: 'UNKNOWN' },
  { n: 23, text: '', lang: 'hi-IN', expected: 'UNKNOWN' }
];

test('TESTING.md §2 — all 23 phrases classify correctly', () => {
  let passed = 0;
  const failures = [];

  for (const row of PHRASE_TABLE) {
    const result = classify(row.text, row.lang);
    if (result.intent === row.expected) {
      passed += 1;
    } else {
      failures.push(`#${row.n} "${row.text}" → ${result.intent} (expected ${row.expected})`);
    }
  }

  const rate = passed / PHRASE_TABLE.length;
  assert.deepStrictEqual(failures, [], `misclassified:\n${failures.join('\n')}`);
  assert.ok(rate >= 0.9, `pass rate ${(rate * 100).toFixed(0)}% must be >= 90%`);
  assert.strictEqual(passed, PHRASE_TABLE.length);
});

test('confidence follows the documented 0.9 / 0.7 / 0.3 scale', () => {
  assert.strictEqual(classify('haan le li', 'hi-IN').confidence, 0.9, 'exact phrase → 0.9');
  assert.strictEqual(classify('haan tablet le li', 'hi-IN').confidence, 0.7, 'keyword inside a sentence → 0.7');
  assert.strictEqual(classify('blah blah', 'hi-IN').confidence, 0.3, 'nothing matched → 0.3');
});

test('negation rule: negator + taken word means NOT taken', () => {
  const cases = ['nahi li', 'main nahi liya', 'i did not take it', 'illa tagonde', 'नहीं ली'];
  for (const text of cases) {
    assert.strictEqual(classify(text, 'hi-IN').intent, 'DOSE_NOT_YET', `"${text}" should be DOSE_NOT_YET`);
  }
});

test('emergency beats every other keyword, even an explicit yes', () => {
  assert.strictEqual(classify('haan haan chakkar aa raha hai', 'hi-IN').intent, 'UNWELL');
  assert.strictEqual(classify('haan le li par seene mein dard', 'hi-IN').intent, 'UNWELL');
  assert.strictEqual(classify('yes but I feel dizzy', 'en-IN').intent, 'UNWELL');
});

test('Hinglish and mixed-script input still classifies', () => {
  assert.strictEqual(classify('haan tablet le li', 'hi-IN').intent, 'DOSE_TAKEN');
  assert.strictEqual(classify('goli khatam ho rahi hai', 'hi-IN').intent, 'STOCK_LOW');
  assert.strictEqual(classify('  Haan   LE   LI  ', 'hi-IN').intent, 'DOSE_TAKEN', 'whitespace/case insensitive');
});

test('WRONG_PERSON: caregiver reports the elder is sleeping', () => {
  assert.strictEqual(classify('dada so rahe hain', 'hi-IN').intent, 'WRONG_PERSON');
  assert.strictEqual(classify('sleeping', 'hi-IN').intent, 'WRONG_PERSON');
  assert.strictEqual(classify('not at home', 'hi-IN').intent, 'WRONG_PERSON');
});

test('WRONG_PERSON: Kannada sleeping phrase', () => {
  assert.strictEqual(classify('ಮಲಗಿದ್ದಾರೆ', 'hi-IN').intent, 'WRONG_PERSON');
});

test('Tamil yes -> DOSE_TAKEN', () => {
  assert.strictEqual(classify('aamam', 'hi-IN').intent, 'DOSE_TAKEN');
  assert.strictEqual(classify('ஆமாம்', 'hi-IN').intent, 'DOSE_TAKEN');
});

test('Tamil no -> DOSE_NOT_YET', () => {
  assert.strictEqual(classify('illai', 'hi-IN').intent, 'DOSE_NOT_YET');
  assert.strictEqual(classify('இல்லை', 'hi-IN').intent, 'DOSE_NOT_YET');
});

test('Telugu yes -> DOSE_TAKEN', () => {
  assert.strictEqual(classify('avunu', 'hi-IN').intent, 'DOSE_TAKEN');
  assert.strictEqual(classify('అవును', 'hi-IN').intent, 'DOSE_TAKEN');
});

test('Telugu no -> DOSE_NOT_YET', () => {
  assert.strictEqual(classify('ledu', 'hi-IN').intent, 'DOSE_NOT_YET');
  assert.strictEqual(classify('లేదు', 'hi-IN').intent, 'DOSE_NOT_YET');
});
