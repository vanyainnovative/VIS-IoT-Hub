# IoT Device Integration Guide

## Supported Devices

### ✅ Already Tested
- MyMQTT App (Playstore/Appstore)
- test.mosquitto.org broker

### ✅ Easy to Implement
- ESP32 with Arduino IDE
- Arduino with MQTT Shield
- Raspberry Pi with Python

---

## ESP32 Example (Arduino)

```cpp
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>

const char* ssid = "YOUR_WIFI";
const char* password = "YOUR_PASSWORD";
const char* mqtt_server = "test.mosquitto.org";

WiFiClient espClient;
PubSubClient client(espClient);

void setup() {
  Serial.begin(115200);
  WiFi.begin(ssid, password);
  client.setServer(mqtt_server, 1883);
  client.setCallback(callback);
}

void loop() {
  if (!client.connected()) {
    reconnect();
  }
  client.loop();
  
  // Publish sensor data every 5 seconds
  publishSensorData();
  delay(5000);
}

void publishSensorData() {
  float temp = 25.5;  // Read from sensor
  
  StaticJsonDocument<200> doc;
  doc["value"] = temp;
  doc["timestamp"] = "2026-07-22T10:30:00Z";
  
  char buffer[256];
  serializeJson(doc, buffer);
  
  client.publish("iot/devices/sensor-001/temperature", buffer);
}
```

---

## Python Example (Raspberry Pi)

```python
import paho.mqtt.client as mqtt
import json
import time
import random
from datetime import datetime

broker = "test.mosquitto.org"
device_id = "sensor-001"

client = mqtt.Client()
client.connect(broker, 1883, 60)
client.loop_start()

while True:
    temp = round(random.uniform(20, 30), 2)
    humidity = round(random.uniform(40, 80), 2)
    
    payload = {
        "value": temp,
        "timestamp": datetime.now().isoformat()
    }
    
    client.publish(
        f"iot/devices/{device_id}/temperature",
        json.dumps(payload)
    )
    
    time.sleep(5)
```

---

## Testing Without Device

See Mock Device section in backend README

---
