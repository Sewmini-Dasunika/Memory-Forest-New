import type { Emotion, Memory } from '@/types/memory';

export interface FriendshipRecord {
  user_id: string;
  friend_id: string;
  status: string;
}

export interface SocialFriend {
  id: string;
  name: string;
}

export interface MemoryTagRecord {
  memory_id: string;
  user_id: string;
  status: string;
}

export interface ForestPosition {
  id: string;
  x: number;
  z: number;
  rotation: number;
  isSelf: boolean;
}

export interface RelationshipSummary {
  memories: Memory[];
  firstDate: string | null;
  latestDate: string | null;
  emotionCounts: Record<Emotion, number>;
}

export interface FriendTreeMemorySelection {
  memories: Memory[];
  pendingOutgoingMemoryIds: string[];
}

const EMOTIONS: Emotion[] = ['Happy', 'Sad', 'Normal', 'Special'];

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

export function getAcceptedFriendIds(
  records: FriendshipRecord[],
  userId: string,
): string[] {
  return [...new Set(records
    .filter((record) => record.status === 'accepted')
    .map((record) => {
      if (record.user_id === userId) return record.friend_id;
      if (record.friend_id === userId) return record.user_id;
      return '';
    })
    .filter((id) => id.length > 0 && id !== userId))]
    .sort((first, second) => first.localeCompare(second));
}

export function mapAcceptedFriends(
  records: FriendshipRecord[],
  namesById: ReadonlyMap<string, string>,
  userId: string,
): SocialFriend[] {
  return getAcceptedFriendIds(records, userId).map((id) => ({
    id,
    name: namesById.get(id) || 'Forest friend',
  }));
}

export function createPendingMemoryTagRows(
  memoryId: string,
  ownerId: string,
  friendIds: string[],
): Array<{ memory_id: string; user_id: string; status: 'pending' }> {
  return [...new Set(friendIds)]
    .filter((userId) => userId && userId !== ownerId)
    .map((userId) => ({
      memory_id: memoryId,
      user_id: userId,
      status: 'pending',
    }));
}

export function toggleFriendSelection(
  selectedIds: string[],
  friendId: string,
  ownerId: string,
): string[] {
  if (!friendId || friendId === ownerId) return selectedIds;
  return selectedIds.includes(friendId)
    ? selectedIds.filter((id) => id !== friendId)
    : [...new Set([...selectedIds, friendId])];
}

export function getApprovedRelationshipMemories(
  memories: Memory[],
  currentUserId: string,
  friendId: string,
  tags: MemoryTagRecord[],
): Memory[] {
  if (!friendId || friendId === currentUserId) return [];

  const approvedTagPairs = new Set(
    tags
      .filter((tag) => tag.status === 'approved')
      .map((tag) => `${tag.memory_id}\u0000${tag.user_id}`),
  );
  const seen = new Set<string>();

  return memories.filter((memory) => {
    if (!memory.ownerId || seen.has(memory.id)) return false;
    const sharedWithFriend = memory.ownerId === currentUserId
      && approvedTagPairs.has(`${memory.id}\u0000${friendId}`);
    const sharedWithCurrentUser = memory.ownerId === friendId
      && approvedTagPairs.has(`${memory.id}\u0000${currentUserId}`);
    if (!sharedWithFriend && !sharedWithCurrentUser) return false;
    seen.add(memory.id);
    return true;
  });
}

export function selectPersonalTreeMemories(
  memories: Memory[],
  currentUserId: string,
  placementIds: ReadonlySet<string>,
): Memory[] {
  const seen = new Set<string>();
  return memories.filter((memory) => {
    if (seen.has(memory.id) || (
      memory.ownerId !== currentUserId && !placementIds.has(memory.id)
    )) return false;
    seen.add(memory.id);
    return true;
  });
}

export function selectFriendTreeMemories(
  memories: Memory[],
  currentUserId: string,
  friendId: string,
  tags: MemoryTagRecord[],
): FriendTreeMemorySelection {
  if (!friendId || friendId === currentUserId) {
    return { memories: [], pendingOutgoingMemoryIds: [] };
  }

  const statusesByPair = new Map<string, Set<string>>();
  tags.forEach((tag) => {
    if (tag.status !== 'pending' && tag.status !== 'approved') return;
    const key = `${tag.memory_id}\u0000${tag.user_id}`;
    const statuses = statusesByPair.get(key) || new Set<string>();
    statuses.add(tag.status);
    statusesByPair.set(key, statuses);
  });

  const seen = new Set<string>();
  const pendingOutgoingMemoryIds: string[] = [];
  const selectedMemories = memories.filter((memory) => {
    if (!memory.ownerId || seen.has(memory.id)) return false;
    const outgoingStatuses = statusesByPair.get(`${memory.id}\u0000${friendId}`);
    const incomingStatuses = statusesByPair.get(`${memory.id}\u0000${currentUserId}`);
    const outgoing = memory.ownerId === currentUserId
      && Boolean(outgoingStatuses?.has('approved') || outgoingStatuses?.has('pending'));
    const incoming = memory.ownerId === friendId && incomingStatuses?.has('approved');
    if (!outgoing && !incoming) return false;
    seen.add(memory.id);
    if (outgoing && outgoingStatuses?.has('pending') && !outgoingStatuses.has('approved')) {
      pendingOutgoingMemoryIds.push(memory.id);
    }
    return true;
  });

  return { memories: selectedMemories, pendingOutgoingMemoryIds };
}

export function createDeterministicForestLayout(
  userId: string,
  friendIds: string[],
): ForestPosition[] {
  const uniqueFriends = [...new Set(friendIds)]
    .filter((id) => id && id !== userId)
    .sort((first, second) => (
      hashString(first) - hashString(second) || first.localeCompare(second)
    ));
  const offset = (hashString(userId) / 0x100000000) * Math.PI * 2;
  const positions: ForestPosition[] = [{
    id: userId,
    x: 0,
    z: 0,
    rotation: 0,
    isSelf: true,
  }];

  uniqueFriends.forEach((id, index) => {
    const ring = Math.floor(index / 8);
    const ringIndex = index % 8;
    const ringCount = Math.min(8, uniqueFriends.length - ring * 8);
    const angle = offset + ring * 0.21 + (ringIndex * Math.PI * 2) / Math.max(ringCount, 1);
    const radius = 10 + ring * 7.6;
    positions.push({
      id,
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      rotation: (hashString(id) / 0x100000000) * Math.PI * 2,
      isSelf: false,
    });
  });

  return positions;
}

export function buildRelationshipSummary(memories: Memory[]): RelationshipSummary {
  const uniqueById = new Map(memories.map((memory) => [memory.id, memory]));
  const chronological = [...uniqueById.values()].sort((first, second) => (
    first.memoryDate.localeCompare(second.memoryDate)
    || first.id.localeCompare(second.id)
  ));
  const emotionCounts: Record<Emotion, number> = {
    Happy: 0,
    Sad: 0,
    Normal: 0,
    Special: 0,
  };
  chronological.forEach((memory) => {
    if (EMOTIONS.includes(memory.emotion)) emotionCounts[memory.emotion] += 1;
  });

  return {
    memories: chronological,
    firstDate: chronological[0]?.memoryDate ?? null,
    latestDate: chronological[chronological.length - 1]?.memoryDate ?? null,
    emotionCounts,
  };
}
