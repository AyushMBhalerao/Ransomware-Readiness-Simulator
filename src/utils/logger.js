/**
 * Logger Utility
 * Provides timestamped and styled console logs for debugging and audit trails.
 */

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  magenta: '\x1b[35m',
  gray: '\x1b[90m'
};

function getTimestamp() {
  return new Date().toISOString().replace('T', ' ').substring(0, 19);
}

const logger = {
  info: (msg, meta = '') => {
    console.log(`${colors.gray}[${getTimestamp()}]${colors.reset} ${colors.cyan}[INFO]${colors.reset} ${msg}`, meta);
  },
  success: (msg, meta = '') => {
    console.log(`${colors.gray}[${getTimestamp()}]${colors.reset} ${colors.green}[SUCCESS]${colors.reset} ${msg}`, meta);
  },
  warn: (msg, meta = '') => {
    console.warn(`${colors.gray}[${getTimestamp()}]${colors.reset} ${colors.yellow}[WARN]${colors.reset} ${msg}`, meta);
  },
  error: (msg, err = '') => {
    console.error(`${colors.gray}[${getTimestamp()}]${colors.reset} ${colors.red}[ERROR]${colors.reset} ${msg}`, err);
  },
  http: (msg) => {
    console.log(`${colors.gray}[${getTimestamp()}]${colors.reset} ${colors.magenta}[HTTP]${colors.reset} ${msg}`);
  }
};

if (process.env.LOG_FORMAT === 'json') {
  for (const level of Object.keys(logger)) logger[level] = (message, metadata = '') =>
    console.log(JSON.stringify({ timestamp: new Date().toISOString(), level, message, metadata }));
}
module.exports = logger;
