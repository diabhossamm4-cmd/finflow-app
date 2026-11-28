import React from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  useNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation
} from '../../../src/hooks/use-notifications';
import { NotificationItem } from '../../../src/types/notification.types';

export default function NotificationsScreen() {
  const router = useRouter();
  const { data, isLoading, refetch, isRefetching } = useNotificationsQuery({ limit: 50 });
  const markReadMutation = useMarkNotificationReadMutation();
  const markAllReadMutation = useMarkAllNotificationsReadMutation();

  const notifications = data?.notifications || [];
  const unreadCount = data?.unreadCount || 0;

  const handleMarkRead = (item: NotificationItem) => {
    if (!item.read) {
      markReadMutation.mutate(item.id);
    }
  };

  const handleMarkAllRead = () => {
    if (unreadCount > 0) {
      markAllReadMutation.mutate();
    }
  };

  const renderIcon = (type: string) => {
    switch (type.toUpperCase()) {
      case 'TRANSACTION':
        return { name: 'wallet', bg: 'bg-emerald-500/10', color: '#10B981' };
      case 'SECURITY':
        return { name: 'shield-checkmark', bg: 'bg-indigo-500/10', color: '#6366F1' };
      default:
        return { name: 'notifications', bg: 'bg-slate-500/10', color: '#64748B' };
    }
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-50 dark:bg-slate-950">
      {/* Header */}
      <View className="px-4 py-3 flex-row items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <View className="flex-row items-center">
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 items-center justify-center mr-3"
          >
            <Ionicons name="arrow-back" size={20} color="#6366F1" />
          </TouchableOpacity>
          <View>
            <Text className="text-slate-900 dark:text-white text-lg font-black tracking-tight">
              Notifications
            </Text>
            {unreadCount > 0 && (
              <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-bold">
                {unreadCount} Unread
              </Text>
            )}
          </View>
        </View>

        {unreadCount > 0 && (
          <TouchableOpacity
            onPress={handleMarkAllRead}
            disabled={markAllReadMutation.isPending}
            className="px-3 py-1.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 active:opacity-75"
          >
            <Text className="text-indigo-600 dark:text-indigo-400 text-xs font-bold">
              Mark all read
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#6366F1" />
          <Text className="text-slate-400 text-xs font-semibold mt-3">Loading notifications...</Text>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          contentContainerClassName="p-4 max-w-xl mx-auto w-full pb-14"
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => { refetch(); }}
              tintColor="#6366F1"
            />
          }
          ListEmptyComponent={
            <View className="p-10 items-center justify-center mt-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl">
              <View className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 items-center justify-center mb-3">
                <Ionicons name="notifications-off-outline" size={28} color="#94A3B8" />
              </View>
              <Text className="text-slate-900 dark:text-white text-sm font-bold mb-1">
                No notifications yet
              </Text>
              <Text className="text-slate-400 text-xs text-center max-w-xs leading-relaxed">
                You will receive alerts here when money is deposited, transferred, or converted.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const icon = renderIcon(item.type);
            let timeStr = '';
            try {
              const d = new Date(item.createdAt);
              timeStr = d.toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
              });
            } catch {
              timeStr = item.createdAt;
            }

            return (
              <TouchableOpacity
                onPress={() => handleMarkRead(item)}
                activeOpacity={0.7}
                className={`flex-row p-4 mb-2.5 rounded-2xl border ${
                  item.read
                    ? 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800/80'
                    : 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900/40 shadow-sm'
                }`}
              >
                <View className={`w-10 h-10 rounded-xl items-center justify-center mr-3.5 ${icon.bg}`}>
                  <Ionicons name={icon.name as any} size={20} color={icon.color} />
                </View>

                <View className="flex-1 mr-2">
                  <View className="flex-row items-center justify-between mb-1">
                    <Text className="text-slate-900 dark:text-white text-xs font-black tracking-tight flex-1 mr-2">
                      {item.title}
                    </Text>
                    <Text className="text-slate-400 text-[10px] font-medium">{timeStr}</Text>
                  </View>
                  <Text className="text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
                    {item.message}
                  </Text>
                </View>

                {!item.read && (
                  <View className="w-2 h-2 rounded-full bg-indigo-600 mt-1 self-start" />
                )}
              </TouchableOpacity>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}
