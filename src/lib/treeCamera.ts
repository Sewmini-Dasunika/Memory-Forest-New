import * as THREE from 'three';
import type { TreeBranchPlan } from '@/lib/treeModel';

export interface TreeCameraFrame {
  target: THREE.Vector3;
  position: THREE.Vector3;
  distance: number;
}

export interface TreeCameraCollider {
  start: THREE.Vector3;
  end: THREE.Vector3;
  radius: number;
}

export interface TreeCameraBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface TreeCameraClipPlanes {
  near: number;
  far: number;
}

export interface TreeCameraFitOptions {
  viewportWidth: number;
  viewportHeight: number;
  fieldOfView: number;
  topOcclusionPixels?: number;
  padding?: number;
}

export const MAX_TERRAIN_SAFE_POLAR_ANGLE = Math.PI / 2 - 0.03;

export function unionTreeCameraBounds(bounds: readonly THREE.Box3[]): THREE.Box3 {
  return bounds.reduce(
    (combined, item) => combined.union(item),
    new THREE.Box3(),
  );
}

export function createCenteredTreeCameraBounds(
  bounds: THREE.Box3,
  center: THREE.Vector3,
  horizontalPadding = 1.08,
): THREE.Box3 {
  if (bounds.isEmpty()) throw new RangeError('Cannot center an empty tree bounding box.');
  if (!Number.isFinite(horizontalPadding) || horizontalPadding < 1) {
    throw new RangeError('Horizontal camera padding must be at least one.');
  }
  const halfWidth = Math.max(
    Math.abs(bounds.min.x - center.x),
    Math.abs(bounds.max.x - center.x),
  ) * horizontalPadding;
  const halfDepth = Math.max(
    Math.abs(bounds.min.z - center.z),
    Math.abs(bounds.max.z - center.z),
  ) * horizontalPadding;
  return new THREE.Box3(
    new THREE.Vector3(center.x - halfWidth, bounds.min.y, center.z - halfDepth),
    new THREE.Vector3(center.x + halfWidth, bounds.max.y, center.z + halfDepth),
  );
}

export function createTreeCameraBounds(bounds: THREE.Box3, padding: number): TreeCameraBounds {
  if (bounds.isEmpty()) throw new RangeError('Cannot create camera bounds from an empty forest.');
  if (!Number.isFinite(padding) || padding < 0) {
    throw new RangeError('Camera bounds padding must be a non-negative number.');
  }
  return {
    minX: bounds.min.x - padding,
    maxX: bounds.max.x + padding,
    minY: bounds.min.y - padding,
    maxY: bounds.max.y + padding,
    minZ: bounds.min.z - padding,
    maxZ: bounds.max.z + padding,
  };
}

export function calculateTreeCameraMaxDistance(
  bounds: THREE.Box3,
  options: TreeCameraFitOptions,
): number {
  return calculateTreeCameraFrame(bounds, options).distance * 1.12;
}

export function calculateTreeCameraClipPlanes(
  maxDistance: number,
  existingFar = 1000,
): TreeCameraClipPlanes {
  if (!Number.isFinite(maxDistance) || maxDistance <= 0) {
    throw new RangeError('Camera maximum distance must be a positive finite number.');
  }
  return { near: 0.05, far: Math.max(existingFar, maxDistance * 3) };
}

export function constrainCameraAboveTerrain(
  position: THREE.Vector3,
  target: THREE.Vector3,
  groundElevation: (x: number, z: number) => number,
  cameraClearance = 0.35,
  targetClearance = 0.12,
): boolean {
  const previousPositionY = position.y;
  const previousTargetY = target.y;
  position.y = Math.max(position.y, groundElevation(position.x, position.z) + cameraClearance);
  target.y = Math.max(target.y, groundElevation(target.x, target.z) + targetClearance);
  return previousPositionY !== position.y || previousTargetY !== target.y;
}

