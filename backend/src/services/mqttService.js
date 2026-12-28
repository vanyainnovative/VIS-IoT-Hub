const mqtt = require('mqtt');
const logger = require('../utils/logger');
const db = require('../config/database');
const mqttConfig = require('../config/mqtt');

let client;

const parseTopic = (topic) => {
  const parts = topic.split('/').filter(Boolean);

  if (parts[0] === 'iot' && parts[1] === 'devices' && parts.length >= 4) {
    return { deviceId: parts[2], dataType: parts[3] };
  }

  if (parts.length >= 3) {
    return { deviceId: parts[1], dataType: parts[2] };
  }

  return null;
};

const getPayloadValue = (payload, dataType) => {
  if (typeof payload === 'number') return payload;
  if (payload && typeof payload === 'object') {
    return payload.value ??
      payload[dataType] ??
      payload[dataType === 'temperature' ? 'temperature' : dataType] ??
      payload[dataType === 'humidity' ? 'humidity' : dataType] ??
      payload[dataType === 'pressure' ? 'pressure' : dataType];
  }
  return payload;
};

const start = () => {
  if (client) {
    logger.info('MQTT service already started');
    return;
  }

  logger.info('Starting MQTT service...');

  client = mqtt.connect(mqttConfig.brokerUrl, {
    port: mqttConfig.port,
    clientId: mqttConfig.clientId,
    keepalive: mqttConfig.keepalive,
    reconnectPeriod: 1000,
    connectTimeout: mqttConfig.connectTimeout,
    clean: true,
    protocolVersion: 4,
  });

  client.on('connect', () => {
    logger.info(`✅ Connected to MQTT broker: ${mqttConfig.brokerUrl}`);

    const topics = ['iot/devices/+/+', 'bhaskar/+/+'];
    client.subscribe(topics, (error) => {
      if (error) {
        logger.error('❌ Failed to subscribe:', error);
      } else {
        logger.info(`✅ Subscribed to: ${topics.join(', ')}`);
      }
    });
  });

  client.on('error', (error) => {
    logger.error('❌ MQTT Connection Error:', error.message);
  });

  client.on('reconnect', () => {
    logger.warn('⚠️ MQTT Reconnecting...');
  });

  client.on('message', async (topic, message) => {
    try {
      const parsedTopic = parseTopic(topic);
      if (!parsedTopic) {
        logger.warn(`Ignoring unsupported MQTT topic: ${topic}`);
        return;
      }

      let payload;
      try {
        payload = JSON.parse(message.toString());
      } catch (_error) {
        payload = message.toString();
      }

      const { deviceId, dataType } = parsedTopic;
      const value = getPayloadValue(payload, dataType);

      if (value === undefined || value === null || Number.isNaN(Number(value))) {
        logger.warn(`Ignoring message with no numeric value: ${topic}`);
        return;
      }

      logger.debug(`MQTT message received: ${topic}`, payload);

      await db.execute(
        'INSERT IGNORE INTO devices (device_id, name, device_type) VALUES (?, ?, ?)',
        [deviceId, `${deviceId} - ${dataType}`, dataType]
      );

      const sensorName =
        (payload && typeof payload === 'object' && (payload.sensor || payload.sensor_name)) ||
        (dataType === 'temperature' ? 'Temperature Sensor' : dataType);
      const unit =
        (payload && typeof payload === 'object' && (payload.unit || payload.units)) ||
        ({ temperature: '°C', humidity: '%', pressure: 'hPa', brightness: '%' }[dataType] || '');

      await db.execute(
        'INSERT INTO device_data (device_id, data_type, value, mqtt_topic, sensor_name, unit, received_at) VALUES (?, ?, ?, ?, ?, ?, NOW())',
        [deviceId, dataType, Number(value), topic, sensorName, unit]
      );

      if (global.io) {
        global.io.emit('device_update', {
          deviceId,
          dataType,
          value: Number(value),
          mqttTopic: topic,
          sensorName,
          unit,
          timestamp: (payload && payload.timestamp) || new Date().toISOString()
        });
      }

      logger.info(`Data stored for ${deviceId}/${dataType}: ${value}`);
    } catch (error) {
      logger.error('Error processing MQTT message:', error.message);
    }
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
