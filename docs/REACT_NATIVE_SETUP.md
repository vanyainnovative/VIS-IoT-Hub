# React Native + Expo Setup Guide

## Why React Native + Expo?

### Single Codebase
- Write once in React Native
- Deploy to iOS, Android, and Web
- No need to learn Swift, Kotlin, or separate web frameworks

### Expo Benefits
- **Managed service** - No native setup required
- **Instant testing** - Expo Go app on real device
- **Easy builds** - EAS handles compilation
- **Hot reload** - See changes instantly
- **One dashboard** - Manage all platforms from one place

---

## Installation

### Prerequisites
```bash
node --version  # Should be v18+
npm install -g expo-cli
```

### Project Setup
```bash
cd app
npm install
cp .env.example .env
```

### Run on Different Platforms

#### Web
```bash
npm start
# Press 'w'
# Opens http://localhost:19006
```

#### iOS Simulator (Mac only)
```bash
npm start
# Press 'i'
```

#### Android Emulator
```bash
npm start
# Press 'a'
```

#### Real Device
```bash
# 1. Install Expo Go from PlayStore/AppStore
# 2. npm start
# 3. Scan QR code with Expo Go
# App loads instantly!
```

---

## Project Structure

```
app/
├── src/
│   ├── screens/          # UI screens (Login, Dashboard, Settings)
│   ├── components/       # Reusable components (DeviceCard)
│   ├── services/         # API, WebSocket, Auth
│   ├── context/          # Auth state management
│   ├── hooks/            # Custom hooks (useAuth, useSocket)
│   ├── navigation/       # Screen navigation
│   ├── types/            # TypeScript interfaces
│   ├── utils/            # Theme, helpers, constants
│   └── App.tsx           # Main app component
├── app.json              # Expo configuration
├── eas.json              # EAS build config
├── package.json
└── tsconfig.json
```

---

## Key Components

### Authentication (AuthContext)
- Manages login/logout state
- Stores JWT token securely
- Handles token verification
- Auto-login if token is valid

### Device Dashboard
- Displays all connected devices
- Real-time updates via WebSocket
- Pull-to-refresh functionality
- Error handling

### Hub
- Shows a compact Hub connection status row that opens a separate connection screen
- Provides quick-select public MQTT presets for `test.mosquitto.org:8883` with TLS and `broker.hivemq.com:1883` without TLS, plus custom host, port, TLS, and optional credentials
- Broker settings apply to all users of the backend and reset when it restarts; public unencrypted brokers are for testing only, not production VFD commands
- Shows connecting, connected, reconnecting, disconnected, and failed states with appropriate actions and broker errors
- Displays VFD telemetry received on `bhaskar/BBB001/vfd`
- Shows each header byte and register's name and value from the JSON frame in independently collapsible sections; the receive time is displayed locally
- The device is Online when a VFD payload arrived within the last 5 minutes, Telemetry stale when it is older, and No telemetry before the first payload
- Send publishes the configured frame (five header bytes `0x00`, registers 0-2 `0x0001`, and registers 3-9 `0x0000` by default) to `vis/BBB001/vfd/command`; it does not forward telemetry
- Connect/Disconnect controls the backend MQTT broker for the whole app; credentials are sent to and kept only in backend memory, separate from telemetry freshness

### Logs
- Shows received MQTT messages and successfully published outbound messages live
- Loads the latest 500 saved messages from the database when opened
- Shows the exact topic and payload when a message tile is opened
- Keeps the latest 500 live messages for the current screen session

### Settings Screen
- View user profile
- App information
- Logout functionality

---

## API Integration

### Login
```typescript
await api.post('/auth/login', {
  email: 'admin@example.com',
  password: 'admin123456'
});
```

### Get Devices
```typescript
await api.get('/devices');
// Returns: Device[]
```

### Real-time Updates
```typescript
const unsubscribe = subscribeToDeviceUpdates((update) => {
  // Update device data
});
```

---

## Building for Distribution

### iOS
```bash
eas build --platform ios
# Build for TestFlight or App Store
```

### Android
```bash
eas build --platform android
# Build for Google Play
```

### Web
```bash
expo export:web
# Deploy web-build/ folder
```

---

## Environment Variables

```env
# Backend API
EXPO_PUBLIC_API_URL=http://localhost:3000
EXPO_PUBLIC_WS_URL=http://localhost:3000

# Debug mode
DEBUG=true
```

---

## Troubleshooting

### App won't connect to backend
```bash
# Update .env with your IP
EXPO_PUBLIC_API_URL=http://192.168.1.100:3000
```

### WebSocket not updating
```bash
# Check backend is running
cd ../backend
npm start

# Verify port 3000 is open
lsof -i :3000
```

### Expo Go app crashes
```bash
# Clear cache and reinstall
npm start -- --clear
```

---

## Next Steps

1. ✅ Backend running
2. ✅ React Native app running
3. Deploy to Hostinger (see DEPLOYMENT.md)
4. Build mobile apps with EAS
5. Submit to app stores

---
