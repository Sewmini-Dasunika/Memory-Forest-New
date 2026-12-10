import { describe, expect, it } from 'vitest';
import type { Emotion, Memory } from '@/types/memory';
import {
  buildMemoryHierarchy,
  buildTreePlan,
  FRIEND_TREE_HEIGHT_RATIO,
  FRIEND_TREE_SIZE_MULTIPLIER,
  getFriendTreeScale,
  PERSONAL_TREE_SIZE_MULTIPLIER,
  resolveTreeCanopyOverlaps,
  TREE_BASE_HEIGHT,
  filterTreeMemories,
  selectDetailedMemoryIds,
} from '@/lib/treeModel';
import { FOREST_MAX_GRASS_HEIGHT } from '@/lib/livingForest';

function memory(
  id: string,
  memoryDate: string,
  options: { eventName?: string; emotion?: Emotion; imageUrls?: string[] } = {},
): Memory {
  return {
    id,
    imageUrl: `users/owner/${id}/cover.webp`,
    imageUrls: options.imageUrls || [],
    isCollection: Boolean(options.imageUrls?.length),
    description: `Memory ${id}`,
    emotion: options.emotion || 'Normal',
    timestamp: new Date(`${memoryDate}T12:00:00`),
    memoryDate,
    eventName: options.eventName,
  };
}

