import React from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Shadows } from '../constants/colors';
import { useI18n } from '../i18n';
import type { FriendSummary } from '../services/friendsApi';
import { avatarUri } from '../constants/defaultAvatar';
import { openUserProfile } from '../utils/openUserProfile';
interface FriendsListSectionProps {
  friends: FriendSummary[];
  onlineUserIds?: Set<string>;
  onPress?: (friend: FriendSummary) => void;
  emptyLabel?: string;
}

export default function FriendsListSection({
  friends,
  onlineUserIds = new Set(),
  onPress,
  emptyLabel,
}: FriendsListSectionProps) {
  const { t } = useI18n();

  if (friends.length === 0) {
    if (!emptyLabel) return null;
    return (
      <View style={styles.wrap}>
        <View style={styles.titleRow}>
          <Ionicons name="people-outline" size={16} color={Colors.primary} />
          <Text style={styles.title}>{t('friends.title')}</Text>
        </View>
        <Text style={styles.empty}>{emptyLabel}</Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.titleRow}>
        <Ionicons name="people-outline" size={16} color={Colors.primary} />
        <Text style={styles.title}>{t('friends.title')}</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{friends.length}</Text>
        </View>
      </View>

      {friends.map(friend => {
        const isOnline = onlineUserIds.has(friend.userId) || friend.isOnline;
        return (
          <TouchableOpacity
            key={friend.userId}
            style={styles.card}
            activeOpacity={0.75}
            onPress={() => {
              if (onPress) {
                onPress(friend);
              } else {
                openUserProfile({
                  userId: friend.userId,
                  displayName: friend.displayName,
                  avatarUrl: friend.avatarUrl,
                });
              }
            }}
          >
            <View style={styles.avatarWrap}>
              <Image source={{ uri: avatarUri(friend.avatarUrl) }} style={styles.avatar} />
              {isOnline && <View style={styles.onlineDot} />}
            </View>
            <View style={styles.info}>
              <Text style={styles.name} numberOfLines={1}>{friend.displayName || friend.username}</Text>
              <Text style={styles.sub} numberOfLines={1}>
                {isOnline
                  ? (t('friends.online') ?? 'Đang hoạt động')
                  : (friend.mutualFriendsCount
                    ? `${friend.mutualFriendsCount} ${t('friends.mutualFriends') ?? 'bạn chung'}`
                    : (t('friends.friend') ?? 'Bạn bè'))}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: 16,
    marginBottom: 16,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textDark,
    flex: 1,
  },
  badge: {
    backgroundColor: Colors.primary,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
    minWidth: 22,
    alignItems: 'center',
  },
  badgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  empty: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    paddingVertical: 12,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    gap: 12,
    ...Shadows.soft,
  },
  avatarWrap: {
    position: 'relative',
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#EEE',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#22C55E',
    borderWidth: 2,
    borderColor: '#fff',
  },
  info: {
    flex: 1,
  },
  name: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textDark,
    marginBottom: 2,
  },
  sub: {
    fontSize: 12,
    color: Colors.textMuted,
  },
});
