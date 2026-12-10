export const MEMORY_LEAF_PRESENTATION = {
  primary: { width: 0.19, height: 0.27, depth: 0.7 },
  collection: { width: 0.247, height: 0.351, depth: 0.7 },
  hoverScale: 1.035,
} as const;

export function getMemoryGrowthScale(progress: number): number {
  const clampedProgress = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  return 0.06 + (1 - Math.pow(1 - clampedProgress, 3)) * 0.94;
}

export function getMemoryLeafWorldSize(compact = false): [number, number] {
  const size = compact ? MEMORY_LEAF_PRESENTATION.collection : MEMORY_LEAF_PRESENTATION.primary;
  return [size.width, size.height];
}

export function getMemoryLeafRotation(
  position: [number, number, number],
  memoryId: string,
  collectionIndex = 0,
): [number, number, number] {
  let hash = 2166136261;
  for (let index = 0; index < memoryId.length; index += 1) {
    hash = Math.imul(hash ^ memoryId.charCodeAt(index), 16777619);
  }
  const variation = (hash >>> (collectionIndex % 16)) & 255;
  const radialAngle = Math.atan2(position[0], position[2]);
  return [
    -0.12 + (variation / 255 - 0.5) * 0.28,
    radialAngle + (variation / 255 - 0.5) * 0.2,
    (variation / 255 - 0.5) * 0.48,
  ];
}

export function isMemoryLeafClick(
  start: { x: number; y: number } | null,
  end: { x: number; y: number },
): boolean {
  return start === null || Math.hypot(end.x - start.x, end.y - start.y) <= 6;
}
