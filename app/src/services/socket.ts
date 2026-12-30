import io, { Socket } from 'socket.io-client';
import { WS_URL } from '../utils/constants';
import {
  DeviceUpdate,
  MqttConnectionStatus,
  MqttMessageLog,
  MqttPayloadUpdate,
} from '../types';

let socket: Socket | null = null;
let connectionOwners = 0;

const getSocket = (): Socket => {
  if (!socket) {
    socket = io(WS_URL, {
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 50,
      autoConnect: false,
      transports: ['websocket', 'polling'],
      withCredentials: false,
      forceNew: true,
    });

    socket.on('connect', () => {
      console.log('WebSocket connected');
    });

    socket.on('disconnect', () => {
      console.log('WebSocket disconnected');
    });

    socket.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error);
    });
  }
  return socket;
};

const ensureSocketConnected = (): void => {
  const s = getSocket();
  if (!s.connected && !s.active) {
    console.log('Connecting to WebSocket server...', WS_URL);
    s.connect();
  }
};

export const connectSocket = (): void => {
  connectionOwners += 1;
  ensureSocketConnected();
};

export const disconnectSocket = (): void => {
  connectionOwners = Math.max(0, connectionOwners - 1);
  if (connectionOwners === 0) {
    if (socket && (socket.connected || socket.active)) {
      socket.disconnect();
    }
    socket = null;
  }
};

export const onDeviceUpdate = (callback: (data: DeviceUpdate) => void): (() => void) => {
  const s = getSocket();
  ensureSocketConnected();

  const handleDeviceUpdate = (data: DeviceUpdate) => {
    console.log('Received device update:', data);
    callback(data);
  };

  s.on('device_update', handleDeviceUpdate);

  return () => {
    s.off('device_update', handleDeviceUpdate);
  };
};

export const onMqttPayload = (
  callback: (data: MqttPayloadUpdate) => void
): (() => void) => {
  const s = getSocket();
  ensureSocketConnected();

  s.on('mqtt_payload', callback);

  return () => {
    s.off('mqtt_payload', callback);
  };
};

export const onMqttStatus = (
  callback: (data: MqttConnectionStatus) => void
): (() => void) => {
  const s = getSocket();
  ensureSocketConnected();

  s.on('mqtt_status', callback);

  return () => {
    s.off('mqtt_status', callback);
  };
};

export const onMqttLog = (callback: (data: MqttMessageLog) => void): (() => void) => {
  const s = getSocket();
  ensureSocketConnected();

  s.on('mqtt_log', callback);

  return () => {
    s.off('mqtt_log', callback);
  };
};

export const onMqttLogsCleared = (callback: () => void): (() => void) => {
  const s = getSocket();
  ensureSocketConnected();

  s.on('mqtt_logs_cleared', callback);

  return () => {
    s.off('mqtt_logs_cleared', callback);
  };
};

export const isConnected = (): boolean => {
  return socket?.connected || false;
};
