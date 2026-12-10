import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Heart, LoaderCircle, RefreshCw, ShieldCheck, TreePine, Unlink, UsersRound, X } from 'lucide-react';
import type { Emotion, Memory, Season } from '@/types/memory';
import { MemoryMedia } from '@/components/MemoryMedia';
import type { ForestCameraRequest, ForestTreeData } from '@/components/SocialForest3D';
import type { LightingMode } from '@/components/TreeEffects';
import { supabase } from '@/integrations/supabase/client';
import {
  buildRelationshipSummary,
  getAcceptedFriendIds,
  getApprovedRelationshipMemories,
  mapAcceptedFriends,
  selectFriendTreeMemories,
  selectPersonalTreeMemories,
  type FriendshipRecord,
  type MemoryTagRecord,
} from '@/lib/socialForest';
import {
  createCategorizedForestLayout,
  mapRelationshipPreferences,
  RELATIONSHIP_CATEGORY_LABELS,
  type CategorizedFriend,
  type RelationshipCategory,
  type RelationshipPreferenceRecord,
} from '@/lib/relationshipCategories';

const SocialForest3D = lazy(() => import('@/components/SocialForest3D').then((module) => ({
  default: module.SocialForest3D,
})));

interface SocialForestViewProps {
  userId: string;
  userName: string;
  userAge: number;
  memories: Memory[];
  placementIds: ReadonlySet<string>;
  onRefreshMemories: () => Promise<void>;
  seed: string;
  recentMemoryId?: string;
  isModalOpen: boolean;
  onMemoryClick: (memory: Memory) => void;
  lightingMode: LightingMode;
  onLightingModeChange: (mode: LightingMode) => void;
  visualSeason: 'Natural' | Season;
  refreshVersion: number;
  onOpenFriends: () => void;
}

