import { lazy, Suspense, useState, useCallback, useEffect, useMemo, type ReactElement } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trees, Sparkles, ChevronLeft, ChevronRight, LogOut, TreePine, List, Users, BarChart3, History, Settings } from 'lucide-react';
import { Memory, Emotion, UserProfile, MemoryCreateInput, MemoryUpdateInput, calculateAge } from '@/types/memory';
import { PlantSeedForm } from '@/components/PlantSeedForm';
import { MemoryTree } from '@/components/MemoryTree';
import { MemoryModal } from '@/components/MemoryModal';
import { AuthPage } from '@/components/AuthPage';
import { TimelineView } from '@/components/TimelineView';
import { ProfileSettingsDialog, type ProfileSettingsUpdate } from '@/components/ProfileSettingsDialog';
import { FriendsPanel } from '@/components/FriendsPanel';
import { TagNotifications } from '@/components/TagNotifications';
import { MemoryMedia } from '@/components/MemoryMedia';
import { getDominantSeason } from '@/lib/seasonTheme';
import { supabase } from '@/integrations/supabase/client';
import { createMemoryWithMedia, deleteMemoryForOwner, updateMemoryWithMedia } from '@/lib/memoryRepository';
import { loadTreeVisualPreferences, saveTreeVisualPreferences, type TreeVisualPreferences } from '@/lib/treeVisualPreferences';
import {
  createPendingMemoryTagRows,
  getAcceptedFriendIds,
  selectPersonalTreeMemories,
  type FriendshipRecord,
} from '@/lib/socialForest';
import { toast } from 'sonner';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { Session } from '@supabase/supabase-js';
import type { LightingMode } from '@/components/TreeEffects';

const MemoryTree3D = lazy(() => import('@/components/MemoryTree3D').then((module) => ({
  default: module.MemoryTree3D,
})));
const SocialForestView = lazy(() => import('@/components/SocialForestView').then((module) => ({
  default: module.SocialForestView,
})));
const YearSummaryView = lazy(() => import('@/components/YearSummaryView').then((module) => ({
  default: module.YearSummaryView,
})));

const EMOTION_BADGE: Record<string, string> = {
  Happy: 'bg-forest-happy/20 text-forest-happy border-forest-happy/30',
  Sad: 'bg-forest-sad/20 text-forest-sad border-forest-sad/30',
  Special: 'bg-forest-special/20 text-forest-special border-forest-special/30',
  Normal: 'bg-forest-normal/20 text-forest-normal border-forest-normal/30',
};

const DEFAULT_CONNECTIONS = ['Mom', 'Dad', 'Best Friend', 'Sibling', 'Partner'];

