import { Tabs } from 'expo-router';
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import {
  LayoutDashboard,
  MoreHorizontal,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react-native';
import { colors, radius } from '../../src/theme/colors';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarPosition: 'top',
        headerStyle: {
          backgroundColor: colors.bgDeep,
          borderBottomWidth: 0,
        },
        headerTitle: ({ children }) => (
          <View style={styles.brandHeader}>
            <Image
              source={require('../../assets/icon.png')}
              style={styles.brandLogo}
              resizeMode="cover"
            />
            <View>
              <Text style={styles.brandName}>VOLTCARE</Text>
              <Text style={styles.screenName}>{children}</Text>
            </View>
          </View>
        ),
        headerShadowVisible: false,
        tabBarStyle: {
          backgroundColor: colors.bgDeep,
          borderBottomColor: colors.border,
          borderBottomWidth: 1,
          borderTopWidth: 0,
          height: 58,
          paddingTop: 4,
          paddingBottom: 6,
        },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarActiveBackgroundColor: colors.accentSoft,
        tabBarItemStyle: {
          borderRadius: radius.md,
          marginHorizontal: 2,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '800',
        },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color, size }) => <LayoutDashboard size={size - 3} color={color} />,
        }}
      />
      <Tabs.Screen
        name="works"
        options={{
          title: 'Works',
          tabBarIcon: ({ color, size }) => <Wrench size={size - 3} color={color} />,
        }}
      />
      <Tabs.Screen
        name="customers"
        options={{
          title: 'Customers',
          tabBarIcon: ({ color, size }) => <Users size={size - 3} color={color} />,
        }}
      />
      <Tabs.Screen
        name="finance"
        options={{
          title: 'Finance',
          tabBarIcon: ({ color, size }) => <Wallet size={size - 3} color={color} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarIcon: ({ color, size }) => <MoreHorizontal size={size - 3} color={color} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandLogo: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  brandName: {
    fontSize: 10,
    fontWeight: '900',
    color: colors.accent,
    letterSpacing: 1,
  },
  screenName: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },
});
