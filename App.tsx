import React, { useState, useEffect, useCallback, Suspense } from 'react';
import {
  View, TouchableOpacity, StyleSheet, Animated,
  Platform, StatusBar, DeviceEventEmitter,
} from 'react-native';
import { Text } from './src/ui/AppText';
import {
  useFonts,
  Nunito_400Regular,
  Nunito_500Medium,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  Nunito_900Black,
} from '@expo-google-fonts/nunito';
import * as Location from 'expo-location';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';


import { I18nProvider, useI18n } from './src/i18n';
import { WebGoogleAuthProvider } from './src/components/auth/WebGoogleAuthProvider';
import { Colors, Gradients, Shadows } from './src/constants/colors';
import { hasActivePremium } from './src/utils/premiumStorage';
import { APP_MAX_WIDTH } from './src/constants/layout';
import type { VibeId } from './src/constants/vibes';
import type { Friend } from './src/constants/data';

import AuthScreen from './src/screens/AuthScreen';
import PortalChoiceScreen from './src/screens/PortalChoiceScreen';
import AdminLoginScreen from './src/screens/AdminLoginScreen';
import AdminScreen from './src/screens/AdminScreen';
import BusinessLoginScreen from './src/screens/BusinessLoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import FriendsScreen from './src/screens/FriendsScreen';
import FriendProfileScreen, { type FriendProfileParams } from './src/screens/FriendProfileScreen';
import MapScreen from './src/screens/MapScreen';

const ProfileScreen = React.lazy(() => import('./src/screens/ProfileScreen'));
const BusinessApp = React.lazy(() => import('./src/screens/business/BusinessApp'));
import CameraSheet from './src/components/CameraSheet';
import ChatScreen from './src/components/ChatScreen';
import type { OpenChatParams } from './src/components/ConversationsSection';
import AddFriendSheet from './src/components/AddFriendSheet';
import PostSheet from './src/components/PostSheet';
import Mymy from './src/components/Mymy';
import {
  LocationPermSheet,
  EnableLocationModal,
  LocationBlockedModal,
} from './src/components/LocationPermSheet';
import type { PostView } from './src/services/postApi';
import { hideUserLocation, updateUserSettings } from './src/services/userApi';
import {
  clearLocationPrivacyPrefs,
  getLocationPrivacyPrefs,
  saveLocationPrivacyPrefs,
} from './src/utils/locationPrivacyStorage';
import { syncCurrentLocationToServer, enableSharingAndSync } from './src/utils/syncUserLocation';
import { disconnectMapHub, startPresenceHeartbeat, stopPresenceHeartbeat } from './src/services/mapHub';
import { OPEN_USER_PROFILE } from './src/utils/openUserProfile';
import { AUTH_EXPIRED, isAccessTokenExpired } from './src/services/sessionGuard';
import { webPermissionState } from './src/utils/ensureLocation';
import type { AdminSession } from './src/services/adminApi';
import type { BusinessSession } from './src/services/businessApi';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <View style={{ flex: 1, justifyContent: 'center', padding: 28, backgroundColor: '#F8EDF7' }}>
          <Text style={{ fontSize: 18, fontWeight: '700', marginBottom: 8 }}>MYMO gặp lỗi khi mở.</Text>
          <Text style={{ color: '#6B7280' }}>{this.state.error.message}</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

type Screen = 'auth' | 'app' | 'portal-choice' | 'admin-login' | 'admin' | 'business-login' | 'business';
type Tab = 'home' | 'map' | 'friends' | 'profile';

type ChatSession = {
  conversationId: string;
  title: string;
  avatarUrl?: string | null;
  peerUserId?: string | null;
  sharePostId?: string;
  sharePlaceId?: string;
} | null;

