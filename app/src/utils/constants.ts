// API Configuration
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
export const WS_URL = (process.env.EXPO_PUBLIC_WS_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');

// Storage Keys
export const STORAGE_AUTH_TOKEN = 'auth_token';
export const STORAGE_REFRESH_TOKEN = 'refresh_token';
export const STORAGE_USER = 'user';

// MQTT Topics
export const MQTT_DEVICES_PATTERN = 'iot/devices/+/+';
export const MQTT_DEVICE_TELEMETRY = 'iot/devices/{deviceId}/telemetry';
export const MQTT_DEVICE_STATUS = 'iot/devices/{deviceId}/status';
