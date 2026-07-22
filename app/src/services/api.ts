import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { API_URL, STORAGE_AUTH_TOKEN } from '../utils/constants';
import { ApiError } from '../utils/errors';

const instance = axios.create({
  baseURL: `${API_URL}/api`,
  timeout: 30000,
});

// Request interceptor to add auth token
instance.interceptors.request.use(async (config) => {
  try {
    const token = await SecureStore.getItemAsync(STORAGE_AUTH_TOKEN);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch (error) {
    console.error('Error getting auth token:', error);
  }
  return config;
});

// Response interceptor for error handling
instance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      SecureStore.deleteItemAsync(STORAGE_AUTH_TOKEN).catch(console.error);
    }
    const message = error.response?.data?.error || error.message || 'API Error';
    throw new ApiError(error.response?.status || 500, message);
  }
);

export default instance;