type FriendProfileSession = FriendProfileParams | null;

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Nunito_400Regular,
    Nunito_500Medium,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Nunito_900Black,
  });

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Nunito:wght@400;500;600;700;800;900&display=swap';
    document.head.appendChild(link);

    const style = document.createElement('style');
    style.textContent = `
      html, body, #root {
        width: 100%;
        height: 100%;
        min-height: 100dvh;
      }
      body {
        background-color: #F8EDF7 !important;
        margin: 0;
        padding: 0;
        font-family: Nunito, sans-serif;
        overflow: hidden;
      }
      #root {
        display: flex;
        justify-content: center;
      }
      /* React Native Web mounts Modal portals directly under body, outside
         #root. Keep every modal inside the same phone-sized viewport. */
      body > div:not(#root) > div {
        width: 100% !important;
        max-width: ${APP_MAX_WIDTH}px !important;
        margin-left: auto !important;
        margin-right: auto !important;
      }
      input, textarea, button {
        font-family: Nunito, sans-serif;
      }
    `;
    document.head.appendChild(style);
  }, []);

  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: '#F8EDF7' }} />;
  }

  return (
    <SafeAreaProvider>
      <I18nProvider>
        <WebGoogleAuthProvider>
          <AppErrorBoundary>
            <Suspense fallback={<View style={{ flex: 1, backgroundColor: '#F8EDF7' }} />}>
              <View style={styles.phoneViewport}>
                <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
                <AppInner />
                <Toast />
              </View>
            </Suspense>
          </AppErrorBoundary>
        </WebGoogleAuthProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}

