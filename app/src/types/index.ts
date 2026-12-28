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
