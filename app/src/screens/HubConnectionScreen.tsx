import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import api from '../services/api';
import { useSocket } from '../hooks/useSocket';
import { MqttConnectionStatus } from '../types';
import { HubStackParamList } from '../navigation/types';
import { colors, spacing, typography } from '../utils/theme';
import { getErrorMessage } from '../utils/errors';
import {
  createInitialMqttStatus,
  getMqttConnectionLabel,
  normalizeMqttStatus,
} from '../utils/mqttStatus';

type HubConnectionScreenProps = NativeStackScreenProps<HubStackParamList, 'HubConnection'>;

const PUBLIC_BROKER_PRESETS = [
  { name: 'Mosquitto', host: 'test.mosquitto.org', port: 8883, tls: true },
  { name: 'HiveMQ', host: 'broker.hivemq.com', port: 1883, tls: false },
];

const HubConnectionScreen: React.FC<HubConnectionScreenProps> = ({ navigation }) => {
  const { subscribeToMqttStatus } = useSocket();
  const [mqttStatus, setMqttStatus] = useState<MqttConnectionStatus>(createInitialMqttStatus);
  const [brokerHost, setBrokerHost] = useState('');
  const [brokerPort, setBrokerPort] = useState('1883');
  const [brokerTls, setBrokerTls] = useState(false);
  const [brokerUsername, setBrokerUsername] = useState('');
  const [brokerPassword, setBrokerPassword] = useState('');
  const [mqttActionLoading, setMqttActionLoading] = useState(false);
  const [mqttActionError, setMqttActionError] = useState<string | null>(null);

  useEffect(() => {
    // Socket events omit the broker, so reload the full status after each one.
    let latestStatusRequest = 0;
    let formInitialized = false;
    const refreshMqttStatus = () => {
      const request = ++latestStatusRequest;
      api.get('/devices/mqtt/status')
        .then(({ data }) => {
          if (request !== latestStatusRequest) return;
          const status = normalizeMqttStatus(data, createInitialMqttStatus());
          setMqttStatus(status);
          // Once loaded, leave the form alone while the user can edit it.
          const formLocked = status.connected
            || status.state === 'connecting'
            || status.state === 'reconnecting';
          if (!formInitialized || formLocked) {
            formInitialized = true;
            setBrokerHost(status.broker.host);
            setBrokerPort(String(status.broker.port));
            setBrokerTls(status.broker.tls);
          }
        })
        .catch((error) => {
          if (request !== latestStatusRequest) return;
          const message = getErrorMessage(error);
          console.error('Error fetching MQTT connection status:', message);
          setMqttActionError(message);
        });
    };
    const unsubscribeStatus = subscribeToMqttStatus((status) => {
      setMqttStatus((current) => normalizeMqttStatus(status, current));
      if (status.connected) {
        setMqttActionError(null);
        setBrokerUsername('');
        setBrokerPassword('');
      }
      refreshMqttStatus();
    });

    refreshMqttStatus();

    return () => {
      latestStatusRequest += 1;
      unsubscribeStatus();
    };
  }, [subscribeToMqttStatus]);

  const isConnectionPending = mqttStatus.state === 'connecting'
    || mqttStatus.state === 'reconnecting';
  const canEditBroker = !mqttStatus.connected && !isConnectionPending && !mqttActionLoading;
  const selectedPublicBroker = PUBLIC_BROKER_PRESETS.find((preset) => (
    brokerHost.trim().toLowerCase() === preset.host
    && brokerPort === String(preset.port)
    && brokerTls === preset.tls
  ));
  const connectionButtonLabel = mqttActionLoading
    ? 'Please wait...'
    : mqttStatus.state === 'connecting'
      ? 'Connecting...'
      : mqttStatus.state === 'reconnecting'
        ? 'Cancel reconnect'
        : mqttStatus.state === 'connected'
          ? 'Disconnect from Hub'
          : mqttStatus.state === 'error'
            ? 'Retry connection'
            : 'Connect to Hub';

  const toggleMqttConnection = async () => {
    if (mqttActionLoading || mqttStatus.state === 'connecting') return;

    const shouldDisconnect = mqttStatus.connected || mqttStatus.state === 'reconnecting';
    const endpoint = shouldDisconnect
      ? '/devices/mqtt/disconnect'
      : '/devices/mqtt/connect';

    setMqttActionLoading(true);
    setMqttActionError(null);
    try {
      const { data } = await api.post(endpoint, shouldDisconnect ? undefined : {
        host: brokerHost.trim(),
        port: Number(brokerPort),
        tls: brokerTls,
        username: brokerUsername.trim() || undefined,
        password: brokerPassword || undefined,
      });
      const status = normalizeMqttStatus(data, mqttStatus);
      setMqttStatus(status);
      setBrokerHost(status.broker.host);
      setBrokerPort(String(status.broker.port));
      setBrokerTls(status.broker.tls);
    } catch (error) {
      const message = getErrorMessage(error);
      console.error('Error changing MQTT broker connection:', message);
      setMqttActionError(message);
    } finally {
      setMqttActionLoading(false);
    }
  };

  const selectBrokerPreset = (preset: typeof PUBLIC_BROKER_PRESETS[number]) => {
    setBrokerHost(preset.host);
    setBrokerPort(String(preset.port));
    setBrokerTls(preset.tls);
    setBrokerUsername('');
    setBrokerPassword('');
    setMqttActionError(null);
  };

  const connectionStateStyle = mqttStatus.connected
    ? styles.onlineText
    : mqttStatus.state === 'error'
      ? styles.connectionError
      : isConnectionPending
        ? styles.connectionPending
        : styles.offlineText;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={navigation.goBack}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Back to Hub"
        >
          <Text style={styles.backButtonText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Hub connection</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.connectionCard}>
          <View style={styles.connectionRow}>
            <View>
              <Text style={styles.connectionTitle}>Connection status</Text>
              <Text style={[styles.connectionState, connectionStateStyle]}>
                {getMqttConnectionLabel(mqttStatus.state)}
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.connectionButton,
                mqttStatus.connected || mqttStatus.state === 'reconnecting'
                  ? styles.disconnectButton
                  : styles.connectButton,
                (mqttActionLoading || mqttStatus.state === 'connecting') && styles.disabledButton,
              ]}
              onPress={toggleMqttConnection}
              disabled={mqttActionLoading || mqttStatus.state === 'connecting'}
              accessibilityRole="button"
              accessibilityLabel={connectionButtonLabel}
            >
              {mqttActionLoading ? (
                <ActivityIndicator size="small" color={colors.background} />
              ) : (
                <Text style={styles.connectionButtonText}>{connectionButtonLabel}</Text>
              )}
            </TouchableOpacity>
          </View>
          <Text style={styles.connectionHint}>
            This broker connection is shared by everyone using this backend and resets when the backend restarts.
          </Text>

          <Text style={styles.fieldLabel}>Quick select public broker</Text>
          <View style={styles.brokerPresetRow}>
            {PUBLIC_BROKER_PRESETS.map((preset) => {
              const selected = selectedPublicBroker?.host === preset.host;
              return (
                <TouchableOpacity
                  key={preset.host}
                  style={[
                    styles.brokerPresetButton,
                    selected && styles.brokerPresetButtonSelected,
                    !canEditBroker && styles.disabledButton,
                  ]}
                  onPress={() => selectBrokerPreset(preset)}
                  disabled={!canEditBroker}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled: !canEditBroker }}
                  accessibilityLabel={`Select ${preset.name} public broker`}
                >
                  <Text style={[
                    styles.brokerPresetText,
                    selected && styles.brokerPresetTextSelected,
                  ]}>
                    {preset.name} ({preset.port}{preset.tls ? '/TLS' : ''})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.publicBrokerWarning}>
            Public brokers are shared. Mosquitto uses TLS on 8883; HiveMQ uses unencrypted port 1883. Do not use these public presets for production VFD commands.
          </Text>

          <Text style={styles.fieldLabel}>Broker host</Text>
          <TextInput
            style={styles.brokerInput}
            value={brokerHost}
            onChangeText={setBrokerHost}
            placeholder="e.g. test.mosquitto.org"
            placeholderTextColor={colors.gray}
            autoCapitalize="none"
            autoCorrect={false}
            editable={canEditBroker}
            accessibilityLabel="MQTT broker host"
          />
          <View style={styles.brokerOptionsRow}>
            <View style={styles.portField}>
              <Text style={styles.fieldLabel}>Port</Text>
              <TextInput
                style={styles.brokerInput}
                value={brokerPort}
                onChangeText={setBrokerPort}
                placeholder="1883"
                placeholderTextColor={colors.gray}
                keyboardType="number-pad"
                editable={canEditBroker}
                accessibilityLabel="MQTT broker port"
              />
            </View>
            <View style={styles.tlsField}>
              <Text style={styles.fieldLabel}>Use TLS / SSL</Text>
              <Switch
                value={brokerTls}
                onValueChange={(enabled) => {
                  setBrokerTls(enabled);
                  if (brokerPort === (enabled ? '1883' : '8883')) {
                    setBrokerPort(enabled ? '8883' : '1883');
                  }
                }}
                disabled={!canEditBroker}
                accessibilityLabel="Use TLS or SSL"
              />
            </View>
          </View>
          <Text style={styles.connectionHint}>Common ports: 1883 without TLS, 8883 with TLS.</Text>

          <Text style={styles.fieldLabel}>Username (optional)</Text>
          <TextInput
            style={styles.brokerInput}
            value={brokerUsername}
            onChangeText={setBrokerUsername}
            placeholder="Broker username"
            placeholderTextColor={colors.gray}
            autoCapitalize="none"
            autoCorrect={false}
            editable={canEditBroker}
            accessibilityLabel="MQTT broker username"
          />
          <Text style={styles.fieldLabel}>Password (optional)</Text>
          <TextInput
            style={styles.brokerInput}
            value={brokerPassword}
            onChangeText={setBrokerPassword}
            placeholder="Broker password"
            placeholderTextColor={colors.gray}
            secureTextEntry
            editable={canEditBroker}
            accessibilityLabel="MQTT broker password"
          />
          <Text style={styles.connectionHint}>
            {mqttStatus.broker.credentialsConfigured
              ? 'This broker uses authentication. Re-enter credentials before reconnecting; secrets are kept only in backend memory.'
              : 'Optional credentials are kept only in backend memory and are not saved in the browser.'}
          </Text>
          {mqttStatus.error ? (
            <Text style={styles.connectionError}>
              {mqttStatus.state === 'reconnecting'
                ? `Reconnecting: ${mqttStatus.error}`
                : mqttStatus.state === 'connected'
                  ? mqttStatus.error
                  : `Connection failed: ${mqttStatus.error}`}
            </Text>
          ) : null}
          {mqttActionError ? <Text style={styles.connectionError}>{mqttActionError}</Text> : null}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.light },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.background,
  },
  backButton: { paddingRight: spacing.md, paddingVertical: spacing.xs },
  backButtonText: { fontSize: 36, lineHeight: 40, color: colors.primary },
  headerTitle: { ...typography.h2, color: colors.dark },
  content: { padding: spacing.md },
  connectionCard: {
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  connectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  connectionTitle: { ...typography.small, color: colors.dark, fontWeight: 'bold' },
  connectionState: { ...typography.tiny, marginTop: spacing.xs },
  connectionButton: {
    minWidth: 120,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  connectButton: { backgroundColor: colors.primary },
  disconnectButton: { backgroundColor: colors.danger },
  connectionButtonText: { ...typography.small, color: colors.background, fontWeight: 'bold' },
  connectionHint: { ...typography.tiny, color: colors.gray, marginTop: spacing.xs },
  connectionError: { ...typography.tiny, color: colors.danger, marginTop: spacing.sm },
  connectionPending: { color: colors.warning },
  onlineText: { color: colors.success },
  offlineText: { color: colors.gray },
  fieldLabel: {
    ...typography.tiny,
    color: colors.dark,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  brokerInput: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: spacing.sm,
    color: colors.dark,
    backgroundColor: colors.background,
  },
  brokerOptionsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  brokerPresetRow: { flexDirection: 'row', gap: spacing.sm },
  brokerPresetButton: {
    flex: 1,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: spacing.xs,
  },
  brokerPresetButtonSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  brokerPresetText: { ...typography.tiny, color: colors.dark, fontWeight: 'bold' },
  brokerPresetTextSelected: { color: colors.background },
  publicBrokerWarning: { ...typography.tiny, color: colors.danger, marginTop: spacing.xs },
  portField: { flex: 1 },
  tlsField: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  disabledButton: { opacity: 0.5 },
});

export default HubConnectionScreen;
