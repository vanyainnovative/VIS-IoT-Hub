import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import api from '../services/api';
import { useSocket } from '../hooks/useSocket';
import { MqttConnectionStatus, MqttPayloadUpdate } from '../types';
import { colors, spacing, typography } from '../utils/theme';
import { formatTime } from '../utils/helpers';

const VFD_TOPIC = 'bhaskar/BBB001/vfd';
const VFD_COMMAND_TOPIC = 'vis/BBB001/vfd/command';
const TELEMETRY_STALE_AFTER_MS = 5 * 60 * 1000;
const STATUS_REFRESH_INTERVAL_MS = 15 * 1000;
const VFD_COMMAND_PAYLOAD = {
  frame_info: {
    header_size_bytes: 5,
    register_count: 10,
    register_width_bits: 16,
    total_size_bytes: 25,
    endianness: 'big-endian',
  },
  header: [
    { byte_index: 0, name: 'ID_BYTE_0', value: '0x00' },
    { byte_index: 1, name: 'ID_BYTE_1', value: '0x00' },
    { byte_index: 2, name: 'ID_BYTE_2', value: '0x00' },
    { byte_index: 3, name: 'ID_BYTE_3', value: '0x00' },
    { byte_index: 4, name: 'ID_BYTE_4', value: '0x00' },
  ],
  registers: [
    { index: 0, name: 'REG_0', byte_offset: 5, value: '0x0001' },
    { index: 1, name: 'REG_1', byte_offset: 7, value: '0x0001' },
    { index: 2, name: 'REG_2', byte_offset: 9, value: '0x0001' },
    { index: 3, name: 'REG_3', byte_offset: 11, value: '0x0000' },
    { index: 4, name: 'REG_4', byte_offset: 13, value: '0x0000' },
    { index: 5, name: 'REG_5', byte_offset: 15, value: '0x0000' },
    { index: 6, name: 'REG_6', byte_offset: 17, value: '0x0000' },
    { index: 7, name: 'REG_7', byte_offset: 19, value: '0x0000' },
    { index: 8, name: 'REG_8', byte_offset: 21, value: '0x0000' },
    { index: 9, name: 'REG_9', byte_offset: 23, value: '0x0000' },
  ],
};

interface HeaderByte {
  byte_index: number;
  name: string;
  value: string | number;
}

interface Register {
  index: number;
  name: string;
  value: string | number;
}

interface ParsedFrame {
  headers: HeaderByte[];
  registers: Register[];
  issue: string | null;
}

const EMPTY_FRAME: ParsedFrame = {
  headers: [],
  registers: [],
  issue: 'The received MQTT payload is not valid JSON.',
};

const getFrame = (rawPayload: string): ParsedFrame => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawPayload);
  } catch {
    // Mobile keyboards can replace JSON quotes with typographic smart quotes.
    const normalizedPayload = rawPayload.replace(/[“”]/g, '"');
    if (normalizedPayload === rawPayload) {
      return EMPTY_FRAME;
    }

    try {
      parsed = JSON.parse(normalizedPayload);
    } catch {
      return EMPTY_FRAME;
    }
  }

  if (!parsed || typeof parsed !== 'object' || !('registers' in parsed)) {
    return {
      headers: [],
      registers: [],
      issue: 'The received payload does not contain a register array.',
    };
  }

  const frameData = parsed as { header?: unknown; registers?: unknown };
  const headers = frameData.header;
  const registers = frameData.registers;
  if (!Array.isArray(registers)) {
    return {
      headers: [],
      registers: [],
      issue: 'The received payload does not contain a register array.',
    };
  }

  const validHeaders = Array.isArray(headers)
    ? headers.filter((header): header is HeaderByte => (
      Boolean(header)
      && typeof header === 'object'
      && typeof header.byte_index === 'number'
      && typeof header.name === 'string'
      && (typeof header.value === 'string' || typeof header.value === 'number')
    ))
    : [];
  const validRegisters = registers.filter((register): register is Register => (
      Boolean(register)
      && typeof register === 'object'
      && typeof register.name === 'string'
      && (typeof register.value === 'string' || typeof register.value === 'number')
      && typeof register.index === 'number'
  ));

  return {
    headers: validHeaders,
    registers: validRegisters,
    issue: validRegisters.length > 0 ? null : 'No readable registers were found in the payload.',
  };
};

