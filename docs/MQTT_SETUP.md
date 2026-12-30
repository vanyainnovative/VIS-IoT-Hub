# MQTT Broker Setup Guide

## Current Status

The backend starts with the broker configured by `MQTT_BROKER_URL` and `MQTT_PORT` (the development default is `test.mosquitto.org`). In the Hub, an authenticated user can connect the shared backend MQTT client to another MQTT-over-TCP broker by entering its host, port, TLS setting, and optional credentials.

The Hub connection screen includes quick-select presets for `test.mosquitto.org:8883` with TLS and `broker.hivemq.com:1883` without TLS, and also permits a custom broker.

This setting affects all users of the backend and lasts only until the backend restarts. Credentials are held in backend memory and are not saved to the database or browser storage. Use TLS and a trusted broker for production.

Both quick-select brokers are shared public services. HiveMQ's preset uses unencrypted MQTT on port 1883. Do not send private data or production VFD commands through public brokers.

---

## For Production: Self-Hosted MQTT on Your IP

### Option 1: Install Mosquitto on Hostinger VPS

```bash
# SSH into your server
ssh user@your-hostinger-ip

# Install Mosquitto
sudo apt-get update
sudo apt-get install -y mosquitto mosquitto-clients

# Start service
sudo systemctl start mosquitto
sudo systemctl enable mosquitto

# Allow port 1883
sudo ufw allow 1883/tcp
```

### Option 2: Update Backend Configuration

```env
# backend/.env
MQTT_BROKER_URL=mqtt://your-hostinger-ip:1883
MQTT_PORT=1883
```

---

## Verify the subscription
```bash
# Subscribe to all device topics
mosquitto_sub -h test.mosquitto.org -t "iot/devices/+/+"
```

---

## Topic Structure

```
iot/devices/{deviceId}/{dataType}

Examples:
  iot/devices/{deviceId}/temperature
  iot/devices/{deviceId}/humidity
  iot/devices/{deviceId}/brightness
```

---
