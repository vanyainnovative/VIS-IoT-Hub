module.exports = {
  brokerUrl: process.env.MQTT_BROKER_URL || 'mqtt://127.0.0.1',
  port: Number(process.env.MQTT_PORT) || 1883,
  keepalive: Number(process.env.MQTT_KEEPALIVE) || 60,
  clientId: `vis-iot-hub-backend-${Date.now()}`,
  reconnectPeriod: 0,
  connectTimeout: 30 * 1000,
};
