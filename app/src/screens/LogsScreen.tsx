import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import api from '../services/api';
import { useSocket } from '../hooks/useSocket';
import { MqttMessageLog } from '../types';
import { colors, spacing, typography } from '../utils/theme';
import { formatTime } from '../utils/helpers';

const mergeLogs = (
  current: MqttMessageLog[],
  incoming: MqttMessageLog[]
): MqttMessageLog[] => {
  const entries = new Map<number, MqttMessageLog>();
  [...current, ...incoming].forEach((entry) => entries.set(entry.id, entry));
  return Array.from(entries.values())
    .sort((left, right) => right.id - left.id)
    .slice(0, 500);
};

const LogsScreen: React.FC = () => {
  const { subscribeToMqttLogs, subscribeToMqttLogsCleared } = useSocket();
  const [logs, setLogs] = useState<MqttMessageLog[]>([]);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<MqttMessageLog | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    const unsubscribeLogs = subscribeToMqttLogs((entry) => {
      setLogs((current) => mergeLogs(current, [entry]));
    });
    const unsubscribeClear = subscribeToMqttLogsCleared(() => {
      setLogs([]);
      setSelectedLog(null);
    });

    return () => {
      unsubscribeLogs();
      unsubscribeClear();
    };
  }, [subscribeToMqttLogs, subscribeToMqttLogsCleared]);

  const clearLogs = async () => {
    setClearing(true);
    setError(null);
    try {
      await api.delete('/devices/mqtt-logs');
      setLogs([]);
      setSelectedLog(null);
      setConfirmClear(false);
    } catch (requestError) {
      console.error('Error clearing MQTT logs:', requestError);
      setError('Unable to clear MQTT logs.');
    } finally {
      setClearing(false);
    }
  };

  const renderLog = ({ item }: { item: MqttMessageLog }) => (
    <TouchableOpacity
      style={styles.logCard}
      onPress={() => setSelectedLog(item)}
      accessibilityRole="button"
      accessibilityLabel={`View ${item.direction} MQTT message on ${item.topic}`}
    >
      <View style={styles.logHeading}>
        <Text style={[
          styles.direction,
          item.direction === 'sent' ? styles.sentDirection : styles.receivedDirection,
        ]}>
          {item.direction === 'sent' ? 'SENT' : 'RECEIVED'}
        </Text>
        <Text style={styles.logTime}>{formatTime(item.receivedAt)}</Text>
      </View>
      <Text style={styles.topic} numberOfLines={1}>{item.topic}</Text>
      <Text style={styles.preview} numberOfLines={2}>{item.rawPayload}</Text>
      <Text style={styles.tapHint}>Tap to view exact payload</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Logs</Text>
      <View style={styles.toolbar}>
        <View>
          <Text style={styles.subtitle}>MQTT messages</Text>
          <Text style={styles.logCount}>{logs.length} live messages (latest 500)</Text>
        </View>
        <TouchableOpacity
          style={[styles.clearButton, (!logs.length || clearing) && styles.disabledButton]}
          onPress={() => setConfirmClear(true)}
          disabled={!logs.length || clearing}
          accessibilityRole="button"
          accessibilityLabel="Clear MQTT logs"
        >
          <Text style={styles.clearButtonText}>{clearing ? 'Clearing...' : 'Clear logs'}</Text>
        </TouchableOpacity>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <FlatList
        data={logs}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderLog}
        contentContainerStyle={logs.length === 0 ? styles.emptyList : styles.logList}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>📜</Text>
            <Text style={styles.emptyTitle}>No MQTT logs yet</Text>
            <Text style={styles.emptyText}>
              Live MQTT messages will appear here as they arrive.
            </Text>
          </View>
        }
      />

      <Modal
        visible={selectedLog !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedLog(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {selectedLog?.direction === 'sent' ? 'Sent MQTT message' : 'Received MQTT message'}
              </Text>
              <TouchableOpacity
                onPress={() => setSelectedLog(null)}
                accessibilityRole="button"
                accessibilityLabel="Close message payload"
              >
                <Text style={styles.closeButton}>Close</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.modalTopic}>{selectedLog?.topic}</Text>
            <Text style={styles.modalTime}>
              {selectedLog ? formatTime(selectedLog.receivedAt) : ''}
            </Text>
            <ScrollView style={styles.payloadScroll}>
              <Text selectable style={styles.rawPayload}>{selectedLog?.rawPayload || ''}</Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={confirmClear}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmClear(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.modalTitle}>Clear MQTT logs?</Text>
            <Text style={styles.confirmText}>
              This clears the current log list. New live MQTT messages will appear as they arrive.
            </Text>
            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setConfirmClear(false)}
                disabled={clearing}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.clearButton, clearing && styles.disabledButton]}
                onPress={clearLogs}
                disabled={clearing}
                accessibilityRole="button"
              >
                <Text style={styles.clearButtonText}>{clearing ? 'Clearing...' : 'Clear logs'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  toolbar: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.background,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subtitle: { ...typography.body, color: colors.dark, fontWeight: 'bold' },
  logCount: { ...typography.tiny, color: colors.gray, marginTop: spacing.xs },
  clearButton: {
    backgroundColor: colors.danger,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  disabledButton: { opacity: 0.5 },
  clearButtonText: { ...typography.small, color: colors.background, fontWeight: 'bold' },
  errorText: {
    ...typography.small,
    color: colors.danger,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  logList: { padding: spacing.md },
  logCard: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  logHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  direction: { ...typography.tiny, fontWeight: 'bold' },
  sentDirection: { color: colors.primary },
  receivedDirection: { color: colors.success },
  logTime: { ...typography.tiny, color: colors.gray },
  topic: { ...typography.small, color: colors.dark, fontWeight: 'bold', marginTop: spacing.sm },
  preview: {
    color: colors.dark,
    fontFamily: 'monospace',
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.xs,
  },
  tapHint: { ...typography.tiny, color: colors.gray, marginTop: spacing.sm },
  emptyList: { flexGrow: 1 },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  emptyIcon: { fontSize: 40, marginBottom: spacing.sm },
  emptyTitle: { ...typography.h3, color: colors.dark },
  emptyText: { ...typography.small, color: colors.gray, textAlign: 'center', marginTop: spacing.sm },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    padding: spacing.md,
  },
  modalCard: {
    maxHeight: '85%',
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: spacing.md,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { ...typography.h3, color: colors.dark, flex: 1, marginRight: spacing.sm },
  closeButton: { ...typography.small, color: colors.primary, fontWeight: 'bold' },
  modalTopic: { ...typography.small, color: colors.dark, fontWeight: 'bold', marginTop: spacing.md },
  modalTime: { ...typography.tiny, color: colors.gray, marginTop: spacing.xs },
  payloadScroll: { marginTop: spacing.md },
  rawPayload: {
    color: colors.dark,
    fontFamily: 'monospace',
    fontSize: 12,
    lineHeight: 18,
  },
  confirmCard: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: spacing.md,
  },
  confirmText: { ...typography.small, color: colors.gray, marginTop: spacing.sm },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginRight: spacing.sm,
  },
  cancelText: { ...typography.small, color: colors.dark },
});

export default LogsScreen;
