const mqtt = require('mqtt');
const logger = require('../utils/logger');
const db = require('../config/database');
const mqttConfig = require('../config/mqtt');

let client;
let connectionState = 'disconnected';
const VFD_TOPIC = 'bhaskar/BBB001/vfd';
const VFD_ACK_TOPIC = 'bhaskar/BBB001/vfd/ack';

const getStatus = () => ({
  state: connectionState,
  connected: connectionState === 'connected',
});

const emitStatus = () => {
  if (global.io) {
    global.io.emit('mqtt_status', getStatus());
  }
};

const storeMqttLog = async (direction, topic, rawPayload) => {
  const [result] = await db.execute(
    'INSERT INTO mqtt_message_logs (direction, mqtt_topic, raw_payload) VALUES (?, ?, ?)',
    [direction, topic, rawPayload]
  );
  await db.execute(`
    DELETE FROM mqtt_message_logs
    WHERE id NOT IN (
      SELECT id FROM (
        SELECT id FROM mqtt_message_logs ORDER BY id DESC LIMIT 500
      ) AS latest_messages
    )
  `);

  const entry = {
    id: result.insertId,
    direction,
    topic,
    rawPayload,
    receivedAt: new Date().toISOString(),
  };
  if (global.io) {
    global.io.emit('mqtt_log', entry);
  }
  return entry;
};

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
    return getStatus();
  }

  logger.info('Starting MQTT service...');
  connectionState = 'connecting';
  emitStatus();

  const activeClient = mqtt.connect(mqttConfig.brokerUrl, {
    port: mqttConfig.port,
    clientId: mqttConfig.clientId,
    keepalive: mqttConfig.keepalive,
    reconnectPeriod: 1000,
    connectTimeout: mqttConfig.connectTimeout,
    clean: true,
    protocolVersion: 4,
  });
  client = activeClient;

  activeClient.on('connect', () => {
    if (client !== activeClient) return;
    connectionState = 'connected';
    emitStatus();
    logger.info(`✅ Connected to MQTT broker: ${mqttConfig.brokerUrl}`);

    const topics = ['iot/devices/+/+', VFD_TOPIC, VFD_ACK_TOPIC];
    activeClient.subscribe(topics, (error) => {
      if (error) {
        logger.error('❌ Failed to subscribe:', error);
      } else {
        logger.info(`✅ Subscribed to: ${topics.join(', ')}`);
      }
    });
  });

  activeClient.on('error', (error) => {
    logger.error('❌ MQTT Connection Error:', error.message);
  });

  activeClient.on('reconnect', () => {
    if (client !== activeClient) return;
    connectionState = 'connecting';
    emitStatus();
    logger.warn('⚠️ MQTT Reconnecting...');
  });

  activeClient.on('close', () => {
    if (client !== activeClient) return;
    connectionState = 'connecting';
    emitStatus();
  });

  activeClient.on('message', async (topic, message) => {
    if (client !== activeClient) return;
    const rawPayload = message.toString();
    try {
      await storeMqttLog('received', topic, rawPayload);
    } catch (error) {
      logger.error('Failed to store incoming MQTT message log:', error.message);
    }

    if (topic === VFD_ACK_TOPIC) {
      logger.info(`MQTT acknowledgement received on ${topic} (${message.length} bytes)`);
      return;
    }

    try {
      const parsedTopic = parseTopic(topic);
      if (!parsedTopic) {
        logger.warn(`Ignoring unsupported MQTT topic: ${topic}`);
        return;
      }

      let payload;
      try {
        payload = JSON.parse(rawPayload);
      } catch (_error) {
        payload = rawPayload;
      }

      const isStructuredFrame = Boolean(
        payload
        && typeof payload === 'object'
        && !Array.isArray(payload)
        && payload.frame_info
        && Array.isArray(payload.registers)
      );

      if (topic === VFD_TOPIC || isStructuredFrame) {
        await db.execute(`
          INSERT INTO mqtt_payloads (mqtt_topic, raw_payload, received_at)
          VALUES (?, ?, NOW())
          ON DUPLICATE KEY UPDATE
            raw_payload = VALUES(raw_payload),
            received_at = NOW()
        `, [topic, rawPayload]);

        const receivedAt = new Date().toISOString();
        if (global.io) {
          global.io.emit('mqtt_payload', { topic, rawPayload, receivedAt });
        }

        logger.info(`MQTT payload received on ${topic} (${message.length} bytes)`);
        return;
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

  activeClient.on('disconnect', () => {
    logger.warn('Disconnected from MQTT broker');
  });

  return getStatus();
};

const stop = () => {
  logger.info('Stopping MQTT service...');
  const activeClient = client;
  client = null;
  connectionState = 'disconnected';
  if (activeClient) {
    activeClient.end(true);
  }
  emitStatus();
  return getStatus();
};

const publish = (topic, message) => {
  const activeClient = client;
  if (!activeClient || !activeClient.connected) {
    const error = new Error('MQTT client not connected');
    logger.error(error.message);
    return Promise.reject(error);
  }

  const rawPayload = typeof message === 'string' ? message : JSON.stringify(message);
  return new Promise((resolve, reject) => {
    activeClient.publish(topic, rawPayload, async (publishError) => {
      if (publishError) {
        logger.error('MQTT publish failed:', publishError.message);
        reject(publishError);
        return;
      }

      logger.debug(`Published to ${topic}:`, message);
      try {
        resolve(await storeMqttLog('sent', topic, rawPayload));
      } catch (error) {
        logger.error('MQTT publish succeeded but its log could not be stored:', error.message);
        reject(error);
      }
    });
  });
};

module.exports = {
  start,
  stop,
  publish,
  getStatus,
  getClient: () => client
};
