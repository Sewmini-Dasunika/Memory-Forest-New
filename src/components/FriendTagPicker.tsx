import { useMemo, useState, useEffect } from 'react';
import { Check, LoaderCircle, Search, Users, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getAcceptedFriendIds, type FriendshipRecord } from '@/lib/socialForest';

interface AcceptedFriend {
  id: string;
  name: string;
}

interface FriendTagPickerProps {
  userId: string;
  selectedIds: string[];
  onToggle: (userId: string) => void;
}

export function FriendTagPicker({ userId, selectedIds, onToggle }: FriendTagPickerProps) {
  const [friends, setFriends] = useState<AcceptedFriend[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const { data: friendships, error: friendshipError } = await supabase
          .from('friendships')
          .select('user_id, friend_id, status')
          .eq('status', 'accepted')
          .or(`user_id.eq.${userId},friend_id.eq.${userId}`);
        if (friendshipError) throw friendshipError;

        const friendIds = getAcceptedFriendIds((friendships || []) as FriendshipRecord[], userId);
        if (friendIds.length === 0) {
          if (active) setFriends([]);
          return;
        }

        const { data: profiles, error: profileError } = await supabase.rpc(
          'get_profile_names',
          { user_ids: friendIds },
        );
        if (profileError) throw profileError;
        if (!active) return;

        const nameById = new Map((profiles || []).map((profile) => [profile.user_id, profile.name]));
        setFriends(friendIds.map((id) => ({
          id,
          name: nameById.get(id) || 'Forest friend',
        })));
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load accepted friends.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => { active = false; };
  }, [userId]);

  const selectedFriends = useMemo(() => {
    const selected = new Set(selectedIds.filter((id) => id !== userId));
    return friends.filter((friend) => selected.has(friend.id));
  }, [friends, selectedIds, userId]);
  const filteredFriends = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return friends.filter((friend) => (
      !selectedFriends.some((selected) => selected.id === friend.id)
      && friend.name.toLocaleLowerCase().includes(query)
    ));
  }, [friends, search, selectedFriends]);

  return (
    <section aria-label="Tag accepted friends" className="flex flex-col gap-2 rounded-xl border border-border bg-muted/20 p-3">
      <label htmlFor="friend-tag-search" className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <Users className="h-3.5 w-3.5" /> Tag Friends <span className="normal-case tracking-normal">(optional)</span>
      </label>

      {selectedFriends.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Selected friends">
          {selectedFriends.map((friend) => (
            <span key={friend.id} className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] text-foreground">
              {friend.name}
              <button
                type="button"
                onClick={() => onToggle(friend.id)}
                aria-label={`Remove ${friend.name} from memory tags`}
                className="rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {loading ? (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
          <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> Loading accepted friends…
        </p>
      ) : error ? (
        <p role="alert" className="text-xs text-destructive">{error}</p>
      ) : friends.length === 0 ? (
        <p className="text-xs text-muted-foreground">No accepted friends to tag yet.</p>
      ) : (
        <>
          <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5">
            <Search className="h-3.5 w-3.5 text-muted-foreground" />
            <input
              id="friend-tag-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search accepted friends"
              className="min-w-0 flex-1 bg-transparent py-2 text-xs text-foreground outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="max-h-32 space-y-1 overflow-y-auto" role="group" aria-label="Accepted friends">
            {filteredFriends.map((friend) => (
              <button
                type="button"
                key={friend.id}
                onClick={() => onToggle(friend.id)}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-foreground hover:bg-muted"
              >
                <span className="truncate">{friend.name}</span>
                <span className="flex h-4 w-4 items-center justify-center rounded border border-border">
                  {selectedIds.includes(friend.id) && <Check className="h-3 w-3 text-primary" />}
                </span>
              </button>
            ))}
            {filteredFriends.length === 0 && (
              <p className="py-2 text-center text-xs text-muted-foreground">No matching friends.</p>
            )}
          </div>
        </>
      )}

      {selectedFriends.length > 0 && (
        <p className="text-[10px] text-muted-foreground">
          Friends must approve before a memory is shared. Invitations never include your photo or description while pending.
        </p>
      )}
    </section>
  );
}
