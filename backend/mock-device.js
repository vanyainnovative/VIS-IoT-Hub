const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const mqtt = require('mqtt');

const MQTT_BROKER = process.env.MQTT_BROKER_URL || 'mqtt://broker.hivemq.com';
const DEVICE_ID = 'sensor-001';
const PUBLISH_INTERVAL = 5000; // 5 seconds

let client;

const startMockDevice = () => {
  console.log('🚀 Starting mock device...');
  console.log(`📡 Connecting to MQTT broker: ${MQTT_BROKER}`);

  client = mqtt.connect(MQTT_BROKER, {
    clientId: `mock-device-${Date.now()}`,
    reconnectPeriod: 1000,
  });

  client.on('connect', () => {
    console.log('✅ Connected to MQTT broker');
    console.log(`📤 Publishing sensor data every ${PUBLISH_INTERVAL / 1000} seconds...\n`);
    publishSensorData();
  });

  client.on('error', (error) => {
    console.error('❌ MQTT error:', error.message);
  });

  client.on('disconnect', () => {
    console.warn('⚠️  Disconnected from MQTT broker');
  });
};

const publishSensorData = () => {
  setInterval(() => {
    // Simulate temperature: 20-30°C
    const temp = (Math.random() * 10 + 20).toFixed(2);

    // Simulate humidity: 40-80%
    const humidity = (Math.random() * 40 + 40).toFixed(2);

    // Simulate pressure: 1000-1020 hPa
    const pressure = (Math.random() * 20 + 1000).toFixed(2);

    const timestamp = new Date().toISOString();

    // Temperature
    const tempPayload = JSON.stringify({
      value: parseFloat(temp),
      timestamp
    });
    client.publish(`iot/devices/${DEVICE_ID}/temperature`, tempPayload);
    console.log(`[${timestamp}] 🌡️  Temperature: ${temp}°C`);

    // Humidity
    const humidityPayload = JSON.stringify({
      value: parseFloat(humidity),
      timestamp
    });
    client.publish(`iot/devices/${DEVICE_ID}/humidity`, humidityPayload);
    console.log(`[${timestamp}] 💧 Humidity: ${humidity}%`);

    // Pressure
    const pressurePayload = JSON.stringify({
      value: parseFloat(pressure),
      timestamp
    });
    client.publish(`iot/devices/${DEVICE_ID}/pressure`, pressurePayload);
    console.log(`[${timestamp}] 🔽 Pressure: ${pressure} hPa\n`);
  }, PUBLISH_INTERVAL);
};

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down mock device...');
  if (client) {
    client.end(true);
  }
  process.exit(0);
});

startMockDevice();
