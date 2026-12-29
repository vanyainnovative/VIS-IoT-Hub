const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mysql = require('mysql2/promise');

const createDatabase = async () => {
  try {
    console.log('Setting up database...');

    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || 'password',
      port: process.env.DB_PORT || 3306,
    });

    const dbName = process.env.DB_NAME || 'iot_mvp';

    console.log(`Creating database: ${dbName}`);
    await connection.query(`CREATE DATABASE IF NOT EXISTS ${dbName}`);

    await connection.query(`USE ${dbName}`);

    console.log('Creating users table...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT PRIMARY KEY AUTO_INCREMENT,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('Creating devices table...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS devices (
        id INT PRIMARY KEY AUTO_INCREMENT,
        device_id VARCHAR(100) UNIQUE NOT NULL,
        name VARCHAR(255),
        device_type VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    console.log('Creating device_data table...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS device_data (
        id INT PRIMARY KEY AUTO_INCREMENT,
        device_id VARCHAR(100),
        data_type VARCHAR(100),
        value FLOAT,
        mqtt_topic VARCHAR(255),
        sensor_name VARCHAR(255),
        unit VARCHAR(50),
        received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (device_id) REFERENCES devices(device_id),
        INDEX idx_device_id (device_id),
        INDEX idx_received_at (received_at)
      )
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS mqtt_payloads (
        mqtt_topic VARCHAR(255) PRIMARY KEY,
        raw_payload LONGTEXT NOT NULL,
        received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS mqtt_message_logs (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        direction VARCHAR(8) NOT NULL,
        mqtt_topic VARCHAR(255) NOT NULL,
        raw_payload LONGTEXT NOT NULL,
        received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_mqtt_message_logs_received_at (received_at, id)
      )
    `);

    const [sensorColumn] = await connection.query("SHOW COLUMNS FROM device_data LIKE 'sensor_name'");
    if (sensorColumn.length === 0) {
      await connection.query('ALTER TABLE device_data ADD COLUMN sensor_name VARCHAR(255) AFTER mqtt_topic');
    }

    const [unitColumn] = await connection.query("SHOW COLUMNS FROM device_data LIKE 'unit'");
    if (unitColumn.length === 0) {
      await connection.query('ALTER TABLE device_data ADD COLUMN unit VARCHAR(50) AFTER sensor_name');
    }

    console.log('✅ Database setup complete!');
    await connection.end();
  } catch (error) {
    console.error('❌ Database setup failed:', error.message);
    process.exit(1);
  }
};

createDatabase();