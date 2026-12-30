# REST API Documentation

## Base URL
```
https://your-domain.com/api
```

## Authentication
All endpoints (except login) require JWT token in headers:
```
Authorization: Bearer <token>
```

---

## Auth Endpoints

### 1. Login
**POST** `/auth/login`

**Request:**
```json
{
  "email": "admin@example.com",
  "password": "admin123456"
}
```

**Response (200):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "email": "admin@example.com"
  }
}
```

**Error (401):**
```json
{
  "error": "Invalid credentials"
}
```

---

### 2. Verify Token
**GET** `/auth/verify`

**Headers:**
```
Authorization: Bearer <token>
```

**Response (200):**
```json
{
  "user": {
    "id": 1,
    "email": "admin@example.com"
  }
}
```

**Error (401):**
```json
{
  "error": "Invalid token"
}
```

---

## Device Endpoints

### 1. Get All Devices
**GET** `/devices`

**Headers:**
```
Authorization: Bearer <token>
```

**Response (200):**
```json
[
  {
    "device_id": "device-001",
    "data_type": "temperature",
    "value": 25.5,
    "mqtt_topic": "iot/devices/device-001/temperature",
    "received_at": "2026-07-22T10:30:00.000Z"
  },
  {
    "device_id": "device-001",
    "data_type": "humidity",
    "value": 60.2,
    "mqtt_topic": "iot/devices/device-001/humidity",
    "received_at": "2026-07-22T10:30:00.000Z"
  }
]
```

---

### 2. Get Device Details
**GET** `/devices/:deviceId`

**Parameters:**
- `deviceId` (string, required) - Device ID (e.g., "device-001")

**Headers:**
```
Authorization: Bearer <token>
```

**Response (200):**
```json
[
  {
    "device_id": "device-001",
    "data_type": "temperature",
    "value": 25.5,
    "mqtt_topic": "iot/devices/device-001/temperature",
    "received_at": "2026-07-22T10:30:00.000Z"
  },
  {
    "device_id": "device-001",
    "data_type": "temperature",
    "value": 24.8,
    "mqtt_topic": "iot/devices/device-001/temperature",
    "received_at": "2026-07-22T10:25:00.000Z"
  }
]
```

Returns last 100 readings ordered by most recent.

---

### Connect to an MQTT broker
**POST** `/devices/mqtt/connect`

Connects the backend's shared MQTT client to the supplied broker. This changes the broker for every user of this backend. Broker settings and credentials remain in backend memory only and reset when the backend restarts.

**Request:**
```json
{
  "host": "broker.example.com",
  "port": 8883,
  "tls": true,
  "username": "optional-user",
  "password": "optional-password"
}
```

Use a hostname or IP address without a scheme or path. MQTT over TCP is used; TLS is controlled by `tls`. Credentials are optional and are never returned by status or included in logs.

**Response (200):**
```json
{
  "state": "connecting",
  "connected": false,
  "error": null,
  "broker": {
    "host": "broker.example.com",
    "port": 8883,
    "tls": true,
    "credentialsConfigured": true
  }
}
```

`state` can be `disconnected`, `connecting`, `connected`, `reconnecting`, or `error`. `GET /devices/mqtt/status` returns the same status shape. `POST /devices/mqtt/disconnect` stops the shared connection.

---

### Send the current VFD payload
**POST** `/devices/mqtt/command`

Publishes the configured Vanya command frame (serialized as a JSON string) to `vis/BBB001/vfd/command`. It does not forward the latest telemetry frame.

**Request:**
```json
{
  "rawPayload": "<JSON-stringified configured command frame>"
}
```

**Response (200):**
```json
{
  "success": true,
  "topic": "vis/BBB001/vfd/command"
}
```

---

## WebSocket Events

### Connect
```javascript
const socket = io('https://your-domain.com');

socket.on('connect', () => {
  console.log('Connected');
});
```

### Device Update
**Event:** `device_update`

**Payload:**
```json
{
  "deviceId": "device-001",
  "dataType": "temperature",
  "value": 25.5,
  "timestamp": "2026-07-22T10:30:00.000Z"
}
```

**Example:**
```javascript
socket.on('device_update', (data) => {
  console.log(`${data.deviceId}/${data.dataType}: ${data.value}`);
  // Update UI with new data
});
```

### Disconnect
```javascript
socket.on('disconnect', () => {
  console.log('Disconnected');
});
```

### Connection Error
```javascript
socket.on('connect_error', (error) => {
  console.error('Connection error:', error);
});
```

---

## Response Codes

| Code | Meaning |
|------|----------|
| 200 | Success |
| 400 | Bad Request |
| 401 | Unauthorized |
| 404 | Not Found |
| 500 | Server Error |

---

## Rate Limiting

API enforces rate limiting:
- 100 requests per 15 minutes per IP
- WebSocket connections: unlimited

---

## Example Usage

### JavaScript/React
```javascript
import axios from 'axios';

const api = axios.create({
  baseURL: 'https://your-domain.com/api'
});

// Add auth token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Login
const { data } = await api.post('/auth/login', {
  email: 'admin@example.com',
  password: 'admin123456'
});
localStorage.setItem('auth_token', data.token);

// Get devices
const devices = await api.get('/devices');
console.log(devices.data);
```

### cURL
```bash
# Login
TOKEN=$(curl -s -X POST https://your-domain.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"admin123456"}' \
  | jq -r '.token')

# Get devices
curl -H "Authorization: Bearer $TOKEN" \
  https://your-domain.com/api/devices
```

---
