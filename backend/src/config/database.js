require('dotenv').config();
const mysql = require('mysql2/promise');
const logger = require('../utils/logger');

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'Ronaldo@2028',
  database: process.env.DB_NAME || 'iot_mvp',
  port: process.env.DB_PORT || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelayMs: 0,
});

// Test connection without crashing the process so MQTT service can still start.
pool.getConnection().then((connection) => {
  logger.info('Database connection established');
  connection.release();
}).catch((error) => {
  logger.error('Database connection failed:', error.message);
});

module.exports = pool;
