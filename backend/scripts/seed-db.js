require('dotenv').config();
const mysql = require('mysql2/promise');
const authService = require('../src/services/authService');

const seedDatabase = async () => {
  try {
    console.log('Seeding database...');

    const connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || 'password',
      database: process.env.DB_NAME || 'iot_mvp',
      port: process.env.DB_PORT || 3306,
    });

    // Hash password
    const passwordHash = await authService.hashPassword('admin123456');

    // Insert default user
    console.log('Creating default user...');
    await connection.execute(
      'INSERT IGNORE INTO users (email, password_hash) VALUES (?, ?)',
      ['admin@example.com', passwordHash]
    );

    // Insert sample devices
    console.log('Creating sample devices...');
    await connection.execute(
      'INSERT IGNORE INTO devices (device_id, name, device_type) VALUES (?, ?, ?)',
      ['sensor-001', 'Living Room Temperature', 'temperature']
    );

    await connection.execute(
      'INSERT IGNORE INTO devices (device_id, name, device_type) VALUES (?, ?, ?)',
      ['sensor-001', 'Living Room Humidity', 'humidity']
    );

    await connection.execute(
      'INSERT IGNORE INTO devices (device_id, name, device_type) VALUES (?, ?, ?)',
      ['light-001', 'Bedroom Light', 'brightness']
    );

    // Insert sample data
    console.log('Creating sample data...');
    await connection.execute(
      'INSERT INTO device_data (device_id, data_type, value, mqtt_topic) VALUES (?, ?, ?, ?)',
      ['sensor-001', 'temperature', 23.5, 'iot/devices/sensor-001/temperature']
    );

    console.log('✅ Database seeding complete!');
    console.log('Default credentials:');
    console.log('  Email: admin@example.com');
    console.log('  Password: admin123456');

    await connection.end();
  } catch (error) {
    console.error('❌ Database seeding failed:', error.message);
    process.exit(1);
  }
};

seedDatabase();