function NavTip({ label, children }: { label: string; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

export default function Index() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [profileError, setProfileError] = useState('');
  const [memories, setMemories] = useState<Memory[]>([]);
  const [placementIds, setPlacementIds] = useState<ReadonlySet<string>>(new Set());
  const [treePreferences, setTreePreferences] = useState<TreeVisualPreferences>({
    lightingMode: 'day',
    season: 'Natural',
  });
  const [sidebarOpen, setSidebarOpen] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
  ));
  const [recentMemory, setRecentMemory] = useState<Memory | null>(null);
  const [selectedMemory, setSelectedMemory] = useState<Memory | null>(null);
  const [viewMode, setViewMode] = useState<'tree' | 'timeline' | 'social' | 'summary' | 'legacy'>('tree');
  const [showFriends, setShowFriends] = useState(false);
  const [showProfileSettings, setShowProfileSettings] = useState(false);
  const [socialForestRefreshVersion, setSocialForestRefreshVersion] = useState(0);
  const [invitationRetries, setInvitationRetries] = useState<Array<{ memoryId: string; friendIds: string[] }>>([]);
  const [retryingMemoryId, setRetryingMemoryId] = useState<string | null>(null);
  const personalTreeMemories = useMemo(
    () => session?.user.id
      ? selectPersonalTreeMemories(memories, session.user.id, placementIds)
      : [],
    [memories, placementIds, session?.user.id],
  );

  useEffect(() => {
    if (viewMode === 'social') setSidebarOpen(false);
  }, [viewMode]);

  // Auth listener
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setUser(null);
        setMemories([]);
        setPlacementIds(new Set());
        setProfileError('');
        setInvitationRetries([]);
      }
      setLoading(false);
    });

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) toast.error(`Could not restore your sign-in: ${error.message}`);
      setSession(data.session);
      setLoading(false);
    }).catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Could not restore your sign-in.');
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const loadMemories = useCallback(async () => {
    if (!session?.user) return;

    const { data: ownData, error: ownError } = await supabase
      .from('memories')
      .select('*')
      .eq('user_id', session.user.id)
      .order('created_at', { ascending: true });
    if (ownError) {
      setMemories([]);
      setPlacementIds(new Set());
      setSelectedMemory(null);
      toast.error(`Could not load your memories: ${ownError.message}`);
      return;
    }

    const mapMemory = (m: NonNullable<typeof ownData>[number]): Memory => ({
      id: m.id,
      ownerId: m.user_id,
      imageUrl: m.image_url,
      imageUrls: m.image_urls || [],
      isCollection: m.is_collection,
      description: m.description,
      emotion: m.emotion as Emotion,
      timestamp: new Date(m.created_at),
      memoryDate: m.memory_date,
      eventName: m.event_name || undefined,
      connections: m.connections || undefined,
      isTagged: m.user_id !== session.user.id,
      isOwner: m.user_id === session.user.id,
    });
    const ownerMemories = (ownData || []).map(mapMemory);
    const applyMemories = (nextMemories: Memory[]) => {
      setMemories(nextMemories);
      setSelectedMemory((selected) => (
        selected && !nextMemories.some((memory) => memory.id === selected.id) ? null : selected
      ));
    };

    const { data: tagData, error: tagError } = await supabase
      .from('memory_tags')
      .select('memory_id')
      .eq('user_id', session.user.id)
      .eq('status', 'approved');
    if (tagError) {
      applyMemories(ownerMemories);
      setPlacementIds(new Set());
      toast.error(`Could not load shared memories: ${tagError.message}`);
      return;
    }

    let taggedMemories: typeof ownData = [];
    if (tagData && tagData.length > 0) {
      const taggedIds = tagData.map(t => t.memory_id);
      const { data: tMems, error: sharedError } = await supabase
        .from('memories')
        .select('*')
        .in('id', taggedIds);
      if (sharedError) {
        applyMemories(ownerMemories);
        setPlacementIds(new Set());
        toast.error(`Could not load shared memories: ${sharedError.message}`);
        return;
      }
      taggedMemories = tMems || [];
    }

    const allRaw = [...(ownData || []), ...taggedMemories];
    // Deduplicate by id
    const seen = new Set<string>();
    const unique = allRaw.filter(m => { if (seen.has(m.id)) return false; seen.add(m.id); return true; });

    applyMemories(unique.map(mapMemory));

    const { data: placements, error: placementError } = await supabase
      .from('personal_memory_placements')
      .select('memory_id')
      .eq('user_id', session.user.id);
    if (placementError) {
      setPlacementIds(new Set());
      toast.error(`Could not load Personal Tree placements. Apply the reviewed Phase 4.3 migration: ${placementError.message}`);
    } else {
      setPlacementIds(new Set((placements || []).map((placement) => placement.memory_id)));
    }
  }, [session]);

  const refreshMemoriesSafely = useCallback(async () => {
    try {
      await loadMemories();
    } catch (error) {
      const userId = session?.user.id;
      setMemories((current) => userId ? current.filter((memory) => memory.ownerId === userId) : []);
      setPlacementIds(new Set());
      setSelectedMemory((current) => current && current.ownerId === userId ? current : null);
      toast.error(`Could not refresh shared memory access: ${error instanceof Error ? error.message : 'request failed'}`);
    }
  }, [loadMemories, session?.user.id]);

  const refreshSocialData = useCallback(async () => {
    await refreshMemoriesSafely();
    setSocialForestRefreshVersion((version) => version + 1);
  }, [refreshMemoriesSafely]);

  useEffect(() => {
    if (!session?.user.id) return;
    const refreshOnFocus = () => { void refreshSocialData(); };
    window.addEventListener('focus', refreshOnFocus);
    return () => window.removeEventListener('focus', refreshOnFocus);
  }, [refreshSocialData, session?.user.id]);

  const sendMemoryTagInvitations = useCallback(async (memoryId: string, friendIds: string[]) => {
    if (!session?.user.id) throw new Error('You must be signed in to send memory invitations.');
    const tagRows = createPendingMemoryTagRows(memoryId, session.user.id, friendIds);
    if (tagRows.length === 0) return;

    const { data: friendshipRows, error: friendshipError } = await supabase
      .from('friendships')
      .select('user_id, friend_id, status')
      .eq('status', 'accepted')
      .or(`user_id.eq.${session.user.id},friend_id.eq.${session.user.id}`);
    if (friendshipError) throw friendshipError;

    const acceptedIds = new Set(getAcceptedFriendIds(
      (friendshipRows || []) as FriendshipRecord[],
      session.user.id,
    ));
    const noLongerFriends = tagRows
      .map((row) => row.user_id)
      .filter((userId) => !acceptedIds.has(userId));
    if (noLongerFriends.length > 0) {
      throw new Error('One or more selected users are no longer accepted friends. Reconnect before retrying invitations.');
    }

    const { error: tagError } = await supabase
      .from('memory_tags')
      .upsert(tagRows, { onConflict: 'memory_id,user_id', ignoreDuplicates: true });
    if (tagError) throw tagError;
  }, [session?.user.id]);

  const retryMemoryTagInvitations = useCallback(async (retry: { memoryId: string; friendIds: string[] }) => {
    if (retryingMemoryId) return;
    setRetryingMemoryId(retry.memoryId);
    try {
      await sendMemoryTagInvitations(retry.memoryId, retry.friendIds);
      setInvitationRetries((previous) => previous.filter((item) => item.memoryId !== retry.memoryId));
      setSocialForestRefreshVersion((version) => version + 1);
      toast.success('Memory invitations sent.');
    } catch (error) {
      toast.error(`Could not send memory invitations: ${error instanceof Error ? error.message : 'request failed'}`);
    } finally {
      setRetryingMemoryId(null);
    }
  }, [retryingMemoryId, sendMemoryTagInvitations]);

  useEffect(() => {
    if (!session?.user.id) return;
    try {
      setTreePreferences(loadTreeVisualPreferences(session.user.id));
    } catch (error) {
      toast.error(`Could not load local tree preferences: ${error instanceof Error ? error.message : 'storage unavailable'}`);
    }
  }, [session?.user.id]);

  const forgetSharedMemory = useCallback((memoryId: string) => {
    setMemories((previous) => previous.filter((item) => item.id !== memoryId));
    setPlacementIds((previous) => {
      const next = new Set(previous);
      next.delete(memoryId);
      return next;
    });
    setSelectedMemory((previous) => previous?.id === memoryId ? null : previous);
  }, []);

  const handleMemorySelect = useCallback(async (memory: Memory) => {
    const userId = session?.user.id;
    if (!userId) return;
    if (memory.isOwner || memory.ownerId === userId) {
      setSelectedMemory(memory);
      return;
    }

    try {
      const { data: approvedTag, error: tagError } = await supabase
        .from('memory_tags')
        .select('memory_id')
        .eq('memory_id', memory.id)
        .eq('user_id', userId)
        .eq('status', 'approved')
        .maybeSingle();
      if (tagError) throw tagError;
      if (!approvedTag) {
        forgetSharedMemory(memory.id);
        toast.error('This shared memory is no longer approved for access.');
        return;
      }

      const { data: row, error: memoryError } = await supabase
        .from('memories')
        .select('*')
        .eq('id', memory.id)
        .maybeSingle();
      if (memoryError) throw memoryError;
      if (!row || (memory.ownerId && row.user_id !== memory.ownerId)) {
        forgetSharedMemory(memory.id);
        toast.error('This shared memory is no longer available.');
        return;
      }

      let ownerName = memory.ownerName;
      if (!ownerName) {
        const { data: names, error: nameError } = await supabase.rpc('get_profile_names', {
          user_ids: [row.user_id],
        });
        if (nameError) {
          toast.error(`Shared memory is available, but its owner name could not be loaded: ${nameError.message}`);
        }
        ownerName = names?.find((profile) => profile.user_id === row.user_id)?.name || 'Shared memory owner';
      }

      setSelectedMemory({
        ...memory,
        ownerId: row.user_id,
        ownerName,
        imageUrl: row.image_url,
        imageUrls: row.image_urls || [],
        isCollection: row.is_collection,
        description: row.description,
        emotion: row.emotion as Emotion,
        timestamp: new Date(row.created_at),
        memoryDate: row.memory_date,
        eventName: row.event_name || undefined,
        connections: row.connections || undefined,
        isTagged: true,
        isOwner: false,
      });
    } catch (error) {
      forgetSharedMemory(memory.id);
      toast.error(`Could not verify access to this shared memory: ${error instanceof Error ? error.message : 'request failed'}`);
    }
  }, [forgetSharedMemory, session?.user.id]);

  const handlePlacementChange = useCallback(async (memoryId: string, place: boolean): Promise<boolean> => {
    if (!session?.user.id) return false;
    try {
      if (place) {
        const { error } = await supabase
          .from('personal_memory_placements')
          .insert({ user_id: session.user.id, memory_id: memoryId });
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('personal_memory_placements')
          .delete()
          .eq('user_id', session.user.id)
          .eq('memory_id', memoryId);
        if (error) throw error;
      }

      setPlacementIds((previous) => {
        const next = new Set(previous);
        if (place) next.add(memoryId);
        else next.delete(memoryId);
        return next;
      });
      setSocialForestRefreshVersion((version) => version + 1);
      toast.success(place ? 'Shared memory added to your Personal Tree.' : 'Shared memory removed from your Personal Tree.');
      return true;
    } catch (error) {
      toast.error(`Could not ${place ? 'add this memory to' : 'remove this memory from'} your Personal Tree: ${error instanceof Error ? error.message : 'request failed'}`);
      return false;
    }
  }, [session?.user.id]);

  // Load profile and memories when session changes
  useEffect(() => {
    if (!session?.user) return;

    const loadProfile = async () => {
      try {
        setProfileError('');
        const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', session.user.id)
        .maybeSingle();
        if (profileError) throw profileError;

        if (profile) {
          setUser({
            name: profile.name,
            birthdate: profile.birthdate,
            age: calculateAge(profile.birthdate),
            connections: profile.connections || DEFAULT_CONNECTIONS,
          });
        } else {
          const meta = session.user.user_metadata;
          const name = meta?.name || 'Forest Explorer';
          const birthdate = meta?.birthdate || '2000-01-01';
          const { data: newProfile, error: insertError } = await supabase
            .from('profiles')
            .insert({
              user_id: session.user.id,
              name,
              birthdate,
              connections: DEFAULT_CONNECTIONS,
            })
            .select()
            .single();
          if (insertError) throw insertError;

          setUser({
            name: newProfile.name,
            birthdate: newProfile.birthdate,
            age: calculateAge(newProfile.birthdate),
            connections: newProfile.connections || DEFAULT_CONNECTIONS,
          });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not load your profile.';
        setProfileError(message);
        toast.error(`Profile unavailable: ${message}`);
      }
    };

    void loadProfile();
    void refreshMemoriesSafely();
  }, [session, refreshMemoriesSafely]);

  const handlePlant = useCallback(async (
    data: MemoryCreateInput,
    onProgress: (completed: number, total: number) => void,
  ): Promise<boolean> => {
    if (!session?.user || data.mediaFiles.length === 0) return false;
    const memoryId = crypto.randomUUID();

    try {
      const inserted = await createMemoryWithMedia(session.user.id, memoryId, data, onProgress);

      if (data.taggedUserIds?.length) {
        try {
          await sendMemoryTagInvitations(inserted.id, data.taggedUserIds);
          toast.success('Memory planted and invitations sent.');
        } catch (tagError) {
          setInvitationRetries((previous) => [
            ...previous.filter((item) => item.memoryId !== inserted.id),
            { memoryId: inserted.id, friendIds: [...new Set(data.taggedUserIds || [])] },
          ]);
          toast.error(`Memory saved, but invitations could not be sent: ${tagError instanceof Error ? tagError.message : 'request failed'}`);
        }
      }

      const newMemory: Memory = {
        id: inserted.id,
        ownerId: session.user.id,
        imageUrl: inserted.image_url,
        imageUrls: inserted.image_urls || [],
        isCollection: inserted.is_collection,
        description: inserted.description,
        emotion: inserted.emotion as Emotion,
        timestamp: new Date(inserted.created_at),
        memoryDate: inserted.memory_date,
        eventName: inserted.event_name || undefined,
        connections: inserted.connections || undefined,
        isOwner: true,
        isTagged: false,
      };
      setMemories((previous) => [...previous, newMemory]);
      setSocialForestRefreshVersion((version) => version + 1);
      setRecentMemory(newMemory);
      setTimeout(() => setRecentMemory(null), 3500);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save this memory.';
      toast.error(`Memory was not saved: ${message}`);
      return false;
    }
  }, [sendMemoryTagInvitations, session]);

  const handleUpdate = useCallback(async (
    id: string,
    update: MemoryUpdateInput,
    onProgress: (completed: number, total: number) => void,
  ): Promise<boolean> => {
    const existing = memories.find((memory) => memory.id === id);
    if (!session?.user || !existing?.isOwner) {
      toast.error('Only the memory owner can edit this memory.');
      return false;
    }

    try {
      const { memory: saved, cleanupError } = await updateMemoryWithMedia(
        session.user.id,
        id,
        [...existing.imageUrls, existing.imageUrl],
        update,
        onProgress,
      );

      setMemories((previous) => previous.map((memory) => memory.id === id ? {
        ...memory,
        imageUrl: saved.image_url,
        imageUrls: saved.image_urls || [],
        isCollection: saved.is_collection,
        description: saved.description,
        emotion: saved.emotion as Emotion,
        memoryDate: saved.memory_date,
        eventName: saved.event_name || undefined,
        timestamp: new Date(saved.created_at),
      } : memory));
      setSelectedMemory((previous) => previous?.id === id ? {
        ...previous,
        imageUrl: saved.image_url,
        imageUrls: saved.image_urls || [],
        isCollection: saved.is_collection,
        description: saved.description,
        emotion: saved.emotion as Emotion,
        memoryDate: saved.memory_date,
        eventName: saved.event_name || undefined,
        timestamp: new Date(saved.created_at),
      } : previous);

      if (cleanupError) toast.error(`Memory saved, but old media cleanup failed: ${cleanupError.message}`);
      toast.success('Memory updated.');
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not update this memory.';
      toast.error(`Memory was not changed: ${message}`);
      return false;
    }
  }, [memories, session]);

  const handleDelete = useCallback(async (id: string): Promise<boolean> => {
    const existing = memories.find((memory) => memory.id === id);
    if (!session?.user || !existing?.isOwner) {
      toast.error('Only the memory owner can delete this memory.');
      return false;
    }

    try {
      const { cleanupError } = await deleteMemoryForOwner(session.user.id, id, [...existing.imageUrls, existing.imageUrl]);
      setMemories((previous) => previous.filter((memory) => memory.id !== id));
      if (cleanupError) toast.error(`Memory deleted, but media cleanup failed: ${cleanupError.message}`);
      else toast.success('Memory deleted.');
      return true;
    } catch (error) {
      toast.error(`Memory was not deleted: ${error instanceof Error ? error.message : 'permission denied'}`);
      return false;
    }
  }, [memories, session]);

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error(`Could not sign out: ${error.message}`);
      return;
    }
    setUser(null);
    setMemories([]);
  };

  const persistTreePreferences = useCallback((preferences: TreeVisualPreferences) => {
    setTreePreferences(preferences);
    if (!session?.user.id) return;
    try {
      saveTreeVisualPreferences(session.user.id, preferences);
    } catch (error) {
      toast.error(`Tree preference changed for this session but could not be saved locally: ${error instanceof Error ? error.message : 'storage unavailable'}`);
    }
  }, [session?.user.id]);

  const handleLightingModeChange = useCallback((lightingMode: LightingMode) => {
    persistTreePreferences({ ...treePreferences, lightingMode });
  }, [persistTreePreferences, treePreferences]);

  const handleVisualSeasonChange = useCallback((season: TreeVisualPreferences['season']) => {
    persistTreePreferences({ ...treePreferences, season });
  }, [persistTreePreferences, treePreferences]);

  const handleProfileSave = useCallback(async (update: ProfileSettingsUpdate): Promise<boolean> => {
    if (!session?.user.id) return false;
    try {
      const { data: saved, error } = await supabase
        .from('profiles')
        .update({
          name: update.name,
          birthdate: update.birthdate,
        })
        .eq('user_id', session.user.id)
        .select('name, birthdate')
        .single();
      if (error) throw error;

      setUser((previous) => previous ? {
        ...previous,
        name: saved.name,
        birthdate: saved.birthdate,
        age: calculateAge(saved.birthdate),
      } : previous);
      persistTreePreferences(update.preferences);
      toast.success('Profile settings saved.');
      return true;
    } catch (error) {
      toast.error(`Could not save profile settings: ${error instanceof Error ? error.message : 'profile update failed'}`);
      return false;
    }
  }, [persistTreePreferences, session?.user.id]);

  const handlePasswordReset = useCallback(async () => {
    const email = session?.user.email;
    if (!email) {
      toast.error('There is no account email available for password reset.');
      return;
    }
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/tree?reset-password=true`,
      });
      if (error) toast.error(`Could not send password reset: ${error.message}`);
      else toast.success(`Password reset instructions sent to ${email}.`);
    } catch (error) {
      toast.error(`Could not send password reset: ${error instanceof Error ? error.message : 'request failed'}`);
    }
  }, [session?.user.email]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background" style={{ background: 'var(--gradient-sky)' }}>
        <div className="flex flex-col items-center gap-3">
          <Trees className="w-8 h-8 text-primary animate-pulse" />
          <p className="text-sm text-muted-foreground">Loading your forest...</p>
        </div>
      </div>
    );
  }

  const isPasswordReset = new URLSearchParams(window.location.search).get('reset-password') === 'true';
  if (!session || isPasswordReset) {
    return <AuthPage onAuth={() => {}} />;
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background" style={{ background: 'var(--gradient-sky)' }}>
        {profileError ? (
          <div className="max-w-sm text-center space-y-3">
            <p role="alert" className="text-sm text-destructive">{profileError}</p>
            <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">Retry</button>
          </div>
        ) : <Trees className="w-8 h-8 text-primary animate-pulse" />}
      </div>
    );
  }

  const dominantSeason = getDominantSeason(memories);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background">
      {/* Sidebar */}
      <AnimatePresence initial={false}>
        {sidebarOpen && (
          <motion.aside
            key="sidebar"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 340, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: 'easeInOut' }}
            className="absolute inset-y-0 left-0 z-30 h-full flex-shrink-0 overflow-hidden border-r border-border bg-panel shadow-2xl md:relative md:z-auto md:shadow-none"
            style={{ background: 'var(--gradient-panel)' }}
          >
            <div className="flex h-full min-h-0 w-[min(340px,88vw)] flex-col overflow-hidden p-4 sm:p-6">
              <PlantSeedForm onPlant={handlePlant} connections={user.connections} userId={session?.user?.id} />
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main canvas area */}
      <main className="flex-1 flex flex-col h-full overflow-hidden relative">
        {/* Top bar */}
        <header className="z-10 flex min-w-0 items-center justify-between gap-2 border-b border-border bg-card/75 px-3 py-2.5 backdrop-blur-sm sm:px-5 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <NavTip label={sidebarOpen ? 'Close memory form' : 'Open memory form'}>
            <button
              type="button"
              aria-label={sidebarOpen ? 'Close memory form' : 'Open memory form'}
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
            >
              {sidebarOpen ? <ChevronLeft className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
            </button>
            </NavTip>
            <div className="flex items-center gap-2">
              <Trees className="w-5 h-5 text-primary" />
              <h1 className="max-w-[35vw] truncate font-display text-base text-foreground sm:max-w-none sm:text-xl">{user.name}'s Forest</h1>
            </div>
          </div>

          {/* View toggle + Stats */}
          <div className="flex min-w-0 items-center gap-1 overflow-x-auto sm:gap-2">
            {/* View mode toggle */}
            <nav aria-label="Memory views" className="flex shrink-0 items-center gap-0.5 rounded-lg border border-border bg-muted p-0.5">
              <NavTip label="Personal Tree">
              <button
                type="button"
                aria-label="Personal Tree"
                aria-pressed={viewMode === 'tree'}
                onClick={() => setViewMode('tree')}
                className={`p-1.5 rounded-md transition-all ${viewMode === 'tree' ? 'bg-primary/20 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
              >
                <TreePine className="w-4 h-4" />
              </button>
              </NavTip>
              <NavTip label="Timeline">
              <button
                type="button"
                aria-label="Timeline"
                aria-pressed={viewMode === 'timeline'}
                onClick={() => setViewMode('timeline')}
                className={`p-1.5 rounded-md transition-all ${viewMode === 'timeline' ? 'bg-primary/20 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
              >
                <List className="w-4 h-4" />
              </button>
              </NavTip>
              <NavTip label="Social Forest">
              <button
                type="button"
                aria-label="Social Forest"
                aria-pressed={viewMode === 'social'}
                onClick={() => setViewMode('social')}
                className={`p-1.5 rounded-md transition-all ${viewMode === 'social' ? 'bg-primary/20 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
              >
                <Users className="w-4 h-4" />
              </button>
              </NavTip>
              <NavTip label="Year in Memories">
              <button
                type="button"
                aria-label="Year in Memories"
                aria-pressed={viewMode === 'summary'}
                onClick={() => setViewMode('summary')}
                className={`p-1.5 rounded-md transition-all ${viewMode === 'summary' ? 'bg-primary/20 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
              >
                <BarChart3 className="w-4 h-4" />
              </button>
              </NavTip>
              <NavTip label="Legacy Tree">
              <button
                type="button"
                aria-label="Legacy tree"
                aria-pressed={viewMode === 'legacy'}
                onClick={() => setViewMode('legacy')}
                className={`p-1.5 rounded-md transition-all ${viewMode === 'legacy' ? 'bg-primary/20 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
              >
                <History className="w-4 h-4" />
              </button>
              </NavTip>
            </nav>

            <span className="hidden text-xs text-muted-foreground sm:inline">Age {user.age}</span>
            <span className="hidden text-xs text-muted-foreground capitalize md:inline">{dominantSeason}</span>
            {memories.length > 0 && (
              <motion.div
                className="hidden items-center gap-2 rounded-full border border-border bg-muted px-3 py-1.5 sm:flex"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring' }}
              >
                <Sparkles className="w-3.5 h-3.5 text-accent" />
                <span className="text-sm text-foreground font-medium">{memories.length}</span>
                <span className="text-sm text-muted-foreground">
                  {memories.length === 1 ? 'memory' : 'memories'}
                </span>
              </motion.div>
            )}
            <NavTip label="Friends">
            <button
              type="button"
              aria-label="Friends"
              onClick={() => setShowFriends(true)}
              className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
            >
              <Users className="w-4 h-4" />
            </button>
            </NavTip>
            <NavTip label="Profile settings">
            <button
              type="button"
              aria-label="Profile settings"
              onClick={() => setShowProfileSettings(true)}
              className="p-1.5 rounded-lg hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
            >
              <Settings className="w-4 h-4" />
            </button>
            </NavTip>
            {/* Tag notifications */}
            {session?.user && (
              <TagNotifications userId={session.user.id} onTagChanged={refreshSocialData} />
            )}
            <NavTip label="Log out">
            <button
              type="button"
              aria-label="Log out"
              onClick={handleLogout}
              className="p-1.5 rounded-lg hover:bg-destructive/10 transition-colors text-muted-foreground hover:text-destructive"
            >
              <LogOut className="w-4 h-4" />
            </button>
            </NavTip>
          </div>
        </header>

        {invitationRetries.length > 0 && (
          <div className="z-20 space-y-1 border-b border-amber-200/20 bg-amber-950/30 px-3 py-2 sm:px-5" aria-live="polite">
            {invitationRetries.map((retry) => (
              <div key={retry.memoryId} className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-50">
                <span>Memory saved. {retry.friendIds.length} friend invitation{retry.friendIds.length === 1 ? '' : 's'} still need to be sent.</span>
                <button
                  type="button"
                  onClick={() => void retryMemoryTagInvitations(retry)}
                  disabled={retryingMemoryId !== null}
                  className="rounded-lg border border-amber-100/25 bg-amber-100/10 px-2.5 py-1 text-[11px] font-medium hover:bg-amber-100/20 disabled:opacity-50"
                >
                  {retryingMemoryId === retry.memoryId ? 'Retrying…' : 'Retry invitations'}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Main content: personal, social, summary, and legacy views */}
        <div className="flex-1 overflow-hidden relative">
          {viewMode === 'tree' ? (
            <Suspense fallback={<div className="grid h-full min-h-[420px] place-items-center bg-gradient-to-br from-forest-dark to-emerald-950 text-sm text-amber-50/80">Growing your tree view...</div>}>
              <MemoryTree3D
                memories={personalTreeMemories}
                onLeafClick={handleMemorySelect}
                userAge={user.age}
                userBirthdate={user.birthdate}
                seed={session.user.id}
                recentMemoryId={recentMemory?.id}
                isModalOpen={Boolean(selectedMemory)}
                initialLightingMode={treePreferences.lightingMode}
                initialVisualSeason={treePreferences.season}
                onLightingModeChange={handleLightingModeChange}
                onVisualSeasonChange={handleVisualSeasonChange}
              />
            </Suspense>
          ) : viewMode === 'timeline' ? (
            <TimelineView memories={memories} onMemoryClick={handleMemorySelect} />
          ) : viewMode === 'social' ? (
            <Suspense fallback={<div className="grid h-full place-items-center text-sm text-muted-foreground">Opening your Social Forest…</div>}>
              <SocialForestView
                userId={session.user.id}
                userName={user.name}
                userAge={user.age}
                memories={memories}
                placementIds={placementIds}
                onRefreshMemories={refreshMemoriesSafely}
                seed={session.user.id}
                recentMemoryId={recentMemory?.id}
                isModalOpen={Boolean(selectedMemory)}
                onMemoryClick={handleMemorySelect}
                lightingMode={treePreferences.lightingMode}
                onLightingModeChange={handleLightingModeChange}
                visualSeason={treePreferences.season}
                refreshVersion={socialForestRefreshVersion}
                onOpenFriends={() => setShowFriends(true)}
              />
            </Suspense>
          ) : viewMode === 'summary' ? (
            <Suspense fallback={<div className="grid h-full place-items-center text-sm text-muted-foreground">Preparing your annual summary…</div>}>
              <YearSummaryView memories={memories} onMemoryClick={handleMemorySelect} />
            </Suspense>
          ) : (
            <MemoryTree memories={memories} onLeafClick={handleMemorySelect} userAge={user.age} userBirthdate={user.birthdate} />
          )}

          {/* Floating "new memory" toast */}
          <AnimatePresence>
            {recentMemory && (
              <motion.div
                key={recentMemory.id}
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                className="absolute bottom-6 left-1/2 z-20 flex w-[min(24rem,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-xl backdrop-blur-sm"
              >
                <div className="w-8 h-8 rounded-full overflow-hidden border-2 border-primary/40 flex-shrink-0">
                  <MemoryMedia path={recentMemory.imageUrls?.[0] || recentMemory.imageUrl} alt="" className="h-full w-full" compactFallback />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">New leaf sprouted! 🌱</p>
                  <p className="text-sm text-foreground font-medium truncate max-w-[200px]">
                    {recentMemory.description}
                  </p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full border ${EMOTION_BADGE[recentMemory.emotion]}`}>
                  {recentMemory.emotion}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Memory strip at bottom */}
        <AnimatePresence>
          {personalTreeMemories.length > 0 && viewMode === 'tree' && (
            <motion.div
              initial={{ y: 80 }}
              animate={{ y: 0 }}
              className="border-t border-border bg-card/60 px-3 py-2.5 backdrop-blur-sm sm:px-6 sm:py-3"
            >
              <div className="flex items-center gap-3 overflow-x-auto scrollbar-thin">
                <span className="text-xs text-muted-foreground whitespace-nowrap flex-shrink-0">
                  Your leaves:
                </span>
                {personalTreeMemories.map((m, i) => (
                  <motion.div
                    key={m.id}
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: i * 0.05, type: 'spring' }}
                    className="h-9 w-9 flex-shrink-0 overflow-hidden rounded-full border-2 border-border transition-colors hover:border-primary"
                    title={m.description}
                  >
                    <button
                      type="button"
                      aria-label={`Open memory: ${m.description}`}
                      onClick={() => void handleMemorySelect(m)}
                      className="h-full w-full"
                    >
                    <MemoryMedia path={m.imageUrls?.[0] || m.imageUrl} alt="" className="h-full w-full" compactFallback />
                    </button>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Memory detail modal */}
      <MemoryModal
        memory={selectedMemory}
        onClose={() => setSelectedMemory(null)}
        onDelete={handleDelete}
        onUpdate={handleUpdate}
        isPlaced={Boolean(selectedMemory && placementIds.has(selectedMemory.id))}
        onPlacementChange={handlePlacementChange}
      />

      <ProfileSettingsDialog
        open={showProfileSettings}
        onOpenChange={setShowProfileSettings}
        profile={user}
        email={session.user.email || ''}
        createdAt={session.user.created_at || ''}
        preferences={treePreferences}
        onSave={handleProfileSave}
        onPasswordReset={handlePasswordReset}
        onLogout={handleLogout}
      />

      {/* Friends panel */}
      <AnimatePresence>
        {showFriends && session?.user && (
          <FriendsPanel
            userId={session.user.id}
            onClose={() => setShowFriends(false)}
            onFriendsChanged={refreshSocialData}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