function formatMemoryDate(value: string | null): string {
  if (!value) return '—';
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const EMOTION_ORDER: Emotion[] = ['Happy', 'Sad', 'Normal', 'Special'];

export function SocialForestView({
  userId,
  userName,
  userAge,
  memories,
  placementIds,
  onRefreshMemories,
  seed,
  recentMemoryId,
  isModalOpen,
  onMemoryClick,
  lightingMode,
  onLightingModeChange,
  visualSeason,
  refreshVersion,
  onOpenFriends,
}: SocialForestViewProps) {
  const [friends, setFriends] = useState<CategorizedFriend[]>([]);
  const [visibleTags, setVisibleTags] = useState<MemoryTagRecord[]>([]);
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<RelationshipCategory | null>(null);
  const [cameraRequest, setCameraRequest] = useState<ForestCameraRequest>({
    type: 'fit',
    version: 0,
  });
  const [loading, setLoading] = useState(true);
  const [selectingFriend, setSelectingFriend] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [revokingMemoryId, setRevokingMemoryId] = useState<string | null>(null);

  const loadForest = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data: friendshipRows, error: friendshipError } = await supabase
        .from('friendships')
        .select('user_id, friend_id, status')
        .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
        .eq('status', 'accepted');
      if (friendshipError) throw friendshipError;

      const friendships = (friendshipRows || []) as FriendshipRecord[];
      const friendIds = getAcceptedFriendIds(friendships, userId);
      if (friendIds.length === 0) {
        setFriends([]);
        setVisibleTags([]);
        setSelectedFriendId(null);
        setSelectedCategory(null);
        return;
      }

      const [{ data: names, error: nameError }, { data: tags, error: tagError }] = await Promise.all([
        supabase.rpc('get_profile_names', { user_ids: friendIds }),
        supabase
          .from('memory_tags')
          .select('memory_id, user_id, status')
          .in('status', ['pending', 'approved']),
      ]);
      if (nameError) throw nameError;
      if (tagError) throw tagError;

      const { data: preferenceRows, error: preferenceError } = await supabase
        .from('friend_relationship_preferences')
        .select('user_id, friend_id, category, nickname')
        .eq('user_id', userId)
        .in('friend_id', friendIds);
      if (preferenceError) throw new Error(`Could not load private relationship categories. Apply the Phase 4.4 migration: ${preferenceError.message}`);

      const nameById = new Map((names || []).map((profile) => [profile.user_id, profile.name]));
      const acceptedFriends = mapRelationshipPreferences(
        mapAcceptedFriends(friendships, nameById, userId),
        (preferenceRows || []) as RelationshipPreferenceRecord[],
      );
      setFriends(acceptedFriends);
      setVisibleTags((tags || []) as MemoryTagRecord[]);
      setSelectedFriendId((previous) => (
        previous && acceptedFriends.some((friend) => friend.id === previous) ? previous : null
      ));
      setSelectedCategory((previous) => (
        previous && acceptedFriends.some((friend) => friend.category === previous) ? previous : null
      ));
    } catch (loadError) {
      setFriends([]);
      setVisibleTags([]);
      setSelectedFriendId(null);
      setSelectedCategory(null);
      setError(loadError instanceof Error ? loadError.message : 'Could not load your Social Forest.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadForest();
  }, [loadForest, refreshVersion, reloadKey]);

  const sharedByFriend = useMemo(() => new Map(friends.map((friend) => [
    friend.id,
    getApprovedRelationshipMemories(memories, userId, friend.id, visibleTags),
  ])), [friends, memories, userId, visibleTags]);

  const friendTreeSelections = useMemo(() => new Map(friends.map((friend) => [
    friend.id,
    selectFriendTreeMemories(memories, userId, friend.id, visibleTags),
  ])), [friends, memories, userId, visibleTags]);

  const forestLayout = useMemo(
    () => createCategorizedForestLayout(userId, friends),
    [friends, userId],
  );

  const forestTrees = useMemo<ForestTreeData[]>(() => {
    const friendById = new Map(friends.map((friend) => [friend.id, friend]));
    const ownMemories = selectPersonalTreeMemories(memories, userId, placementIds);

    return forestLayout.positions.flatMap((position) => {
      if (position.isSelf) {
        return [{
          ...position,
          name: userName,
          memories: ownMemories,
          sharedCount: 0,
          pendingCount: 0,
          category: null,
          emotionCounts: { Happy: 0, Sad: 0, Normal: 0, Special: 0 },
        }];
      }
      const friend = friendById.get(position.id);
      if (!friend) return [];
      const summary = buildRelationshipSummary(sharedByFriend.get(friend.id) || []);
      const selection = friendTreeSelections.get(friend.id);
      const pendingIds = new Set(selection?.pendingOutgoingMemoryIds || []);
      const relationshipMemories = (selection?.memories || []).map((memory) => ({
        ...memory,
        ownerName: memory.ownerId === userId ? userName : friend.name,
        isPendingShare: pendingIds.has(memory.id),
      }));
      return [{
        ...position,
        name: friend.nickname || friend.name,
        memories: relationshipMemories,
        sharedCount: summary.memories.length,
        pendingCount: pendingIds.size,
        category: friend.category,
        emotionCounts: summary.emotionCounts,
      }];
    });
  }, [forestLayout.positions, friends, friendTreeSelections, memories, placementIds, sharedByFriend, userId, userName]);

  const selectedFriend = friends.find((friend) => friend.id === selectedFriendId) || null;
  const selectedMemories = useMemo(
    () => selectedFriend ? sharedByFriend.get(selectedFriend.id) || [] : [],
    [selectedFriend, sharedByFriend],
  );
  const selectedPendingMemories = useMemo(() => {
    if (!selectedFriend) return [];
    const selection = friendTreeSelections.get(selectedFriend.id);
    const pendingIds = new Set(selection?.pendingOutgoingMemoryIds || []);
    return (selection?.memories || [])
      .filter((memory) => pendingIds.has(memory.id))
      .map((memory) => ({
        ...memory,
        ownerName: userName,
        isPendingShare: true,
      }));
  }, [friendTreeSelections, selectedFriend, userName]);
  const relationship = useMemo(
    () => buildRelationshipSummary(selectedMemories),
    [selectedMemories],
  );
  const issueCameraRequest = useCallback((request: Omit<ForestCameraRequest, 'version'>) => {
    setCameraRequest((previous) => ({ ...request, version: previous.version + 1 }));
  }, []);

  const selectCategory = useCallback((category: RelationshipCategory | null) => {
    setSelectedCategory(category);
    setSelectedFriendId(null);
    setDetailsOpen(false);
    issueCameraRequest(category ? { type: 'focus-grove', category } : { type: 'fit' });
  }, [issueCameraRequest]);

  useEffect(() => {
    if (selectedFriendId && !friends.some((friend) => friend.id === selectedFriendId)) {
      setSelectedFriendId(null);
      setSelectedCategory(null);
      setDetailsOpen(false);
      issueCameraRequest({ type: 'fit' });
    }
  }, [friends, issueCameraRequest, selectedFriendId]);

  const selectTree = useCallback(async (treeId: string) => {
    if (!treeId) {
      setSelectedFriendId(null);
      setSelectedCategory(null);
      setDetailsOpen(false);
      issueCameraRequest({ type: 'fit' });
      return;
    }
    if (treeId === userId) {
      setSelectedFriendId(null);
      setSelectedCategory(null);
      setDetailsOpen(false);
      issueCameraRequest({ type: 'focus', treeId });
      return;
    }

    const friend = friends.find((item) => item.id === treeId);
    if (!friend || selectingFriend) return;
    setSelectingFriend(true);
    setError('');
    try {
      const { data: friendshipRows, error: friendshipError } = await supabase
        .from('friendships')
        .select('id')
        .or(`and(user_id.eq.${userId},friend_id.eq.${friend.id}),and(user_id.eq.${friend.id},friend_id.eq.${userId})`)
        .eq('status', 'accepted')
        .limit(1);
      if (friendshipError) throw friendshipError;
      if (!friendshipRows?.length) {
        setFriends((previous) => previous.filter((item) => item.id !== friend.id));
        setSelectedFriendId(null);
        setDetailsOpen(false);
        issueCameraRequest({ type: 'fit' });
        setError('This friendship is no longer active. The forest has been refreshed.');
        return;
      }

      await onRefreshMemories();
      setSelectedFriendId(friend.id);
      setSelectedCategory(friend.category);
      setDetailsOpen(true);
      issueCameraRequest({ type: 'focus', treeId: friend.id });
      setReloadKey((key) => key + 1);
    } catch (selectionError) {
      setError(selectionError instanceof Error ? selectionError.message : 'Could not verify this friendship.');
    } finally {
      setSelectingFriend(false);
    }
  }, [friends, issueCameraRequest, onRefreshMemories, selectingFriend, userId]);

  const revokeSharedMemory = useCallback(async (memory: Memory) => {
    if (!selectedFriend || revokingMemoryId) return;
    const tagUserId = memory.ownerId === userId ? selectedFriend.id : userId;
    setRevokingMemoryId(memory.id);
    setError('');
    try {
      const { data, error: revokeError } = await supabase
        .from('memory_tags')
        .delete()
        .eq('memory_id', memory.id)
        .eq('user_id', tagUserId)
        .eq('status', 'approved')
        .select('memory_id');
      if (revokeError) throw revokeError;
      if (!data?.length) {
        throw new Error('This approved share is no longer available to revoke.');
      }
      await onRefreshMemories();
      await loadForest();
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : 'Could not revoke this shared memory.');
    } finally {
      setRevokingMemoryId(null);
    }
  }, [loadForest, onRefreshMemories, revokingMemoryId, selectedFriend, userId]);

  const refresh = useCallback(async () => {
    await onRefreshMemories();
    setReloadKey((key) => key + 1);
  }, [onRefreshMemories]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 bg-background/70 p-2 sm:p-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs text-primary">
            <UsersRound className="h-3.5 w-3.5" /> Social Forest
          </p>
          <h2 className="truncate font-display text-base text-foreground sm:text-lg">
            {selectedFriend
              ? `Connected with ${selectedFriend.nickname || selectedFriend.name}`
              : selectedCategory
                ? `${RELATIONSHIP_CATEGORY_LABELS[selectedCategory]} Grove`
                : 'Explore your connected trees'}
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          {selectedFriend && (
            <button
              type="button"
              onClick={() => setDetailsOpen((open) => !open)}
              aria-expanded={detailsOpen}
              className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground hover:bg-muted"
            >
              {detailsOpen ? 'Hide relationship' : 'Relationship details'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </header>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void refresh()} className="underline">Retry</button>
        </div>
      )}

      <section aria-label="Interactive 3D Social Forest" className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-border bg-[#14291f]">
        {loading ? (
          <div className="absolute inset-x-0 top-16 z-20 flex justify-center">
            <p role="status" className="flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/75 px-3 py-2 text-xs text-amber-50 shadow-lg">
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> Growing your Social Forest…
            </p>
          </div>
        ) : null}
        <Suspense fallback={<div className="grid h-full min-h-[420px] place-items-center text-sm text-amber-50/80">Loading the 3D forest…</div>}>
          <SocialForest3D
            trees={forestTrees}
            friends={friends.map((friend) => ({ id: friend.id, name: friend.nickname || friend.name }))}
            groves={forestLayout.groves}
            selectedFriendId={selectedFriendId}
            selectedCategory={selectedCategory}
            cameraRequest={cameraRequest}
            onTreeSelect={(id) => void selectTree(id)}
            onGroveSelect={selectCategory}
            onCameraRequest={issueCameraRequest}
            onMemoryClick={onMemoryClick}
            userId={userId}
            seed={seed}
            recentMemoryId={recentMemoryId}
            isModalOpen={isModalOpen}
            lightingMode={lightingMode}
            onLightingModeChange={onLightingModeChange}
            visualSeason={visualSeason}
            userAge={userAge}
          />
        </Suspense>

        {!loading && friends.length === 0 && (
          <div className="absolute bottom-4 left-1/2 z-20 w-[min(90%,420px)] -translate-x-1/2 rounded-2xl border border-amber-100/20 bg-slate-950/75 px-4 py-3 text-center text-amber-50 shadow-xl backdrop-blur-md">
            <p className="font-display text-base">Your forest is ready to grow</p>
            <p className="mt-1 text-xs text-amber-50/70">
              Add friends to see their trees. Approved tags are the only way shared memories connect your forest.
            </p>
            <button
              type="button"
              onClick={onOpenFriends}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-100/15 px-3 py-1.5 text-xs font-medium text-emerald-100 hover:bg-emerald-100/25"
            >
              <UsersRound className="h-3.5 w-3.5" /> Add Friends
            </button>
          </div>
        )}

        {selectedFriend && detailsOpen && (
          <aside className="absolute inset-x-2 bottom-2 z-20 max-h-[52%] overflow-hidden rounded-2xl border border-white/15 bg-slate-950/85 text-amber-50 shadow-2xl backdrop-blur-md sm:inset-y-20 sm:left-auto sm:right-3 sm:max-h-[calc(100%-6rem)] sm:w-80">
            <div className="flex items-start justify-between gap-2 border-b border-white/10 px-3 py-2.5">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold">{selectedFriend.nickname || selectedFriend.name}</h3>
                <p className="mt-0.5 flex items-center gap-1 text-[10px] text-emerald-100/75">
                  <ShieldCheck className="h-3 w-3" />
                  {RELATIONSHIP_CATEGORY_LABELS[selectedFriend.category]} · Approved shared memories only
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailsOpen(false)}
                aria-label="Close relationship details"
                className="rounded-md p-1 text-amber-50/70 hover:bg-white/10 hover:text-amber-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5 border-b border-white/10 p-2">
              <div className="rounded-lg bg-white/5 p-2">
                <p className="text-[9px] text-amber-50/60">Shared</p>
                <p className="text-base font-semibold">{relationship.memories.length}</p>
              </div>
              <div className="rounded-lg bg-white/5 p-2">
                <p className="text-[9px] text-amber-50/60">First</p>
                <p className="text-[10px] font-medium">{formatMemoryDate(relationship.firstDate)}</p>
              </div>
              <div className="rounded-lg bg-white/5 p-2">
                <p className="text-[9px] text-amber-50/60">Latest</p>
                <p className="text-[10px] font-medium">{formatMemoryDate(relationship.latestDate)}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 border-b border-white/10 px-2 py-2">
              {EMOTION_ORDER.map((emotion) => (
                <span key={emotion} className="rounded-full border border-white/10 bg-white/5 px-2 py-1 text-[9px] text-amber-50/80">
                  {emotion}: {relationship.emotionCounts[emotion]}
                </span>
              ))}
            </div>
            {selectedPendingMemories.length > 0 && (
            <div className="border-b border-amber-100/15 bg-amber-200/5 p-2">
              <p className="mb-1 text-[10px] font-medium text-amber-100">
                Invitations awaiting approval ({selectedPendingMemories.length})
              </p>
              <div className="space-y-1">
                {selectedPendingMemories.map((memory) => (
                  <button
                    key={memory.id}
                    type="button"
                    onClick={() => onMemoryClick(memory)}
                    className="block w-full truncate rounded-md bg-white/5 px-2 py-1.5 text-left text-[10px] text-amber-50/85 hover:bg-white/10"
                  >
                    {memory.description}
                  </button>
                ))}
              </div>
            </div>
            )}
            {relationship.memories.length === 0 ? (
              <p className="p-4 text-xs text-amber-50/70">
                No approved shared memories yet. Pending, rejected, and revoked tags never create a connection.
              </p>
            ) : (
              <div className="max-h-48 space-y-1.5 overflow-y-auto p-2 sm:max-h-[calc(100%-11rem)]">
                {relationship.memories.map((memory) => (
                  <div key={memory.id} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 p-1.5">
                    <button
                      type="button"
                      onClick={() => onMemoryClick(memory)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      aria-label={`Open shared memory ${memory.description}`}
                    >
                      <div className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-md">
                        <MemoryMedia path={memory.imageUrls?.[0] || memory.imageUrl} alt={memory.description} className="h-full w-full" compactFallback />
                      </div>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px]">{memory.description}</span>
                        <span className="mt-0.5 block text-[9px] text-amber-50/60">
                          {formatMemoryDate(memory.memoryDate)} · {memory.emotion}
                        </span>
                      </span>
                      <Heart className="h-3 w-3 flex-shrink-0 text-rose-200" />
                    </button>
                    <button
                      type="button"
                      title="Remove this shared-memory connection"
                      aria-label={`Revoke shared access to ${memory.description}`}
                      disabled={revokingMemoryId === memory.id}
                      onClick={() => void revokeSharedMemory(memory)}
                      className="rounded-md p-1.5 text-amber-50/50 hover:bg-rose-300/10 hover:text-rose-200 disabled:opacity-30"
                    >
                      {revokingMemoryId === memory.id
                        ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                        : <Unlink className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                ))}
              </div>
            )}
            <p className="flex items-center gap-1.5 border-t border-white/10 px-3 py-2 text-[9px] text-amber-50/55">
              <TreePine className="h-3 w-3" /> Private media remains protected by signed-URL authorization.
            </p>
          </aside>
        )}
      </section>

      {selectingFriend && (
        <p role="status" className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-950/75 px-3 py-1.5 text-xs text-amber-50 shadow-lg">
          <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> Rechecking friendship and shared-memory access…
        </p>
      )}
    </div>
  );
}
