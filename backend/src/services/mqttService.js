const mqtt = require('mqtt');
const logger = require('../utils/logger');
const db = require('../config/database');
const mqttConfig = require('../config/mqtt');

let client;

const start = () => {
  logger.info('Starting MQTT service...');

  client = mqtt.connect(mqttConfig.brokerUrl, {
    port: mqttConfig.port,
    clientId: mqttConfig.clientId,
    keepalive: mqttConfig.keepalive,
    reconnectPeriod: mqttConfig.reconnectPeriod,
    connectTimeout: mqttConfig.connectTimeout,
  });

  client.on('connect', () => {
    logger.info('Connected to MQTT broker');
    // Subscribe to all device topics
    client.subscribe('iot/devices/+/+', (error) => {
      if (error) {
        logger.error('Failed to subscribe:', error);
      } else {
        logger.info('Subscribed to iot/devices/+/+');
      }
    });
  });

  client.on('message', async (topic, message) => {
    try {
      const payload = JSON.parse(message.toString());
      const [, , deviceId, dataType] = topic.split('/');

      logger.debug(`MQTT message received: ${topic}`, payload);

      // Store in database
      const [result] = await db.execute(
        'INSERT INTO device_data (device_id, data_type, value, mqtt_topic, received_at) VALUES (?, ?, ?, ?, NOW())',
        [deviceId, dataType, payload.value || payload, topic]
      );

      // Ensure device exists
      await db.execute(
        'INSERT IGNORE INTO devices (device_id, name, device_type) VALUES (?, ?, ?)',
        [deviceId, `${deviceId} - ${dataType}`, dataType]
      );

      // Broadcast to all connected clients
      if (global.io) {
        global.io.emit('device_update', {
          deviceId,
          dataType,
          value: payload.value || payload,
          timestamp: new Date().toISOString()
        });
      }

      logger.debug(`Data stored for ${deviceId}/${dataType}`);
    } catch (error) {
      logger.error('Error processing MQTT message:', error.message);
    }
  });

  client.on('error', (error) => {
    logger.error('MQTT error:', error.message);
  });

  client.on('disconnect', () => {
    logger.warn('Disconnected from MQTT broker');
  });
};

const stop = () => {
  logger.info('Stopping MQTT service...');
  if (client) {
    client.end(true);
  }
};

const publish = (topic, message) => {
  if (client && client.connected) {
    client.publish(topic, JSON.stringify(message));
    logger.debug(`Published to ${topic}:`, message);
  } else {
    logger.error('MQTT client not connected');
  }
};

module.exports = {
  start,
  stop,
  publish,
  getClient: () => client
};
