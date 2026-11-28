'use strict';

const test = require('node:test');
const assert = require('node:assert');

const app = require('../server/index');

let server;
let baseUrl;

async function api(pathname, options = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const body = await res.json();
  return { status: res.status, body, headers: res.headers };
}

test.before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  // Start every run from seed data so assertions are deterministic.
  await api('/api/demo/reset', { method: 'POST' });
});

test.after(async () => {
  await api('/api/demo/reset', { method: 'POST' });
  await new Promise((resolve) => server.close(resolve));
});

test('GET /api/health reports ok and integration flags', async () => {
  const { status, body } = await api('/api/health');
  assert.strictEqual(status, 200);
  assert.strictEqual(body.status, 'ok');
  assert.ok(!Number.isNaN(Date.parse(body.time)), 'time is an ISO timestamp');
  assert.deepStrictEqual(body.integrations, { gemini: false, twilio: false });
});

test('security headers are set on every response', async () => {
  const { headers } = await api('/api/health');
  assert.match(headers.get('content-security-policy'), /default-src 'self'/);
  assert.strictEqual(headers.get('x-content-type-options'), 'nosniff');
  assert.strictEqual(headers.get('referrer-policy'), 'no-referrer');
  assert.strictEqual(headers.get('x-frame-options'), 'DENY');
});

test('GET /api/profile returns elder, family, medicines and settings', async () => {
  const { status, body } = await api('/api/profile');
  assert.strictEqual(status, 200);
  assert.strictEqual(body.profile.elder.id, 'elder_1');
  assert.strictEqual(body.profile.elder.name, 'Papa');
  assert.strictEqual(body.profile.family.relation, 'son');
  assert.strictEqual(body.medicines.length, 2);
  assert.strictEqual(body.settings.demoMode, true);
  assert.strictEqual(body.settings.retrySeconds, 15);
  assert.strictEqual(body.settings.realRetrySeconds, 900);
});

test('PUT /api/profile updates name, language, medicines and settings', async () => {
  const current = (await api('/api/profile')).body;

  const { status, body } = await api('/api/profile', {
    method: 'PUT',
    body: JSON.stringify({
      profile: { elder: { name: 'Test Papa', language: 'en-IN' }, family: { name: 'Test Son' } },
      medicines: [
        ...current.medicines,
        { name: 'Vitamin D', time: '13:30', instructions: 'after lunch', colour: 'yellow', shape: 'round' }
      ],
      settings: { demoMode: false }
    })
  });

  assert.strictEqual(status, 200);
  assert.strictEqual(body.profile.elder.name, 'Test Papa');
  assert.strictEqual(body.profile.elder.language, 'en-IN');
  assert.strictEqual(body.profile.family.name, 'Test Son');
  assert.strictEqual(body.medicines.length, 3);
  assert.match(body.medicines[2].id, /^med_/);
  assert.strictEqual(body.settings.demoMode, false);

  // Persisted, not just echoed.
  const reread = (await api('/api/profile')).body;
  assert.strictEqual(reread.profile.elder.name, 'Test Papa');
});

