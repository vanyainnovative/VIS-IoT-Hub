/*
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const mqtt = require('mqtt');

const MQTT_BROKER = process.env.MQTT_BROKER_URL || 'mqtt://broker.hivemq.com';
const DEVICE_ID = 'sensor-001';
const PUBLISH_INTERVAL = 5000;

let client;

const startMockDevice = () => {
  console.log('Starting mock device...');
  console.log(`Connecting to MQTT broker: ${MQTT_BROKER}`);

  client = mqtt.connect(MQTT_BROKER, {
    clientId: `mock-device-${Date.now()}`,
    reconnectPeriod: 1000,
  });

  client.on('connect', () => {
    console.log('Connected to MQTT broker');
    console.log(`Publishing sensor data every ${PUBLISH_INTERVAL / 1000} seconds...`);
    publishSensorData();
  });

  client.on('error', (error) => {
    console.error('MQTT error:', error.message);
  });

  client.on('disconnect', () => {
    console.warn('Disconnected from MQTT broker');
  });
};

const publishSensorData = () => {
  setInterval(() => {
    const temp = (Math.random() * 10 + 20).toFixed(2);
    const humidity = (Math.random() * 40 + 40).toFixed(2);
    const pressure = (Math.random() * 20 + 1000).toFixed(2);
    const timestamp = new Date().toISOString();

    client.publish(`iot/devices/${DEVICE_ID}/temperature`, JSON.stringify({
      value: parseFloat(temp),
      timestamp,
    }));
    client.publish(`iot/devices/${DEVICE_ID}/humidity`, JSON.stringify({
      value: parseFloat(humidity),
      timestamp,
    }));
    client.publish(`iot/devices/${DEVICE_ID}/pressure`, JSON.stringify({
      value: parseFloat(pressure),
      timestamp,
    }));
  }, PUBLISH_INTERVAL);
};

process.on('SIGINT', () => {
  console.log('Shutting down mock device...');
  if (client) {
    client.end(true);
  }
  process.exit(0);
});

startMockDevice();
*/
