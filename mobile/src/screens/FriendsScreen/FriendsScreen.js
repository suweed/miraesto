import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CheckIcon,
  CloseIcon,
  PlusIcon,
  TrashIcon,
  UserIcon,
} from '../../components/ActionIcons/ActionIcons';
import {
  getFriends,
  getPendingFriendInvitationsForCurrentUser,
  getSentFriendInvitations,
  removeFriend,
  respondToFriendInvitation,
  searchUsers,
  sendFriendInvitation,
  subscribeStore,
} from '../../services/feedService';
import { useTheme } from '../../context/ThemeContext';
import { useLoading } from '../../context/LoadingContext';
import styles from './FriendsScreen.styles';

export default function FriendsScreen() {
  const { colors, isDark } = useTheme();
  const { withLoader } = useLoading();
  const [friends, setFriends] = useState(() => getFriends());
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [receivedInvitations, setReceivedInvitations] = useState(() =>
    getPendingFriendInvitationsForCurrentUser()
  );
  const [sentInvitations, setSentInvitations] = useState(() =>
    getSentFriendInvitations()
  );

  const refreshFriends = useCallback(() => {
    setFriends(getFriends());
  }, []);

  const refreshReceivedInvitations = useCallback(() => {
    setReceivedInvitations(getPendingFriendInvitationsForCurrentUser());
  }, []);

  const refreshSentInvitations = useCallback(() => {
    setSentInvitations(getSentFriendInvitations());
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeStore(() => {
      refreshFriends();
      refreshReceivedInvitations();
      refreshSentInvitations();
    });
    return unsubscribe;
  }, [refreshFriends, refreshReceivedInvitations, refreshSentInvitations]);

  const handleRespondInvitation = async (invitationId, accept) => {
    setErrorMsg(null);
    try {
      await withLoader(accept ? 'Aceptando solicitud...' : 'Rechazando...', () =>
        respondToFriendInvitation(invitationId, accept)
      );
      refreshReceivedInvitations();
      refreshFriends();
      refreshSentInvitations();
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo responder la invitación.');
    }
  };

  const handleSendInvitation = async (usernameOrEmail) => {
    setErrorMsg(null);
    try {
      await withLoader('Enviando solicitud...', () =>
        sendFriendInvitation(usernameOrEmail)
      );
      setSearchQuery('');
      setSearchResults([]);
      setIsSearching(false);
      setErrorMsg(null);
      refreshSentInvitations();
      Keyboard.dismiss();
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo enviar la invitación.');
    }
  };

  const handleSearch = useCallback(async (text) => {
    setSearchQuery(text);
    setErrorMsg(null);
    setIsSearching(Boolean(text.trim()));
    if (text.trim()) {
      try {
        const results = await searchUsers(text);
        setSearchResults(results);
      } catch (err) {
        setSearchResults([]);
        setErrorMsg(err?.message || 'Error al buscar usuarios.');
      }
    } else {
      setSearchResults([]);
    }
  }, []);

  const handleRemoveFriend = (friend) => {
    Alert.alert(
      'Eliminar amigo',
      `¿Eliminar a @${friend.username} de tus amigos?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            setErrorMsg(null);
            try {
              await withLoader('Eliminando amigo...', () =>
                removeFriend(friend.id)
              );
              refreshFriends();
            } catch (err) {
              setErrorMsg(err?.message || 'No se pudo eliminar el amigo.');
            }
          },
        },
      ]
    );
  };

  const friendCount = friends.length;

  const sortedFriends = useMemo(
    () =>
      [...friends].sort(
        (a, b) =>
          new Date(b.created_at || 0).getTime() -
          new Date(a.created_at || 0).getTime()
      ),
    [friends]
  );

  const renderReceivedInvitationsSection = () => {
    if (receivedInvitations.length === 0) return null;
    return (
      <View style={styles.friendsSection}>
        <Text style={styles.sectionTitle}>
          Invitaciones de amistad ({receivedInvitations.length})
        </Text>
        {receivedInvitations.map((inv) => (
          <View
            key={inv.id}
            style={[
              styles.friendCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.friendInfoCol}>
              <View style={styles.friendNameRow}>
                <Text style={[styles.friendUsername, { color: colors.text }]}>
                  @{inv.from_username}
                </Text>
              </View>
              <Text style={[styles.friendEmail, { color: colors.textMuted }]}>
                {inv.from_email}
              </Text>
              <Text style={styles.friendSince}>
                Te envió una solicitud de amistad
              </Text>
            </View>
            <View style={styles.inviteActionsRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Aceptar invitación de ${inv.from_username}`}
                onPress={() => handleRespondInvitation(inv.id, true)}
                style={({ pressed }) => [
                  styles.acceptInviteBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <CheckIcon color="#FFFFFF" />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Rechazar invitación de ${inv.from_username}`}
                onPress={() => handleRespondInvitation(inv.id, false)}
                style={({ pressed }) => [
                  styles.declineInviteBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <CloseIcon color="#DC2626" />
              </Pressable>
            </View>
          </View>
        ))}
      </View>
    );
  };

  const renderSentInvitationsSection = () => {
    const pendingSent = sentInvitations.filter(
      (inv) => inv.status === 'pending'
    );
    if (pendingSent.length === 0) return null;
    return (
      <View style={styles.friendsSection}>
        <Text style={styles.sectionTitle}>
          Invitaciones enviadas ({pendingSent.length})
        </Text>
        {pendingSent.map((inv) => (
          <View key={inv.id} style={styles.friendCard}>
            <View style={styles.friendInfoCol}>
              <View style={styles.friendNameRow}>
                <Text style={styles.friendUsername}>@{inv.to_username}</Text>
              </View>
              <Text style={styles.friendEmail}>{inv.to_email}</Text>
              <Text style={[styles.friendSince, { color: '#D97706' }]}>
                Estado: Pendiente de respuesta
              </Text>
            </View>
          </View>
        ))}
      </View>
    );
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Amigos</Text>
        <Text style={[styles.headerSub, { color: colors.textMuted }]}>
          {friendCount > 0
            ? `${friendCount} ${friendCount === 1 ? 'amigo' : 'amigos'}`
            : 'Busca usuarios por @username para enviarles invitación.'}
        </Text>
      </View>

      {/* Buscar usuarios para invitar */}
      <View
        style={[
          styles.searchRow,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <UserIcon color={colors.textMuted} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          value={searchQuery}
          onChangeText={handleSearch}
          placeholder="Buscar usuario por @username"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          onSubmitEditing={() => Keyboard.dismiss()}
        />
        {isSearching && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Limpiar búsqueda"
            onPress={() => {
              setSearchQuery('');
              setSearchResults([]);
              setIsSearching(false);
            }}
            style={({ pressed }) => [
              styles.clearSearchBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <CloseIcon color="#9CA3AF" />
          </Pressable>
        )}
      </View>

      {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

      {/* Resultados de búsqueda (justo debajo del buscador) */}
      {isSearching && searchResults.length > 0 && (
        <View style={styles.friendsSection}>
          <Text style={styles.sectionTitle}>
            Resultados de búsqueda ({searchResults.length})
          </Text>
          {searchResults.map((user) => (
            <View
              key={user.id}
              style={[
                styles.searchResultCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.searchResultInfo}>
                <Text style={[styles.searchResultUsername, { color: colors.text }]}>
                  @{user.username}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Enviar invitación a ${user.username}`}
                onPress={() => handleSendInvitation(user.username)}
                style={({ pressed }) => [
                  styles.addSearchFriendBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <PlusIcon color="#2563EB" />
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {/* Búsqueda sin resultados */}
      {isSearching && searchResults.length === 0 && searchQuery.trim() && (
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle}>No se encontraron usuarios</Text>
          <Text style={styles.emptySub}>
            Intenta con otro @username.
          </Text>
        </View>
      )}

      {/* Invitaciones recibidas */}
      {renderReceivedInvitationsSection()}

      {/* Invitaciones enviadas */}
      {renderSentInvitationsSection()}

      {/* Mis amigos */}
      {sortedFriends.length > 0 ? (
        <View style={styles.friendsSection}>
          <Text style={styles.sectionTitle}>Mis amigos</Text>
          {sortedFriends.map((friend) => (
            <View
              key={friend.id}
              style={[
                styles.friendCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.friendInfoCol}>
                <View style={styles.friendNameRow}>
                  <Text style={[styles.friendUsername, { color: colors.text }]}>
                    @{friend.username}
                  </Text>
                </View>
                <Text style={[styles.friendEmail, { color: colors.textMuted }]}>
                  {friend.email}
                </Text>
                {friend.created_at && (
                  <Text style={styles.friendSince}>
                    Amigo desde{' '}
                    {new Date(friend.created_at).toLocaleDateString('es-ES', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </Text>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Eliminar amistad con ${friend.username}`}
                onPress={() => handleRemoveFriend(friend)}
                style={({ pressed }) => [
                  styles.removeFriendBtn,
                  isDark && {
                    backgroundColor: '#2D1215',
                    borderColor: '#7F1D1D',
                  },
                  pressed && styles.btnPressed,
                ]}
              >
                <TrashIcon color={isDark ? '#EF4444' : '#DC2626'} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        !isSearching &&
        receivedInvitations.length === 0 &&
        sentInvitations.length === 0 && (
          <View style={styles.emptyState}>
            <View style={styles.emptyIcon}>
              <UserIcon color="#9CA3AF" />
            </View>
            <Text style={styles.emptyTitle}>Aún no tienes amigos</Text>
            <Text style={styles.emptySub}>
              Busca un usuario por su username o correo y envíale una solicitud
              de amistad.
            </Text>
          </View>
        )
      )}
    </ScrollView>
  );
}