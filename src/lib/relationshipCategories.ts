import type { SocialFriend } from '@/lib/socialForest';

export const RELATIONSHIP_CATEGORIES = [
  'family_member',
  'family_friend',
  'relative',
  'school_friend',
  'university_friend',
  'colleague',
  'other',
] as const;

export type RelationshipCategory = typeof RELATIONSHIP_CATEGORIES[number];

export const RELATIONSHIP_CATEGORY_LABELS: Record<RelationshipCategory, string> = {
  family_member: 'Family Member',
  family_friend: 'Family Friend',
  relative: 'Relative',
  school_friend: 'School Friend',
  university_friend: 'University Friend',
  colleague: 'Colleague',
  other: 'Other',
};

export const PERSONAL_TREE_VISIBILITY_BUFFER = 28;
export const FRIEND_TREE_VISIBILITY_BUFFER = 14;

export interface RelationshipPreferenceRecord {
  user_id: string;
  friend_id: string;
  category: string;
  nickname: string | null;
}

export interface CategorizedFriend extends SocialFriend {
  category: RelationshipCategory;
  nickname: string | null;
}

export interface GroveLayoutPosition {
  id: string;
  x: number;
  z: number;
  rotation: number;
  isSelf: boolean;
  category: RelationshipCategory | null;
  canopyRadius?: number;
}

export interface RelationshipGrove {
  category: RelationshipCategory;
  x: number;
  z: number;
  rotation: number;
}

export interface CategorizedForestLayout {
  positions: GroveLayoutPosition[];
  groves: RelationshipGrove[];
}

