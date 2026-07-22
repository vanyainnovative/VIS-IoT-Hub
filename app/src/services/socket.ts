import io, { Socket } from 'socket.io-client';
import { WS_URL } from '../utils/constants';
import { DeviceUpdate } from '../types';

let socket: Socket | null = null;

const getSocket = (): Socket => {
  if (!socket) {
    socket = io(WS_URL, {
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 5,
      autoConnect: false,
      transports: ['websocket', 'polling'],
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

export const connectSocket = (): void => {
  const s = getSocket();
  if (!s.connected) {
    s.connect();
  }
};

export const disconnectSocket = (): void => {
  const s = getSocket();
  if (s.connected) {
    s.disconnect();
  }
};

export const onDeviceUpdate = (callback: (data: DeviceUpdate) => void): (() => void) => {
  const s = getSocket();
  s.on('device_update', callback);

  return () => {
    s.off('device_update', callback);
  };
};

export const isConnected = (): boolean => {
  return socket?.connected || false;
};
