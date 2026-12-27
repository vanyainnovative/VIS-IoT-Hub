import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Device } from '../types';
import { colors, spacing, typography } from '../utils/theme';
import { formatTime, getDeviceIcon, formatDeviceValue } from '../utils/helpers';

interface DeviceCardProps {
  device: Device;
  enabled: boolean;
  poweredOn: boolean;
  onToggleEnabled: () => void;
  onTogglePower: () => void;
}

const DeviceCard: React.FC<DeviceCardProps> = ({
  device,
  enabled,
  poweredOn,
  onToggleEnabled,
  onTogglePower,
}) => {
  const icon = getDeviceIcon(device.data_type);
  const formattedValue = formatDeviceValue(device.value, device.data_type);
  const timeAgo = formatTime(device.received_at);
  const dataTypeName = device.data_type.charAt(0).toUpperCase() + device.data_type.slice(1);
  const sensorName = device.sensor_name || 'Unknown Sensor';
  const lastReadingTime = new Date(device.received_at).getTime();
  const isOnline = Number.isFinite(lastReadingTime)
    && Date.now() - lastReadingTime <= 5 * 60 * 1000;

  React.useEffect(() => {
    // Force a re-render when the device value changes.
  }, [device.value, device.received_at]);

  return (
    <View style={[styles.card, !enabled && styles.disabledCard]}>
      <View style={styles.header}>
        <Text style={styles.icon}>{icon}</Text>
        <View style={styles.headerText}>
          <Text style={styles.deviceId}>{device.device_id}</Text>
          <Text style={styles.sensorName}>{sensorName}</Text>
          <Text style={styles.dataType}>{dataTypeName}</Text>
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, isOnline ? styles.statusOnline : styles.statusOffline]} />
            <Text style={[styles.statusText, isOnline ? styles.statusOnlineText : styles.statusOfflineText]}>
              {isOnline ? 'Online' : 'Offline'}
            </Text>
          </View>
        </View>
        <View style={styles.cardActions}>
          <TouchableOpacity
            style={[styles.powerButton, poweredOn ? styles.powerOnButton : styles.powerOffButton]}
            onPress={onTogglePower}
            accessibilityRole="button"
            accessibilityLabel={`${poweredOn ? 'Turn off' : 'Turn on'} ${device.device_id}`}
          >
            <Text style={styles.powerButtonText}>{poweredOn ? 'Turn Off' : 'Turn On'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleButton, enabled ? styles.enabledButton : styles.disabledButton]}
            onPress={onToggleEnabled}
            accessibilityRole="button"
            accessibilityLabel={enabled ? `Disable ${device.device_id}` : `Enable ${device.device_id}`}
          >
            <Text style={[styles.toggleText, enabled ? styles.enabledText : styles.disabledText]}>
              {enabled ? 'Disable' : 'Enable'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {enabled ? (
        <>
          <View style={styles.valueContainer}>
            <Text style={styles.value}>{formattedValue}</Text>
          </View>
          <Text style={styles.timestamp}>{timeAgo}</Text>
        </>
      ) : (
        <View style={styles.disabledValueContainer}>
          <Text style={styles.disabledMessage}>Device disabled — reading hidden</Text>
        </View>
      )}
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
  disabledCard: {
    backgroundColor: colors.light,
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
  sensorName: {
    ...typography.small,
    color: colors.dark,
    marginTop: spacing.xs,
  },
  dataType: {
    ...typography.small,
    color: colors.gray,
    marginTop: spacing.xs,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: spacing.xs,
  },
  statusOnline: {
    backgroundColor: colors.success,
  },
  statusOffline: {
    backgroundColor: colors.danger,
  },
  statusText: {
    ...typography.small,
    color: colors.dark,
  },
  statusOnlineText: {
    color: colors.success,
  },
  statusOfflineText: {
    color: colors.danger,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  powerButton: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: 8,
    marginRight: spacing.sm,
  },
  powerOnButton: {
    backgroundColor: colors.success,
  },
  powerOffButton: {
    backgroundColor: colors.danger,
  },
  powerButtonText: {
    ...typography.small,
    textAlign: 'center',
    color: colors.background,
  },
  toggleButton: {
    padding: spacing.sm,
    borderRadius: 8,
  },
  enabledButton: {
    backgroundColor: colors.primary,
  },
  disabledButton: {
    backgroundColor: colors.gray,
  },
  toggleText: {
    ...typography.small,
    textAlign: 'center',
  },
  enabledText: {
    color: colors.background,
  },
  disabledText: {
    color: colors.background,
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
  disabledValueContainer: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  disabledMessage: {
    ...typography.small,
    color: colors.dark,
  },
});

export default DeviceCard;
