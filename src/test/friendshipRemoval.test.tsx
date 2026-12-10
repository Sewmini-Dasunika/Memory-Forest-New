import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  friendshipRows: [] as Array<{ id: string; user_id: string; friend_id: string; status: string }>,
  deleteError: null as { message: string } | null,
  deletedFriendshipId: '',
  from: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => mocks.from(...args),
    rpc: (...args: unknown[]) => mocks.rpc(...args),
  },
}));

import { FriendsPanel } from '@/components/FriendsPanel';

describe('friendship removal refresh', () => {
  beforeEach(() => {
    mocks.friendshipRows = [{
      id: 'friendship-1',
      user_id: 'owner-1',
      friend_id: 'friend-1',
      status: 'accepted',
    }];
    mocks.deleteError = null;
    mocks.deletedFriendshipId = '';
    mocks.from.mockImplementation((table: string) => {
      if (table === 'friendships') {
        return {
          select: () => ({
            or: async () => ({ data: mocks.friendshipRows, error: null }),
          }),
          delete: () => ({
            eq: async (_column: string, id: string) => {
              mocks.deletedFriendshipId = id;
              if (mocks.deleteError) return { error: mocks.deleteError };
              mocks.friendshipRows = mocks.friendshipRows.filter((friendship) => friendship.id !== id);
              return { error: null };
            },
          }),
        };
      }

      if (table === 'friend_relationship_preferences') {
        return {
          select: () => ({
            eq: () => ({
              in: async () => ({ data: [], error: null }),
            }),
          }),
        };
      }

      throw new Error(`Unexpected table: ${table}`);
    });
    mocks.rpc.mockResolvedValue({
      data: [{ user_id: 'friend-1', name: 'Forest friend' }],
      error: null,
    });
  });

  it('removes the friend locally and refreshes related application state', async () => {
    const onFriendsChanged = vi.fn().mockResolvedValue(undefined);
    render(<FriendsPanel userId="owner-1" onClose={vi.fn()} onFriendsChanged={onFriendsChanged} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));

    await waitFor(() => {
      expect(mocks.deletedFriendshipId).toBe('friendship-1');
      expect(onFriendsChanged).toHaveBeenCalledTimes(1);
      expect(screen.getByText('No friends yet. Search above to add friends!')).toBeInTheDocument();
    });
  });

  it('does not refresh or remove the friend when the database rejects deletion', async () => {
    mocks.deleteError = { message: 'RLS denied' };
    const onFriendsChanged = vi.fn();
    render(<FriendsPanel userId="owner-1" onClose={vi.fn()} onFriendsChanged={onFriendsChanged} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(mocks.deletedFriendshipId).toBe('friendship-1'));
    expect(onFriendsChanged).not.toHaveBeenCalled();
    expect(screen.getByText('Forest friend')).toBeInTheDocument();
  });
});
