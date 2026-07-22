module.exports = {
  brokerUrl: process.env.MQTT_BROKER_URL || 'mqtt://test.mosquitto.org',
  port: process.env.MQTT_PORT || 1883,
  keepalive: process.env.MQTT_KEEPALIVE || 60,
  clientId: `vis-iot-hub-backend-${Date.now()}`,
  reconnectPeriod: 1000,
  connectTimeout: 30 * 1000,
};
