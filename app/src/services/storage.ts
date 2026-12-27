import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

type StorageLike = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};

const isWeb = Platform.OS === 'web';

const webStorage: StorageLike = {
  getItemAsync: async (key: string) => {
    if (typeof window === 'undefined') {
      return null;
    }
    return window.localStorage.getItem(key);
  },
  setItemAsync: async (key: string, value: string) => {
    if (typeof window === 'undefined') {
      return;
    }
    window.localStorage.setItem(key, value);
  },
  deleteItemAsync: async (key: string) => {
    if (typeof window === 'undefined') {
      return;
    }
    window.localStorage.removeItem(key);
  },
};

const storage: StorageLike = isWeb
  ? webStorage
  : {
      getItemAsync: (key: string) => SecureStore.getItemAsync(key),
      setItemAsync: (key: string, value: string) => SecureStore.setItemAsync(key, value),
      deleteItemAsync: (key: string) => SecureStore.deleteItemAsync(key),
    };

export const getItemAsync = (key: string) => storage.getItemAsync(key);
export const setItemAsync = (key: string, value: string) => storage.setItemAsync(key, value);
export const deleteItemAsync = (key: string) => storage.deleteItemAsync(key);
