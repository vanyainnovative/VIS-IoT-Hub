import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Device } from '../types';
import { colors, spacing, typography } from '../utils/theme';
import { formatTime, getDeviceIcon, formatDeviceValue } from '../utils/helpers';

interface DeviceCardProps {
  device: Device;
}

const DeviceCard: React.FC<DeviceCardProps> = ({ device }) => {
  const icon = getDeviceIcon(device.data_type);
  const formattedValue = formatDeviceValue(device.value, device.data_type);
  const timeAgo = formatTime(device.received_at);
  const dataTypeName = device.data_type.charAt(0).toUpperCase() + device.data_type.slice(1);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.icon}>{icon}</Text>
        <View style={styles.headerText}>
          <Text style={styles.deviceId}>{device.device_id}</Text>
          <Text style={styles.dataType}>{dataTypeName}</Text>
        </View>
      </View>

      <View style={styles.valueContainer}>
        <Text style={styles.value}>{formattedValue}</Text>
      </View>

      <Text style={styles.timestamp}>{timeAgo}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.background,
    marginHorizontal: spacing.md,
    marginVertical: spacing.sm,
    padding: spacing.md,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  icon: {
    fontSize: 32,
    marginRight: spacing.md,
  },
  headerText: {
    flex: 1,
  },
  deviceId: {
    ...typography.body,
    fontWeight: 'bold',
    color: colors.dark,
  },
  dataType: {
    ...typography.small,
    color: colors.gray,
    marginTop: spacing.xs,
  },
  valueContainer: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  value: {
    ...typography.h2,
    color: colors.primary,
  },
  timestamp: {
    ...typography.tiny,
    color: colors.gray,
    textAlign: 'center',
  },
});

export default DeviceCard;
