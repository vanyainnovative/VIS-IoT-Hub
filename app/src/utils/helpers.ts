import { format, formatDistanceToNow } from 'date-fns';

export const formatTime = (date: string | Date): string => {
  try {
    return formatDistanceToNow(new Date(date), { addSuffix: true });
  } catch (error) {
    return 'Unknown';
  }
};

export const formatDateTime = (date: string | Date): string => {
  try {
    return format(new Date(date), 'dd MMM yyyy, hh:mm:ss a');
  } catch (error) {
    return 'Unknown';
  }
};

export const getDeviceIcon = (dataType: string): string => {
  switch (dataType.toLowerCase()) {
    case 'temperature':
      return '🌡️';
    case 'humidity':
      return '💧';
    case 'pressure':
      return '🔽';
    case 'brightness':
      return '💡';
    case 'motion':
      return '🚨';
    default:
      return '📊';
  }
};

export const getDeviceUnit = (dataType: string): string => {
  switch (dataType.toLowerCase()) {
    case 'temperature':
      return '°C';
    case 'humidity':
      return '%';
    case 'pressure':
      return 'hPa';
    case 'brightness':
      return '%';
    default:
      return '';
  }
};

export const formatDeviceValue = (value: number, dataType: string): string => {
  const unit = getDeviceUnit(dataType);
  return `${value.toFixed(2)}${unit ? ' ' + unit : ''}`;
};