function AppInner() {
  const { t } = useI18n();
  const [checkingSession, setCheckingSession] = useState(true);
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [businessSession, setBusinessSession] = useState<BusinessSession | null>(null);
  useEffect(() => {
    (async () => {
      const { getStoredAuthSession, clearAuthSession } = await import('./src/services/authApi');
      const { getAdminSession } = await import('./src/services/adminApi');
      const { getBusinessSession } = await import('./src/services/businessApi');
      try {
        const [storedSession, admin, business] = await Promise.all([
          getStoredAuthSession(),
          getAdminSession(),
          getBusinessSession(),
        ]);
        const session = storedSession && !isAccessTokenExpired(storedSession.accessToken)
          ? storedSession
          : null;
        if (storedSession && !session) {
          await clearAuthSession();
        }
        const prefs = await getLocationPrivacyPrefs();
        const { status } = await Location.getForegroundPermissionsAsync();
        let osGranted = status === 'granted';
        if (Platform.OS === 'web') {
          const webPerm = await webPermissionState();
          // Prefer browser Permissions API — expo status can be stale on web
          if (webPerm === 'granted') osGranted = true;
          else if (webPerm === 'denied' || webPerm === 'prompt') osGranted = false;
        }

        if (admin && !session) {
          setAdminSession(admin);
          setScreen('admin');
        } else if (session) {
          const { syncPortalFlagsForRole, getLastPortal } = await import('./src/services/authApi');
          const destination = await syncPortalFlagsForRole(session);
          if (destination === 'admin') {
            setAdminSession({
              username: session.email,
              roleId: 'admin',
              loggedInAt: new Date().toISOString(),
            });
            setScreen('admin');
          } else if (destination === 'portal-choice') {
            const last = await getLastPortal();
            if (last === 'business') {
              const biz = business ?? (await getBusinessSession());
              setBusinessSession(biz);
              setScreen('business');
            } else if (last === 'user') {
              setScreen('app');
              setLocationGranted(osGranted);
              if (prefs) {
                setShareLocationOnMap(Boolean(prefs.locationSharing && osGranted));
                setIncognito(Boolean(prefs.incognito && prefs.locationSharing && osGranted));
                setPermissionAsked(true);
              } else if (osGranted) {
                setPermissionAsked(true);
              }
            } else {
              setScreen('portal-choice');
            }
          } else {
            setScreen('app');
            setLocationGranted(osGranted);
            if (prefs) {
              setShareLocationOnMap(Boolean(prefs.locationSharing && osGranted));
              setIncognito(Boolean(prefs.incognito && prefs.locationSharing && osGranted));
              setPermissionAsked(true);
            } else if (osGranted) {
              setPermissionAsked(true);
            }
          }
        }
      } catch {
        // ignore
      } finally {
        setCheckingSession(false);
      }
    })();
  }, []);
  const [screen, setScreen] = useState<Screen>('auth');
  const [tab, setTab] = useState<Tab>('home');
  const [mapVibe, setMapVibe] = useState<VibeId | null>(null);
  const [locationGranted, setLocationGranted] = useState<boolean | null>(null);
  const [shareLocationOnMap, setShareLocationOnMap] = useState(true);
  const [incognito, setIncognito] = useState(false);
  const [permissionAsked, setPermissionAsked] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [hanaChatOpen, setHanaChatOpen] = useState(false);
  const [locationPromptOpen, setLocationPromptOpen] = useState(false);
  const [locationBlockedOpen, setLocationBlockedOpen] = useState(false);
  const [selectedFriend, setSelectedFriend] = useState<Friend | null>(null);
  const [chatSession, setChatSession] = useState<ChatSession>(null);
  const [friendProfile, setFriendProfile] = useState<FriendProfileSession>(null);
  const [addFriendOpen, setAddFriendOpen] = useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [notifPost, setNotifPost] = useState<PostView | null>(null);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(AUTH_EXPIRED, () => {
      void hideUserLocation().catch(() => {});
      void disconnectMapHub().catch(() => {});
      void clearLocationPrivacyPrefs();
      setScreen('auth');
      setTab('home');
      setChatSession(null);
      setFriendProfile(null);
      setSelectedFriend(null);
      setCameraOpen(false);
      setHanaChatOpen(false);
      setAdminSession(null);
      setBusinessSession(null);
      Toast.show({ type: 'info', text1: t('auth.sessionExpired') });
    });
    return () => sub.remove();
  }, [t]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('hana-chat', (open: boolean) => {
      setHanaChatOpen(!!open);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (screen !== 'app') {
      stopPresenceHeartbeat();
      return;
    }
    startPresenceHeartbeat();
    return () => stopPresenceHeartbeat();
  }, [screen]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(OPEN_USER_PROFILE, (params: FriendProfileParams) => {
      if (!params?.userId) return;
      void (async () => {
        const { getStoredAuthSession } = await import('./src/services/authApi');
        const session = await getStoredAuthSession();
        if (session?.userId && session.userId.toLowerCase() === params.userId.toLowerCase()) {
          setFriendProfile(null);
          setChatSession(null);
          setSelectedFriend(null);
          setNotifPost(null);
          setTab('profile');
          return;
        }
        setSelectedFriend(null);
        setNotifPost(null);
        setFriendProfile({
          userId: params.userId,
          displayName: params.displayName,
          avatarUrl: params.avatarUrl,
        });
      })();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (screen !== 'app') return;

    const loadUnread = async () => {
      try {
        const { getUnreadCount } = await import('./src/services/notificationsApi');
        const count = await getUnreadCount();
        setUnreadNotifCount(count);
      } catch {
        setUnreadNotifCount(0);
      }
    };

    loadUnread();
    const timer = setInterval(loadUnread, 45000);
    const sub = DeviceEventEmitter.addListener('friend:requested', loadUnread);
    const sub2 = DeviceEventEmitter.addListener('friend:accepted', loadUnread);
    return () => {
      clearInterval(timer);
      sub.remove();
      sub2.remove();
    };
  }, [screen]);

  useEffect(() => {
    if (screen === 'app' && !permissionAsked) {
      const timer = setTimeout(() => setPermissionAsked(true), 700);
      return () => clearTimeout(timer);
    }
  }, [screen, permissionAsked]);

  /** Sync privacy flags; re-push GPS when sharing is turned back on. */
  const applyLocationPrivacy = (sharing: boolean, isAnonymous: boolean) => {
    void saveLocationPrivacyPrefs({ locationSharing: sharing, incognito: isAnonymous });
    // Best-effort server sync — local toggle must work even if API/CORS fails
    void updateUserSettings({
      isLocationSharing: sharing,
      isAnonymous,
    }).catch(() => {
      // Keep quiet unless sharing was turned on (user expects friends to see them)
      if (sharing && !isAnonymous) {
        Toast.show({
          type: 'info',
          text1: t('loc.enabled'),
          text2: t('loc.settingsError'),
        });
      }
    });

    if (!sharing || isAnonymous) {
      void hideUserLocation().catch(() => {});
      return;
    }

    void syncCurrentLocationToServer().catch(() => {});
  };

  const handleEnableLocation = useCallback(async (): Promise<boolean> => {
    const result = await enableSharingAndSync();
    if (!result.enabled) {
      Toast.show({
        type: 'error',
        text1: t('loc.enableFailed'),
        text2: result.reason === 'denied' ? t('cam.locationDenied') : t('loc.enableFailedDesc'),
      });
      if (result.reason === 'denied') {
        setPermissionAsked(true);
        setLocationBlockedOpen(true);
        setLocationPromptOpen(false);
      }
      return false;
    }
    setLocationGranted(true);
    setShareLocationOnMap(true);
    setIncognito(false);
    setPermissionAsked(true);
    setLocationPromptOpen(false);
    setLocationBlockedOpen(false);
    applyLocationPrivacy(true, false);
    Toast.show({ type: 'success', text1: t('loc.enabled'), text2: t('loc.enabledDesc') });
    return true;
  }, [t]);

  const handleDenyLocation = () => {
    setLocationGranted(false);
    setShareLocationOnMap(false);
    setIncognito(false);
    setPermissionAsked(true);
    setLocationPromptOpen(false);
    setLocationBlockedOpen(false);
    applyLocationPrivacy(false, false);
    Toast.show({ type: 'info', text1: t('loc.off'), text2: t('loc.offDesc') });
  };

  const visibleOnMap = !!locationGranted && shareLocationOnMap && !incognito;

  const handleOpenFriendProfile = (params: FriendProfileParams) => {
    setFriendProfile(params);
  };

  const enterUserApp = useCallback(async () => {
    const { setLastPortal } = await import('./src/services/authApi');
    await setLastPortal('user');
    const prefs = await getLocationPrivacyPrefs();
    const { status } = await Location.getForegroundPermissionsAsync();
    let osGranted = status === 'granted';
    if (Platform.OS === 'web') {
      const webPerm = await webPermissionState();
      if (webPerm === 'granted') osGranted = true;
      else if (webPerm === 'denied' || webPerm === 'prompt') osGranted = false;
    }
    setScreen('app');
    setLocationGranted(osGranted);
    if (prefs) {
      setShareLocationOnMap(Boolean(prefs.locationSharing && osGranted));
      setIncognito(Boolean(prefs.incognito && prefs.locationSharing && osGranted));
      setPermissionAsked(true);
    } else if (osGranted) {
      setPermissionAsked(true);
    }
  }, []);

  const enterBusinessApp = useCallback(async () => {
    const { setLastPortal } = await import('./src/services/authApi');
    const { getBusinessSession } = await import('./src/services/businessApi');
    await setLastPortal('business');
    const biz = await getBusinessSession();
    setBusinessSession(biz);
    setScreen('business');
  }, []);

  const handleOpenChat = async (params: OpenChatParams & { sharePostId?: string; sharePlaceId?: string }) => {
    try {
      const { createPrivateConversation } = await import('./src/services/chatApi');
      let conversationId = params.conversationId;
      if (!conversationId && params.userId) {
        const conv = await createPrivateConversation(params.userId);
        conversationId = conv.conversationId;
      }
      if (!conversationId) return;

      setChatSession({
        conversationId,
        title: params.title,
        avatarUrl: params.avatarUrl,
        peerUserId: params.userId,
        sharePostId: params.sharePostId,
        sharePlaceId: params.sharePlaceId,
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: String(err instanceof Error ? err.message : t('chat.openError')),
      });
    }
  };

  if (screen === 'portal-choice') {
    return (
      <PortalChoiceScreen
        onChooseUser={() => { void enterUserApp(); }}
        onChooseBusiness={() => { void enterBusinessApp(); }}
      />
    );
  }

  if (screen === 'business-login') {
    return (
      <BusinessLoginScreen
        onBack={() => setScreen('auth')}
        onSuccess={() => setScreen('portal-choice')}
      />
    );
  }

  if (screen === 'business') {
    if (!businessSession) {
      return (
        <BusinessLoginScreen
          onBack={() => setScreen('auth')}
          onSuccess={() => setScreen('portal-choice')}
        />
      );
    }
    return (
      <BusinessApp
        session={businessSession}
        onSwitchToUserApp={() => { void enterUserApp(); }}
        onLogout={() => {
          setBusinessSession(null);
          setScreen('auth');
        }}
      />
    );
  }

  if (screen === 'admin-login') {
    return (
      <AdminLoginScreen
        onBack={() => setScreen('auth')}
        onSuccess={async () => {
          const { getAdminSession } = await import('./src/services/adminApi');
          const session = await getAdminSession();
          setAdminSession(session);
          setScreen('admin');
        }}
      />
    );
  }

  if (screen === 'admin') {
    if (!adminSession) {
      return (
        <AdminLoginScreen
          onBack={() => setScreen('auth')}
          onSuccess={async () => {
            const { getAdminSession } = await import('./src/services/adminApi');
            const session = await getAdminSession();
            setAdminSession(session);
            setScreen('admin');
          }}
        />
      );
    }
    return (
      <AdminScreen
        session={adminSession}
        onLogout={() => {
          setAdminSession(null);
          setScreen('auth');
        }}
      />
    );
  }

  if (screen === 'auth') {
    return (
      <AuthScreen
        onContinue={() => setScreen('app')}
        onAdminContinue={async () => {
          const { getStoredAuthSession } = await import('./src/services/authApi');
          const jwtSession = await getStoredAuthSession();
          if (jwtSession?.role === 'Admin') {
            setAdminSession({
              username: jwtSession.email,
              roleId: 'admin',
              loggedInAt: new Date().toISOString(),
            });
          } else {
            const { getAdminSession } = await import('./src/services/adminApi');
            setAdminSession(await getAdminSession());
          }
          setScreen('admin');
        }}
        onPortalChoice={() => setScreen('portal-choice')}
      />
    );
  }

  // Friend profile full screen
  if (friendProfile) {
    const profileParams = friendProfile;
    return (
      <FriendProfileScreen
        userId={profileParams.userId}
        displayName={profileParams.displayName}
        avatarUrl={profileParams.avatarUrl}
        onClose={() => setFriendProfile(null)}
        onMessage={() => {
          const { userId, displayName, avatarUrl } = profileParams;
          setFriendProfile(null);
          handleOpenChat({ userId, title: displayName || t('friends.someone'), avatarUrl });
        }}
      />
    );
  }

  // Chat screen takes full screen
  if (chatSession) {
    return (
      <ChatScreen
        conversationId={chatSession.conversationId}
        title={chatSession.title}
        avatarUrl={chatSession.avatarUrl}
        peerUserId={chatSession.peerUserId}
        sharePostId={chatSession.sharePostId}
        sharePlaceId={chatSession.sharePlaceId}
        onClose={() => {
          setChatSession(null);
          DeviceEventEmitter.emit('chat:refresh');
        }}
      />
    );
  }

  return (
    <View style={styles.root}>
      {/* Main content */}
      <View style={styles.content}>
        {tab === 'home' && (
          <HomeScreen
            isActive={tab === 'home'}
            locationGranted={!!locationGranted}
            unreadNotifCount={unreadNotifCount}
            onGoMap={(vibeId) => {
              if (vibeId) setMapVibe(vibeId);
              setTab('map');
            }}
            onGoFriends={() => setTab('friends')}
            onGoProfile={() => setTab('profile')}
            onUnreadCountChange={setUnreadNotifCount}
            onOpenPost={(postId) => {
              setNotifPost({
                postId,
                displayName: '',
                caption: '',
                likeCount: 0,
                commentCount: 0,
              });
            }}
            onOpenChat={(conversationId, title, avatarUrl) => {
              handleOpenChat({ conversationId, title, avatarUrl });
            }}
          />
        )}
        {tab === 'map' && (
        <View style={styles.mapPane}>
          <MapScreen
            locationGranted={!!locationGranted}
            vibeId={mapVibe}
            onClearVibe={() => setMapVibe(null)}
            onChooseVibe={() => {
              setMapVibe(null);
              setTab('home');
            }}
            visibleOnMap={visibleOnMap}
            incognito={incognito}
            isActive={tab === 'map' && !cameraOpen}
            onFriendTap={setSelectedFriend}
            selectedFriend={selectedFriend}
            onCloseSheet={() => setSelectedFriend(null)}
            onMessage={f => { setSelectedFriend(null); handleOpenChat({ userId: f.id, title: f.name, avatarUrl: f.avatarUrl }); }}
            onViewProfile={f => {
              setSelectedFriend(null);
              handleOpenFriendProfile({
                userId: f.id,
                displayName: f.name,
                avatarUrl: f.avatarUrl,
              });
            }}
            onDisableIncognito={() => {
              setIncognito(false);
              applyLocationPrivacy(shareLocationOnMap, false);
              Toast.show({ type: 'info', text1: t('loc.incognitoOff'), text2: t('loc.incognitoOffDesc') });
            }}
          />
        </View>
        )}
        {tab === 'friends' && (
          <FriendsScreen
            onFriendTap={setSelectedFriend}
            onOpenChat={handleOpenChat}
            onViewProfile={handleOpenFriendProfile}
            onAdd={() => setAddFriendOpen(true)}
          />
        )}
        {tab === 'profile' && (
          <ProfileScreen
            locationGranted={!!locationGranted}
            shareLocationOnMap={shareLocationOnMap}
            incognito={incognito}
            isActive={tab === 'profile'}
            onOpenBusinessPortal={() => { void enterBusinessApp(); }}
            onToggleShareLocation={async () => {
              const next = !shareLocationOnMap;

              if (next) {
                const result = await enableSharingAndSync();
                if (!result.enabled) {
                  const denied = result.reason === 'denied';
                  Toast.show({
                    type: 'error',
                    text1: t('loc.enableFailed'),
                    text2: denied ? t('cam.locationDenied') : t('loc.enableFailedDesc'),
                  });
                  if (denied) setLocationBlockedOpen(true);
                  else setLocationPromptOpen(true);
                  return;
                }
                setLocationGranted(true);
                setPermissionAsked(true);
                setShareLocationOnMap(true);
                setIncognito(false);
                setLocationBlockedOpen(false);
                applyLocationPrivacy(true, false);
                Toast.show({ type: 'success', text1: t('loc.enabled'), text2: t('loc.enabledDesc') });
                return;
              }

              setShareLocationOnMap(false);
              setIncognito(false);
              applyLocationPrivacy(false, false);
              Toast.show({ type: 'info', text1: t('loc.off'), text2: t('loc.hiddenFromFriends') });
            }}
            onToggleIncognito={async () => {
              if (!locationGranted || !shareLocationOnMap) {
                const result = await enableSharingAndSync();
                if (!result.enabled) {
                  if (result.reason === 'denied') setLocationBlockedOpen(true);
                  else setLocationPromptOpen(true);
                  return;
                }
                setLocationGranted(true);
                setShareLocationOnMap(true);
                setPermissionAsked(true);
                setLocationBlockedOpen(false);
              }
              const turningOn = !incognito;
              if (turningOn && !(await hasActivePremium())) {
                Toast.show({ type: 'info', text1: t('premium.benefitLocked'), text2: t('premium.feat.anonymous') });
                return;
              }
              setIncognito(turningOn);
              applyLocationPrivacy(true, turningOn);
              if (turningOn) Toast.show({ type: 'info', text1: t('loc.incognitoOn'), text2: t('loc.incognitoOnDesc') });
              else Toast.show({ type: 'info', text1: t('loc.incognitoOff'), text2: t('loc.incognitoOffDesc') });
            }}
            onLogout={() => {
              void hideUserLocation().catch(() => {});
              void disconnectMapHub().catch(() => {});
              void clearLocationPrivacyPrefs();
              void import('./src/services/authApi').then(({ clearAuthSession }) => clearAuthSession());
              setScreen('auth');
              setTab('home');
              setLocationGranted(null);
              setShareLocationOnMap(true);
              setPermissionAsked(false);
              setIncognito(false);
              Toast.show({ type: 'info', text1: t('profile.loggedOut') });
            }}
          />
        )}
      </View>

      {/* Bottom nav — overlay nổi, ẩn khi chat Hana để không che ô nhập */}
      {!hanaChatOpen ? (
        <BottomNav
          tab={tab}
          setTab={setTab}
          onCamera={() => setCameraOpen(true)}
        />
      ) : null}

      <Mymy visible={!cameraOpen} />

      {/* Modals & Sheets */}
      {(!permissionAsked || locationGranted === null) && screen === 'app' && (
        <LocationPermSheet onAllow={handleEnableLocation} onDeny={handleDenyLocation} />
      )}

      {cameraOpen && (
        <CameraSheet
          locationGranted={!!locationGranted}
          onClose={() => setCameraOpen(false)}
          onLocationEnabled={() => {
            setLocationGranted(true);
            setPermissionAsked(true);
            // Enabling location for posting does not force map sharing on
          }}
        />
      )}

      {locationPromptOpen && (
        <EnableLocationModal
          variant="share"
          onAllow={handleEnableLocation}
          onCancel={() => {
            setLocationPromptOpen(false);
            Toast.show({ type: 'info', text1: t('loc.off'), text2: t('loc.offDesc') });
          }}
        />
      )}

      {locationBlockedOpen && (
        <LocationBlockedModal
          onRetry={handleEnableLocation}
          onClose={() => setLocationBlockedOpen(false)}
        />
      )}

      {addFriendOpen && <AddFriendSheet onClose={() => setAddFriendOpen(false)} />}

      {notifPost && (
        <PostSheet post={notifPost} onClose={() => setNotifPost(null)} />
      )}

      {/* Friend sheet in Friends tab */}
      {tab === 'friends' && selectedFriend && (
        <View style={StyleSheet.absoluteFill}>
          {/* handled inside FriendsScreen via MapScreen's selectedFriend prop */}
        </View>
      )}
    </View>
  );
}

