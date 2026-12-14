const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const db = require('../src/config/db');
const { owned } = require('../src/middleware/ownership');
const { JWT_SECRET } = require('../src/config/security');
const { authenticateToken } = require('../src/middleware/authMiddleware');
function response() { return { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } }; }
test('ownership scopes query to authenticated user and hides other users resources', async () => {
  const original = db.query;
  try {
    db.query = async (sql, params) => { assert.match(sql, /o.created_by=\?/); assert.deepEqual(params, [12, 7]); return []; };
    const res = response(); let allowed = false;
    await owned('assessment', r => r.params.id)({ params: { id: '12' }, user: { id: 7 } }, res, () => { allowed = true; });
    assert.equal(res.statusCode, 404); assert.equal(allowed, false);
    db.query = async () => [{ id: 1 }];
    await owned('assessment', r => r.params.id)({ params: { id: '12' }, user: { id: 7 } }, response(), () => { allowed = true; });
    assert.equal(allowed, true);
  } finally { db.query = original; }
});
test('authentication rejects absent and expired tokens', () => {
  for (const headers of [{}, { authorization: 'Bearer ' + jwt.sign({ id: 1 }, JWT_SECRET, { expiresIn: -1 }) }]) {
    const res = response(); let allowed = false;
    authenticateToken({ headers }, res, () => { allowed = true; });
    assert.equal(allowed, false); assert.ok([401, 403].includes(res.statusCode));
  }
});
test('public registration cannot grant administrator role', async () => {
  const original = db.query;
  try {
    db.query = async (sql, params) => {
      if (sql.startsWith('SELECT')) return [];
      assert.equal(params[4], 'assessor'); return { insertId: 7 };
    };
    const res = response();
    await require('../src/controllers/authController').register({ body: { username: 'test', email: 't@example.com', password: 'test-only-password', full_name: 'Test', role: 'admin' } }, res, e => { throw e; });
    assert.equal(res.statusCode, 201); assert.equal(res.body.data.user.role, 'assessor');
  } finally { db.query = original; }
});
