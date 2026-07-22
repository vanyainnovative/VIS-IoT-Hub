# VIS-IoT-Hub - MVP (React Native)

**Secure • Scalable • Real-Time IoT Device Management**

A lightweight IoT device monitoring platform built with React Native. IoT devices publish telemetry data to an MQTT broker, the backend receives it, and the mobile/web dashboard displays it in real-time.

## 🎯 MVP Scope

### What's Included ✅
- IoT devices sending data via MQTT
- Backend receiving MQTT messages
- MySQL storage of device data
- Mobile app (iOS/Android) + Web dashboard displaying live device status
- User authentication (login)
- Real-time updates via WebSocket
- Single codebase for Web & Mobile (Expo)

### What's NOT Included (v2+) ❌
- Frontend commands to control devices
- Device onboarding/registration API
- Device firmware updates
- Advanced analytics & historical charts

---

## Quick Start

### Prerequisites
- Node.js 18+
- MySQL 8.0+
- Git

### 1. Backend Setup (5 minutes)
```bash
cd backend
npm install
cp .env.example .env
npm run setup-db
npm run seed-db
npm start
```

Backend runs on: http://localhost:3000

### 2. React Native App Setup (5 minutes)
```bash
cd ../app
npm install
npm start
# Press 'w' for web, 'i' for iOS, 'a' for Android
```

### 3. Test with Mock Device (New Terminal)
```bash
cd backend
node mock-device.js
```

Watch the dashboard update in real-time! 🎉

---

## Architecture

```
┌──────────────────┐
│   IoT Devices    │  Publishing sensor data every 5 seconds
│  (MQTT Publisher)│
└────────┬─────────┘
         │ MQTT Publish
         │ (Telemetry Data)
         ↓
┌──────────────────────────────┐
│    MQTT Broker               │  Receives & distributes messages
│  (test.mosquitto.org)        │
└────────┬─────────────────────┘
         │ MQTT Subscribe
         │
         ↓
┌──────────────────────────────┐
│   Backend Server             │  Node.js + Express
│  - MQTT Client               │  - Receives data
│  - REST API                  │  - Stores in MySQL
│  - WebSocket Server          │  - Broadcasts updates
└────────┬─────────────────────┘
         │ REST API + WebSocket
         │
    ┌────┴────┐
    ↓         ↓
┌────────────────────┐    ┌──────────────────┐
│  React Native App  │    │   Web Dashboard  │
│  (iOS/Android)     │    │   (Browser)      │
│  (Expo)            │    │  (Same code)     │
└────────┬───────────┘    └──────────┬───────┘
         │                           │
         └───────────┬───────────────┘
                     ↓
         ┌──────────────────────────┐
         │   MySQL Database         │
         │  - Users (login)         │
         │  - Device Data           │
         └──────────────────────────┘
```

---

## File Structure

```
VIS-IoT-Hub/
├── backend/                        # Node.js Backend ✅
│   ├── src/
│   │   ├── config/                # Configuration files
│   │   ├── services/              # Business logic (MQTT, Auth)
│   │   ├── routes/                # API endpoints
│   │   ├── middleware/            # Auth, error handling
│   │   └── utils/                 # Logger
│   ├── scripts/                   # Database setup & seeding
│   ├── mock-device.js             # Mock IoT device for testing ✅
│   ├── package.json
│   └── .env.example
│
├── app/                           # React Native App (Coming Next)
│   ├── src/
│   │   ├── screens/               # UI screens
│   │   ├── components/            # Reusable components
│   │   ├── services/              # API, WebSocket
│   │   ├── context/               # Auth context
│   │   ├── hooks/                 # Custom hooks
│   │   ├── navigation/            # Screen routing
│   │   ├── types/                 # TypeScript types
│   │   └── utils/                 # Theme, helpers
│   └── app.json                   # Expo config
│
└── docs/                          # Documentation (Coming Next)
    ├── MQTT_SETUP.md
    ├── DEVICE_SETUP.md
    ├── REACT_NATIVE_SETUP.md
    └── DEPLOYMENT.md
```

---

## Backend API Endpoints

### Authentication
```
POST   /api/auth/login      - User login
       Body: { email, password }
       Response: { token, refreshToken, user }

GET    /api/auth/verify     - Verify JWT token
       Headers: Authorization: Bearer <token>
```

### Devices
```
GET    /api/devices         - Get all devices with latest data
       Headers: Authorization: Bearer <token>
       Response: [{ device_id, data_type, value, received_at }]

GET    /api/devices/:id     - Get specific device's data history
       Headers: Authorization: Bearer <token>
```

---

## Default Credentials (Development)

**Email:** `admin@example.com`  
**Password:** `admin123456`

---

## Database Schema

```sql
-- Users
CREATE TABLE users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Devices
CREATE TABLE devices (
  id INT PRIMARY KEY AUTO_INCREMENT,
  device_id VARCHAR(100) UNIQUE NOT NULL,  -- e.g., "sensor-001"
  name VARCHAR(255),
  device_type VARCHAR(100),                 -- e.g., "temperature"
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Device Data (Telemetry)
CREATE TABLE device_data (
  id INT PRIMARY KEY AUTO_INCREMENT,
  device_id VARCHAR(100),
  data_type VARCHAR(100),
  value FLOAT,
  mqtt_topic VARCHAR(255),
  received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (device_id) REFERENCES devices(device_id)
);
```

