const crypto = require('crypto');
const secret = process.env.JWT_SECRET;
if (process.env.NODE_ENV === 'production' && (!secret || secret.length < 32 || /your_|viva_2026/.test(secret))) {
  throw new Error('Set a unique JWT_SECRET of at least 32 characters for production');
}
module.exports = { JWT_SECRET: secret || crypto.randomBytes(48).toString('hex') };