export interface ProtectedForestRegion {
  zones: Array<{ x: number; z: number; radius: number; category: RelationshipCategory | null }>;
  rootZones: Array<{ x: number; z: number; radius: number }>;
  visibilityZones: Array<{ x: number; z: number; radius: number }>;
  outerRadius: number;
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

export function normalizeRelationshipCategory(value: string | null | undefined): RelationshipCategory {
  return RELATIONSHIP_CATEGORIES.includes(value as RelationshipCategory)
    ? value as RelationshipCategory
    : 'other';
}

export function mapRelationshipPreferences(
  friends: SocialFriend[],
  records: RelationshipPreferenceRecord[],
): CategorizedFriend[] {
  const preferenceByFriend = new Map(records.map((record) => [record.friend_id, record]));
  return friends.map((friend) => {
    const preference = preferenceByFriend.get(friend.id);
    const nickname = preference?.nickname?.trim() || null;
    return {
      ...friend,
      category: normalizeRelationshipCategory(preference?.category),
      nickname,
    };
  });
}

function getSeatPosition(seat: number, categoryOffset: number, friendId: string): [number, number] {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const angleJitter = ((hashString(`${friendId}:grove-angle`) / 0x100000000) - 0.5) * 0.14;
  const radiusJitter = ((hashString(`${friendId}:grove-radius`) / 0x100000000) - 0.5) * 0.5;
  const angle = categoryOffset + seat * goldenAngle + angleJitter;
  const radius = 3.2 + 1.15 * Math.sqrt(seat + 1) + radiusJitter;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
}

export function createCategorizedForestLayout(
  userId: string,
  friends: CategorizedFriend[],
): CategorizedForestLayout {
  const categoryOffset = (hashString(userId) / 0x100000000) * Math.PI * 2;
  const uniqueFriends = [...new Map(friends
    .filter((friend) => friend.id && friend.id !== userId)
    .map((friend) => [friend.id, friend])).values()];
  const membersByCategory = new Map<RelationshipCategory, Array<{ friend: CategorizedFriend; seat: number }>>();
  let maxGroveExtent = 0;
  RELATIONSHIP_CATEGORIES.forEach((category, index) => {
    const categoryAngle = categoryOffset - Math.PI / 2
      + (index * Math.PI * 2) / RELATIONSHIP_CATEGORIES.length;
    const occupiedSeats = new Set<number>();
    const members: Array<{ friend: CategorizedFriend; seat: number }> = [];
    uniqueFriends
      .filter((friend) => friend.category === category)
      .sort((first, second) => first.id.localeCompare(second.id))
      .forEach((friend) => {
        let seat = hashString(`${userId}:${category}:${friend.id}`) % 6;
        while (occupiedSeats.has(seat)) seat += 1;
        occupiedSeats.add(seat);
        const [offsetX, offsetZ] = getSeatPosition(seat, categoryAngle, friend.id);
        maxGroveExtent = Math.max(maxGroveExtent, Math.hypot(offsetX, offsetZ));
        members.push({ friend, seat });
      });
    membersByCategory.set(category, members);
  });

  const maxGroveProtectionRadius = Math.max(8, maxGroveExtent + 4.5);
  const groveOrbitRadius = Math.max(
    88,
    (maxGroveProtectionRadius + 2) / Math.sin(Math.PI / RELATIONSHIP_CATEGORIES.length),
  );
  const groves = RELATIONSHIP_CATEGORIES.map((category, index) => {
    const angle = categoryOffset - Math.PI / 2 + (index * Math.PI * 2) / RELATIONSHIP_CATEGORIES.length;
    return {
      category,
      x: Math.cos(angle) * groveOrbitRadius,
      z: Math.sin(angle) * groveOrbitRadius,
      rotation: angle,
    };
  });
  const groveByCategory = new Map(groves.map((grove) => [grove.category, grove]));
  const positions: GroveLayoutPosition[] = [{
    id: userId,
    x: 0,
    z: 0,
    rotation: 0,
    isSelf: true,
    category: null,
  }];

  RELATIONSHIP_CATEGORIES.forEach((category) => {
    const grove = groveByCategory.get(category);
    if (!grove) return;
    membersByCategory.get(category)?.forEach(({ friend, seat }) => {
      const [offsetX, offsetZ] = getSeatPosition(seat, grove.rotation, friend.id);
      positions.push({
        id: friend.id,
        x: grove.x + offsetX,
        z: grove.z + offsetZ,
        rotation: (hashString(friend.id) / 0x100000000) * Math.PI * 2,
        isSelf: false,
        category,
      });
    });
  });

  return { positions, groves };
}

export function createProtectedForestRegion(
  positions: readonly GroveLayoutPosition[],
  groves: readonly RelationshipGrove[],
): ProtectedForestRegion {
  const rootZones = positions.map((position) => ({
    x: position.x,
    z: position.z,
    radius: position.isSelf ? 4.5 : 3.5,
  }));
  const ownerCanopyRadius = positions.reduce(
    (maximum, position) => position.isSelf ? Math.max(maximum, position.canopyRadius ?? 0) : maximum,
    0,
  );
  const zones: ProtectedForestRegion['zones'] = [{
    x: 0,
    z: 0,
    radius: Math.max(15, ownerCanopyRadius + 4.5),
    category: null,
  }];
  groves.forEach((grove) => {
    const farthestTree = positions
      .filter((position) => position.category === grove.category)
      .reduce(
        (radius, position) => Math.max(
          radius,
          Math.hypot(position.x - grove.x, position.z - grove.z) + (position.canopyRadius ?? 0),
        ),
        0,
      );
    zones.push({
      x: grove.x,
      z: grove.z,
      radius: Math.max(8, farthestTree + 4.5),
      category: grove.category,
    });
  });

  const outerRadius = zones.reduce(
    (maximum, zone) => Math.max(maximum, Math.hypot(zone.x, zone.z) + zone.radius),
    0,
  );
  const visibilityZones = positions.map((position) => ({
    x: position.x,
    z: position.z,
    radius: (position.canopyRadius ?? 0) + (
      position.isSelf ? PERSONAL_TREE_VISIBILITY_BUFFER : FRIEND_TREE_VISIBILITY_BUFFER
    ),
  }));
  return { zones, rootZones, visibilityZones, outerRadius };
}

export function getProtectedForestMountainRadius(outerRadius: number): number {
  if (!Number.isFinite(outerRadius) || outerRadius < 0) {
    throw new RangeError('Protected forest extent must be a non-negative finite number.');
  }
  return Math.max(246, outerRadius + 170);
}
