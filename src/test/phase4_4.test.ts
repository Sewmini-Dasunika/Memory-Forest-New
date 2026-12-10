import { describe, expect, it } from 'vitest';
import type { Memory } from '@/types/memory';
import {
  buildTreePlan,
  type TreeBranchPlan,
} from '@/lib/treeModel';
import {
  buildBranchNavigationTargets,
  constrainExplorationPosition,
  sampleBranchTraversal,
} from '@/lib/treeExploration';
import {
  createProtectedForestRegion,
  createCategorizedForestLayout,
  getProtectedForestMountainRadius,
  mapRelationshipPreferences,
  FRIEND_TREE_VISIBILITY_BUFFER,
  PERSONAL_TREE_VISIBILITY_BUFFER,
  RELATIONSHIP_CATEGORIES,
  type CategorizedFriend,
} from '@/lib/relationshipCategories';
import {
  createLivingForestPlan,
  createPersonalWoodlandTreePlan,
} from '@/lib/livingForest';
import { getAcceptedFriendIds } from '@/lib/socialForest';
import * as THREE from 'three';

function makeFriend(
  id: string,
  category: CategorizedFriend['category'] = 'other',
): CategorizedFriend {
  return { id, name: id, category, nickname: null };
}

function makeMemory(): Memory {
  return {
    id: 'memory-1',
    ownerId: 'owner-1',
    imageUrl: 'private-media-path',
    imageUrls: [],
    isCollection: false,
    description: 'Test memory',
    emotion: 'Happy',
    timestamp: new Date('2024-01-02T00:00:00'),
    memoryDate: '2024-01-02',
  };
}

