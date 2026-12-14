const { createClient } = require('redis');
const db = require('../config/db');
const logger = require('../utils/logger');
let redis;
let running = false;
async function callAI(endpoint, payload) {
  let response;
  try {
    response = await fetch(`${process.env.AI_SERVICE_URL || 'http://localhost:8000'}/${endpoint}`, {
      method: payload === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Service-Key': process.env.AI_SERVICE_KEY || '' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(endpoint === 'analyst' ? 135000 : 60000)
    });
  } catch (cause) {
    const error = new Error('The intelligence service is unreachable', { cause });
    error.statusCode = 503;
    throw error;
  }
  if (!response.ok) {
    const error = new Error(`AI service returned ${response.status}`);
    error.statusCode = response.status === 422 ? 400 : 503;
    throw error;
  }
  return response.json();
}
async function initialize(io) {
  await db.query(`CREATE TABLE IF NOT EXISTS intelligence_batches (
    id VARCHAR(80) PRIMARY KEY, user_id INT NOT NULL, endpoint_id VARCHAR(80) NOT NULL,
    payload JSON NOT NULL, result JSON NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_intelligence_owner (user_id, created_at), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)`);
  redis = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
  redis.on('error', e => logger.error('Telemetry Redis unavailable', e.message));
  await redis.connect();
  try { await redis.xGroupCreate('telemetry', 'detection', '0', { MKSTREAM: true }); }
  catch (e) { if (!e.message.includes('BUSYGROUP')) throw e; }
  // Blocking stream reads need their own connection so HTTP submissions can enqueue immediately.
  const reader = redis.duplicate();
  reader.on('error', e => logger.error('Telemetry stream reader unavailable', e.message));
  await reader.connect();
  running = true;
  consume(io, reader).catch(e => logger.error('Telemetry consumer stopped', e.message));
}
async function consume(io, reader) {
  const consumer = `node-${process.pid}`;
  while (running) {
    try {
      // Reclaim unacknowledged work after a crash or transient downstream error.
      const stale = await redis.xAutoClaim('telemetry', 'detection', consumer, 90000, '0-0', { COUNT: 10 });
      const fresh = stale.messages.length ? [] : await reader.xReadGroup('detection', consumer,
        [{ key: 'telemetry', id: '>' }], { COUNT: 10, BLOCK: 1000 });
      const messages = stale.messages.length ? stale.messages : (fresh || []).flatMap(s => s.messages);
      for (const message of messages) {
        const batch = JSON.parse(message.message.payload);
        const result = await callAI('detect', { events: batch.events, window_seconds: batch.window_seconds });
        await db.query('INSERT IGNORE INTO intelligence_batches (id,user_id,endpoint_id,payload,result) VALUES (?,?,?,?,?)',
          [message.id, batch.user_id, batch.endpoint_id, JSON.stringify(batch.events), JSON.stringify(result)]);
        io.to(`user:${batch.user_id}`).emit('telemetry:result', { id: message.id, endpoint_id: batch.endpoint_id, result });
        await redis.xAck('telemetry', 'detection', message.id);
        // Keep queue bounded by removing completed entries; pending work remains retryable.
        await redis.xDel('telemetry', message.id);
      }
    } catch (e) {
      logger.error('Telemetry processing failed; pending work will be retried', e.message);
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
}
async function enqueue(batch) {
  if (!redis?.isReady) { const e = new Error('Telemetry queue unavailable'); e.statusCode = 503; throw e; }
  // Admission bound prevents unbounded retention when downstream services fail.
  if (await redis.xLen('telemetry') >= 10000) { const e = new Error('Telemetry queue full'); e.statusCode = 503; throw e; }
  return redis.xAdd('telemetry', '*', { payload: JSON.stringify(batch) });
}
module.exports = { callAI, initialize, enqueue };
