const express = require('express');
const logger = require('../utils/logger');
const db = require('../config/database');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

// Get all devices with latest data
router.get('/', authMiddleware, async (req, res) => {
  try {
    const [devices] = await db.execute(`
      SELECT 
        device_id,
        data_type,
        value,
        mqtt_topic,
        received_at
      FROM device_data
      WHERE (device_id, received_at) IN (
        SELECT device_id, MAX(received_at)
        FROM device_data
        GROUP BY device_id, data_type
      )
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

module.exports = router;