/* =================== BOTTOM NAV =================== */

function BottomNav({
  tab, setTab, onCamera,
}: {
  tab: Tab;
  setTab: (t: Tab) => void;
  onCamera: () => void;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();

  const navItems = [
    { id: 'home' as Tab, icon: 'home-outline', iconActive: 'home', label: t('nav.home') },
    { id: 'map' as Tab, icon: 'map-outline', iconActive: 'map', label: t('nav.map') },
    { id: 'friends' as Tab, icon: 'people-outline', iconActive: 'people', label: t('nav.friends') },
    { id: 'profile' as Tab, icon: 'person-circle-outline', iconActive: 'person-circle', label: t('nav.me') },
  ];

  return (
    <View pointerEvents="box-none" collapsable={false} style={[styles.navWrap, { paddingBottom: insets.bottom + 8 }]}>
      <View style={styles.nav}>
        <LinearGradient
          colors={Gradients.sheen}
          style={styles.navSheen}
          pointerEvents="none"
        />
        <NavItem
          item={navItems[0]}
          active={tab === navItems[0].id}
          onPress={() => setTab(navItems[0].id)}
        />
        <NavItem
          item={navItems[1]}
          active={tab === navItems[1].id}
          onPress={() => setTab(navItems[1].id)}
        />

        <TouchableOpacity onPress={onCamera} style={styles.cameraBtn} activeOpacity={0.88}>
          <LinearGradient colors={Gradients.primary} style={styles.cameraBtnGrad} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }}>
            <View style={styles.cameraGloss} pointerEvents="none" />
            <Ionicons name="camera" size={26} color={Colors.white} />
          </LinearGradient>
          <View style={styles.cameraSparkle}>
            <Ionicons name="sparkles" size={10} color={Colors.white} />
          </View>
        </TouchableOpacity>

        <NavItem
          item={navItems[2]}
          active={tab === navItems[2].id}
          onPress={() => setTab(navItems[2].id)}
        />
        <NavItem
          item={navItems[3]}
          active={tab === navItems[3].id}
          onPress={() => setTab(navItems[3].id)}
        />
      </View>
    </View>
  );
}

