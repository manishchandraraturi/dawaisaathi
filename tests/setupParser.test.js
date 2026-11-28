'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { parseSetupText } = require('../server/lib/setupParser');

function runTest(desc, input, expected) {
  test(desc, () => {
    const result = parseSetupText(input);

    // elder
    assert.equal(result.elder.name, expected.elder.name, 'elder.name mismatch');
    assert.equal(result.elder.language, expected.elder.language, 'elder.language mismatch');

    // medicines count + each medicine
    assert.strictEqual(result.medicines.length, expected.medicines.length,
      'medicines count mismatch');
    for (let i = 0; i < result.medicines.length; i += 1) {
      const got = result.medicines[i];
      const want = expected.medicines[i];
      assert.strictEqual(got.name, want.name, 'medicine[' + i + '].name mismatch');
      assert.strictEqual(got.time, want.time, 'medicine[' + i + '].time mismatch');
      assert.strictEqual(got.instructions, want.instructions, 'medicine[' + i + '].instructions mismatch');
    }

    // confirmText: must include elder name, must NOT contain raw phone number
    assert.ok(result.confirmText.includes(expected.elderNameToken),
      'confirmText should include elder name');
    if (expected.excludePhone) {
      assert.ok(!result.confirmText.includes('9812345678'),
        'confirmText should NOT contain phone number');
    }
  });
}

// ---- Round 1 example from the brief ----
runTest(
  'Round 1: English with phone number stripped',
  'Papa takes BP tablet at 8 am and sugar tablet after dinner at 9 pm. Hindi. Number 9812345678.',
  {
    elder: { name: 'Papa', language: 'hi-IN' },
    elderNameToken: 'Papa',
    excludePhone: true,
    medicines: [
      { name: 'BP Tablet', time: '08:00', instructions: 'takes BP tablet' },
      { name: 'Sugar Tablet', time: '21:00', instructions: 'sugar tablet after dinner' }
    ]
  }
);
// ---- Kannada + implied meal times ----
runTest(
  'Kannada + meal times',
  'Amma takes heart tablet after breakfast aur calcium at night. Kannada.',
  {
    elder: { name: 'Amma', language: 'kn-IN' },
    elderNameToken: 'Amma',
    medicines: [
      { name: 'Heart Tablet', time: '08:00', instructions: 'takes heart tablet after breakfast' },
      { name: 'Calcium', time: '21:00', instructions: 'calcium  night' }
    ]
  }
);
// ---- English with explicit 24‑hour time ----
runTest(
  'English explicit 24h time',
  'Take the BP pill at 14:00. English.',
  {
    elder: { name: 'Papa', language: 'en-IN' },
    elderNameToken: 'Papa',
    medicines: [
      { name: 'The BP Pill', time: '14:00', instructions: 'Take the BP pill' }
    ]
  }
);
// ---- Hinglish with "aur" separator ----
runTest(
  'Hinglish with aur',
  'Dad takes Sugar tablet at 6 pm and Salt tablet at 8 am. Hindi.',
  {
    elder: { name: 'Dad', language: 'hi-IN' },
    elderNameToken: 'Dad',
    medicines: [
      { name: 'Sugar Tablet', time: '18:00', instructions: 'takes Sugar tablet' },
      { name: 'Salt Tablet', time: '08:00', instructions: 'Salt tablet' }
    ]
  }
);
// ---- Empty / garbage input ----
runTest(
  'Empty input returns safe defaults',
  '',
  {
    elder: { name: 'Papa', language: 'hi-IN' },
    elderNameToken: 'Papa',
    medicines: [
      { name: 'BP tablet', time: '08:00', instructions: '' }
    ]
  }
);
// ---- Garbage that is not a setup sentence ----
runTest(
  'Garbage input returns safe defaults without throwing',
  'random text that makes no sense at all.',
  {
    elder: { name: 'Papa', language: 'hi-IN' },
    elderNameToken: 'Papa',
    medicines: [
      { name: 'Random Text That Makes NO Sense All', time: '08:00', instructions: 'random text that makes no sense  all' }
    ]
  }
);
// ---- Elder name longer than 40 chars gets truncated ----
runTest(
  'Elder name truncated at 40 chars',
  'VeryLongElderNameVeryLongElderNameVeryLongElderName takes BP tablet at 8 am. Hindi.',
  {
    elder: { name: 'VeryLongElderNameVeryLongElderNameVeryLo', language: 'hi-IN' },
    elderNameToken: 'VeryLongElderNameVeryLongElderNameVeryLo',
    medicines: [
      { name: 'BP Tablet', time: '08:00', instructions: 'takes BP tablet' }
    ]
  }
);
// ---- No "takes" keyword ----
runTest(
  'No "takes" keyword uses default elder',
  'BP tablet at 8 am. Hindi.',
  {
    elder: { name: 'Papa', language: 'hi-IN' },
    elderNameToken: 'Papa',
    medicines: [
      { name: 'BP Tablet', time: '08:00', instructions: 'BP tablet' }
    ]
  }
);

test('Chrome STT dotted a.m. / p.m. parses to 08:00 and 21:00', () => {
  const strictAssert = require('node:assert/strict');
  const result = parseSetupText('Papa takes BP tablet at 8 a.m. and sugar tablet after dinner at 9 p.m. Hindi.');
  strictAssert.equal(result.medicines.length, 2);
  strictAssert.equal(result.medicines[0].time, '08:00');
  strictAssert.equal(result.medicines[1].time, '21:00');
});

test('Single medicine confirmText includes medicine name and 8:00 am', () => {
  const result = parseSetupText('Papa takes BP tablet at 8 am. Hindi.');
  assert.ok(result.confirmText.includes('BP Tablet'), 'confirmText should include medicine name');
  assert.ok(result.confirmText.includes('8:00 am'), 'confirmText should include 8:00 am');
});