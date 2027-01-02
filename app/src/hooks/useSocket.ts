import { useEffect, useCallback } from 'react';
import {
  connectSocket,
  disconnectSocket,
  onDeviceUpdate,
  onMqttLog,
  onMqttLogsCleared,
  onMqttPayload,
  onMqttStatus,
} from '../services/socket';
import {
  DeviceUpdate,
  MqttStatusUpdate,
  MqttMessageLog,
  MqttPayloadUpdate,
} from '../types';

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

  const subscribeToMqttPayloads = useCallback((
    callback: (data: MqttPayloadUpdate) => void
  ) => onMqttPayload(callback), []);

  const subscribeToMqttStatus = useCallback((
    callback: (data: MqttStatusUpdate) => void
  ) => onMqttStatus(callback), []);

  const subscribeToMqttLogs = useCallback((
    callback: (data: MqttMessageLog) => void
  ) => onMqttLog(callback), []);
  const subscribeToMqttLogsCleared = useCallback(
    (callback: () => void) => onMqttLogsCleared(callback),
    []
  );

  return {
    subscribeToDeviceUpdates,
    subscribeToMqttPayloads,
    subscribeToMqttStatus,
    subscribeToMqttLogs,
    subscribeToMqttLogsCleared,
  };
};
