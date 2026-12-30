import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  BackArrowIcon,
  CheckIcon,
  CloseIcon,
  PlusIcon,
  SaveDiskIcon,
  SearchIcon,
  TrashIcon,
  UsersIcon,
} from '../../components/ActionIcons/ActionIcons';
import EditLinkSheet from '../../components/EditLinkSheet/EditLinkSheet';
import FeedFilterSheet, {
  ActiveFilterBar,
  countActiveFeedFilters,
  FilterTriggerButton,
} from '../../components/FeedFilterSheet/FeedFilterSheet';
import FeedList from '../../components/FeedList/FeedList';
import ListFormSheet from '../../components/ListFormSheet/ListFormSheet';
import SwipeableActionRow from '../../components/SwipeableActionRow/SwipeableActionRow';
import {
  addListItem,
  createList,
  deleteList,
  deleteListItem,
  FEED_PAGE_SIZE,
  fetchFeedPage,
  fetchListMembers,
  fetchNewerFeedItems,
  getFriends,
  getListMembers,
  getListsWithCounts,
  getPendingInvitationsForCurrentUser,
  inviteUserToList,
  isAuthenticated,
  isFriend,
  removeListMember,
  respondToListInvitation,
  subscribeStore,
  updateList,
} from '../../services/feedService';
import { useTheme } from '../../context/ThemeContext';
import { useLoading } from '../../context/LoadingContext';
import styles from './ListsScreen.styles';

function EyeIcon({ color = '#10B981' }) {
  return (
    <View style={[styles.eyeOuter, { borderColor: color }]}>
      <View style={[styles.eyePupil, { backgroundColor: color }]} />
    </View>
  );
}