describe('Phase 4.4 relationship groves', () => {
  it('uses accepted friendship UUIDs, excludes self, and maps private preferences by UUID', () => {
    const acceptedIds = getAcceptedFriendIds([
      { user_id: 'me', friend_id: 'friend-a', status: 'accepted' },
      { user_id: 'me', friend_id: 'friend-b', status: 'pending' },
      { user_id: 'friend-b', friend_id: 'me', status: 'accepted' },
      { user_id: 'friend-a', friend_id: 'me', status: 'accepted' },
      { user_id: 'me', friend_id: 'me', status: 'accepted' },
    ], 'me');
    const friends = mapRelationshipPreferences(
      acceptedIds.map((id) => ({ id, name: 'Same display name' })),
      [{
        user_id: 'me',
        friend_id: 'friend-a',
        category: 'university_friend',
        nickname: 'Study group',
      }],
    );

    expect(friends).toEqual([
      {
        id: 'friend-a',
        name: 'Same display name',
        category: 'university_friend',
        nickname: 'Study group',
      },
      {
        id: 'friend-b',
        name: 'Same display name',
        category: 'other',
        nickname: null,
      },
    ]);
  });

  it('builds seven deterministic UUID-based groves and excludes duplicate and self trees', () => {
    const friends = [
      makeFriend('friend-b', 'family_member'),
      makeFriend('me', 'colleague'),
      makeFriend('friend-a', 'family_member'),
      makeFriend('friend-a', 'family_member'),
    ];
    const first = createCategorizedForestLayout('me', friends);
    const second = createCategorizedForestLayout('me', friends);

    expect(first).toEqual(second);
    expect(first.groves.map((grove) => grove.category)).toEqual([...RELATIONSHIP_CATEGORIES]);
    expect(first.positions.filter((position) => position.id === 'me')).toHaveLength(1);
    expect(first.positions.map((position) => position.id).sort()).toEqual(['friend-a', 'friend-b', 'me']);
    expect(first.positions.find((position) => position.id === 'friend-a')?.category).toBe('family_member');

    const familyGrove = first.groves.find((grove) => grove.category === 'family_member');
    const familyRadii = first.positions
      .filter((position) => position.category === 'family_member')
      .map((position) => Math.hypot(position.x - (familyGrove?.x ?? 0), position.z - (familyGrove?.z ?? 0)));
    expect(new Set(familyRadii).size).toBeGreaterThan(1);
    expect(Math.hypot(familyGrove!.x, familyGrove!.z)).toBeGreaterThanOrEqual(88);
  });

  it('distributes distinct category groves around the Personal Tree and keeps friends nearest their own grove', () => {
    const friends = RELATIONSHIP_CATEGORIES.flatMap((category) => (
      Array.from({ length: 3 }, (_, index) => makeFriend(`${category}-${index}`, category))
    ));
    const layout = createCategorizedForestLayout('me', friends);

    layout.positions.filter((position) => !position.isSelf).forEach((position) => {
      const ownGrove = layout.groves.find((grove) => grove.category === position.category);
      expect(ownGrove).toBeDefined();
      const ownDistance = Math.hypot(position.x - ownGrove!.x, position.z - ownGrove!.z);
      const otherGroveDistance = Math.min(...layout.groves
        .filter((grove) => grove.category !== position.category)
        .map((grove) => Math.hypot(position.x - grove.x, position.z - grove.z)));

      expect(Math.hypot(position.x, position.z)).toBeGreaterThan(78);
      expect(ownDistance).toBeLessThan(otherGroveDistance);
    });
  });

  it('keeps every protected grove separate from the central tree and neighboring groves', () => {
    const friends = Array.from({ length: 60 }, (_, index) => makeFriend(`large-${index}`, 'family_member'));
    const layout = createCategorizedForestLayout('me', friends);
    const { zones } = createProtectedForestRegion(layout.positions, layout.groves);

    zones.forEach((zone, index) => {
      zones.slice(index + 1).forEach((other) => {
        expect(Math.hypot(zone.x - other.x, zone.z - other.z))
          .toBeGreaterThanOrEqual(zone.radius + other.radius);
      });
    });
  });

  it('keeps unrelated grove positions stable when one friend changes category', () => {
    const before = createCategorizedForestLayout('me', [
      makeFriend('friend-a', 'other'),
      makeFriend('friend-b', 'other'),
    ]);
    const after = createCategorizedForestLayout('me', [
      makeFriend('friend-a', 'family_friend'),
      makeFriend('friend-b', 'other'),
    ]);
    const friendBefore = before.positions.find((position) => position.id === 'friend-b');
    const friendAfter = after.positions.find((position) => position.id === 'friend-b');

    expect(friendAfter).toEqual(friendBefore);
    expect(after.positions.find((position) => position.id === 'friend-a')?.category).toBe('family_friend');
    expect(after.positions.find((position) => position.id === 'friend-a')?.x)
      .not.toBe(before.positions.find((position) => position.id === 'friend-a')?.x);
  });

  it('reserves expandable grove regions without changing category layout', () => {
    const fewFriends = Array.from({ length: 5 }, (_, index) => makeFriend(`small-${index}`, 'family_member'));
    const manyFriends = Array.from({ length: 60 }, (_, index) => makeFriend(`large-${index}`, 'family_member'));
    const smallLayout = createCategorizedForestLayout('me', fewFriends);
    const expandedLayout = createCategorizedForestLayout('me', manyFriends);
    const smallRegion = createProtectedForestRegion(smallLayout.positions, smallLayout.groves);
    const expandedRegion = createProtectedForestRegion(expandedLayout.positions, expandedLayout.groves);
    const familySmall = smallRegion.zones.find((zone) => zone.category === 'family_member');
    const familyExpanded = expandedRegion.zones.find((zone) => zone.category === 'family_member');

    expect(familyExpanded?.radius).toBeGreaterThan(familySmall?.radius ?? 0);
    expect(getProtectedForestMountainRadius(expandedRegion.outerRadius) - 30)
      .toBeGreaterThan(expandedRegion.outerRadius);
  });

  it('expands central and friendship protection from actual rendered canopy radii', () => {
    const region = createProtectedForestRegion([
      {
        id: 'owner',
        x: 0,
        z: 0,
        rotation: 0,
        isSelf: true,
        category: null,
        canopyRadius: 19,
      },
      {
        id: 'friend',
        x: 34,
        z: -18,
        rotation: 0,
        isSelf: false,
        category: 'family_member',
        canopyRadius: 12,
      },
    ], [{
      category: 'family_member',
      x: 30,
      z: -18,
      rotation: 0,
    }]);
    const ownerZone = region.zones.find((zone) => zone.category === null);
    const friendZone = region.zones.find((zone) => zone.category === 'family_member');
    const ownerVisibility = region.visibilityZones.find((zone) => zone.x === 0 && zone.z === 0);
    const friendVisibility = region.visibilityZones.find((zone) => zone.x === 34 && zone.z === -18);

    expect(ownerZone?.radius).toBe(23.5);
    expect(friendZone?.radius).toBe(20.5);
    expect(ownerVisibility?.radius).toBe(19 + PERSONAL_TREE_VISIBILITY_BUFFER);
    expect(friendVisibility?.radius).toBe(12 + FRIEND_TREE_VISIBILITY_BUFFER);
    expect((ownerVisibility?.radius ?? 0) - 19)
      .toBeGreaterThan((friendVisibility?.radius ?? 0) - 12);
    expect(region.outerRadius).toBeCloseTo(
      Math.hypot(friendZone!.x, friendZone!.z) + friendZone!.radius,
    );
  });

  it('keeps decorative canopies outside friendship groves and vegetation clear of roots', () => {
    const friends = Array.from({ length: 24 }, (_, index) => makeFriend(`friend-${index}`, RELATIONSHIP_CATEGORIES[index % 7]));
    const layout = createCategorizedForestLayout('me', friends);
    const region = createProtectedForestRegion(layout.positions, layout.groves);
    const ground = (x: number, z: number) => 0.02 * x - 0.01 * z;
    const mountainRadius = getProtectedForestMountainRadius(region.outerRadius);
    const maxTreeRadius = mountainRadius - 80;
    const constraints = {
      radius: 165,
      treeMinRadius: region.outerRadius + 28,
      treeMaxRadius: maxTreeRadius,
      protectionZones: region.zones,
      treeExclusionZones: [...region.zones, ...region.visibilityZones],
      rootZones: region.rootZones,
    };
    const trees = createPersonalWoodlandTreePlan('social-forest', 'Low', ground, constraints);
    const vegetation = createLivingForestPlan('social-forest', 'Low', ground, constraints, {
      visualTheme: 'shared',
      season: 'Spring',
    });

    expect(trees.length).toBeGreaterThan(0);
    trees.forEach((tree) => {
      region.zones.forEach((zone) => {
        expect(Math.hypot(tree.x - zone.x, tree.z - zone.z))
          .toBeGreaterThanOrEqual(zone.radius + 8 + tree.width * 0.7);
      });
      region.visibilityZones.forEach((zone) => {
        expect(Math.hypot(tree.x - zone.x, tree.z - zone.z))
          .toBeGreaterThanOrEqual(zone.radius + 8 + tree.width * 0.7);
      });
      expect(Math.hypot(tree.x, tree.z) + tree.width * 0.7).toBeLessThan(mountainRadius - 30);
    });
    Object.values(vegetation.props).flat().forEach((item) => {
      region.rootZones.forEach((zone) => {
        expect(Math.hypot(item.x - zone.x, item.z - zone.z)).toBeGreaterThanOrEqual(zone.radius + 2.3);
      });
    });
  }, 15_000);
});

