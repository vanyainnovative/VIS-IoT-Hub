import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import api from '../services/api';
import { useSocket } from '../hooks/useSocket';
import { MqttConnectionStatus, MqttPayloadUpdate } from '../types';
import { HubStackParamList } from '../navigation/types';
import { colors, spacing, typography } from '../utils/theme';
import { formatTime } from '../utils/helpers';
import { createInitialMqttStatus, getMqttConnectionLabel, normalizeMqttStatus } from '../utils/mqttStatus';

const VFD_TOPIC = 'bhaskar/BBB001/vfd';
const VFD_COMMAND_TOPIC = 'vis/BBB001/vfd/command';
const VFD_HEADER_BYTE_COUNT = 5;
const VFD_REGISTER_COUNT = 10;
const TELEMETRY_STALE_AFTER_MS = 5 * 60 * 1000;
const STATUS_REFRESH_INTERVAL_MS = 15 * 1000;

const normalizeHexValue = (value: string) => value.trim().replace(/^0x/i, '');
const isValidHexValue = (value: string, maxDigits: number) => {
  const normalized = normalizeHexValue(value);
  return normalized.length > 0
    && normalized.length <= maxDigits
    && /^[\da-f]+$/i.test(normalized);
};
const formatHexValue = (value: string, digits: number) => (
  `0x${normalizeHexValue(value).padStart(digits, '0').toUpperCase()}`
);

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

const formatReceivedAt = (receivedAt: string) => {
  const date = new Date(receivedAt);
  return Number.isNaN(date.getTime()) ? 'Unknown' : date.toLocaleString();
};

type HubScreenProps = NativeStackScreenProps<HubStackParamList, 'HubHome'>;

