require('dotenv').config();
const mysql = require('mysql2/promise');

const createDatabase = async () => {
  try {
    console.log('Setting up database...');

    // Connect to MySQL without database
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || 'password',
      port: process.env.DB_PORT || 3306,
    });

    const dbName = process.env.DB_NAME || 'iot_mvp';

    // Create database
    console.log(`Creating database: ${dbName}`);
    await connection.execute(`CREATE DATABASE IF NOT EXISTS ${dbName}`);

    // Select database
    await connection.execute(`USE ${dbName}`);

    // Create users table
    console.log('Creating users table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id INT PRIMARY KEY AUTO_INCREMENT,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create devices table
    console.log('Creating devices table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS devices (
        id INT PRIMARY KEY AUTO_INCREMENT,
        device_id VARCHAR(100) UNIQUE NOT NULL,
        name VARCHAR(255),
        device_type VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Create device_data table
    console.log('Creating device_data table...');
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS device_data (
        id INT PRIMARY KEY AUTO_INCREMENT,
        device_id VARCHAR(100),
        data_type VARCHAR(100),
        value FLOAT,
        mqtt_topic VARCHAR(255),
        received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (device_id) REFERENCES devices(device_id),
        INDEX idx_device_id (device_id),
        INDEX idx_received_at (received_at)
      )
    `);

    console.log('✅ Database setup complete!');
    await connection.end();
  } catch (error) {
    console.error('❌ Database setup failed:', error.message);
    process.exit(1);
  }
};

createDatabase();