test('PUT /api/profile rejects bad input with 400', async () => {
  const cases = [
    { profile: { elder: { name: '' } } },
    { profile: { elder: { name: 'x'.repeat(41) } } },
    { profile: { elder: { language: 'fr-FR' } } },
    { medicines: [{ name: 'Bad time', time: '25:00' }] },
    { medicines: [{ name: 'No time' }] },
    { medicines: Array.from({ length: 9 }, (_, i) => ({ name: `Med ${i}`, time: '08:00' })) },
    { settings: { demoMode: 'yes' } }
  ];

  for (const payload of cases) {
    const { status, body } = await api('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    assert.strictEqual(status, 400, `expected 400 for ${JSON.stringify(payload)}`);
    assert.strictEqual(body.error.code, 'BAD_REQUEST');
  }

  // Rejected writes must not touch stored data.
  const profile = (await api('/api/profile')).body;
  assert.strictEqual(profile.profile.elder.name, 'Test Papa');
});

test('PUT /api/profile allows empty instructions on a new medicine', async () => {
  const current = (await api('/api/profile')).body;
  const { status, body } = await api('/api/profile', {
    method: 'PUT',
    body: JSON.stringify({
      medicines: [
        ...current.medicines,
        { name: 'Calcium', time: '20:00', instructions: '', colour: 'white', shape: 'round' }
      ]
    })
  });
  assert.strictEqual(status, 200);
  assert.strictEqual(body.medicines[body.medicines.length - 1].instructions, '');
});

test('GET /api/doses lists doses newest first with medicineName', async () => {
  const { status, body } = await api('/api/doses');
  assert.strictEqual(status, 200);
  assert.ok(Array.isArray(body.doses));
  assert.strictEqual(body.doses.length, 3);

  const times = body.doses.map((dose) => Date.parse(dose.scheduledFor));
  const sorted = [...times].sort((a, b) => b - a);
  assert.deepStrictEqual(times, sorted, 'doses are sorted newest first');

  for (const dose of body.doses) {
    assert.ok(dose.medicineName.length > 0);
    assert.ok(['pending', 'taken', 'missed', 'unconfirmed'].includes(dose.status));
  }
});

test('GET /api/doses supports status, q and range filters', async () => {
  const taken = (await api('/api/doses?status=taken')).body.doses;
  assert.ok(taken.length > 0);
  assert.ok(taken.every((dose) => dose.status === 'taken'));

  const bp = (await api('/api/doses?q=BP')).body.doses;
  assert.ok(bp.length > 0);
  assert.ok(bp.every((dose) => dose.medicineName.toLowerCase().includes('bp')));

  const today = (await api('/api/doses?range=today')).body.doses;
  assert.ok(today.length >= 1, 'the seed has one dose scheduled today');
  assert.ok(today.every((dose) => !Number.isNaN(Date.parse(dose.scheduledFor))));

  const week = (await api('/api/doses?range=week')).body.doses;
  assert.ok(week.length >= today.length);

  const badStatus = await api('/api/doses?status=nonsense');
  assert.strictEqual(badStatus.status, 400);
  assert.strictEqual(badStatus.body.error.code, 'BAD_REQUEST');

  const badRange = await api('/api/doses?range=decade');
  assert.strictEqual(badRange.status, 400);
});

test('GET /api/doses/summary returns counts and localised text', async () => {
  const { status, body } = await api('/api/doses/summary');
  assert.strictEqual(status, 200);
  assert.strictEqual(typeof body.taken, 'number');
  assert.strictEqual(typeof body.total, 'number');
  assert.ok(body.taken <= body.total);
  assert.ok(Date.parse(body.from) < Date.parse(body.to));
  assert.ok(body.text['en-IN'].includes(String(body.total)));
  assert.ok(body.text['hi-IN'].length > 0);
  assert.ok(body.text['kn-IN'].length > 0);
});

test('GET /api/alerts lists alerts and POST /api/alerts/:id/ack acknowledges', async () => {
  const list = await api('/api/alerts');
  assert.strictEqual(list.status, 200);
  assert.strictEqual(list.body.alerts.length, 1);
  assert.strictEqual(list.body.alerts[0].acknowledged, false);

  const id = list.body.alerts[0].id;
  const ack = await api(`/api/alerts/${id}/ack`, { method: 'POST' });
  assert.strictEqual(ack.status, 200);
  assert.strictEqual(ack.body.alert.id, id);
  assert.strictEqual(ack.body.alert.acknowledged, true);

  const reread = await api('/api/alerts');
  assert.strictEqual(reread.body.alerts[0].acknowledged, true);

  const missing = await api('/api/alerts/alert_missing/ack', { method: 'POST' });
  assert.strictEqual(missing.status, 404);
  assert.strictEqual(missing.body.error.code, 'NOT_FOUND');
});

test('unknown /api routes return JSON 404', async () => {
  const { status, body } = await api('/api/not-a-route');
  assert.strictEqual(status, 404);
  assert.strictEqual(body.error.code, 'NOT_FOUND');
});

test('POST /api/demo/reset reseeds the store', async () => {
  const reset = await api('/api/demo/reset', { method: 'POST' });
  assert.strictEqual(reset.status, 200);
  assert.deepStrictEqual(reset.body, { ok: true });

  const profile = (await api('/api/profile')).body;
  assert.strictEqual(profile.profile.elder.name, 'Papa');
  assert.strictEqual(profile.profile.elder.language, 'hi-IN');
  assert.strictEqual(profile.medicines.length, 2);
  assert.strictEqual(profile.settings.demoMode, true);

  const doses = (await api('/api/doses')).body.doses;
  assert.strictEqual(doses.length, 3);

  const alerts = (await api('/api/alerts')).body.alerts;
  assert.strictEqual(alerts.length, 1);
  assert.strictEqual(alerts[0].acknowledged, false);
});

test('POST /api is rate limited per IP and answers 429 JSON', async () => {
  const savedMax = process.env.RATE_LIMIT_MAX;
  // A low cap proves the 429 path without waiting a real 60 s window.
  process.env.RATE_LIMIT_MAX = '3';
  app.locals.resetRateLimit();

  try {
    for (let i = 1; i <= 3; i += 1) {
      const allowed = await api('/api/health');
      assert.strictEqual(allowed.status, 200, `request ${i} is inside the limit`);
    }

    const blocked = await api('/api/health');
    assert.strictEqual(blocked.status, 429);
    assert.strictEqual(blocked.body.error.code, 'RATE_LIMITED');
    assert.strictEqual(blocked.body.error.message, 'Too many requests. Please slow down.');
    assert.ok(Number(blocked.headers.get('retry-after')) > 0, 'tells the client when to retry');

    // Static files stay exempt, so the app shell still loads while throttled.
    const page = await fetch(`${baseUrl}/`);
    assert.strictEqual(page.status, 200);
  } finally {
    if (savedMax === undefined) delete process.env.RATE_LIMIT_MAX;
    else process.env.RATE_LIMIT_MAX = savedMax;
    app.locals.resetRateLimit();
  }
});
