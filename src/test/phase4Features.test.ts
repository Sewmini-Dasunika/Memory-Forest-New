import { describe, expect, it } from 'vitest';
import type { Memory } from '@/types/memory';
import {
  buildRelationshipSummary,
  createDeterministicForestLayout,
  createPendingMemoryTagRows,
  getAcceptedFriendIds,
  getApprovedRelationshipMemories,
  mapAcceptedFriends,
  selectFriendTreeMemories,
  selectPersonalTreeMemories,
  toggleFriendSelection,
} from '@/lib/socialForest';
import { loadTreeVisualPreferences, saveTreeVisualPreferences } from '@/lib/treeVisualPreferences';
import { buildYearMemorySummary } from '@/lib/yearSummary';

function makeMemory(overrides: Partial<Memory> & Pick<Memory, 'id' | 'ownerId' | 'memoryDate'>): Memory {
  return {
    imageUrl: 'private-media-path',
    imageUrls: [],
    isCollection: false,
    description: overrides.id,
    emotion: 'Normal',
    timestamp: new Date(`${overrides.memoryDate}T00:00:00`),
    ...overrides,
  };
}

describe('Phase 4 relationship memory access', () => {
  it('filters accepted friendships by UUID, excludes self, and deduplicates relationship rows', () => {
    const ids = getAcceptedFriendIds([
      { user_id: 'me', friend_id: 'friend-a', status: 'accepted' },
      { user_id: 'friend-b', friend_id: 'me', status: 'accepted' },
      { user_id: 'me', friend_id: 'friend-a', status: 'accepted' },
      { user_id: 'me', friend_id: 'me', status: 'accepted' },
      { user_id: 'me', friend_id: 'pending', status: 'pending' },
      { user_id: 'stranger', friend_id: 'another', status: 'accepted' },
    ], 'me');

    expect(ids).toEqual(['friend-a', 'friend-b']);
    expect(mapAcceptedFriends([
      { user_id: 'me', friend_id: 'friend-a', status: 'accepted' },
      { user_id: 'friend-b', friend_id: 'me', status: 'accepted' },
    ], new Map([['friend-a', 'Alex'], ['friend-b', 'Alex']]), 'me'))
      .toEqual([{ id: 'friend-a', name: 'Alex' }, { id: 'friend-b', name: 'Alex' }]);
  });

  it('creates pending tag rows only for unique friend UUIDs and never self-tags', () => {
    expect(createPendingMemoryTagRows('memory-1', 'me', ['friend-a', 'me', 'friend-a', 'friend-b'])).toEqual([
      { memory_id: 'memory-1', user_id: 'friend-a', status: 'pending' },
      { memory_id: 'memory-1', user_id: 'friend-b', status: 'pending' },
    ]);
  });

  it('supports multiple friend selections without duplicate IDs or self-tagging', () => {
    const first = toggleFriendSelection([], 'friend-a', 'me');
    const both = toggleFriendSelection(first, 'friend-b', 'me');

    expect(both).toEqual(['friend-a', 'friend-b']);
    expect(toggleFriendSelection(both, 'friend-a', 'me')).toEqual(['friend-b']);
    expect(toggleFriendSelection(both, 'me', 'me')).toBe(both);
  });

  it('includes only approved tags for either direction of a relationship and deduplicates by memory UUID', () => {
    const records = [
      makeMemory({ id: 'incoming', ownerId: 'friend-a', memoryDate: '2024-01-03', emotion: 'Happy' }),
      makeMemory({ id: 'outgoing', ownerId: 'me', memoryDate: '2024-02-03', emotion: 'Sad' }),
      makeMemory({ id: 'pending', ownerId: 'friend-a', memoryDate: '2024-03-03' }),
      makeMemory({ id: 'rejected', ownerId: 'me', memoryDate: '2024-04-03' }),
      makeMemory({ id: 'unrelated', ownerId: 'friend-b', memoryDate: '2024-05-03' }),
      makeMemory({ id: 'revoked', ownerId: 'friend-a', memoryDate: '2024-06-03' }),
    ];
    const tags = [
      { memory_id: 'incoming', user_id: 'me', status: 'approved' },
      { memory_id: 'outgoing', user_id: 'friend-a', status: 'approved' },
      { memory_id: 'pending', user_id: 'me', status: 'pending' },
      { memory_id: 'rejected', user_id: 'friend-a', status: 'rejected' },
      { memory_id: 'unrelated', user_id: 'me', status: 'pending' },
      { memory_id: 'revoked', user_id: 'me', status: 'revoked' },
      { memory_id: 'incoming', user_id: 'me', status: 'approved' },
    ];

    expect(getApprovedRelationshipMemories(records, 'me', 'friend-a', tags).map((item) => item.id))
      .toEqual(['incoming', 'outgoing']);
    expect(getApprovedRelationshipMemories(records, 'me', 'me', tags)).toEqual([]);
  });

  it('orders and deduplicates relationship memories and reports dates and emotion counts', () => {
    const summary = buildRelationshipSummary([
      makeMemory({ id: 'later', ownerId: 'friend-a', memoryDate: '2024-08-03', emotion: 'Sad' }),
      makeMemory({ id: 'earlier', ownerId: 'friend-a', memoryDate: '2020-02-01', emotion: 'Happy' }),
      makeMemory({ id: 'later', ownerId: 'friend-a', memoryDate: '2024-08-03', emotion: 'Sad' }),
    ]);

    expect(summary.memories.map((item) => item.id)).toEqual(['earlier', 'later']);
    expect(summary.firstDate).toBe('2020-02-01');
    expect(summary.latestDate).toBe('2024-08-03');
    expect(summary.emotionCounts).toEqual({ Happy: 1, Sad: 1, Normal: 0, Special: 0 });
  });

  it('keeps only owned and explicitly placed authorized memories on the Personal Tree', () => {
    const records = [
      makeMemory({ id: 'owned', ownerId: 'me', memoryDate: '2024-01-01' }),
      makeMemory({ id: 'placed', ownerId: 'friend-a', memoryDate: '2024-02-01' }),
      makeMemory({ id: 'unplaced', ownerId: 'friend-b', memoryDate: '2024-03-01' }),
      makeMemory({ id: 'placed', ownerId: 'friend-a', memoryDate: '2024-02-01' }),
    ];

    expect(selectPersonalTreeMemories(records, 'me', new Set(['placed'])).map((item) => item.id))
      .toEqual(['owned', 'placed']);
  });

  it('selects each friend tree from directional pending/approved tags without leaking other memories', () => {
    const records = [
      makeMemory({ id: 'pending-out', ownerId: 'me', memoryDate: '2024-01-01' }),
      makeMemory({ id: 'approved-out', ownerId: 'me', memoryDate: '2024-02-01' }),
      makeMemory({ id: 'approved-in', ownerId: 'friend-a', memoryDate: '2024-03-01' }),
      makeMemory({ id: 'pending-in', ownerId: 'friend-a', memoryDate: '2024-04-01' }),
      makeMemory({ id: 'rejected-out', ownerId: 'me', memoryDate: '2024-05-01' }),
      makeMemory({ id: 'unrelated', ownerId: 'friend-b', memoryDate: '2024-06-01' }),
      makeMemory({ id: 'pending-out', ownerId: 'me', memoryDate: '2024-01-01' }),
    ];
    const tags = [
      { memory_id: 'pending-out', user_id: 'friend-a', status: 'pending' },
      { memory_id: 'pending-out', user_id: 'friend-b', status: 'approved' },
      { memory_id: 'approved-out', user_id: 'friend-a', status: 'approved' },
      { memory_id: 'approved-in', user_id: 'me', status: 'approved' },
      { memory_id: 'pending-in', user_id: 'me', status: 'pending' },
      { memory_id: 'rejected-out', user_id: 'friend-a', status: 'rejected' },
      { memory_id: 'unrelated', user_id: 'me', status: 'pending' },
    ];

    const friendA = selectFriendTreeMemories(records, 'me', 'friend-a', tags);
    expect(friendA.memories.map((item) => item.id)).toEqual([
      'pending-out', 'approved-out', 'approved-in',
    ]);
    expect(friendA.pendingOutgoingMemoryIds).toEqual(['pending-out']);
    expect(selectFriendTreeMemories(records, 'me', 'friend-b', tags).memories.map((item) => item.id))
      .toEqual(['pending-out']);
    expect(selectFriendTreeMemories(records, 'me', 'me', tags).memories).toEqual([]);
  });

  it('places each forest tree deterministically by user UUID and excludes duplicate/self IDs', () => {
    const input = ['friend-b', 'me', 'friend-a', 'friend-b'];
    const first = createDeterministicForestLayout('me', input);
    const second = createDeterministicForestLayout('me', input);

    expect(first).toEqual(second);
    expect(first).toHaveLength(3);
    expect(first[0]).toMatchObject({ id: 'me', x: 0, z: 0, isSelf: true });
    expect(new Set(first.map((position) => position.id)).size).toBe(3);
    expect(first.slice(1).every((position) => Math.hypot(position.x, position.z) >= 10)).toBe(true);
  });
});

