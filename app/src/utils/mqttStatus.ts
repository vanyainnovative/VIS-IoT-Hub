import { MqttConnectionStatus } from '../types';

export const createInitialMqttStatus = (): MqttConnectionStatus => ({
  state: 'connecting',
  connected: false,
  error: null,
  broker: {
    host: '',
    port: 1883,
    tls: false,
    credentialsConfigured: false,
  },
});

export const normalizeMqttStatus = (
  status: Partial<MqttConnectionStatus>,
  fallback: MqttConnectionStatus
): MqttConnectionStatus => {
  const validStates: MqttConnectionStatus['state'][] = [
    'connecting',
    'connected',
    'disconnected',
    'reconnecting',
    'error',
  ];
  const state = status.state && validStates.includes(status.state)
    ? status.state
    : status.connected ? 'connected' : 'disconnected';

  return {
    state,
    connected: Boolean(status.connected),
    error: status.error || null,
    broker: status.broker || fallback.broker,
  };
};

export const getMqttConnectionLabel = (state: MqttConnectionStatus['state']): string => ({
  connecting: 'Connecting',
  connected: 'Connected',
  disconnected: 'Disconnected',
  reconnecting: 'Reconnecting',
  error: 'Connection failed',
})[state];
