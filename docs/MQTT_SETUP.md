# MQTT Broker Setup Guide

## Current Status
✅ Using public broker: `test.mosquitto.org`

This works for MVP testing!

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

## Testing

### With CLI Tools
```bash
# Subscribe to all device topics
mosquitto_sub -h test.mosquitto.org -t "iot/devices/+/+"

# Publish test message
mosquitto_pub -h test.mosquitto.org -t "iot/devices/sensor-001/temperature" -m '{"value": 25.5}'
```

### With Mock Device
```bash
cd backend
node mock-device.js
```

---

## Topic Structure

```
iot/devices/{deviceId}/{dataType}

Examples:
  iot/devices/sensor-001/temperature  → 25.5°C
  iot/devices/sensor-001/humidity     → 60%
  iot/devices/light-001/brightness    → 85%
```

---
