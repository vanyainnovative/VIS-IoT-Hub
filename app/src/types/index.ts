export interface User {
  id: number;
  email: string;
}

export interface Device {
  device_id: string;
  data_type: string;
  value: number;
  mqtt_topic: string;
  sensor_name?: string;
  unit?: string;
  received_at: string;
}

export interface DeviceUpdate {
  deviceId: string;
  dataType: string;
  value: number;
  mqttTopic: string;
  sensorName?: string;
  unit?: string;
  timestamp: string;
}

export interface MqttPayloadUpdate {
  topic: string;
  rawPayload: string;
  receivedAt: string;
}

export interface MqttMessageLog {
  id: number;
  direction: 'received' | 'sent';
  topic: string;
  rawPayload: string;
  receivedAt: string;
}

export interface MqttConnectionStatus {
  state: 'connecting' | 'connected' | 'disconnected' | 'reconnecting' | 'error';
  connected: boolean;
  error: string | null;
  broker: {
    host: string;
    port: number;
    tls: boolean;
    credentialsConfigured: boolean;
  };
}

// Socket status events omit broker details; fetch those from the authenticated API.
export type MqttStatusUpdate = Omit<MqttConnectionStatus, 'broker'>;

export interface AuthState {
  isLoading: boolean;
  isSignedIn: boolean;
  user: User | null;
}

export interface LoginResponse {
  token: string;
  refreshToken: string;
  user: User;
}

export interface AuthContextType {
  state: AuthState;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}