describe('memory tree hierarchy', () => {
  it('creates a complete deterministic green canopy at reduced density before memories are added', () => {
    const first = buildTreePlan([], 0, 'empty-tree');
    const second = buildTreePlan([], 0, 'empty-tree');

    expect(first.foliage.length).toBeGreaterThan(400);
    expect(first.foliage.length).toBeLessThan(1000);
    expect(first.height).toBe(TREE_BASE_HEIGHT);
    const friendPlanHeights = [first.height, first.height * 0.82, first.height * 1.08];
    const scaledFriendHeights = friendPlanHeights.map(
      (height) => height * getFriendTreeScale(first.height, height) * FRIEND_TREE_SIZE_MULTIPLIER,
    );
    expect(scaledFriendHeights.every((height) => Math.abs(
      height - first.height * FRIEND_TREE_HEIGHT_RATIO * FRIEND_TREE_SIZE_MULTIPLIER,
    ) < 1e-10)).toBe(true);
    expect(PERSONAL_TREE_SIZE_MULTIPLIER).toBe(2);
    const scaledOwnerHeight = first.height * PERSONAL_TREE_SIZE_MULTIPLIER;
    expect(scaledFriendHeights[0] / scaledOwnerHeight)
      .toBeCloseTo(FRIEND_TREE_HEIGHT_RATIO * FRIEND_TREE_SIZE_MULTIPLIER / PERSONAL_TREE_SIZE_MULTIPLIER);
    expect(scaledOwnerHeight / FOREST_MAX_GRASS_HEIGHT).toBeGreaterThan(50);
    expect(Math.min(...scaledFriendHeights) / FOREST_MAX_GRASS_HEIGHT).toBeGreaterThan(50);
    expect(first.foliage.filter((point) => point[1] > first.height * 0.8).length).toBeGreaterThan(45);
    expect(first.foliage).toEqual(second.foliage);
    expect(first.branches.filter((branch) => branch.kind === 'scaffold').length).toBeGreaterThan(20);
    expect(first.branches.filter((branch) => /^scaffold-crown-leader-\d+$/.test(branch.id))).toHaveLength(3);
    expect(first.branches
      .filter((branch) => /^scaffold-crown-leader-\d+$/.test(branch.id))
      .every((branch) => branch.start[1] >= first.height * 0.8 && branch.end[1] > branch.start[1])).toBe(true);
  });

  it('deterministically separates scaled tree canopies without moving the owner tree', () => {
    const placements = [
      { id: 'owner', x: 0, z: 0, radius: 5, isSelf: true },
      { id: 'friend-a', x: 1, z: 0, radius: 4, isSelf: false },
      { id: 'friend-b', x: 2, z: 0, radius: 4, isSelf: false },
    ];
    const resolved = resolveTreeCanopyOverlaps(placements);

    expect(resolved).toEqual(resolveTreeCanopyOverlaps(placements));
    expect(resolved[0]).toMatchObject({ x: 0, z: 0 });
    for (let first = 0; first < resolved.length; first += 1) {
      for (let second = first + 1; second < resolved.length; second += 1) {
        expect(Math.hypot(
          resolved[first].x - resolved[second].x,
          resolved[first].z - resolved[second].z,
        )).toBeGreaterThanOrEqual(resolved[first].radius + resolved[second].radius + 0.6);
      }
    }
  });

  it('groups dates through years, seasons, months, and normalized life events', () => {
    const hierarchy = buildMemoryHierarchy([
      memory('one', '2024-06-15', { eventName: 'Graduation' }),
      memory('two', '2024-06-18', { eventName: 'graduation' }),
      memory('three', '2024-06-20'),
      memory('four', '2025-01-03', { eventName: 'New Year' }),
    ]);

    expect(hierarchy.map((year) => year.year)).toEqual([2024, 2025]);
    const summer = hierarchy[0].seasons.find((season) => season.season === 'Summer');
    expect(summer?.months[0].month).toBe(6);
    expect(summer?.months[0].events).toHaveLength(2);
    expect(summer?.months[0].events.find((event) => event.eventName === 'Graduation')?.memories.map((item) => item.id)).toEqual(['one', 'two']);
    expect(summer?.months[0].events.find((event) => event.eventName === null)?.memories.map((item) => item.id)).toEqual(['three']);
  });

  it('deduplicates memory IDs and creates stable chronological tree plans', () => {
    const memories = [
      memory('later', '2024-11-02', { eventName: 'Trip' }),
      memory('earlier', '2024-02-11'),
      memory('later', '2024-11-02', { eventName: 'Duplicate copy' }),
    ];

    const first = buildTreePlan(memories, 22, 'stable-user-seed');
    const second = buildTreePlan(memories, 22, 'stable-user-seed');
    expect(first).toEqual(second);
    expect(first.memories.map((leaf) => leaf.memory.id)).toEqual(['earlier', 'later']);
    expect(first.focusTargets.some((target) => target.group === 'year')).toBe(true);
    expect(first.focusTargets.some((target) => target.group === 'season')).toBe(true);
    expect(first.focusTargets.some((target) => target.group === 'month')).toBe(true);
    expect(first.focusTargets.some((target) => target.group === 'event')).toBe(true);
    expect(first.focusTargets.some((target) => target.group === 'memory')).toBe(true);
  });

  it('caps the original vine arrangement at five photographic leaves', () => {
    const plan = buildTreePlan([
      memory('collection', '2023-08-03', {
        imageUrls: ['one.webp', 'two.webp', 'three.webp', 'four.webp', 'five.webp', 'six.webp'],
      }),
    ], 0, 'collection-seed');

    expect(plan.memories).toHaveLength(1);
    expect(plan.memories[0].collectionLeaves).toHaveLength(4);
    expect(plan.memories[0].collectionLeaves.every((point) => point.every(Number.isFinite))).toBe(true);
    expect(plan.memories[0].collectionLeaves.every((point) => (
      Math.hypot(point[0] - plan.memories[0].position[0], point[2] - plan.memories[0].position[2]) >= 0.33
    ))).toBe(true);
  });

  it.each([3, 5, 12, 45, 71])('limits the vine to the available first five photos (%i images)', (photoCount) => {
    const imageUrls = Array.from({ length: photoCount }, (_, index) => `photo-${index}.webp`);
    const plan = buildTreePlan([
      memory('large-collection', '2023-08-03', { imageUrls }),
    ], 0, `collection-count-${photoCount}`);
    const node = plan.memories[0];
    const leafPositions = [node.position, ...node.collectionLeaves];
    const displayedCount = Math.min(photoCount, 5);

    expect(leafPositions).toHaveLength(displayedCount);
    expect(node.collectionLeaves).toHaveLength(displayedCount - 1);
    expect(new Set(leafPositions.map((position) => position.join(','))).size).toBe(displayedCount);
    expect(leafPositions.every((position) => position.every(Number.isFinite))).toBe(true);
  });

  it('filters visible memory records by emotion without changing stored records', () => {
    const memories = [
      memory('happy', '2024-03-01', { emotion: 'Happy' }),
      memory('sad', '2024-04-01', { emotion: 'Sad' }),
    ];
    expect(filterTreeMemories(memories, 'Happy').map((item) => item.id)).toEqual(['happy']);
    expect(filterTreeMemories(memories, 'Sad').map((item) => item.id)).toEqual(['sad']);
    expect(filterTreeMemories(memories, 'All')).toEqual(memories);
    expect(memories).toHaveLength(2);
  });

  it('connects each memory leaf to an emotion-specific twig', () => {
    const memories = [
      memory('happy-branch', '2024-06-15', { eventName: 'Graduation', emotion: 'Happy' }),
      memory('sad-branch', '2024-06-18', { emotion: 'Sad' }),
    ];
    const plan = buildTreePlan(memories, 0, 'emotion-branches');

    for (const item of plan.memories) {
      const branch = plan.branches.find((candidate) => candidate.kind === 'memory' && candidate.memoryId === item.memory.id);
      expect(branch).toBeDefined();
      expect(branch?.emotion).toBe(item.memory.emotion);
      expect(branch?.end).toEqual(item.position);
      expect(branch?.start).not.toEqual(branch?.end);
    }
  });

  it('keeps photo memory placement unique and deterministic for empty, small, and large trees', () => {
    for (const count of [0, 1, 6, 40]) {
      const memories = Array.from({ length: count }, (_, index) => (
        memory(`memory-${index}`, `2024-${String((index % 12) + 1).padStart(2, '0')}-15`)
      ));
      const plan = buildTreePlan(memories, 0, `photo-tree-${count}`);
      const memoryIds = plan.memories.map((leaf) => leaf.memory.id);

      expect(memoryIds).toHaveLength(count);
      expect(new Set(memoryIds).size).toBe(count);
      expect(plan.memories.every((leaf) => leaf.position.every(Number.isFinite))).toBe(true);
      expect(plan.foliage.length).toBeGreaterThan(0);
    }
  });

  it('shows every nearby photo for small trees and caps detailed leaves for large trees', () => {
    for (const count of [0, 1, 6, 40]) {
      const memories = Array.from({ length: count }, (_, index) => (
        memory(`detail-${index}`, `2024-${String((index % 12) + 1).padStart(2, '0')}-15`)
      ));
      const plan = buildTreePlan(memories, 0, `detail-tree-${count}`);
      const origin = plan.memories[0]?.position || [0, 0, 0];
      const selected = selectDetailedMemoryIds(plan.memories, origin, count > 31 ? `detail-${count - 1}` : undefined);

      expect(selected).toHaveLength(Math.min(count, 31));
      expect(new Set(selected).size).toBe(selected.length);
      if (count === 40) expect(selected).toContain('detail-39');
    }
  });

  it('keeps collection photo leaves visible beyond zoom range and the nearby detail limit', () => {
    const collectionMemories = Array.from({ length: 35 }, (_, index) => (
      memory(`collection-${index}`, '2024-06-15', {
        imageUrls: ['cover.webp', 'collection-photo.webp'],
      })
    ));
    const plan = buildTreePlan([
      ...collectionMemories,
      memory('ordinary-memory', '2024-06-15'),
    ], 0, 'persistent-photo-leaves');

    const selected = selectDetailedMemoryIds(plan.memories, [1000, 1000, 1000]);
    expect(selected).toHaveLength(collectionMemories.length);
    expect(new Set(selected)).toEqual(new Set(collectionMemories.map(({ id }) => id)));
  });
});
