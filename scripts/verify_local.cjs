// Run inside the Compose app container. Fixtures use a unique identity per run.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const mysql = require('mysql2/promise');

async function verify() {
  const base = process.env.VERIFY_BASE_URL || 'http://nginx/api';
  const names = [];
  const db = await mysql.createConnection({
    host: process.env.DB_HOST, user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, database: process.env.DB_NAME
  });
  async function request(path, token, body, status = 200) {
    const response = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: body && JSON.stringify(body)
    });
    assert.equal(response.status, status, path + ' HTTP ' + response.status);
    if (response.headers.get('content-type')?.includes('application/pdf')) {
      assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
      return;
    }
    return (await response.json()).data;
  }
  async function register() {
    const username = 'verify_' + randomUUID().replaceAll('-', '');
    const password = randomUUID();
    const email = username + '@example.invalid';
    await request('/auth/register', null, { username, email, password, full_name: 'Verification fixture' }, 201);
    names.push(username);
    return (await request('/auth/login', null, { username, password })).token;
  }
  try {
    await request('/health');
    await request('/intelligence/analyst/status', null, null, 401);
    const owner = await register();
    const peer = await register();
    const { organization } = await request('/organizations', owner, { name: 'Verification fixture', industry: 'Education' }, 201);
    const { assessment } = await request('/assessments', owner, { organization_id: organization.id, title: 'Recovery exercise' }, 201);
    const id = assessment.id;
    const { domains } = await request('/assessments/domains', owner);
    const answers = domains.flatMap(d => d.controls.map(c => ({ control_id: c.id, answer: 'PARTIALLY_IMPLEMENTED' })));
    await request('/assessments/' + id + '/answers', owner, { answers });
    const { results } = await request('/assessments/' + id + '/calculate', owner, {});
    assert.ok(Number.isFinite(Number(results.readiness_score)) && results.maturity_level);
    const { scenarios } = await request('/simulator/scenarios', owner);
    await request('/simulator/run', owner, { assessment_id: id, scenario_id: scenarios[0].id });
    await request('/recommendations/generate', owner, { assessment_id: id });
    for (const kind of ['executive', 'technical']) await request('/reports/' + id + '/' + kind, owner);
    console.log('Scored', answers.length, 'controls. Verified maturity, simulation, recommendations and both PDFs.');
    const payload = { question: 'How should we protect our backups and test restoration?', assessment_id: id };
    await request('/intelligence/analyst', peer, payload, 404);
    assert.equal((await request('/intelligence/analyst/status', owner)).available, true);
    const answer = await request('/intelligence/analyst', owner, payload);
    assert.equal(answer.mode, 'rag', answer.notice || answer.mode);
    const refs = [...answer.answer.matchAll(/\[(\d+)\]/g)];
    assert.ok(refs.length && refs.every(m => answer.sources.some(s => s.citation === Number(m[1]) && s.url?.startsWith('https://'))));
    const unrelated = await request('/intelligence/analyst', owner, { question: 'What is a recipe for carrot cake?' });
    assert.equal(unrelated.mode, 'insufficient_evidence');
    console.log('Local generation, numbered source references, unrelated question and assessment ownership passed.');
  } finally {
    for (const username of names) {
      const [users] = await db.execute('SELECT id FROM users WHERE username=? AND email=?', [username, username + '@example.invalid']);
      if (users.length) {
        await db.execute('DELETE FROM organizations WHERE created_by=?', [users[0].id]);
        await db.execute('DELETE FROM users WHERE id=?', [users[0].id]);
      }
    }
    await db.end();
  }
}
verify().catch(error => { console.error(error.message); process.exitCode = 1; });
