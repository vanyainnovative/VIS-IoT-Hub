import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import DashboardScreen from '../screens/DashboardScreen';
import HubScreen from '../screens/HubScreen';
import HubConnectionScreen from '../screens/HubConnectionScreen';
import LogsScreen from '../screens/LogsScreen';
import SettingsScreen from '../screens/SettingsScreen';
import HistoryScreen from '../screens/HistoryScreen';
import { HubStackParamList } from './types';
import { colors, typography } from '../utils/theme';

const Stack = createNativeStackNavigator();
const HubStack = createNativeStackNavigator<HubStackParamList>();
const Tab = createBottomTabNavigator();

const DashboardStack: React.FC = () => {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="DashboardHome" component={DashboardScreen} />
    </Stack.Navigator>
  );
};

const HubNavigator: React.FC = () => (
  <HubStack.Navigator screenOptions={{ headerShown: false }}>
    <HubStack.Screen name="HubHome" component={HubScreen} />
    <HubStack.Screen name="HubConnection" component={HubConnectionScreen} />
  </HubStack.Navigator>
);

const AppNavigator: React.FC = () => {
  return (
    <Tab.Navigator
      initialRouteName="HubTab"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.gray,
        tabBarLabelStyle: typography.tiny,
      }}
    >
      <Tab.Screen
        name="DashboardTab"
        component={DashboardStack}
        options={{
          title: 'Dashboard',
          tabBarLabel: 'Dashboard',
          tabBarButton: () => null,
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 24, color }}>📊</Text>
          ),
        }}
      />
      <Tab.Screen
        name="HubTab"
        component={HubNavigator}
        options={{
          title: 'Hub',
          tabBarLabel: 'Hub',
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 24, color }}>📡</Text>
          ),
        }}
      />
      <Tab.Screen
        name="LogsTab"
        component={LogsScreen}
        options={{
          title: 'Logs',
          tabBarLabel: 'Logs',
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 24, color }}>📜</Text>
          ),
        }}
      />
      <Tab.Screen
        name="HistoryTab"
        component={HistoryScreen}
        options={{
          title: 'History',
          tabBarLabel: 'History',
          tabBarButton: () => null,
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 24, color }}>🕘</Text>
          ),
        }}
      />
      <Tab.Screen
        name="SettingsTab"
        component={SettingsScreen}
        options={{
          title: 'Settings',
          tabBarLabel: 'Settings',
          tabBarIcon: ({ color }) => (
            <Text style={{ fontSize: 24, color }}>⚙️</Text>
          ),
        }}
      />
    </Tab.Navigator>
  );
};

const Text = require('react-native').Text;

export default AppNavigator;