---

## MQTT Topic Structure

Devices publish to topics following this pattern:

```
iot/devices/{deviceId}/{dataType}

Examples:
  iot/devices/sensor-001/temperature      → 25.5
  iot/devices/sensor-001/humidity         → 60.0
  iot/devices/sensor-001/pressure         → 1008.5
  iot/devices/light-001/brightness        → 85
  iot/devices/motion-001/detected         → true
```

Payload format (JSON):
```json
{
  "value": 25.5,
  "timestamp": "2026-07-22T10:30:00Z"
}
```

---

## Testing Without Physical IoT Device

### ✅ Method 1: Mock Device (Automatic)
```bash
cd backend
node mock-device.js

# Simulates: temperature, humidity, pressure
# Publishes every 5 seconds
```

### ✅ Method 2: MyMQTT App (Manual)
- Download from PlayStore/AppStore
- Broker: `test.mosquitto.org` or `localhost`
- Publish: `iot/devices/sensor-001/temperature`
- Payload: `{"value": 25.5}`

### ✅ Method 3: CLI Tools
```bash
# Subscribe (watch for messages)
mosquitto_sub -h test.mosquitto.org -t "iot/devices/+/+"

# Publish test message
mosquitto_pub -h test.mosquitto.org -t "iot/devices/sensor-001/temperature" -m '{"value": 25.5}'
```

---

## WebSocket Events (Real-time Updates)

### Server → Client
```javascript
socket.on('device_update', (data) => {
  // {
  //   deviceId: 'sensor-001',
  //   dataType: 'temperature',
  //   value: 25.5,
  //   timestamp: '2026-07-22T10:30:00Z'
  // }
});
```

---

## Environment Variables

### Backend (.env)
```env
# Server
PORT=3000
NODE_ENV=development

# Database
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=password
DB_NAME=iot_mvp
DB_PORT=3306

# MQTT
MQTT_BROKER_URL=mqtt://test.mosquitto.org
MQTT_PORT=1883

# JWT
JWT_SECRET=your_super_secret_key_here
JWT_EXPIRY=15m
```

### React Native (app/.env)
```env
EXPO_PUBLIC_API_URL=http://localhost:3000
EXPO_PUBLIC_WS_URL=http://localhost:3000
```

---

## Troubleshooting

### ❌ Backend won't start
```bash
# Check if port 3000 is in use
lsof -i :3000

# Kill process
kill -9 <PID>
```

### ❌ Database connection failed
```bash
# Check MySQL is running
mysql -u root -p

# Update .env with correct credentials
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
```

### ❌ Mock device not publishing
```bash
# Check MQTT broker is reachable
mosquitto_sub -h test.mosquitto.org -t "test"

# Test with CLI publish
mosquitto_pub -h test.mosquitto.org -t "test" -m "hello"
```

### ❌ Dashboard not updating
```bash
# Check WebSocket connection in browser DevTools
# Network tab → WS filter
# Should show ws://localhost:3000/socket.io/?...
```

---

## Next Steps

### Phase 1: Backend ✅ DONE
- [x] Node.js server setup
- [x] MQTT client integration
- [x] MySQL database
- [x] JWT authentication
- [x] REST API endpoints
- [x] WebSocket for real-time updates
- [x] Mock device for testing

### Phase 2: React Native Frontend (Next)
- [ ] Expo project setup
- [ ] Login screen
- [ ] Dashboard with device cards
- [ ] Real-time WebSocket updates
- [ ] Web deployment (Expo)
- [ ] iOS/Android builds (EAS)

### Phase 3: Advanced Features (v2+)
- [ ] Device control commands
- [ ] Push notifications
- [ ] Offline sync
- [ ] Historical charts
- [ ] Device grouping

---

## Testing Checklist

- [x] Backend starts
- [x] Database initializes
- [x] Mock device connects to MQTT
- [x] Backend receives MQTT messages
- [x] Data stores in MySQL
- [ ] React Native app starts
- [ ] Login works
- [ ] Dashboard shows devices
- [ ] Real-time updates work
- [ ] Web version runs

---

## Architecture Highlights

✅ **One Codebase** - iOS, Android, Web from same React Native code  
✅ **Real-Time** - WebSocket for instant updates (< 1 second)  
✅ **Scalable** - MQTT for unlimited devices  
✅ **Secure** - JWT auth, password hashing, HTTPS ready  
✅ **Tested** - Mock device included for development  
✅ **Future Proof** - Easy to add commands, notifications, etc.  

---

## Documentation

📚 Coming Next:
- [REACT_NATIVE_SETUP.md](./docs/REACT_NATIVE_SETUP.md) - Frontend development guide
- [MQTT_SETUP.md](./docs/MQTT_SETUP.md) - MQTT broker setup (your IP)
- [DEVICE_SETUP.md](./docs/DEVICE_SETUP.md) - Connect real IoT devices
- [DEPLOYMENT.md](./docs/DEPLOYMENT.md) - Deploy to Hostinger
- [API.md](./docs/API.md) - Complete API reference

---

## Support

📧 **Email:** support@vanyainnovative.com  
🐛 **Issues:** [GitHub Issues](https://github.com/vanyainnovative/VIS-IoT-Hub/issues)  
📚 **Docs:** [Documentation](./docs/)  

---

**Made with ❤️ by VIS IoT Team**

Backend MVP Complete ✅

Next: React Native Frontend
