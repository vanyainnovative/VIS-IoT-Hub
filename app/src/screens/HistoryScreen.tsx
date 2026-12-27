import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import api from '../services/api';
import { Device } from '../types';
import { colors, spacing, typography } from '../utils/theme';
import { formatDeviceValue } from '../utils/helpers';

const TIME_WINDOWS = [1, 2, 6, 12, 24];

const formatDateTime = (dateValue: string | Date): string => {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return 'Unknown time';

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date);
};

const HistoryScreen: React.FC = () => {
  const [readings, setReadings] = useState<Device[]>([]);
  const [latestDevices, setLatestDevices] = useState<Device[]>([]);
  const [deviceId, setDeviceId] = useState('bbb001');
  const [dataType, setDataType] = useState('temperature');
  const [hours, setHours] = useState(24);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);

    try {
      const [latestResponse, historyResponse] = await Promise.all([
        api.get('/devices'),
        api.get('/devices/history', { params: { deviceId, dataType, hours } }),
      ]);

      setLatestDevices(latestResponse.data);
      setReadings(historyResponse.data);
    } catch (error) {
      console.error('Error fetching reading history:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
    const intervalId = setInterval(() => fetchData(), 30000);
    return () => clearInterval(intervalId);
  }, [deviceId, dataType, hours]);

  const deviceIds = useMemo(() => {
    const ids = [...new Set(latestDevices.map((item) => item.device_id))];
    if (!ids.includes('bbb001')) ids.unshift('bbb001');
    return ids;
  }, [latestDevices]);

  const dataTypes = useMemo(() => {
    const types = [...new Set(
      latestDevices
        .filter((item) => item.device_id === deviceId)
        .map((item) => item.data_type)
    )];
    if (types.length === 0) types.push('temperature');
    return types;
  }, [latestDevices, deviceId]);

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Reading History</Text>

      <View style={styles.filterSection}>
        <Text style={styles.filterLabel}>Device</Text>
        <View style={styles.chipRow}>
          {deviceIds.map((id) => (
            <TouchableOpacity
              key={id}
              style={[styles.chip, deviceId === id && styles.activeChip]}
              onPress={() => setDeviceId(id)}
            >
              <Text style={[styles.chipText, deviceId === id && styles.activeChipText]}>{id}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.filterLabel}>Reading Type</Text>
        <View style={styles.chipRow}>
          {dataTypes.map((type) => (
            <TouchableOpacity
              key={type}
              style={[styles.chip, dataType === type && styles.activeChip]}
              onPress={() => setDataType(type)}
            >
              <Text style={[styles.chipText, dataType === type && styles.activeChipText]}>
                {type.charAt(0).toUpperCase() + type.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.filterLabel}>Time Range</Text>
        <View style={styles.chipRow}>
          {TIME_WINDOWS.map((windowHours) => (
            <TouchableOpacity
              key={windowHours}
              style={[styles.chip, hours === windowHours && styles.activeChip]}
              onPress={() => setHours(windowHours)}
            >
              <Text style={[styles.chipText, hours === windowHours && styles.activeChipText]}>
                {windowHours}h
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <FlatList
        data={readings}
        keyExtractor={(item, index) => `${item.device_id}-${item.received_at}-${index}`}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchData(true)} />}
        contentContainerStyle={readings.length === 0 ? styles.emptyList : styles.readingList}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>No readings found</Text>
            <Text style={styles.emptySubtext}>Try another device, type, or time range</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.readingCard}>
            <View>
              <Text style={styles.readingType}>
                {item.data_type.charAt(0).toUpperCase() + item.data_type.slice(1)}
              </Text>
              {item.sensor_name ? <Text style={styles.sensorName}>{item.sensor_name}</Text> : null}
            </View>
            <View style={styles.readingValueContainer}>
              <Text style={styles.readingValue}>{formatDeviceValue(item.value, item.data_type)}</Text>
              <Text style={styles.readingTime}>{formatDateTime(item.received_at)}</Text>
            </View>
          </View>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.light },
  centerContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { ...typography.h2, color: colors.dark, backgroundColor: colors.background, padding: spacing.md },
  filterSection: { backgroundColor: colors.background, paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  filterLabel: { ...typography.small, color: colors.dark, fontWeight: 'bold', marginTop: spacing.sm, marginBottom: spacing.xs },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 16, backgroundColor: colors.light, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, marginRight: spacing.xs, marginBottom: spacing.xs },
  activeChip: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.small, color: colors.dark },
  activeChipText: { color: colors.background, fontWeight: 'bold' },
  readingList: { padding: spacing.md },
  readingCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.background, borderRadius: 12, padding: spacing.md, marginBottom: spacing.sm },
  readingType: { ...typography.body, color: colors.dark, fontWeight: 'bold' },
  sensorName: { ...typography.small, color: colors.gray, marginTop: spacing.xs },
  readingValueContainer: { alignItems: 'flex-end' },
  readingValue: { ...typography.h3, color: colors.primary },
  readingTime: { ...typography.tiny, color: colors.gray, marginTop: spacing.xs },
  emptyList: { flex: 1 },
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  emptyText: { ...typography.h3, color: colors.dark },
  emptySubtext: { ...typography.small, color: colors.gray, marginTop: spacing.sm, textAlign: 'center' },
});

export default HistoryScreen;
