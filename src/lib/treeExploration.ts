import * as THREE from 'three';
import type { TreeBranchPlan, TreePoint } from '@/lib/treeModel';

export type ExplorationMode = 'orbit' | 'walk' | 'fly' | 'branch';

export interface BranchTreeTransform {
  x: number;
  y: number;
  z: number;
  rotation: number;
  scale: number;
}

export interface BranchNavigationTarget extends TreeBranchPlan {
  id: string;
  treeId: string;
  label: string;
  parentTargetId?: string;
  childTargetIds: string[];
  associatedMemoryIds: string[];
}

export interface ExplorationBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface TreeTrunkCollider {
  x: number;
  z: number;
  baseY: number;
  topY: number;
  radius: number;
}

function transformPoint(point: TreePoint, transform?: BranchTreeTransform): TreePoint {
  if (!transform) return [...point];
  const scaledX = point[0] * transform.scale;
  const scaledZ = point[2] * transform.scale;
  const cosine = Math.cos(transform.rotation);
  const sine = Math.sin(transform.rotation);
  return [
    transform.x + scaledX * cosine + scaledZ * sine,
    transform.y + point[1] * transform.scale,
    transform.z - scaledX * sine + scaledZ * cosine,
  ];
}

export function buildBranchNavigationTargets(
  treeId: string,
  branches: TreeBranchPlan[],
  transform?: BranchTreeTransform,
): BranchNavigationTarget[] {
  const childrenByParent = new Map<string, string[]>();
  const branchById = new Map(branches.map((branch) => [branch.id, branch]));
  const targetId = (branchId: string) => `${treeId}::${branchId}`;

  branches.forEach((branch) => {
    if (!branch.parentId || !branchById.has(branch.parentId)) return;
    const children = childrenByParent.get(branch.parentId) || [];
    children.push(branch.id);
    childrenByParent.set(branch.parentId, children);
  });

  const getDescendantMemoryIds = (branchId: string, visited = new Set<string>()): string[] => {
    if (visited.has(branchId)) return [];
    visited.add(branchId);
    const branch = branchById.get(branchId);
    const descendants = (childrenByParent.get(branchId) || [])
      .flatMap((childId) => getDescendantMemoryIds(childId, visited));
    return [...new Set([...(branch?.memoryId ? [branch.memoryId] : []), ...descendants])];
  };

  return branches.map((branch) => ({
    ...branch,
    id: targetId(branch.id),
    treeId,
    label: `${branch.kind} · ${branch.id}`,
    start: transformPoint(branch.start, transform),
    control: transformPoint(branch.control, transform),
    end: transformPoint(branch.end, transform),
    parentTargetId: branch.parentId && branchById.has(branch.parentId)
      ? targetId(branch.parentId)
      : undefined,
    childTargetIds: (childrenByParent.get(branch.id) || []).map(targetId),
    associatedMemoryIds: getDescendantMemoryIds(branch.id),
  }));
}

export function sampleBranchTraversal(
  branch: Pick<TreeBranchPlan, 'start' | 'control' | 'end'>,
  progress: number,
): { position: THREE.Vector3; tangent: THREE.Vector3 } {
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(...branch.start),
    new THREE.Vector3(...branch.control),
    new THREE.Vector3(...branch.end),
  );
  const amount = THREE.MathUtils.clamp(progress, 0, 1);
  return {
    position: curve.getPointAt(amount),
    tangent: curve.getTangentAt(amount).normalize(),
  };
}

function isInsideTrunk(
  position: THREE.Vector3,
  collider: TreeTrunkCollider,
): boolean {
  if (position.y < collider.baseY || position.y > collider.topY) return false;
  const dx = position.x - collider.x;
  const dz = position.z - collider.z;
  return dx * dx + dz * dz < collider.radius * collider.radius;
}

export function constrainExplorationPosition(
  previous: THREE.Vector3,
  proposed: THREE.Vector3,
  bounds: ExplorationBounds,
  colliders: TreeTrunkCollider[],
): THREE.Vector3 {
  const candidate = new THREE.Vector3(
    THREE.MathUtils.clamp(proposed.x, bounds.minX, bounds.maxX),
    THREE.MathUtils.clamp(proposed.y, bounds.minY, bounds.maxY),
    THREE.MathUtils.clamp(proposed.z, bounds.minZ, bounds.maxZ),
  );
  const blocked = (position: THREE.Vector3) => colliders.some((collider) => isInsideTrunk(position, collider));
  if (!blocked(candidate)) return candidate;

  const xOnly = candidate.clone();
  xOnly.z = previous.z;
  if (!blocked(xOnly)) return xOnly;

  const zOnly = candidate.clone();
  zOnly.x = previous.x;
  if (!blocked(zOnly)) return zOnly;

  return previous.clone();
}
