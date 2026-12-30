const mqtt = require('mqtt');
const logger = require('../utils/logger');
const db = require('../config/database');
const mqttConfig = require('../config/mqtt');

let client;
let connectionState = 'disconnected';
let latestLogId = 0;
let connectionError = null;
const initialBrokerUrl = new URL(mqttConfig.brokerUrl);
let brokerConfig = {
  host: initialBrokerUrl.hostname,
  port: mqttConfig.port || Number(initialBrokerUrl.port) || 1883,
  tls: initialBrokerUrl.protocol === 'mqtts:',
  username: initialBrokerUrl.username || undefined,
  password: initialBrokerUrl.password || undefined,
};
const VFD_TOPIC = 'bhaskar/BBB001/vfd';
const VFD_ACK_TOPIC = 'bhaskar/BBB001/vfd/ack';

const getStatus = () => ({
  state: connectionState,
  connected: connectionState === 'connected',
  error: connectionError,
  broker: {
    host: brokerConfig.host,
    port: brokerConfig.port,
    tls: brokerConfig.tls,
    credentialsConfigured: Boolean(brokerConfig.username || brokerConfig.password),
  },
});

const getSocketStatus = () => {
  const { state, connected, error } = getStatus();
  return { state, connected, error };
};

const normalizeBrokerConfig = (settings) => {
  const invalidConfig = (message) => {
    const error = new Error(message);
    error.statusCode = 400;
    return error;
  };

  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    throw invalidConfig('Broker settings are required');
  }

  const { host, port, tls, username, password } = settings;
  if (typeof host !== 'string' || !host.trim()) {
    throw invalidConfig('Broker host is required');
  }
  if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw invalidConfig('Broker port must be an integer between 1 and 65535');
  }
  if (typeof tls !== 'boolean') {
    throw invalidConfig('TLS must be enabled or disabled');
  }
  if (username !== undefined && typeof username !== 'string') {
    throw invalidConfig('Broker username must be a string');
  }
  if (password !== undefined && typeof password !== 'string') {
    throw invalidConfig('Broker password must be a string');
  }

  const normalizedHost = host.trim();
  let brokerUrl;
  try {
    brokerUrl = new URL(`${tls ? 'mqtts' : 'mqtt'}://${normalizedHost}:${port}`);
  } catch (_error) {
    throw invalidConfig('Enter a valid broker hostname or IP address');
  }
  if ((brokerUrl.pathname && brokerUrl.pathname !== '/') || brokerUrl.search || brokerUrl.hash || brokerUrl.username || brokerUrl.password) {
    throw invalidConfig('Enter only the broker hostname or IP address, without a URL path or credentials');
  }

  return {
    host: brokerUrl.hostname,
    port,
    tls,
    username: username?.trim() || undefined,
    password: password || undefined,
  };
};

const isSameBrokerConfig = (left, right) => (
  left.host === right.host
  && left.port === right.port
  && left.tls === right.tls
  && left.username === right.username
  && left.password === right.password
);

const emitStatus = () => {
  if (global.io) {
    global.io.emit('mqtt_status', getSocketStatus());
  }
};

const storeMqttLog = (direction, topic, rawPayload) => {
  latestLogId = Math.max(Date.now() * 1000, latestLogId + 1);
  const entry = {
    id: latestLogId,
    direction,
    topic,
    rawPayload,
    receivedAt: new Date().toISOString(),
  };
  if (global.io) {
    global.io.emit('mqtt_log', entry);
  }

  void (async () => {
    try {
      await db.execute(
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
    } catch (error) {
      logger.error('Failed to persist MQTT message log:', error.message);
    }
  })();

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

const start = (settings) => {
  const nextBrokerConfig = settings === undefined
    ? brokerConfig
    : normalizeBrokerConfig(settings);

  if (client && isSameBrokerConfig(nextBrokerConfig, brokerConfig) && connectionState === 'connected') {
    logger.info('MQTT service already started');
    return getStatus();
  }

  if (client) {
    stop();
  }

  brokerConfig = nextBrokerConfig;
  connectionError = null;
  logger.info('Starting MQTT service...');
  connectionState = 'connecting';
  emitStatus();

  const brokerUrl = `${brokerConfig.tls ? 'mqtts' : 'mqtt'}://${brokerConfig.host}`;
  const activeClient = mqtt.connect(brokerUrl, {
    port: brokerConfig.port,
    clientId: mqttConfig.clientId,
    keepalive: mqttConfig.keepalive,
    reconnectPeriod: 5000,
    connectTimeout: mqttConfig.connectTimeout,
    clean: true,
    protocolVersion: 4,
    ...(brokerConfig.username ? { username: brokerConfig.username } : {}),
    ...(brokerConfig.password ? { password: brokerConfig.password } : {}),
  });
  client = activeClient;
  let hasConnected = false;

  activeClient.on('connect', () => {
    if (client !== activeClient) return;
    hasConnected = true;
    connectionState = 'connected';
    connectionError = null;
    emitStatus();
    logger.info(`✅ Connected to MQTT broker: ${brokerUrl}:${brokerConfig.port}`);

    const topics = ['iot/devices/+/+', VFD_TOPIC, VFD_ACK_TOPIC];
    activeClient.subscribe(topics, (error) => {
      if (error) {
        connectionError = `Connected, but failed to subscribe: ${error.message}`;
        emitStatus();
        logger.error('❌ Failed to subscribe:', error);
      } else {
        connectionError = null;
        emitStatus();
        logger.info(`✅ Subscribed to: ${topics.join(', ')}`);
      }
    });
  });

  activeClient.on('error', (error) => {
    if (client !== activeClient) return;
    connectionError = error.message;
    if (!activeClient.connected) {
      connectionState = hasConnected ? 'reconnecting' : 'error';
      if (!hasConnected) {
        client = null;
        activeClient.end(true);
      }
    }
    emitStatus();
    logger.error('❌ MQTT Connection Error:', error.message);
  });

  activeClient.on('reconnect', () => {
    if (client !== activeClient) return;
    connectionState = 'reconnecting';
    emitStatus();
    logger.warn('⚠️ MQTT Reconnecting...');
  });

  activeClient.on('close', () => {
    if (client !== activeClient) return;
    if (connectionState === 'connected' || connectionState === 'connecting') {
      connectionState = 'reconnecting';
      emitStatus();
    }
  });

  activeClient.on('message', async (topic, message) => {
    if (client !== activeClient) return;
    const rawPayload = message.toString();
    storeMqttLog('received', topic, rawPayload);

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
        const receivedAt = new Date().toISOString();
        if (global.io) {
          global.io.emit('mqtt_payload', { topic, rawPayload, receivedAt });
        }

        logger.info(`MQTT payload received on ${topic} (${message.length} bytes)`);
        await db.execute(`
          INSERT INTO mqtt_payloads (mqtt_topic, raw_payload, received_at)
          VALUES (?, ?, NOW())
          ON DUPLICATE KEY UPDATE
            raw_payload = VALUES(raw_payload),
            received_at = NOW()
        `, [topic, rawPayload]);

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
  connectionError = null;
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
    activeClient.publish(topic, rawPayload, (publishError) => {
      if (publishError) {
        logger.error('MQTT publish failed:', publishError.message);
        reject(publishError);
        return;
      }

      logger.debug(`Published to ${topic}:`, message);
      resolve(storeMqttLog('sent', topic, rawPayload));
    });
  });
};

module.exports = {
  start,
  stop,
  publish,
  getStatus,
  getSocketStatus,
  getClient: () => client
};
