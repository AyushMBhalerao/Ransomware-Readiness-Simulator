const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const service = require('../src/services/intelligenceService');
const db = require('../src/config/db');
const { JWT_SECRET } = require('../src/config/security');
const { errorHandler } = require('../src/middleware/errorHandler');
test('intelligence gateway validates telemetry, binds ownership, and loads owned analyst context', async () => {
  const oldEnqueue = service.enqueue, oldAI = service.callAI, oldQuery = db.query;
  const app = express(); app.use(express.json());
  app.use('/api/intelligence', require('../src/routes/intelligenceRoutes'));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}/api/intelligence`;
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt.sign({ id: 17 }, JWT_SECRET, { expiresIn: '1h' }) };
  try {
    assert.equal((await fetch(base + '/telemetry')).status, 401);
    const invalid = await fetch(base + '/telemetry', { method: 'POST', headers, body: JSON.stringify({ events: [] }) });
    assert.equal(invalid.status, 400);
    service.enqueue = async batch => {
      assert.equal(batch.user_id, 17);
      assert.equal(batch.events[0].secret, undefined);
      return '1-0';
    };
    const accepted = await fetch(base + '/telemetry', { method: 'POST', headers, body: JSON.stringify({
      endpoint_id: 'lab-a', user_id: 999,
      events: [{ event_type: 'MODIFY', file_path: 'test.locked', timestamp: 1, secret: 'discard' }]
    }) });
    assert.equal(accepted.status, 202);
    const blank = await fetch(base + '/analyst', { method: 'POST', headers, body: JSON.stringify({ question: '    ' }) });
    assert.equal(blank.status, 400);
    db.query = async (sql, params) => { assert.deepEqual(params, [3, 17]); return []; };
    assert.equal((await fetch(base + '/analyst', { method: 'POST', headers, body: JSON.stringify({ question: 'Explain recovery', assessment_id: 3 }) })).status, 404);
    db.query = async () => [{ id: 3, readiness_score: 40 }];
    service.callAI = async (endpoint, body) => {
      assert.equal(endpoint, 'analyst'); assert.equal(body.context.readiness_score, 40);
      return { mode: 'retrieval_only', answer: 'Evidence [1]', sources: [] };
    };
    const answer = await fetch(base + '/analyst', { method: 'POST', headers, body: JSON.stringify({ question: 'Explain recovery', assessment_id: 3, context: { readiness_score: 100 } }) });
    assert.equal(answer.status, 200); assert.equal((await answer.json()).data.mode, 'retrieval_only');
  } finally {
    service.enqueue = oldEnqueue; service.callAI = oldAI; db.query = oldQuery;
    await new Promise(resolve => server.close(resolve));
  }
});
