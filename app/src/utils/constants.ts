// API Configuration
// Expo replaces these public environment variables when creating production bundles.
// @ts-expect-error Expo injects EXPO_PUBLIC_API_URL during bundling.
const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL;
// @ts-expect-error Expo injects EXPO_PUBLIC_WS_URL during bundling.
const configuredWsUrl = process.env.EXPO_PUBLIC_WS_URL;
const browserLocation = globalThis as typeof globalThis & { location?: { origin?: string } };
const webOrigin = browserLocation.location?.origin || '';

export const API_URL = (configuredApiUrl || webOrigin || 'http://127.0.0.1:3000').replace(/\/$/, '');
export const WS_URL = (configuredWsUrl || configuredApiUrl || webOrigin || 'http://127.0.0.1:3000').replace(/\/$/, '');

// Storage Keys
export const STORAGE_AUTH_TOKEN = 'auth_token';
export const STORAGE_REFRESH_TOKEN = 'refresh_token';
export const STORAGE_USER = 'user';

// MQTT Topics
export const MQTT_DEVICES_PATTERN = 'iot/devices/+/+';
export const MQTT_DEVICE_TELEMETRY = 'iot/devices/{deviceId}/telemetry';
export const MQTT_DEVICE_STATUS = 'iot/devices/{deviceId}/status';
