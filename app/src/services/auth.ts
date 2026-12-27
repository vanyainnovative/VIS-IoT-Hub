import api from './api';
import { STORAGE_AUTH_TOKEN, STORAGE_REFRESH_TOKEN, STORAGE_USER } from '../utils/constants';
import { LoginResponse, User } from '../types';
import { deleteItemAsync, getItemAsync, setItemAsync } from './storage';

export const login = async (email: string, password: string): Promise<LoginResponse> => {
  const response = await api.post('/auth/login', { email, password });
  const data = response.data as LoginResponse;

  // Store tokens
  await setItemAsync(STORAGE_AUTH_TOKEN, data.token);
  if (data.refreshToken) {
    await setItemAsync(STORAGE_REFRESH_TOKEN, data.refreshToken);
  }
  await setItemAsync(STORAGE_USER, JSON.stringify(data.user));

  return data;
};

export const logout = async (): Promise<void> => {
  await deleteItemAsync(STORAGE_AUTH_TOKEN);
  await deleteItemAsync(STORAGE_REFRESH_TOKEN);
  await deleteItemAsync(STORAGE_USER);
};

export const getStoredToken = async (): Promise<string | null> => {
  try {
    return await getItemAsync(STORAGE_AUTH_TOKEN);
  } catch (error) {
    console.error('Error getting stored token:', error);
    return null;
  }
};

export const getStoredUser = async (): Promise<User | null> => {
  try {
    const userJson = await getItemAsync(STORAGE_USER);
    return userJson ? JSON.parse(userJson) : null;
  } catch (error) {
    console.error('Error getting stored user:', error);
    return null;
  }
};

export const verifyToken = async (): Promise<boolean> => {
  try {
    await api.get('/auth/verify');
    return true;
  } catch (error) {
    console.error('Token verification failed:', error);
    return false;
  }
};