export function calculateTreeCameraFrame(
  bounds: THREE.Box3,
  {
    viewportWidth,
    viewportHeight,
    fieldOfView,
    topOcclusionPixels = 96,
    padding = 1.12,
  }: TreeCameraFitOptions,
): TreeCameraFrame {
  if (bounds.isEmpty()) throw new RangeError('Cannot frame an empty tree bounding box.');
  if (!Number.isFinite(fieldOfView) || fieldOfView <= 0 || fieldOfView >= 180) {
    throw new RangeError('Camera field of view must be between 0 and 180 degrees.');
  }

  const width = Math.max(1, viewportWidth);
  const height = Math.max(1, viewportHeight);
  const safeTop = THREE.MathUtils.clamp(topOcclusionPixels, 0, height * 0.4);
  const safeHeightRatio = (height - safeTop) / height;
  const verticalTangent = Math.tan(THREE.MathUtils.degToRad(fieldOfView / 2));
  const aspectRatio = width / height;
  const horizontalTangent = verticalTangent * aspectRatio;
  const target = bounds.getCenter(new THREE.Vector3());
  const viewDirection = new THREE.Vector3(0, 0.06, 1).normalize();
  const screenUp = new THREE.Vector3(0, 1, 0)
    .addScaledVector(viewDirection, -viewDirection.y)
    .normalize();
  const screenRight = new THREE.Vector3().crossVectors(screenUp, viewDirection).normalize();
  const verticalLimit = verticalTangent * safeHeightRatio;
  let requiredDistance = 0;
  const corner = new THREE.Vector3();
  for (let index = 0; index < 8; index += 1) {
    corner.set(
      index & 1 ? bounds.max.x : bounds.min.x,
      index & 2 ? bounds.max.y : bounds.min.y,
      index & 4 ? bounds.max.z : bounds.min.z,
    ).sub(target);
    const depth = corner.dot(viewDirection);
    const horizontal = Math.abs(corner.dot(screenRight));
    const vertical = Math.abs(corner.dot(screenUp));
    requiredDistance = Math.max(
      requiredDistance,
      depth + horizontal / horizontalTangent,
      depth + vertical / verticalLimit,
    );
  }
  const distance = Math.max(requiredDistance, 1) * padding;
  target.y += (safeTop / height) * distance * verticalTangent;

  const position = target.clone().addScaledVector(viewDirection, distance);
  return { target, position, distance };
}

export function createTreeCameraColliders(
  height: number,
  branches: TreeBranchPlan[],
  transform = new THREE.Matrix4(),
): TreeCameraCollider[] {
  const scale = transform.getMaxScaleOnAxis();
  const colliders: TreeCameraCollider[] = [];
  const trunkSegments = 8;
  for (let index = 0; index < trunkSegments; index += 1) {
    colliders.push({
      start: new THREE.Vector3(0, (index / trunkSegments) * height, 0).applyMatrix4(transform),
      end: new THREE.Vector3(0, ((index + 1) / trunkSegments) * height, 0).applyMatrix4(transform),
      radius: 0.73 * scale,
    });
  }

  branches.forEach((branch) => {
    if (branch.kind === 'memory' || branch.radius < 0.065) return;
    let start = branchPoint(branch, 0);
    for (let index = 1; index <= 4; index += 1) {
      const end = branchPoint(branch, index / 4);
      colliders.push({
        start: start.clone().applyMatrix4(transform),
        end: end.clone().applyMatrix4(transform),
        radius: branch.radius * scale,
      });
      start = end;
    }
  });

  return colliders;
}

function branchPoint(branch: TreeBranchPlan, amount: number): THREE.Vector3 {
  const inverse = 1 - amount;
  return new THREE.Vector3(
    inverse * inverse * branch.start[0] + 2 * inverse * amount * branch.control[0] + amount * amount * branch.end[0],
    inverse * inverse * branch.start[1] + 2 * inverse * amount * branch.control[1] + amount * amount * branch.end[1],
    inverse * inverse * branch.start[2] + 2 * inverse * amount * branch.control[2] + amount * amount * branch.end[2],
  );
}

export function keepCameraOutsideTree(
  position: THREE.Vector3,
  target: THREE.Vector3,
  colliders: TreeCameraCollider[],
  clearance = 0.16,
): boolean {
  const segment = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const closest = new THREE.Vector3();
  let changed = false;

  for (let pass = 0; pass < 2; pass += 1) {
    for (const collider of colliders) {
      segment.subVectors(collider.end, collider.start);
      const lengthSquared = segment.lengthSq();
      const amount = lengthSquared === 0
        ? 0
        : THREE.MathUtils.clamp(
          offset.subVectors(position, collider.start).dot(segment) / lengthSquared,
          0,
          1,
        );
      closest.copy(collider.start).addScaledVector(segment, amount);
      offset.subVectors(position, closest);
      const minDistance = collider.radius + clearance;
      if (offset.lengthSq() >= minDistance * minDistance) continue;

      if (offset.lengthSq() < 1e-8) {
        offset.subVectors(position, target);
        if (offset.lengthSq() < 1e-8) offset.set(1, 0, 0);
      }
      position.copy(closest).addScaledVector(offset.normalize(), minDistance);
      changed = true;
    }
  }

  return changed;
}

export function clampCameraTarget(target: THREE.Vector3, bounds: TreeCameraBounds): boolean {
  const { x, y, z } = target;
  target.set(
    THREE.MathUtils.clamp(x, bounds.minX, bounds.maxX),
    THREE.MathUtils.clamp(y, bounds.minY, bounds.maxY),
    THREE.MathUtils.clamp(z, bounds.minZ, bounds.maxZ),
  );
  return x !== target.x || y !== target.y || z !== target.z;
}

export function constrainCameraToBounds(
  position: THREE.Vector3,
  target: THREE.Vector3,
  bounds: TreeCameraBounds,
): boolean {
  const previous = target.clone();
  clampCameraTarget(target, bounds);
  const offset = target.clone().sub(previous);
  if (offset.lengthSq() === 0) return false;
  position.add(offset);
  return true;
}