const HubScreen: React.FC<HubScreenProps> = ({ navigation }) => {
  const { subscribeToMqttPayloads, subscribeToMqttStatus } = useSocket();
  const [payload, setPayload] = useState<MqttPayloadUpdate | null>(null);
  const [commandHeaderValues, setCommandHeaderValues] = useState<string[]>(
    () => Array.from({ length: VFD_HEADER_BYTE_COUNT }, () => '00')
  );
  const [commandRegisterValues, setCommandRegisterValues] = useState<string[]>(
    () => Array.from({ length: VFD_REGISTER_COUNT }, (_, index) => index < 3 ? '0001' : '0000')
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mqttStatus, setMqttStatus] = useState<MqttConnectionStatus>(createInitialMqttStatus);
  const [sendActionLoading, setSendActionLoading] = useState(false);
  const [sendActionError, setSendActionError] = useState<string | null>(null);
  const [sendActionSuccess, setSendActionSuccess] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [headersExpanded, setHeadersExpanded] = useState(false);
  const [registersExpanded, setRegistersExpanded] = useState(false);
  const [commandHeadersExpanded, setCommandHeadersExpanded] = useState(false);
  const [commandRegistersExpanded, setCommandRegistersExpanded] = useState(false);

  useEffect(() => {
    const unsubscribePayloads = subscribeToMqttPayloads((update) => {
      if (update.topic === VFD_TOPIC) {
        setPayload((current) => isNewerPayload(update, current) ? update : current);
      }
    });
    // Socket events omit the broker, so reload the full status after each one.
    let latestStatusRequest = 0;
    const refreshMqttStatus = () => {
      const request = ++latestStatusRequest;
      api.get('/devices/mqtt/status')
        .then(({ data }) => {
          if (request === latestStatusRequest) {
            setMqttStatus((current) => normalizeMqttStatus(data, current));
          }
        })
        .catch((error) => {
          console.error('Error fetching MQTT connection status:', error);
        });
    };
    const unsubscribeStatus = subscribeToMqttStatus((status) => {
      setMqttStatus((current) => normalizeMqttStatus(status, current));
      refreshMqttStatus();
    });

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

    refreshMqttStatus();

    return () => {
      latestStatusRequest += 1;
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

  const sendPayload = async () => {
    if (!mqttStatus.connected || sendActionLoading) return;
    const headerValuesValid = commandHeaderValues.every((value) => isValidHexValue(value, 2));
    const registerValuesValid = commandRegisterValues.every((value) => isValidHexValue(value, 4));
    if (!headerValuesValid || !registerValuesValid) {
      setSendActionError('Enter a valid hexadecimal value for every header byte and register.');
      return;
    }

    setSendActionLoading(true);
    setSendActionError(null);
    setSendActionSuccess(null);
    try {
      await api.post('/devices/mqtt/command', {
        rawPayload: JSON.stringify({
          frame_info: {
            header_size_bytes: VFD_HEADER_BYTE_COUNT,
            register_count: VFD_REGISTER_COUNT,
            register_width_bits: 16,
            total_size_bytes: VFD_HEADER_BYTE_COUNT + (VFD_REGISTER_COUNT * 2),
            endianness: 'big-endian',
          },
          header: commandHeaderValues.map((value, byte_index) => ({
            byte_index,
            name: `ID_BYTE_${byte_index}`,
            value: formatHexValue(value, 2),
          })),
          registers: commandRegisterValues.map((value, index) => ({
            index,
            name: `REG_${index}`,
            byte_offset: VFD_HEADER_BYTE_COUNT + (index * 2),
            value: formatHexValue(value, 4),
          })),
        }),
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
  const isConnectionPending = mqttStatus.state === 'connecting'
    || mqttStatus.state === 'reconnecting';
  const connectionStateStyle = mqttStatus.connected
    ? styles.onlineText
    : mqttStatus.state === 'error'
      ? styles.connectionError
      : isConnectionPending
        ? styles.connectionPending
        : styles.offlineText;
  const commandFrameComplete = commandHeaderValues.every((value) => isValidHexValue(value, 2))
    && commandRegisterValues.every((value) => isValidHexValue(value, 4));

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Hub</Text>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity
          style={styles.connectionSummary}
          onPress={() => navigation.navigate('HubConnection')}
          accessibilityRole="button"
          accessibilityLabel="Manage Hub connection"
        >
          <View style={styles.connectionSummaryDetails}>
            <Text style={styles.connectionTitle}>Hub connection</Text>
            <Text style={[styles.connectionState, connectionStateStyle]}>
              {getMqttConnectionLabel(mqttStatus.state)}
            </Text>
            <Text style={styles.connectionHint} numberOfLines={1}>
              {mqttStatus.error || (mqttStatus.broker.host
                ? `${mqttStatus.broker.host}:${mqttStatus.broker.port}${mqttStatus.broker.tls ? ' · TLS' : ''}`
                : 'Tap to configure a broker')}
            </Text>
          </View>
          <Text style={styles.connectionSummaryAction}>Manage ›</Text>
        </TouchableOpacity>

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
            </View>
          </View>

          <Text style={styles.telemetryHint}>
            This is the last received telemetry and remains visible while disconnected. It is online only if a message arrived within 5 minutes.
          </Text>

          <View style={styles.divider} />

          {loading ? (
            <ActivityIndicator style={styles.loading} size="large" color={colors.primary} />
          ) : payload ? (
            <>
              <TouchableOpacity
                style={styles.accordionHeader}
                onPress={() => setHeadersExpanded((expanded) => !expanded)}
                accessibilityRole="button"
                accessibilityState={{ expanded: headersExpanded }}
                accessibilityLabel="Toggle received headers"
              >
                <Text style={styles.sectionTitle}>Last received headers</Text>
                <View style={styles.accordionSummary}>
                  <Text style={styles.registerCount}>{frame?.headers.length || 0} / {VFD_HEADER_BYTE_COUNT}</Text>
                  <Text style={styles.accordionIndicator}>{headersExpanded ? '▾' : '▸'}</Text>
                </View>
              </TouchableOpacity>
              {headersExpanded ? (
                frame && frame.headers.length > 0 ? (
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
                )
              ) : null}
              <View style={styles.sectionSpacing} />

              <TouchableOpacity
                style={styles.accordionHeader}
                onPress={() => setRegistersExpanded((expanded) => !expanded)}
                accessibilityRole="button"
                accessibilityState={{ expanded: registersExpanded }}
                accessibilityLabel="Toggle received registers"
              >
                <Text style={styles.sectionTitle}>Last received registers</Text>
                <View style={styles.accordionSummary}>
                  <Text style={styles.registerCount}>{frame?.registers.length || 0} / {VFD_REGISTER_COUNT}</Text>
                  <Text style={styles.accordionIndicator}>{registersExpanded ? '▾' : '▸'}</Text>
                </View>
              </TouchableOpacity>
              {registersExpanded ? (
                frame && frame.registers.length > 0 ? frame.registers.map((register) => (
                  <View key={register.index} style={styles.registerRow}>
                    <View style={styles.registerLabel}>
                      <Text style={styles.registerIndex}>{String(register.index).padStart(2, '0')}</Text>
                      <Text style={styles.registerName}>{register.name}</Text>
                    </View>
                    <Text style={styles.registerValue}>{String(register.value)}</Text>
                  </View>
                )) : (
                  <Text style={styles.emptyText}>{frame?.issue}</Text>
                )
              ) : null}
              <Text style={styles.timestamp}>
                Last received: {formatReceivedAt(payload.receivedAt)} ({formatTime(payload.receivedAt)})
              </Text>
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

        <View style={styles.commandCard}>
          <Text style={styles.sectionTitle}>Outgoing command frame</Text>
          <Text style={styles.telemetryHint}>
            Enter each value in hexadecimal. Header bytes accept up to 2 digits; registers accept up to 4. Defaults are headers 00, first three registers 0001, and remaining registers 0000.
          </Text>
          <Text style={styles.sendTopic}>Publishes to {VFD_COMMAND_TOPIC}</Text>
          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.accordionHeader}
            onPress={() => setCommandHeadersExpanded((expanded) => !expanded)}
            accessibilityRole="button"
            accessibilityState={{ expanded: commandHeadersExpanded }}
            accessibilityLabel="Toggle outgoing command header bytes"
          >
            <Text style={styles.sectionTitle}>Header bytes</Text>
            <View style={styles.accordionSummary}>
              <Text style={styles.registerCount}>{VFD_HEADER_BYTE_COUNT} required</Text>
              <Text style={styles.accordionIndicator}>{commandHeadersExpanded ? '▾' : '▸'}</Text>
            </View>
          </TouchableOpacity>
          {commandHeadersExpanded ? commandHeaderValues.map((value, index) => (
            <View key={`header-${index}`} style={styles.commandRow}>
              <Text style={styles.commandFieldLabel}>{`ID_BYTE_${index}`}</Text>
              <TextInput
                style={styles.commandValueInput}
                value={value}
                onChangeText={(nextValue) => {
                  setCommandHeaderValues((current) => current.map(
                    (currentValue, currentIndex) => currentIndex === index ? nextValue : currentValue
                  ));
                  setSendActionError(null);
                  setSendActionSuccess(null);
                }}
                placeholder="00"
                placeholderTextColor={colors.gray}
                autoCapitalize="characters"
                autoCorrect={false}
                accessibilityLabel={`Command header byte ${index}`}
              />
            </View>
          )) : null}

          <View style={styles.sectionSpacing} />
          <TouchableOpacity
            style={styles.accordionHeader}
            onPress={() => setCommandRegistersExpanded((expanded) => !expanded)}
            accessibilityRole="button"
            accessibilityState={{ expanded: commandRegistersExpanded }}
            accessibilityLabel="Toggle outgoing command registers"
          >
            <Text style={styles.sectionTitle}>Registers</Text>
            <View style={styles.accordionSummary}>
              <Text style={styles.registerCount}>{VFD_REGISTER_COUNT} required</Text>
              <Text style={styles.accordionIndicator}>{commandRegistersExpanded ? '▾' : '▸'}</Text>
            </View>
          </TouchableOpacity>
          {commandRegistersExpanded ? commandRegisterValues.map((value, index) => (
            <View key={`register-${index}`} style={styles.commandRow}>
              <Text style={styles.commandFieldLabel}>{`REG_${index}`}</Text>
              <TextInput
                style={styles.commandValueInput}
                value={value}
                onChangeText={(nextValue) => {
                  setCommandRegisterValues((current) => current.map(
                    (currentValue, currentIndex) => currentIndex === index ? nextValue : currentValue
                  ));
                  setSendActionError(null);
                  setSendActionSuccess(null);
                }}
                placeholder="0000"
                placeholderTextColor={colors.gray}
                autoCapitalize="characters"
                autoCorrect={false}
                accessibilityLabel={`Command register ${index}`}
              />
            </View>
          )) : null}

          {sendActionError ? <Text style={styles.connectionError}>{sendActionError}</Text> : null}
          {sendActionSuccess ? <Text style={styles.sendSuccess}>{sendActionSuccess}</Text> : null}
          <TouchableOpacity
            style={[
              styles.sendButton,
              (!mqttStatus.connected || sendActionLoading || !commandFrameComplete) && styles.disabledButton,
            ]}
            onPress={sendPayload}
            disabled={!mqttStatus.connected || sendActionLoading || !commandFrameComplete}
            accessibilityRole="button"
            accessibilityLabel={`Send command frame to ${VFD_COMMAND_TOPIC}`}
          >
            <Text style={styles.sendButtonText}>
              {sendActionLoading ? 'Sending...' : 'Send command frame'}
            </Text>
          </TouchableOpacity>
          {!commandFrameComplete ? (
            <Text style={styles.connectionHint}>Complete all 15 fields with valid hex values to enable sending.</Text>
          ) : !mqttStatus.connected ? (
            <Text style={styles.connectionHint}>Connect to the Hub before sending.</Text>
          ) : null}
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
  connectionSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  connectionSummaryDetails: { flex: 1, marginRight: spacing.sm },
  connectionSummaryAction: { ...typography.tiny, color: colors.primary, fontWeight: 'bold' },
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
  commandCard: {
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: 12,
    marginTop: spacing.md,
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
  commandRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  commandFieldLabel: { ...typography.body, color: colors.dark },
  commandValueInput: {
    width: 140,
    minHeight: 42,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: spacing.sm,
    color: colors.dark,
    backgroundColor: colors.background,
    textAlign: 'right',
  },
  telemetryHint: { ...typography.tiny, color: colors.gray, marginTop: spacing.sm },
  sendTopic: { ...typography.tiny, color: colors.gray, marginTop: spacing.xs },
  sendSuccess: { ...typography.tiny, color: colors.success, marginTop: spacing.sm },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.md },
  connectionTitle: { ...typography.small, color: colors.dark, fontWeight: 'bold' },
  connectionState: { ...typography.tiny, marginTop: spacing.xs },
  connectionHint: { ...typography.tiny, color: colors.gray, marginTop: spacing.xs },
  connectionError: { ...typography.tiny, color: colors.danger, marginTop: spacing.sm },
  connectionPending: { color: colors.warning },
  loading: { marginVertical: spacing.xl },
  sectionSpacing: { height: spacing.md },
  readingHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm },
  accordionHeader: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  accordionSummary: { flexDirection: 'row', alignItems: 'center' },
  accordionIndicator: {
    color: colors.primary,
    fontSize: 20,
    marginLeft: spacing.sm,
  },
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
