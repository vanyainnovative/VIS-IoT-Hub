import React from 'react';
import { useAuth } from '../hooks/useAuth';
import SplashScreen from '../screens/SplashScreen';
import AuthNavigator from './AuthNavigator';
import AppNavigator from './AppNavigator';

const RootNavigator: React.FC = () => {
  const { state } = useAuth();

  if (state.isLoading) {
    return <SplashScreen />;
  }

  return state.isSignedIn ? <AppNavigator /> : <AuthNavigator />;
};

export default RootNavigator;
