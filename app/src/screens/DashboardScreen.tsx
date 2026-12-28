import React, { useEffect, useState } from 'react';
import {
  View,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import api from '../services/api';
import DeviceCard from '../components/DeviceCard';
import { Device } from '../types';
import { colors, spacing, typography } from '../utils/theme';
import { getErrorMessage } from '../utils/errors';
import { getItemAsync, setItemAsync } from '../services/storage';
import { useSocket } from '../hooks/useSocket';

const ENABLED_DEVICES_KEY = 'enabled_device_ids';
const POWERED_DEVICES_KEY = 'powered_device_ids';
const DEFAULT_ENABLED_DEVICES = ['bbb001'];
const DEFAULT_POWERED_DEVICES = ['bbb001'];

const DashboardScreen: React.FC = () => {
  const { subscribeToDeviceUpdates } = useSocket();
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enabledDeviceIds, setEnabledDeviceIds] = useState<string[]>(DEFAULT_ENABLED_DEVICES);
  const [poweredDeviceIds, setPoweredDeviceIds] = useState<string[]>(DEFAULT_POWERED_DEVICES);

  useEffect(() => {
    const fetchEnabledDeviceIds = async () => {
      try {
        const storedEnabledDeviceIds = await getItemAsync(ENABLED_DEVICES_KEY);
        if (storedEnabledDeviceIds) {
          setEnabledDeviceIds(JSON.parse(storedEnabledDeviceIds));
        }
      } catch (err) {
        console.error('Error fetching enabled device IDs:', err);
      }
    };

    const fetchPoweredDeviceIds = async () => {
      try {
        const storedPoweredDeviceIds = await getItemAsync(POWERED_DEVICES_KEY);
        if (storedPoweredDeviceIds) {
          setPoweredDeviceIds(JSON.parse(storedPoweredDeviceIds));
        }
      } catch (err) {
        console.error('Error fetching powered device IDs:', err);
      }
    };

    fetchEnabledDeviceIds();
    fetchPoweredDeviceIds();
    fetchDevices();

    const intervalId = setInterval(() => {
      fetchDevices();
    }, 5000);

    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    return subscribeToDeviceUpdates((update) => {
      setDevices((currentDevices) => {
        const existingDeviceIndex = currentDevices.findIndex(
          (device) => device.device_id === update.deviceId && device.data_type === update.dataType
        );
        const existingDevice = currentDevices[existingDeviceIndex];
        const updatedDevice: Device = {
          device_id: update.deviceId,
          data_type: update.dataType,
          value: update.value,
          mqtt_topic: update.mqttTopic,
          sensor_name: update.sensorName ?? existingDevice?.sensor_name,
          unit: update.unit ?? existingDevice?.unit,
          received_at: update.timestamp,
        };

        if (existingDeviceIndex === -1) {
          return [...currentDevices, updatedDevice];
        }

        return currentDevices.map((device, index) =>
          index === existingDeviceIndex ? updatedDevice : device
        );
      });
    });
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

  const toggleDeviceEnabled = async (deviceId: string) => {
    try {
      const newEnabledDeviceIds = enabledDeviceIds.includes(deviceId)
        ? enabledDeviceIds.filter((id) => id !== deviceId)
        : [...enabledDeviceIds, deviceId];

      setEnabledDeviceIds(newEnabledDeviceIds);
      await setItemAsync(ENABLED_DEVICES_KEY, JSON.stringify(newEnabledDeviceIds));
    } catch (err) {
      console.error('Error updating enabled devices:', err);
    }
  };

  const toggleDevicePower = async (deviceId: string) => {
    try {
      const isCurrentlyPowered = poweredDeviceIds.includes(deviceId);
      const newPoweredDeviceIds = isCurrentlyPowered
        ? poweredDeviceIds.filter((id) => id !== deviceId)
        : [...poweredDeviceIds, deviceId];
      const command = isCurrentlyPowered ? 'OFF' : 'ON';

      await api.post(`/devices/${encodeURIComponent(deviceId)}/control`, { command });
      setPoweredDeviceIds(newPoweredDeviceIds);
      await setItemAsync(POWERED_DEVICES_KEY, JSON.stringify(newPoweredDeviceIds));
      setError(null);
    } catch (err: any) {
      setError(`Unable to publish ${deviceId} power command: ${err.message || 'Unknown error'}`);
      console.error('Error updating device power state:', err);
    }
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
        renderItem={({ item }) => (
          <DeviceCard
            device={item}
            enabled={enabledDeviceIds.includes(item.device_id)}
            poweredOn={poweredDeviceIds.includes(item.device_id)}
            onToggleEnabled={() => toggleDeviceEnabled(item.device_id)}
            onTogglePower={() => toggleDevicePower(item.device_id)}
          />
        )}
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
