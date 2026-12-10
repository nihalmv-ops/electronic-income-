import { useRouter } from 'expo-router';
import React from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  CalendarCheck,
  ChevronRight,
  FileBarChart2,
  LogOut,
  Settings,
  ShieldCheck,
  UserCheck,
  Wallet,
} from 'lucide-react-native';
import { Button } from '../../src/components/ui/Button';
import { Card } from '../../src/components/ui/Card';
import { SectionHeader, StatusBadge } from '../../src/components/ui/Common';
import { useAuth } from '../../src/context/AuthContext';
import { colors, radius } from '../../src/theme/colors';

export default function MoreScreen() {
  const router = useRouter();
  const { admin, logout, apiBaseUrl } = useAuth();

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Log out of VoltCare Admin on this device?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: () => {
          void logout();
        },
      },
    ]);
  };

  const items = [
    {
      title: 'Employees Directory',
      sub: 'Technicians, helpers, wages & profiles',
      icon: <UserCheck size={20} color={colors.accent} />,
      route: '/employees' as const,
    },
    {
      title: 'Attendance Tracker',
      sub: 'Daily bulk attendance, corrections & reports',
      icon: <CalendarCheck size={20} color={colors.success} />,
      route: '/attendance' as const,
    },
    {
      title: 'Salary & Payroll',
      sub: 'Calculate monthly salary, advances & vouchers',
      icon: <Wallet size={20} color={colors.warning} />,
      route: '/salaries' as const,
    },
    {
      title: 'Financial Reports',
      sub: 'Monthly/Yearly P&L, PDF & Excel exports',
      icon: <FileBarChart2 size={20} color={colors.info} />,
      route: '/reports' as const,
    },
    {
      title: 'Settings & Server',
      sub: apiBaseUrl || 'Configure backend server URL & auth',
      icon: <Settings size={20} color={colors.textSecondary} />,
      route: '/settings' as const,
    },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card highlighted style={styles.profileCard}>
        <View style={styles.profileTop}>
          <View style={styles.avatar}>
            <ShieldCheck size={24} color={colors.accentText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.adminName}>{admin?.name || 'Admin'}</Text>
            <Text style={styles.adminEmail}>{admin?.email}</Text>
          </View>
          <StatusBadge label="ADMIN" tone="yellow" />
        </View>
      </Card>

      <SectionHeader title="Staff & Business Tools" />

      <View style={{ gap: 10 }}>
        {items.map((item) => (
          <TouchableOpacity key={item.route} onPress={() => router.push(item.route)}>
            <Card style={styles.menuCard}>
              <View style={styles.iconBox}>{item.icon}</View>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuTitle}>{item.title}</Text>
                <Text style={styles.menuSub} numberOfLines={1}>
                  {item.sub}
                </Text>
              </View>
              <ChevronRight size={18} color={colors.textMuted} />
            </Card>
          </TouchableOpacity>
        ))}
      </View>

      <Button
        title="Sign Out"
        variant="danger"
        icon={<LogOut size={16} color={colors.danger} />}
        onPress={handleLogout}
        style={{ marginTop: 10 }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  profileCard: { padding: 16 },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminName: { fontSize: 17, fontWeight: '900', color: colors.text },
  adminEmail: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  menuCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTitle: { fontSize: 15, fontWeight: '800', color: colors.text },
  menuSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
});