function NavItem({
  item, active, onPress,
}: {
  item: { id: Tab; icon: string; iconActive: string; label: string };
  active: boolean;
  onPress: () => void;
}) {
  const scale = React.useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    Animated.sequence([
      Animated.timing(scale, { toValue: 0.88, duration: 80, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true }),
    ]).start();
    onPress();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity onPress={handlePress} style={styles.navItem}>
        {active ? (
          <LinearGradient colors={['#FFF9FF', '#FBEAF9']} style={[styles.navIconWrap, styles.navIconWrapActive]}>
            <Ionicons name={item.iconActive as any} size={22} color={Colors.primary} />
          </LinearGradient>
        ) : (
          <View style={styles.navIconWrap}>
            <Ionicons name={item.icon as any} size={22} color={Colors.textMuted} />
          </View>
        )}
        <Text style={[styles.navLabel, active && styles.navLabelActive]}>{item.label}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  phoneViewport: {
    flex: 1,
    width: '100%',
    backgroundColor: Colors.primaryTint,
    overflow: 'hidden',
    position: 'relative',
    ...Platform.select({
      web: {
        maxWidth: APP_MAX_WIDTH,
        height: '100dvh' as any,
        maxHeight: '100dvh' as any,
        marginHorizontal: 'auto',
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderColor: Colors.border,
        boxShadow: '0 18px 52px rgba(218,112,214,0.22)',
      },
      default: {},
    }),
  },
  root: {
    flex: 1,
    backgroundColor: Colors.primaryTint,
    overflow: 'hidden',
    position: 'relative',
    ...Platform.select({
      web: {
        maxWidth: APP_MAX_WIDTH,
        width: '100%',
        marginHorizontal: 'auto',
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderColor: Colors.border,
        boxShadow: '0 18px 52px rgba(218,112,214,0.22)',
      },
      default: {},
    }),
  },
  content: {
    flex: 1,
    position: 'relative',
    zIndex: 0,
    elevation: 0,
    overflow: 'hidden',
  },
  tabPane: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  mapPane: {
    flex: 1,
    zIndex: 1,
  },
  tabPaneHidden: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
    overflow: 'hidden',
    ...Platform.select({
      web: { visibility: 'hidden' as any },
      default: { opacity: 0 },
    }),
  },
  navWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 28,
    zIndex: 9999,
    elevation: 80,
    backgroundColor: 'transparent',
  },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.95)',
    overflow: 'visible',
    zIndex: 9999,
    ...Shadows.float,
    elevation: 80,
  },
  navSheen: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 22,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  navItem: {
    width: 56,
    alignItems: 'center',
    gap: 3,
  },
  navIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  navIconWrapActive: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.9)',
  },
  navLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  navLabelActive: {
    color: Colors.primary,
  },
  cameraBtn: {
    marginTop: -28,
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 4,
    borderColor: Colors.white,
    overflow: 'visible',
    ...Shadows.float,
    ...Shadows.glow,
  },
  cameraBtnGrad: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  cameraGloss: {
    position: 'absolute',
    top: 5,
    left: 12,
    right: 12,
    height: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  cameraSparkle: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Colors.white,
  },
});
