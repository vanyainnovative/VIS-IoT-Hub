import { useEffect, useCallback } from 'react';
import { connectSocket, disconnectSocket, onDeviceUpdate } from '../services/socket';
import { DeviceUpdate } from '../types';

export const useSocket = () => {
  useEffect(() => {
    connectSocket();

    return () => {
      disconnectSocket();
    };
  }, []);

  const subscribeToDeviceUpdates = useCallback((callback: (data: DeviceUpdate) => void) => {
    return onDeviceUpdate(callback);
  }, []);

  return { subscribeToDeviceUpdates };
};
