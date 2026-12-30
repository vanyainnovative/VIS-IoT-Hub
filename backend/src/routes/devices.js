const express = require('express');
const logger = require('../utils/logger');
const db = require('../config/database');
const authMiddleware = require('../middleware/authMiddleware');
const mqttService = require('../services/mqttService');

const router = express.Router();
const VFD_COMMAND_TOPIC = 'vis/BBB001/vfd/command';

// Get historical readings filtered by device, data type, and time window
router.get('/history', authMiddleware, async (req, res) => {
  try {
    const deviceId = typeof req.query.deviceId === 'string' ? req.query.deviceId : '';
    const dataType = typeof req.query.dataType === 'string' ? req.query.dataType : '';
    const allowedHours = [1, 2, 6, 12, 24];
    const hours = allowedHours.includes(Number(req.query.hours)) ? Number(req.query.hours) : 24;

    const conditions = ['received_at >= NOW() - INTERVAL ' + hours + ' HOUR'];
    const params = [];

    if (deviceId) {
      conditions.push('device_id = ?');
      params.push(deviceId);
    }

    if (dataType) {
      conditions.push('data_type = ?');
      params.push(dataType);
    }

    const [readings] = await db.execute(`
      SELECT
        device_id,
        data_type,
        value,
        mqtt_topic,
        sensor_name,
        unit,
        received_at
      FROM device_data
      WHERE ${conditions.join(' AND ')}
      ORDER BY received_at DESC
      LIMIT 500
    `, params);

    res.json(readings);
  } catch (error) {
    logger.error('Get history error:', error.message);
    res.status(500).json({ error: 'Failed to fetch reading history' });
  }
});

// Get the latest raw MQTT frame for a topic
router.get('/mqtt-payload', authMiddleware, async (req, res) => {
  try {
    const topic = typeof req.query.topic === 'string' ? req.query.topic : '';
    if (!topic) {
      return res.status(400).json({ error: 'MQTT topic is required' });
    }

    const [rows] = await db.execute(
      'SELECT mqtt_topic, raw_payload, received_at FROM mqtt_payloads WHERE mqtt_topic = ?',
      [topic]
    );

    if (rows.length === 0) {
      return res.json({ topic, rawPayload: null, receivedAt: null });
    }

    res.json({
      topic: rows[0].mqtt_topic,
      rawPayload: rows[0].raw_payload,
      receivedAt: rows[0].received_at,
    });
  } catch (error) {
    logger.error('Get MQTT payload error:', error.message);
    res.status(500).json({ error: 'Failed to fetch MQTT payload' });
  }
});

router.get('/mqtt/status', authMiddleware, (req, res) => {
  res.json(mqttService.getStatus());
});

router.post('/mqtt/connect', authMiddleware, (req, res) => {
  try {
    res.json(mqttService.start(req.body));
  } catch (error) {
    logger.error('Connect MQTT broker error:', error.message);
    res.status(error.statusCode || 500).json({
      error: error.statusCode === 400 ? error.message : 'Failed to connect to MQTT broker',
    });
  }
});

router.post('/mqtt/disconnect', authMiddleware, (req, res) => {
  res.json(mqttService.stop());
});

router.post('/mqtt/command', authMiddleware, async (req, res) => {
  const rawPayload = req.body?.rawPayload;
  if (typeof rawPayload !== 'string' || rawPayload.trim().length === 0) {
    return res.status(400).json({ error: 'A VFD payload is required' });
  }

  try {
    await mqttService.publish(VFD_COMMAND_TOPIC, rawPayload);
    res.json({ success: true, topic: VFD_COMMAND_TOPIC });
  } catch (error) {
    logger.error('Send VFD command error:', error.message);
    res.status(500).json({ error: 'Failed to send VFD command' });
  }
});

router.get('/mqtt-logs', authMiddleware, async (req, res) => {
  try {
    const [logs] = await db.execute(`
      SELECT id, direction, mqtt_topic, raw_payload, received_at
      FROM mqtt_message_logs
      ORDER BY id DESC
      LIMIT 500
    `);

    res.json(logs.map((log) => ({
      id: log.id,
      direction: log.direction,
      topic: log.mqtt_topic,
      rawPayload: log.raw_payload,
      receivedAt: log.received_at,
    })));
  } catch (error) {
    logger.error('Get MQTT logs error:', error.message);
    res.status(500).json({ error: 'Failed to fetch MQTT logs' });
  }
});

router.delete('/mqtt-logs', authMiddleware, async (req, res) => {
  try {
    await db.execute('DELETE FROM mqtt_message_logs');
    if (global.io) {
      global.io.emit('mqtt_logs_cleared');
    }
    res.json({ success: true });
  } catch (error) {
    logger.error('Clear MQTT logs error:', error.message);
    res.status(500).json({ error: 'Failed to clear MQTT logs' });
  }
});

// Get all devices with latest data
router.get('/', authMiddleware, async (req, res) => {
  try {
    const [devices] = await db.execute(`
      WITH ranked_readings AS (
        SELECT
          id,
          device_id,
          data_type,
          value,
          mqtt_topic,
          sensor_name,
          unit,
          received_at,
          ROW_NUMBER() OVER (
            PARTITION BY device_id, data_type
            ORDER BY received_at DESC, id DESC
          ) AS rn
        FROM device_data
      )
      SELECT
        device_id,
        data_type,
        value,
        mqtt_topic,
        sensor_name,
        unit,
        received_at
      FROM ranked_readings
      WHERE rn = 1
      ORDER BY device_id, data_type
    `);

    res.json(devices);
  } catch (error) {
    logger.error('Get devices error:', error.message);
    res.status(500).json({ error: 'Failed to fetch devices' });
  }
});

// Get specific device data
router.get('/:deviceId', authMiddleware, async (req, res) => {
  try {
    const { deviceId } = req.params;

    const [data] = await db.execute(`
      SELECT 
        device_id,
        data_type,
        value,
        mqtt_topic,
        sensor_name,
        unit,
        received_at
      FROM device_data
      WHERE device_id = ?
      ORDER BY received_at DESC
      LIMIT 100
    `, [deviceId]);

    res.json(data);
  } catch (error) {
    logger.error('Get device error:', error.message);
    res.status(500).json({ error: 'Failed to fetch device' });
  }
});

// Send ON/OFF command to a device over MQTT
router.post('/:deviceId/control', authMiddleware, async (req, res) => {
  try {
    const { deviceId } = req.params;
    const command = typeof req.body?.command === 'string'
      ? req.body.command.trim().toUpperCase()
      : '';

    if (!['ON', 'OFF'].includes(command)) {
      return res.status(400).json({ error: 'Command must be ON or OFF' });
    }

    const [rows] = await db.execute(
      'SELECT mqtt_topic FROM device_data WHERE device_id = ? ORDER BY received_at DESC LIMIT 1',
      [deviceId]
    );

    let controlTopic;
    if (rows.length > 0 && rows[0].mqtt_topic.startsWith('bhaskar/')) {
      controlTopic = `bhaskar/${deviceId}/control`;
    } else {
      controlTopic = `iot/devices/${deviceId}/control`;
    }

    await mqttService.publish(controlTopic, {
      device: deviceId,
      command,
      timestamp: new Date().toISOString(),
    });

    res.json({ deviceId, command, topic: controlTopic });
  } catch (error) {
    logger.error('Device control error:', error.message);
    res.status(500).json({ error: 'Failed to send device command' });
  }
});

module.exports = router;
