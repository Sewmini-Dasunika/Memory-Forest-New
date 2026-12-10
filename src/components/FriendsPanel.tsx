import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UserPlus, Search, Check, X, Users, Clock, UserCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import {
  RELATIONSHIP_CATEGORIES,
  RELATIONSHIP_CATEGORY_LABELS,
  normalizeRelationshipCategory,
  type RelationshipCategory,
} from '@/lib/relationshipCategories';

interface Friend {
  id: string;
  user_id: string;
  name: string;
  friendship_id: string;
  status: 'pending' | 'accepted' | 'declined';
  isIncoming: boolean;
  category: RelationshipCategory;
  nickname: string;
}

interface SearchResult {
  user_id: string;
  name: string;
  already_friend: boolean;
}

interface FriendsPanelProps {
  userId: string;
  onClose: () => void;
  onFriendsChanged?: () => void | Promise<void>;
}

export function FriendsPanel({ userId, onClose, onFriendsChanged }: FriendsPanelProps) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [tab, setTab] = useState<'friends' | 'requests'>('friends');
  const [preferenceErrors, setPreferenceErrors] = useState<Record<string, string>>({});

  const loadFriends = useCallback(async () => {
    const { data, error } = await supabase
      .from('friendships')
      .select('*')
      .or(`user_id.eq.${userId},friend_id.eq.${userId}`);

    if (error) {
      setFriends([]);
      toast.error(`Could not load friends: ${error.message}`);
      return;
    }
    if (!data) {
      setFriends([]);
      return;
    }

    const friendIds = data.map(f =>
      f.user_id === userId ? f.friend_id : f.user_id
    );

    if (friendIds.length === 0) {
      setFriends([]);
      return;
    }

    const [{ data: profiles, error: profileError }, { data: preferences, error: preferenceError }] = await Promise.all([
      supabase.rpc('get_profile_names', { user_ids: friendIds }),
      supabase
        .from('friend_relationship_preferences')
        .select('friend_id, category, nickname')
        .eq('user_id', userId)
        .in('friend_id', friendIds),
    ]);
    if (profileError) {
      setFriends([]);
      toast.error(`Could not load friend names: ${profileError.message}`);
      return;
    }
    if (preferenceError) {
      toast.error(`Could not load private friend categories. Apply the Phase 4.4 migration: ${preferenceError.message}`);
    }

    const profileMap = new Map(profiles?.map(p => [p.user_id, p.name]) || []);
    const preferenceMap = new Map((preferences || []).map((preference) => [preference.friend_id, preference]));

    setFriends(data.map(f => {
      const friendId = f.user_id === userId ? f.friend_id : f.user_id;
      const preference = preferenceMap.get(friendId);
      return {
        id: friendId,
        user_id: friendId,
        name: profileMap.get(friendId) || 'Unknown',
        friendship_id: f.id,
        status: f.status as Friend['status'],
        isIncoming: f.friend_id === userId,
        category: normalizeRelationshipCategory(preference?.category),
        nickname: preference?.nickname || '',
      };
    }));
  }, [userId]);

  useEffect(() => {
    void loadFriends().catch((loadError: unknown) => {
      toast.error(`Could not load friends: ${loadError instanceof Error ? loadError.message : 'request failed'}`);
    });
  }, [loadFriends]);

  useEffect(() => {
    const refreshOnFocus = () => {
      void loadFriends().catch((loadError: unknown) => {
        toast.error(`Could not refresh friends: ${loadError instanceof Error ? loadError.message : 'request failed'}`);
      });
    };
    window.addEventListener('focus', refreshOnFocus);
    return () => window.removeEventListener('focus', refreshOnFocus);
  }, [loadFriends]);

  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) { setSearchResults([]); return; }
    setSearching(true);

    try {
      const { data: profiles, error } = await supabase
        .rpc('search_profiles', { search_term: searchQuery.trim() });
      if (error) throw error;

      const friendUserIds = new Set(friends.map(f => f.user_id));
      setSearchResults((profiles || []).map(p => ({
        user_id: p.user_id,
        name: p.name,
        already_friend: friendUserIds.has(p.user_id),
      })));
    } catch (error) {
      toast.error(`Could not search profiles: ${error instanceof Error ? error.message : 'request failed'}`);
    } finally {
      setSearching(false);
    }
  }, [searchQuery, friends]);

  useEffect(() => {
    const timer = setTimeout(handleSearch, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, handleSearch]);

  const sendRequest = async (targetUserId: string) => {
    if (targetUserId === userId) {
      toast.error('You cannot add yourself as a friend.');
      return;
    }
    const { error } = await supabase.from('friendships').insert({
      user_id: userId,
      friend_id: targetUserId,
    });
    if (error) {
      toast.error(`Could not send friend request: ${error.message}`);
      return;
    }
    setSearchQuery('');
    setSearchResults([]);
    await loadFriends();
    await onFriendsChanged?.();
  };

  const acceptRequest = async (friendshipId: string) => {
    const { error } = await supabase.from('friendships').update({ status: 'accepted' }).eq('id', friendshipId);
    if (error) {
      toast.error(`Could not accept friend request: ${error.message}`);
      return;
    }
    await loadFriends();
    await onFriendsChanged?.();
  };

  const rejectRequest = async (friendshipId: string) => {
    const { error } = await supabase.from('friendships').delete().eq('id', friendshipId);
    if (error) {
      toast.error(`Could not reject friend request: ${error.message}`);
      return;
    }
    await loadFriends();
    await onFriendsChanged?.();
  };

  const removeFriend = async (friendshipId: string) => {
    try {
      const { error } = await supabase.from('friendships').delete().eq('id', friendshipId);
      if (error) {
        toast.error(`Could not remove friend: ${error.message}`);
        return;
      }
      setFriends((current) => current.filter((friend) => friend.friendship_id !== friendshipId));
      try {
        await loadFriends();
      } catch (refreshError) {
        toast.error(`Friend removed, but the friend list could not be refreshed: ${refreshError instanceof Error ? refreshError.message : 'request failed'}`);
      }
      try {
        await onFriendsChanged?.();
      } catch (refreshError) {
        toast.error(`Friend removed, but related memories could not be refreshed: ${refreshError instanceof Error ? refreshError.message : 'request failed'}`);
      }
    } catch (removeError) {
      toast.error(`Could not remove friend: ${removeError instanceof Error ? removeError.message : 'request failed'}`);
    }
  };

  const savePreference = useCallback(async (
    friendId: string,
    category: RelationshipCategory,
    nickname: string,
  ) => {
    const { error } = await supabase
      .from('friend_relationship_preferences')
      .upsert({
        user_id: userId,
        friend_id: friendId,
        category,
        nickname: nickname.trim() || null,
      }, { onConflict: 'user_id,friend_id' });
    if (error) {
      setPreferenceErrors((current) => ({ ...current, [friendId]: error.message }));
      toast.error(`Could not save your private friend details: ${error.message}`);
      return;
    }
    setPreferenceErrors((current) => {
      const next = { ...current };
      delete next[friendId];
      return next;
    });
    await onFriendsChanged?.();
  }, [onFriendsChanged, userId]);

  const updateFriendPreference = useCallback((
    friendId: string,
    update: Partial<Pick<Friend, 'category' | 'nickname'>>,
  ) => {
    setFriends((current) => current.map((friend) => {
      if (friend.id !== friendId) return friend;
      return { ...friend, ...update };
    }));
    const currentFriend = friends.find((friend) => friend.id === friendId);
    if (!currentFriend) return;
    void savePreference(
      friendId,
      update.category || currentFriend.category,
      update.nickname ?? currentFriend.nickname,
    );
  }, [friends, savePreference]);

  const acceptedFriends = friends.filter(f => f.status === 'accepted');
  const pendingIncoming = friends.filter(f => f.status === 'pending' && f.isIncoming);
  const pendingSent = friends.filter(f => f.status === 'pending' && !f.isIncoming);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-card border border-border rounded-2xl shadow-2xl overflow-hidden max-h-[80vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            <h2 className="font-display text-lg text-foreground">Friends</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search */}
        <div className="px-5 py-3 border-b border-border">
          <div className="flex items-center gap-2 bg-muted rounded-lg px-3 py-2 border border-border">
            <Search className="w-4 h-4 text-muted-foreground" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name..."
              className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
            />
          </div>

          {/* Search results */}
          <AnimatePresence>
            {searchResults.length > 0 && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="mt-2 overflow-hidden"
              >
                {searchResults.map(r => (
                  <div key={r.user_id} className="flex items-center justify-between py-2 px-1">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-medium text-primary">
                        {r.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-sm text-foreground">{r.name}</span>
                    </div>
                    {r.already_friend ? (
                      <span className="text-xs text-muted-foreground">Already connected</span>
                    ) : (
                      <button
                        onClick={() => sendRequest(r.user_id)}
                        className="flex items-center gap-1 text-xs text-primary hover:bg-primary/10 px-2 py-1 rounded-lg transition-colors"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    )}
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border">
          <button
            onClick={() => setTab('friends')}
            className={`flex-1 py-2.5 text-xs font-medium transition-colors ${tab === 'friends' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground'}`}
          >
            <UserCheck className="w-3.5 h-3.5 inline mr-1" />
            Friends ({acceptedFriends.length})
          </button>
          <button
            onClick={() => setTab('requests')}
            className={`flex-1 py-2.5 text-xs font-medium transition-colors relative ${tab === 'requests' ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground'}`}
          >
            <Clock className="w-3.5 h-3.5 inline mr-1" />
            Requests
            {pendingIncoming.length > 0 && (
              <span className="absolute -top-0.5 right-4 w-4 h-4 bg-accent text-[10px] text-accent-foreground rounded-full flex items-center justify-center">
                {pendingIncoming.length}
              </span>
            )}
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 py-3">
          {tab === 'friends' ? (
            acceptedFriends.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No friends yet. Search above to add friends!</p>
            ) : (
              <div className="space-y-2">
                <p className="text-[10px] text-muted-foreground">
                  Categories and nicknames are private to you and only organize your forest.
                </p>
                {acceptedFriends.map(f => (
                  <div key={f.id} className="rounded-xl border border-border/70 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-medium text-primary">
                          {f.name.charAt(0).toUpperCase()}
                        </div>
                        <span className="truncate text-sm text-foreground">{f.name}</span>
                      </div>
                      <button
                        onClick={() => removeFriend(f.friendship_id)}
                        className="flex-shrink-0 text-xs text-muted-foreground transition-colors hover:text-destructive"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <label className="text-[10px] text-muted-foreground">
                        Private relationship category
                        <select
                          value={f.category}
                          onChange={(event) => {
                            const value = event.target.value;
                            if (RELATIONSHIP_CATEGORIES.includes(value as RelationshipCategory)) {
                              updateFriendPreference(f.id, { category: value as RelationshipCategory });
                            }
                          }}
                          className="mt-1 h-8 w-full rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                        >
                          {RELATIONSHIP_CATEGORIES.map((category) => (
                            <option key={category} value={category}>{RELATIONSHIP_CATEGORY_LABELS[category]}</option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[10px] text-muted-foreground">
                        Private nickname (optional)
                        <input
                          value={f.nickname}
                          maxLength={80}
                          onChange={(event) => {
                            const nickname = event.target.value;
                            setFriends((current) => current.map((friend) => (
                              friend.id === f.id ? { ...friend, nickname } : friend
                            )));
                          }}
                          onBlur={(event) => {
                            void savePreference(f.id, f.category, event.target.value);
                          }}
                          className="mt-1 h-8 w-full rounded-lg border border-border bg-background px-2 text-xs text-foreground"
                        />
                      </label>
                    </div>
                    {preferenceErrors[f.id] && (
                      <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-destructive">
                        <span>Private details not saved.</span>
                        <button
                          type="button"
                          className="underline"
                          onClick={() => void savePreference(f.id, f.category, f.nickname)}
                        >
                          Retry
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-3">
              {pendingIncoming.length > 0 && (
                <div>
                  <p className="text-xs text-muted-foreground mb-2">Incoming</p>
                  {pendingIncoming.map(f => (
                    <div key={f.id} className="flex items-center justify-between py-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center text-xs font-medium text-accent">
                          {f.name.charAt(0).toUpperCase()}
                        </div>
                        <span className="text-sm text-foreground">{f.name}</span>
                      </div>
                      <div className="flex gap-1">
                        <button onClick={() => acceptRequest(f.friendship_id)} className="p-1.5 rounded-lg bg-primary/20 text-primary hover:bg-primary/30 transition-colors">
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => rejectRequest(f.friendship_id)} className="p-1.5 rounded-lg bg-destructive/20 text-destructive hover:bg-destructive/30 transition-colors">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {pendingSent.length > 0 && (
                <div>
                  <p className="text-xs text-muted-foreground mb-2">Sent</p>
                  {pendingSent.map(f => (
                    <div key={f.id} className="flex items-center justify-between py-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center text-xs font-medium text-muted-foreground">
                          {f.name.charAt(0).toUpperCase()}
                        </div>
                        <span className="text-sm text-foreground">{f.name}</span>
                      </div>
                      <span className="text-xs text-muted-foreground">Pending</span>
                    </div>
                  ))}
                </div>
              )}
              {pendingIncoming.length === 0 && pendingSent.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-8">No pending requests</p>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
