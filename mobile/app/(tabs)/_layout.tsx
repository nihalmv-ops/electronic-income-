import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  LayoutDashboard,
  MoreHorizontal,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react-native';
import { colors, radius } from '../../src/theme/colors';

function VoltCareTopHeaderAndTabs({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: BottomTabBarProps) {
  const activeRoute = state.routes[state.index];
  const activeTitle =
    descriptors[activeRoute.key]?.options?.title || activeRoute.name;

  return (
    <View style={[styles.topShell, { paddingTop: insets.top }]}>
      {/* Top Brand Header */}
      <View style={styles.brandRow}>
        <Image
          source={require('../../assets/icon.png')}
          style={styles.brandLogo}
          resizeMode="cover"
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.brandName}>VOLTCARE</Text>
          <Text style={styles.screenName}>{activeTitle}</Text>
        </View>
      </View>

      {/* Tabs directly under the VOLTCARE header */}
      <View style={styles.tabRow} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const focused = index === state.index;
          const descriptor = descriptors[route.key];
          const options = descriptor?.options ?? {};
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : options.title || route.name;
          const tint = focused ? colors.accent : colors.textMuted;

          const onPress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          return (
            <TouchableOpacity
              key={route.key}
              onPress={onPress}
              activeOpacity={0.8}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              style={[styles.tabItem, focused && styles.tabItemActive]}
            >
              {options.tabBarIcon
                ? options.tabBarIcon({ focused, color: tint, size: 18 })
                : null}
              <Text
                style={[styles.tabLabel, focused && styles.tabLabelActive]}
                numberOfLines={1}
              >
                {label}
              </Text>
              {focused ? <View style={styles.activeBar} /> : null}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: 'top',
      }}
      tabBar={(props) => <VoltCareTopHeaderAndTabs {...props} />}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color, size }) => <LayoutDashboard size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="works"
        options={{
          title: 'Works',
          tabBarIcon: ({ color, size }) => <Wrench size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="customers"
        options={{
          title: 'Customers',
          tabBarIcon: ({ color, size }) => <Users size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="finance"
        options={{
          title: 'Finance',
          tabBarIcon: ({ color, size }) => <Wallet size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarIcon: ({ color, size }) => <MoreHorizontal size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  topShell: {
    backgroundColor: colors.bgDeep,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },
  brandLogo: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  brandName: {
    fontSize: 10,
    fontWeight: '900',
    color: colors.accent,
    letterSpacing: 1.1,
  },
  screenName: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
  },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingBottom: 6,
    gap: 4,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: radius.md,
    gap: 3,
    position: 'relative',
  },
  tabItemActive: {
    backgroundColor: colors.accentSoft,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textMuted,
  },
  tabLabelActive: {
    color: colors.accent,
    fontWeight: '800',
  },
  activeBar: {
    position: 'absolute',
    bottom: 0,
    left: 10,
    right: 10,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: colors.accent,
  },
});