describe('Year in Memories summaries', () => {
  it('counts emotions and months, de-duplicates named events, and ignores invalid/out-of-year records', () => {
    const summary = buildYearMemorySummary([
      makeMemory({ id: 'happy-jan', ownerId: 'me', memoryDate: '2023-01-05', emotion: 'Happy', eventName: 'Graduation' }),
      makeMemory({ id: 'sad-jan', ownerId: 'me', memoryDate: '2023-01-20', emotion: 'Sad', eventName: ' Graduation ' }),
      makeMemory({ id: 'special-may', ownerId: 'friend', memoryDate: '2023-05-01', emotion: 'Special', eventName: 'Trip' }),
      makeMemory({ id: 'other-year', ownerId: 'me', memoryDate: '2022-01-01' }),
      makeMemory({ id: 'invalid-date', ownerId: 'me', memoryDate: '2023-13-40' }),
    ], 2023);

    expect(summary.total).toBe(3);
    expect(summary.emotionCounts).toEqual({ Happy: 1, Sad: 1, Normal: 0, Special: 1 });
    expect(summary.months[0].count).toBe(2);
    expect(summary.months[4].count).toBe(1);
    expect(summary.mostActiveMonth?.label).toBe('January');
    expect(summary.mostActiveMonths.map((month) => month.label)).toEqual(['January']);
    expect(summary.lifeEvents).toEqual(['Graduation', 'Trip']);
  });

  it('reports every month that shares the highest memory count', () => {
    const summary = buildYearMemorySummary([
      makeMemory({ id: 'jan', ownerId: 'me', memoryDate: '2024-01-02', emotion: 'Happy' }),
      makeMemory({ id: 'mar-a', ownerId: 'me', memoryDate: '2024-03-02', emotion: 'Normal' }),
      makeMemory({ id: 'mar-b', ownerId: 'me', memoryDate: '2024-03-18', emotion: 'Special' }),
      makeMemory({ id: 'aug', ownerId: 'me', memoryDate: '2024-08-09', emotion: 'Sad' }),
      makeMemory({ id: 'aug-2', ownerId: 'me', memoryDate: '2024-08-19', emotion: 'Happy' }),
    ], 2024);

    expect(summary.mostActiveMonths.map((month) => month.label)).toEqual(['March', 'August']);
    expect(summary.mostActiveMonth?.label).toBe('March');
  });

  it('returns an empty result for a year with no memories', () => {
    const summary = buildYearMemorySummary([], 2025);
    expect(summary.total).toBe(0);
    expect(summary.mostActiveMonth).toBeNull();
    expect(summary.mostActiveMonths).toEqual([]);
    expect(summary.lifeEvents).toEqual([]);
  });
});

describe('local tree visual preferences', () => {
  it('round-trips choices by user without needing a database column', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    };

    saveTreeVisualPreferences('user-1', { lightingMode: 'night', season: 'Autumn' }, storage);
    expect(loadTreeVisualPreferences('user-1', storage)).toEqual({
      lightingMode: 'night',
      season: 'Autumn',
    });
    expect(loadTreeVisualPreferences('user-2', storage)).toEqual({
      lightingMode: 'day',
      season: 'Natural',
    });
  });
});