export default function ListsScreen({
  resetSignal = 0,
  openListId = null,
  focusItemId = null,
  onClearOpenListId,
  onClearFocusItemId,
}) {
  const { colors } = useTheme();
  const { withLoader } = useLoading();
  const [lists, setLists] = useState(() => getListsWithCounts());
  const [friends, setFriends] = useState(() => getFriends());
  const [pendingListInvites, setPendingListInvites] = useState(() =>
    getPendingInvitationsForCurrentUser()
  );
  const [listFeedReloadKey, setListFeedReloadKey] = useState(0);
  const [viewingListId, setViewingListId] = useState(null);
  const [detailFilterOpen, setDetailFilterOpen] = useState(false);
  const [detailSortAndDates, setDetailSortAndDates] = useState({
    sortOrder: 'desc',
    dateFrom: null,
    dateTo: null,
  });

  // Modal inferior deslizable para Crear (`editingList = null`) o Editar (`editingList = list`)
  const [listFormVisible, setListFormVisible] = useState(false);
  const [editingListTarget, setEditingListTarget] = useState(null);

  // Modal inferior para administrar miembros / compartir una lista (solo admin)
  const [membersModalListId, setMembersModalListId] = useState(null);
  const [membersVersion, setMembersVersion] = useState(0);
  const [inviteInput, setInviteInput] = useState('');
  const [inviteError, setInviteError] = useState(null);

  const [editingLinkItem, setEditingLinkItem] = useState(null);
  const [addLinkVisible, setAddLinkVisible] = useState(false);
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [newLinkDesc, setNewLinkDesc] = useState('');
  const [newLinkError, setNewLinkError] = useState(null);

  useEffect(() => {
    setViewingListId(null);
    setDetailFilterOpen(false);
    setMembersModalListId(null);
  }, [resetSignal]);

  useEffect(() => {
    if (!openListId) return;
    setViewingListId(openListId);
    setDetailFilterOpen(false);
    if (onClearOpenListId) onClearOpenListId();
  }, [openListId, onClearOpenListId]);

  useEffect(() => {
    const unsubscribe = subscribeStore(() => {
      const updated = getListsWithCounts();
      setLists(updated);
      setFriends(getFriends());
      setPendingListInvites(getPendingInvitationsForCurrentUser());
      setMembersVersion((v) => v + 1);
      setViewingListId((curr) =>
        curr && updated.some((l) => l.id === curr) ? curr : null
      );
      setMembersModalListId((curr) =>
        curr && updated.some((l) => l.id === curr && l.is_owner) ? curr : null
      );
    });
    return unsubscribe;
  }, []);

  const activeViewedList = useMemo(
    () => lists.find((l) => l.id === viewingListId) || null,
    [lists, viewingListId]
  );

  const combinedDetailFilters = useMemo(
    () => ({
      listId: viewingListId,
      sortOrder: detailSortAndDates.sortOrder,
      dateFrom: detailSortAndDates.dateFrom,
      dateTo: detailSortAndDates.dateTo,
    }),
    [viewingListId, detailSortAndDates]
  );

  const detailActiveFilterCount = useMemo(
    () => countActiveFeedFilters(combinedDetailFilters, { includeList: false }),
    [combinedDetailFilters]
  );

  const fetchListItemsPage = useCallback(
    ({ afterId = null, pageSize = FEED_PAGE_SIZE } = {}) =>
      fetchFeedPage({
        afterId,
        pageSize,
        listId: viewingListId,
        sortOrder: detailSortAndDates.sortOrder,
        dateFrom: detailSortAndDates.dateFrom,
        dateTo: detailSortAndDates.dateTo,
      }),
    [viewingListId, detailSortAndDates]
  );

  const fetchListNewerItems = useCallback(
    ({ sinceId = null } = {}) =>
      fetchNewerFeedItems({
        sinceId,
        listId: viewingListId,
        sortOrder: detailSortAndDates.sortOrder,
        dateFrom: detailSortAndDates.dateFrom,
        dateTo: detailSortAndDates.dateTo,
      }),
    [viewingListId, detailSortAndDates]
  );

  const handleOpenCreateModal = () => {
    setEditingListTarget(null);
    setListFormVisible(true);
  };

  const handleOpenEditModal = (list) => {
    setEditingListTarget(list);
    setListFormVisible(true);
  };

  const handleSubmitListForm = async (payload) => {
    const titleValue = typeof payload === 'string' ? payload : payload?.title;
    const isShared = typeof payload === 'object' ? Boolean(payload?.isShared) : false;
    const invitedUserIds =
      typeof payload === 'object' && Array.isArray(payload?.invitedUserIds)
        ? payload.invitedUserIds
        : [];

    if (editingListTarget) {
      await withLoader('Guardando lista...', () =>
        updateList(editingListTarget.id, {
          title: titleValue,
          isShared,
        })
      );
    } else {
      await withLoader('Creando lista...', () =>
        createList({
          title: titleValue,
          isShared,
          invitedUserIds,
        })
      );
    }
  };

  const handleOpenMembersModal = (list) => {
    setInviteInput('');
    setInviteError(null);
    setMembersModalListId(list.id);
    fetchListMembers(list.id).catch(() => {});
  };

  const handleCloseMembersModal = () => {
    Keyboard.dismiss();
    setInviteInput('');
    setInviteError(null);
    setMembersModalListId(null);
  };

  const handleInviteFriendToList = async (usernameOrId) => {
    if (!membersModalListId) return;
    setInviteError(null);
    try {
      await withLoader('Enviando invitación...', () =>
        inviteUserToList(membersModalListId, usernameOrId)
      );
      setInviteInput('');
      Keyboard.dismiss();
    } catch (err) {
      setInviteError(err?.message || 'No se pudo invitar al amigo.');
    }
  };

  const handleRemoveMemberFromList = (member) => {
    if (!membersModalListId) return;
    Alert.alert(
      'Eliminar miembro',
      `¿Quitar a @${member.username} de esta lista?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            setInviteError(null);
            try {
              await withLoader('Eliminando miembro...', () =>
                removeListMember(membersModalListId, member.user_id)
              );
            } catch (err) {
              setInviteError(err?.message || 'No se pudo eliminar al miembro.');
            }
          },
        },
      ]
    );
  };

  const handleCloseAddLinkModal = () => {
    Keyboard.dismiss();
    setNewLinkUrl('');
    setNewLinkTitle('');
    setNewLinkDesc('');
    setNewLinkError(null);
    setAddLinkVisible(false);
  };

  const handleSaveNewLinkInList = async () => {
    if (!activeViewedList) return;
    setNewLinkError(null);
    try {
      await withLoader('Guardando enlace...', () =>
        addListItem({
          rawUrl: newLinkUrl,
          listId: activeViewedList.id,
          title: newLinkTitle || null,
          description: newLinkDesc || null,
        })
      );
      handleCloseAddLinkModal();
      setListFeedReloadKey((k) => k + 1);
    } catch (err) {
      setNewLinkError(err?.message || 'Ingresa un enlace válido.');
    }
  };

  const handleRespondListInvite = async (memberId, accept) => {
    try {
      await withLoader(accept ? 'Aceptando invitación...' : 'Rechazando...', () =>
        respondToListInvitation(memberId, accept)
      );
    } catch {}
  };

  const membersModalList = useMemo(
    () => lists.find((l) => l.id === membersModalListId) || null,
    [lists, membersModalListId]
  );

  const activeListMembers = useMemo(
    () => (membersModalListId ? getListMembers(membersModalListId) : []),
    [membersModalListId, lists, membersVersion]
  );

  const invitableFriends = useMemo(() => {
    const memberIds = new Set(activeListMembers.map((m) => m.user_id));
    return friends.filter((f) => !memberIds.has(f.id));
  }, [friends, activeListMembers]);

  const renderMembersModal = () => (
    <Modal
      visible={Boolean(membersModalList)}
      transparent
      animationType="slide"
      onRequestClose={handleCloseMembersModal}
    >
      <View style={styles.modalRoot}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar modal de miembros"
          style={styles.outsideDismissArea}
          onPress={handleCloseMembersModal}
        />
        <View style={styles.membersSheet}>
          <View style={styles.handleBar} />
          <View style={styles.sheetHeaderRow}>
            <Text style={styles.sheetTitle} numberOfLines={1}>
              Compartir: {membersModalList?.title || ''}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              onPress={handleCloseMembersModal}
              style={({ pressed }) => [
                styles.closeCircleBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <CloseIcon color="#374151" />
            </Pressable>
          </View>

          <View style={styles.inviteInputRow}>
            <TextInput
              style={styles.inviteTextInput}
              value={inviteInput}
              onChangeText={(txt) => {
                setInviteError(null);
                setInviteInput(txt);
              }}
              placeholder="Invitar amigo por @username o correo"
              placeholderTextColor="#9CA3AF"
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={() => {
                if (inviteInput.trim()) handleInviteFriendToList(inviteInput);
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Buscar e invitar amigo a la lista"
              onPress={() => handleInviteFriendToList(inviteInput)}
              style={({ pressed }) => [
                styles.sendInviteBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <SearchIcon color="#FFFFFF" />
            </Pressable>
          </View>

          {inviteError ? (
            <Text style={styles.inviteErrorText}>{inviteError}</Text>
          ) : null}

          {invitableFriends.length > 0 && (
            <>
              <Text style={styles.membersSectionLabel}>
                Tus amigos disponibles
              </Text>
              <View style={styles.quickFriendsRow}>
                {invitableFriends.map((friend) => (
                  <Pressable
                    key={friend.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Invitar a ${friend.username}`}
                    onPress={() => handleInviteFriendToList(friend.id)}
                    style={({ pressed }) => [
                      styles.quickFriendChip,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Text style={styles.quickFriendChipText}>
                      + @{friend.username}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}

          <Text style={styles.membersSectionLabel}>
            Miembros ({activeListMembers.length})
          </Text>
          <ScrollView showsVerticalScrollIndicator={false}>
            {activeListMembers.map((member) => {
              const isOwnerRow = member.role === 'owner';
              const isPending = member.status === 'pending';
              return (
                <View key={member.id} style={styles.memberRow}>
                  <View>
                    <Text style={styles.memberNameText}>
                      @{member.username}
                    </Text>
                    <Text
                      style={[
                        styles.memberStatusTag,
                        isPending && styles.memberStatusPending,
                      ]}
                    >
                      {isOwnerRow
                        ? 'Administrador'
                        : isPending
                          ? 'Pendiente de respuesta'
                          : 'Miembro'}
                    </Text>
                  </View>

                  {!isOwnerRow && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Eliminar a ${member.username} de la lista`}
                      onPress={() => handleRemoveMemberFromList(member)}
                      style={({ pressed }) => [
                        styles.removeMemberBtn,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <TrashIcon color="#DC2626" />
                    </Pressable>
                  )}
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );

  const handleDeleteList = (list) => {
    Alert.alert(
      'Eliminar lista',
      `¿Eliminar la lista "${list.title}" y sus enlaces?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await withLoader('Eliminando lista...', () =>
                deleteList(list.id)
              );
            } catch {}
          },
        },
      ]
    );
  };

  // ==========================================================================
  // VISTA DETALLE: Feed de los links guardados en una lista específica
  // ==========================================================================
  if (activeViewedList) {
    return (
      <View style={styles.screenWrap}>
        <View style={styles.detailHeaderBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver a listas"
            onPress={() => {
              setViewingListId(null);
              if (onClearFocusItemId) onClearFocusItemId();
            }}
            style={({ pressed }) => [
              styles.backIconBtn,
              pressed && styles.btnPressed,
            ]}
          >
            <BackArrowIcon color="#1F2937" />
          </Pressable>

          <View style={styles.detailTitleWrap}>
            <Text style={[styles.detailListName, { color: colors.text }]} numberOfLines={1}>
              {activeViewedList.title}
            </Text>
            <Text style={[styles.detailCountSub, { color: colors.textMuted }]}>
              {activeViewedList.item_count}{' '}
              {activeViewedList.item_count === 1 ? 'link' : 'links'}
            </Text>
          </View>

          <View style={styles.detailHeaderActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Agregar nuevo link a esta lista"
              onPress={() => {
                setNewLinkError(null);
                setAddLinkVisible(true);
              }}
              style={({ pressed }) => [
                styles.addLinkHeaderBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <PlusIcon color="#FFFFFF" />
            </Pressable>

            {activeViewedList.is_owner &&
              !activeViewedList.is_default &&
              isAuthenticated() && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Administrar miembros de la lista"
                onPress={() => handleOpenMembersModal(activeViewedList)}
                style={({ pressed }) => [
                  styles.membersIconBtn,
                  pressed && styles.btnPressed,
                ]}
              >
                <UsersIcon color="#1D4ED8" />
              </Pressable>
            )}
            <FilterTriggerButton
              activeCount={detailActiveFilterCount}
              onPress={() => setDetailFilterOpen(true)}
            />
          </View>
        </View>

        <ActiveFilterBar
          filters={combinedDetailFilters}
          lists={lists}
          showListChip={false}
          onOpenFilters={() => setDetailFilterOpen(true)}
          onClearAll={() =>
            setDetailSortAndDates({
              sortOrder: 'desc',
              dateFrom: null,
              dateTo: null,
            })
          }
        />

        <FeedList
          key={`list-feed-${viewingListId}`}
          fetchPage={fetchListItemsPage}
          fetchNewer={
            detailSortAndDates.sortOrder === 'desc' ? fetchListNewerItems : null
          }
          pageSize={FEED_PAGE_SIZE}
          refreshKey={listFeedReloadKey}
          focusItemId={focusItemId}
          onClearFocusItem={onClearFocusItemId}
          enableSwipeActions
          canEditItem={(item) => Boolean(item.can_edit)}
          canDeleteItem={(item) => Boolean(item.can_delete)}
          onDeleteItem={(item) => {
            Alert.alert(
              'Eliminar enlace',
              item.title
                ? `¿Eliminar "${item.title}" de esta lista?`
                : '¿Eliminar este enlace de la lista?',
              [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Eliminar',
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      await withLoader('Eliminando enlace...', () =>
                        deleteListItem(item.id)
                      );
                      setListFeedReloadKey((k) => k + 1);
                    } catch {}
                  },
                },
              ]
            );
          }}
          onEditItem={(item) => setEditingLinkItem(item)}
          emptyTitle={
            detailActiveFilterCount > 0
              ? 'Sin resultados con estos filtros'
              : 'Esta lista está vacía'
          }
          emptyText={
            detailActiveFilterCount > 0
              ? 'Prueba ampliando el rango de fechas o limpiando los filtros activos.'
              : 'Agrega enlaces desde la sección Nuevo link eligiendo esta lista.'
          }
        />

        <FeedFilterSheet
          visible={detailFilterOpen}
          lists={lists}
          filters={combinedDetailFilters}
          showListSelector={false}
          onApply={(nextFilters) => {
            setDetailSortAndDates({
              sortOrder: nextFilters.sortOrder,
              dateFrom: nextFilters.dateFrom,
              dateTo: nextFilters.dateTo,
            });
          }}
          onClose={() => setDetailFilterOpen(false)}
        />

        <EditLinkSheet
          visible={Boolean(editingLinkItem)}
          item={editingLinkItem}
          lists={lists}
          onSaved={() => setListFeedReloadKey((k) => k + 1)}
          onClose={() => setEditingLinkItem(null)}
        />

        {/* Modal deslizable para agregar un nuevo link directo a esta lista */}
        <Modal
          visible={addLinkVisible}
          transparent
          animationType="slide"
          onRequestClose={handleCloseAddLinkModal}
        >
          <View style={styles.modalRoot}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar formulario de nuevo link"
              style={styles.outsideDismissArea}
              onPress={handleCloseAddLinkModal}
            />
            <View
              style={[
                styles.membersSheet,
                { backgroundColor: colors.surface },
              ]}
            >
              <View
                style={[styles.handleBar, { backgroundColor: colors.border }]}
              />
              <View style={styles.sheetHeaderRow}>
                <Text style={[styles.sheetTitle, { color: colors.text }]} numberOfLines={1}>
                  Nuevo link en {activeViewedList.title}
                </Text>
                <View style={styles.inviteBtnsRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Cancelar"
                    onPress={handleCloseAddLinkModal}
                    style={({ pressed }) => [
                      styles.closeCircleBtn,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                        borderWidth: 1,
                      },
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <CloseIcon color={colors.text} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Guardar nuevo link"
                    disabled={!newLinkUrl.trim()}
                    onPress={handleSaveNewLinkInList}
                    style={({ pressed }) => [
                      styles.sendInviteBtn,
                      { backgroundColor: colors.accent },
                      !newLinkUrl.trim() && { opacity: 0.45 },
                      pressed && newLinkUrl.trim() && styles.btnPressed,
                    ]}
                  >
                    <SaveDiskIcon color={colors.accentText || '#FFFFFF'} />
                  </Pressable>
                </View>
              </View>

              <Text style={[styles.membersSectionLabel, { color: colors.text }]}>
                Enlace
              </Text>
              <TextInput
                style={[
                  styles.inviteTextInput,
                  {
                    marginBottom: 10,
                    flex: 0,
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={newLinkUrl}
                onChangeText={(txt) => {
                  setNewLinkError(null);
                  setNewLinkUrl(txt);
                }}
                placeholder="Pega el link de YouTube, TikTok, Reels, X..."
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                autoFocus
              />

              <Text style={[styles.membersSectionLabel, { color: colors.text }]}>
                Título (opcional)
              </Text>
              <TextInput
                style={[
                  styles.inviteTextInput,
                  {
                    marginBottom: 10,
                    flex: 0,
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={newLinkTitle}
                onChangeText={setNewLinkTitle}
                placeholder="Nombre corto..."
                placeholderTextColor={colors.textMuted}
              />

              <Text style={[styles.membersSectionLabel, { color: colors.text }]}>
                Descripción (opcional)
              </Text>
              <TextInput
                style={[
                  styles.inviteTextInput,
                  {
                    marginBottom: 10,
                    flex: 0,
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={newLinkDesc}
                onChangeText={setNewLinkDesc}
                placeholder="Nota breve..."
                placeholderTextColor={colors.textMuted}
              />

              {newLinkError ? (
                <Text style={styles.inviteErrorText}>{newLinkError}</Text>
              ) : null}
            </View>
          </View>
        </Modal>

        {renderMembersModal()}
      </View>
    );
  }

  // ==========================================================================
  // VISTA CATÁLOGO DE LISTAS
  // ==========================================================================
  const canManageLists = isAuthenticated();

  // Mis listas: propias y NO compartidas
  const localLists = lists.filter((l) => l.is_owner && !l.is_shared);
  // Listas compartidas: propias que compartes con amigos (eres administrador)
  const ownedSharedLists = lists.filter((l) => l.is_owner && l.is_shared);
  // Listas de amigos: compartidas donde solo estás invitado (no eres administrador)
  const friendLists = lists.filter((l) => !l.is_owner && l.is_shared);

  const renderListCard = (list) => {
    const cardContent = (
      <View
        style={[
          styles.listCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={styles.listMainRow}>
          <View style={styles.listInfoCol}>
            <View style={styles.titleRow}>
              <Text style={[styles.listTitle, { color: colors.text }]}>
                {list.title}
              </Text>
              {list.is_default && (
                <View
                  style={[
                    styles.defaultBadge,
                    { backgroundColor: colors.accentSoft },
                  ]}
                >
                  <Text
                    style={[styles.defaultBadgeText, { color: colors.accent }]}
                  >
                    Por defecto
                  </Text>
                </View>
              )}
              {list.is_shared && (
                <View
                  style={[
                    styles.sharedBadge,
                    { backgroundColor: colors.accentSoft },
                  ]}
                >
                  <Text
                    style={[styles.sharedBadgeText, { color: colors.accent }]}
                  >
                    {isFriend(list.owner_id) ? 'Amigos' : 'Compartida'}
                  </Text>
                </View>
              )}
            </View>
            <Text style={[styles.countText, { color: colors.textMuted }]}>
              {list.item_count}{' '}
              {list.item_count === 1 ? 'link guardado' : 'links guardados'}
            </Text>
          </View>

          <View style={styles.cardActionsRow}>
            {list.is_owner && !list.is_default && canManageLists && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Compartir o administrar miembros de ${list.title}`}
                onPress={() => handleOpenMembersModal(list)}
                style={({ pressed }) => [
                  styles.membersIconBtn,
                  {
                    backgroundColor: colors.accentSoft,
                    borderColor: colors.accent,
                  },
                  pressed && styles.btnPressed,
                ]}
              >
                <UsersIcon color={colors.accent} />
              </Pressable>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Ver links de ${list.title}`}
              onPress={() => {
                setDetailSortAndDates({
                  sortOrder: 'desc',
                  dateFrom: null,
                  dateTo: null,
                });
                setViewingListId(list.id);
              }}
              style={({ pressed }) => [
                styles.viewIconBtn,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                },
                pressed && styles.btnPressed,
              ]}
            >
              <EyeIcon color={colors.accent} />
            </Pressable>
          </View>
        </View>
      </View>
    );

    // Solo el administrador/creador de una lista no default puede editarla o eliminarla
    if (list.is_owner && !list.is_default && canManageLists) {
      return (
        <SwipeableActionRow
          key={list.id}
          enabled
          canDelete
          canEdit
          bottomOffset={10}
          borderRadius={16}
          onDelete={() => handleDeleteList(list)}
          onEdit={() => handleOpenEditModal(list)}
        >
          {cardContent}
        </SwipeableActionRow>
      );
    }

    return <React.Fragment key={list.id}>{cardContent}</React.Fragment>;
  };

  return (
    <View style={styles.screenWrap}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Barra de acción superior: botón + (solo si hay sesión) */}
        {canManageLists ? (
          <View style={styles.topActionsBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Agregar nueva lista"
              onPress={handleOpenCreateModal}
              style={({ pressed }) => [
                styles.addListIconBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <PlusIcon color="#FFFFFF" />
            </Pressable>
          </View>
        ) : null}

        {/* Invitaciones pendientes a listas compartidas */}
        {pendingListInvites.length > 0 && (
          <View style={styles.invitationsBox}>
            <Text style={styles.invitationsHeader}>
              Invitaciones a listas compartidas ({pendingListInvites.length})
            </Text>
            {pendingListInvites.map((inv) => (
              <View key={inv.id} style={styles.inviteCard}>
                <View style={styles.inviteInfoCol}>
                  <Text style={styles.inviteListTitle}>{inv.list_title}</Text>
                  <Text style={styles.inviteMetaSub}>
                    Invitado por @{inv.inviter_username} · {inv.item_count}{' '}
                    {inv.item_count === 1 ? 'link' : 'links'}
                  </Text>
                </View>
                <View style={styles.inviteBtnsRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Aceptar invitación a ${inv.list_title}`}
                    onPress={() => handleRespondListInvite(inv.id, true)}
                    style={({ pressed }) => [
                      styles.acceptCircleBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <CheckIcon color="#FFFFFF" />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Rechazar invitación a ${inv.list_title}`}
                    onPress={() => handleRespondListInvite(inv.id, false)}
                    style={({ pressed }) => [
                      styles.declineCircleBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <CloseIcon color="#DC2626" />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Sección: Mis listas (propietario) */}
        {localLists.length > 0 && (
          <View style={styles.sectionBox}>
            <Text style={styles.sectionTitle}>Mis listas</Text>
            {localLists.map(renderListCard)}
          </View>
        )}

        {/* Sección: Listas compartidas donde eres administrador */}
        {ownedSharedLists.length > 0 && (
          <View style={styles.sectionBox}>
            <Text style={styles.sectionTitle}>Listas compartidas</Text>
            {ownedSharedLists.map(renderListCard)}
          </View>
        )}

        {/* Sección: Listas de amigos donde solo estás invitado */}
        {friendLists.length > 0 && (
          <View style={styles.sectionBox}>
            <Text style={styles.sectionTitle}>Listas de amigos</Text>
            {friendLists.map(renderListCard)}
          </View>
        )}
      </ScrollView>

      {/* Modal que se desliza desde abajo para Nueva lista / Editar lista */}
      <ListFormSheet
        visible={listFormVisible}
        editingList={editingListTarget}
        isAuthenticated={canManageLists}
        availableFriends={friends}
        onSubmit={handleSubmitListForm}
        onClose={() => setListFormVisible(false)}
      />

      {/* Modal para compartir lista y administrar miembros */}
      {renderMembersModal()}
    </View>
  );
}