const isNewerPayload = (next: MqttPayloadUpdate, current: MqttPayloadUpdate | null) => {
  if (!current) return true;
  return new Date(next.receivedAt).getTime() >= new Date(current.receivedAt).getTime();
};

const HubScreen: React.FC = () => {
  const { subscribeToMqttPayloads, subscribeToMqttStatus } = useSocket();
  const [payload, setPayload] = useState<MqttPayloadUpdate | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mqttStatus, setMqttStatus] = useState<MqttConnectionStatus>({
    state: 'connecting',
    connected: false,
  });
  const [mqttActionLoading, setMqttActionLoading] = useState(false);
  const [mqttActionError, setMqttActionError] = useState<string | null>(null);
  const [sendActionLoading, setSendActionLoading] = useState(false);
  const [sendActionError, setSendActionError] = useState<string | null>(null);
  const [sendActionSuccess, setSendActionSuccess] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(Date.now());

  useEffect(() => {
    const unsubscribePayloads = subscribeToMqttPayloads((update) => {
      if (update.topic === VFD_TOPIC) {
        setPayload((current) => isNewerPayload(update, current) ? update : current);
      }
    });
    const unsubscribeStatus = subscribeToMqttStatus(setMqttStatus);

    api.get('/devices/mqtt-payload', { params: { topic: VFD_TOPIC } })
      .then(({ data }) => {
        if (data.rawPayload && data.receivedAt) {
          const latestPayload: MqttPayloadUpdate = {
            topic: data.topic,
            rawPayload: data.rawPayload,
            receivedAt: data.receivedAt,
          };
          setPayload((current) => isNewerPayload(latestPayload, current) ? latestPayload : current);
        }
      })
      .catch((error) => {
        console.error('Error fetching latest MQTT payload:', error);
        setLoadError('Unable to load the latest MQTT payload.');
      })
      .finally(() => setLoading(false));

    api.get('/devices/mqtt/status')
      .then(({ data }) => setMqttStatus(data))
      .catch((error) => {
        console.error('Error fetching MQTT connection status:', error);
        setMqttActionError('Unable to load MQTT broker status.');
      });

    return () => {
      unsubscribePayloads();
      unsubscribeStatus();
    };
  }, [subscribeToMqttPayloads, subscribeToMqttStatus]);

  useEffect(() => {
    const interval = setInterval(
      () => setCurrentTime(Date.now()),
      STATUS_REFRESH_INTERVAL_MS
    );
    return () => clearInterval(interval);
  }, []);

  const toggleMqttConnection = async () => {
    const endpoint = mqttStatus.connected || mqttStatus.state === 'connecting'
      ? '/devices/mqtt/disconnect'
      : '/devices/mqtt/connect';

    setMqttActionLoading(true);
    setMqttActionError(null);
    try {
      const { data } = await api.post(endpoint);
      setMqttStatus(data);
    } catch (error) {
      console.error('Error changing MQTT broker connection:', error);
      setMqttActionError('Unable to change MQTT broker connection.');
    } finally {
      setMqttActionLoading(false);
    }
  };

  const sendPayload = async () => {
    if (!mqttStatus.connected || sendActionLoading) return;

    setSendActionLoading(true);
    setSendActionError(null);
    setSendActionSuccess(null);
    try {
      await api.post('/devices/mqtt/command', {
        rawPayload: JSON.stringify(VFD_COMMAND_PAYLOAD),
      });
      setSendActionSuccess(`Command frame published to ${VFD_COMMAND_TOPIC}.`);
    } catch (error) {
      console.error('Error publishing VFD command frame:', error);
      setSendActionError(`Unable to publish command frame to ${VFD_COMMAND_TOPIC}.`);
    } finally {
      setSendActionLoading(false);
    }
  };

  const frame = useMemo(
    () => payload ? getFrame(payload.rawPayload) : null,
    [payload]
  );
  const lastReceived = payload ? new Date(payload.receivedAt).getTime() : Number.NaN;
  const isOnline = Number.isFinite(lastReceived)
    && currentTime - lastReceived <= TELEMETRY_STALE_AFTER_MS;

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Hub</Text>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.connectionCard}>
          <View style={styles.connectionRow}>
            <View>
              <Text style={styles.connectionTitle}>Hub connection</Text>
              <Text style={[
                styles.connectionState,
                mqttStatus.connected ? styles.onlineText : styles.offlineText,
              ]}>
                {mqttStatus.state === 'connected'
                  ? 'Connected'
                  : mqttStatus.state === 'connecting'
                    ? 'Connecting'
                    : 'Disconnected'}
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.connectionButton,
                mqttStatus.connected || mqttStatus.state === 'connecting'
                  ? styles.disconnectButton
                  : styles.connectButton,
              ]}
              onPress={toggleMqttConnection}
              disabled={mqttActionLoading}
              accessibilityRole="button"
              accessibilityLabel={mqttStatus.connected ? 'Disconnect from Hub' : 'Connect to Hub'}
            >
              <Text style={styles.connectionButtonText}>
                {mqttActionLoading
                  ? 'Please wait...'
                  : mqttStatus.connected || mqttStatus.state === 'connecting'
                    ? 'Disconnect from Hub'
                    : 'Connect to Hub'}
              </Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.connectionHint}>Connection status reflects the MQTT broker.</Text>
          {mqttActionError ? <Text style={styles.connectionError}>{mqttActionError}</Text> : null}
        </View>

        <View style={styles.deviceCard}>
          <View style={styles.deviceHeader}>
            <View style={styles.deviceIcon}>
              <Text style={styles.iconText}>〰</Text>
            </View>
            <View style={styles.deviceDetails}>
              <Text style={styles.deviceName}>BBB001</Text>
              <Text style={styles.deviceType}>VFD Telemetry</Text>
              <Text style={styles.topic}>{VFD_TOPIC}</Text>
            </View>
            <View style={styles.headerActions}>
              <View style={styles.statusRow}>
                <View style={[styles.statusDot, isOnline ? styles.onlineDot : styles.offlineDot]} />
                <Text style={[styles.statusText, isOnline ? styles.onlineText : styles.offlineText]}>
                  {isOnline ? 'Online' : payload ? 'Telemetry stale' : 'No telemetry'}
                </Text>
              </View>
              <TouchableOpacity
                style={[
                  styles.sendButton,
                  (!mqttStatus.connected || sendActionLoading) && styles.disabledButton,
                ]}
                onPress={sendPayload}
                disabled={!mqttStatus.connected || sendActionLoading}
                accessibilityRole="button"
                accessibilityLabel={`Send configured VFD command frame to ${VFD_COMMAND_TOPIC}`}
              >
                <Text style={styles.sendButtonText}>
                  {sendActionLoading ? 'Sending...' : 'Send'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.telemetryHint}>
            Online means a VFD message arrived within 5 minutes; otherwise telemetry is stale.
          </Text>
          <Text style={styles.sendTopic}>Sends the configured command frame to {VFD_COMMAND_TOPIC}</Text>
          {sendActionError ? <Text style={styles.connectionError}>{sendActionError}</Text> : null}
          {sendActionSuccess ? <Text style={styles.sendSuccess}>{sendActionSuccess}</Text> : null}

          <View style={styles.divider} />

          {loading ? (
            <ActivityIndicator style={styles.loading} size="large" color={colors.primary} />
          ) : payload ? (
            <>
              <View style={styles.readingHeader}>
                <Text style={styles.sectionTitle}>Headers</Text>
                <Text style={styles.registerCount}>{frame?.headers.length || 0} / 5</Text>
              </View>
              {frame && frame.headers.length > 0 ? (
                frame.headers.map((header) => (
                  <View key={header.byte_index} style={styles.registerRow}>
                    <View style={styles.registerLabel}>
                      <Text style={styles.registerIndex}>
                        {String(header.byte_index).padStart(2, '0')}
                      </Text>
                      <Text style={styles.registerName}>{header.name}</Text>
                    </View>
                    <Text style={styles.registerValue}>{String(header.value)}</Text>
                  </View>
                ))
              ) : (
                <Text style={styles.emptyText}>No header bytes in this payload.</Text>
              )}
              <View style={styles.sectionSpacing} />

              <View style={styles.readingHeader}>
                <Text style={styles.sectionTitle}>Registers</Text>
                <Text style={styles.registerCount}>{frame?.registers.length || 0} / 10</Text>
              </View>
              {frame && frame.registers.length > 0 ? frame.registers.map((register) => (
                <View key={register.index} style={styles.registerRow}>
                  <View style={styles.registerLabel}>
                    <Text style={styles.registerIndex}>{String(register.index).padStart(2, '0')}</Text>
                    <Text style={styles.registerName}>{register.name}</Text>
                  </View>
                  <Text style={styles.registerValue}>{String(register.value)}</Text>
                </View>
              )) : (
                <Text style={styles.emptyText}>{frame?.issue}</Text>
              )}
              <Text style={styles.timestamp}>Updated {formatTime(payload.receivedAt)}</Text>
            </>
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>📡</Text>
              <Text style={styles.emptyText}>
                {loadError || 'Waiting for telemetry. No payload has been received on this topic yet.'}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.light },
  header: {
    ...typography.h2,
    padding: spacing.md,
    color: colors.dark,
    backgroundColor: colors.background,
  },
  content: { padding: spacing.md },
  connectionCard: {
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  deviceCard: {
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  deviceHeader: { flexDirection: 'row', alignItems: 'center' },
  deviceIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E8F2FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  iconText: { color: colors.primary, fontSize: 26, fontWeight: 'bold' },
  deviceDetails: { flex: 1 },
  deviceName: { ...typography.body, color: colors.dark, fontWeight: 'bold' },
  deviceType: { ...typography.small, color: colors.gray, marginTop: spacing.xs },
  topic: { ...typography.tiny, color: colors.gray, marginTop: spacing.xs },
  headerActions: { alignItems: 'flex-end', marginLeft: spacing.sm },
  statusRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: spacing.xs },
  onlineDot: { backgroundColor: colors.success },
  offlineDot: { backgroundColor: colors.gray },
  statusText: { ...typography.tiny, fontWeight: 'bold' },
  onlineText: { color: colors.success },
  offlineText: { color: colors.gray },
  sendButton: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  disabledButton: { opacity: 0.5 },
  sendButtonText: { ...typography.small, color: colors.background, fontWeight: 'bold' },
  telemetryHint: { ...typography.tiny, color: colors.gray, marginTop: spacing.sm },
  sendTopic: { ...typography.tiny, color: colors.gray, marginTop: spacing.xs },
  sendSuccess: { ...typography.tiny, color: colors.success, marginTop: spacing.sm },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.md },
  connectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  connectionTitle: { ...typography.small, color: colors.dark, fontWeight: 'bold' },
  connectionState: { ...typography.tiny, marginTop: spacing.xs },
  connectionButton: { borderRadius: 8, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  connectButton: { backgroundColor: colors.primary },
  disconnectButton: { backgroundColor: colors.danger },
  connectionButtonText: { ...typography.small, color: colors.background, fontWeight: 'bold' },
  connectionHint: { ...typography.tiny, color: colors.gray, marginTop: spacing.xs },
  connectionError: { ...typography.tiny, color: colors.danger, marginTop: spacing.sm },
  loading: { marginVertical: spacing.xl },
  sectionSpacing: { height: spacing.md },
  readingHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm },
  sectionTitle: { ...typography.h3, color: colors.dark },
  registerCount: { ...typography.small, color: colors.gray, alignSelf: 'center' },
  registerRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  registerLabel: { flexDirection: 'row', alignItems: 'center' },
  registerIndex: {
    ...typography.tiny,
    color: colors.gray,
    width: 30,
    fontVariant: ['tabular-nums'],
  },
  registerName: { ...typography.body, color: colors.dark },
  registerValue: { ...typography.body, color: colors.primary, fontWeight: 'bold' },
  timestamp: { ...typography.tiny, color: colors.gray, textAlign: 'center', marginTop: spacing.md },
  emptyState: { alignItems: 'center', paddingVertical: spacing.lg },
  emptyIcon: { fontSize: 40, marginBottom: spacing.sm },
  emptyTitle: { ...typography.h3, color: colors.dark },
  emptyText: { ...typography.small, color: colors.gray, textAlign: 'center', marginTop: spacing.sm },
});

export default HubScreen;
