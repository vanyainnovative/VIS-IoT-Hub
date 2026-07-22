import React, { useEffect, useState } from 'react';
import {
  View,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  ActivityIndicator,
} from 'react-native';
import api from '../services/api';
import { useSocket } from '../hooks/useSocket';
import DeviceCard from '../components/DeviceCard';
import { Device, DeviceUpdate } from '../types';
import { colors, spacing, typography } from '../utils/theme';
import { getErrorMessage } from '../utils/errors';

const DashboardScreen: React.FC = () => {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { subscribeToDeviceUpdates } = useSocket();

  useEffect(() => {
    fetchDevices();
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToDeviceUpdates((update: DeviceUpdate) => {
      setDevices((prevDevices) =>
        prevDevices.map((device) =>
          device.device_id === update.deviceId && device.data_type === update.dataType
            ? {
                ...device,
                value: update.value,
                received_at: update.timestamp,
              }
            : device
        )
      );
    });

    return unsubscribe;
  }, [subscribeToDeviceUpdates]);

  const fetchDevices = async () => {
    try {
      setError(null);
      const response = await api.get('/devices');
      setDevices(response.data);
    } catch (err: any) {
      setError(getErrorMessage(err));
      console.error('Error fetching devices:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchDevices();
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.header}>Device Dashboard</Text>

      {error && (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <FlatList
        data={devices}
        keyExtractor={(item) => `${item.device_id}-${item.data_type}`}
        renderItem={({ item }) => <DeviceCard device={item} />}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={devices.length === 0 ? styles.emptyList : {}}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📡</Text>
            <Text style={styles.emptyText}>No devices connected</Text>
            <Text style={styles.emptySubtext}>Pull down to refresh or connect a device</Text>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.light,
  },
  header: {
    ...typography.h2,
    padding: spacing.md,
    color: colors.dark,
    backgroundColor: colors.background,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyList: {
    flex: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: spacing.md,
  },
  emptyText: {
    ...typography.h3,
    color: colors.dark,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  emptySubtext: {
    ...typography.small,
    color: colors.gray,
    textAlign: 'center',
  },
  errorContainer: {
    backgroundColor: colors.danger,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  errorText: {
    ...typography.small,
    color: colors.background,
  },
});

export default DashboardScreen;