describe('Phase 4.4 branch exploration', () => {
  it('builds a valid parent/child hierarchy and associates memory branches with their own memory', () => {
    const plan = buildTreePlan([makeMemory()], 20, 'exploration-test');
    const branchIds = new Set(plan.branches.map((branch) => branch.id));
    const targets = buildBranchNavigationTargets('tree-uuid', plan.branches);
    const memoryTarget = targets.find((target) => target.memoryId === 'memory-1');

    expect(plan.branches.length).toBeGreaterThan(0);
    expect(plan.branches.every((branch) => !branch.parentId || branchIds.has(branch.parentId))).toBe(true);
    expect(memoryTarget).toBeDefined();
    expect(memoryTarget?.associatedMemoryIds).toContain('memory-1');
    expect(memoryTarget?.parentTargetId).toBeDefined();
    expect(targets.find((target) => target.id === memoryTarget?.parentTargetId)?.childTargetIds)
      .toContain(memoryTarget?.id);
  });

  it('samples branch endpoints and transforms traversal targets into forest world coordinates', () => {
    const branch: TreeBranchPlan = {
      id: 'memory-memory-1',
      kind: 'memory',
      start: [0, 1, 0],
      control: [0.5, 1.5, 0],
      end: [1, 2, 0],
      radius: 0.02,
      memoryId: 'memory-1',
    };
    const targets = buildBranchNavigationTargets('tree-uuid', [branch], {
      x: 10,
      y: 2,
      z: -4,
      rotation: 0,
      scale: 2,
    });
    const target = targets[0];
    const start = sampleBranchTraversal(target, 0);
    const end = sampleBranchTraversal(target, 1);

    expect(start.position.toArray()).toEqual([10, 4, -4]);
    expect(end.position.toArray()).toEqual([12, 6, -4]);
    expect(start.tangent.length()).toBeCloseTo(1);
  });

  it('clamps movement to world bounds and resolves trunk collisions without crossing the trunk', () => {
    const bounds = { minX: -3, maxX: 3, minY: 1, maxY: 6, minZ: -3, maxZ: 3 };
    const previous = new THREE.Vector3(2, 2, 0);
    const collision = constrainExplorationPosition(
      previous,
      new THREE.Vector3(0, 0, 0),
      bounds,
      [{ x: 0, z: 0, baseY: 0, topY: 4, radius: 1 }],
    );
    const clamped = constrainExplorationPosition(
      previous,
      new THREE.Vector3(8, 8, -8),
      bounds,
      [],
    );

    expect(collision.toArray()).toEqual([2, 1, 0]);
    expect(clamped.toArray()).toEqual([3, 6, -3]);
  });
});
