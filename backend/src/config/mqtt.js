const brokerUrl = process.env.MQTT_BROKER_URL || 'mqtt://127.0.0.1';
const defaultPort = brokerUrl.startsWith('mqtts://') ? 8883 : 1883;

module.exports = {
  brokerUrl,
  port: Number(process.env.MQTT_PORT) || defaultPort,
  keepalive: Number(process.env.MQTT_KEEPALIVE) || 60,
  clientId: `vis-iot-hub-backend-${Date.now()}`,
  reconnectPeriod: 0,
  connectTimeout: 30 * 1000,
};
