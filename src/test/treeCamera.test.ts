import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Memory } from '@/types/memory';
import {
  getMemoryGrowthScale,
  getMemoryLeafRotation,
  getMemoryLeafWorldSize,
  isMemoryLeafClick,
  MEMORY_LEAF_PRESENTATION,
} from '@/lib/memoryLeafSizing';
import {
  calculateTreeCameraClipPlanes,
  calculateTreeCameraFrame,
  calculateTreeCameraMaxDistance,
  clampCameraTarget,
  constrainCameraAboveTerrain,
  constrainCameraToBounds,
  createCenteredTreeCameraBounds,
  createTreeCameraColliders,
  createTreeCameraBounds,
  keepCameraOutsideTree,
  MAX_TERRAIN_SAFE_POLAR_ANGLE,
  unionTreeCameraBounds,
} from '@/lib/treeCamera';
import {
  createLeafShapeGeometry,
  createTreeVisualBounds,
  getPersonalForestTerrainElevation,
} from '@/lib/treeGeometry';
import { buildTreePlan } from '@/lib/treeModel';

describe('tree camera framing and rendered leaf sizing', () => {
  it('keeps the initial overview centered on the owner while containing every memory tree', () => {
    const memoryTrees = new THREE.Box3(
      new THREE.Vector3(-48, -1, -22),
      new THREE.Vector3(36, 18, 54),
    );
    const owner = new THREE.Vector3(0, 4, 0);
    const overview = createCenteredTreeCameraBounds(memoryTrees, owner);
    const center = overview.getCenter(new THREE.Vector3());

    expect(center.x).toBeCloseTo(owner.x);
    expect(center.z).toBeCloseTo(owner.z);
    expect(overview.min.x).toBeLessThanOrEqual(memoryTrees.min.x);
    expect(overview.max.x).toBeGreaterThanOrEqual(memoryTrees.max.x);
    expect(overview.min.z).toBeLessThanOrEqual(memoryTrees.min.z);
    expect(overview.max.z).toBeGreaterThanOrEqual(memoryTrees.max.z);
    expect(overview.min.y).toBe(memoryTrees.min.y);
    expect(overview.max.y).toBe(memoryTrees.max.y);
  });

  it('calculates maximum zoom from navigable bounds and viewport proportions', () => {
    const tree = new THREE.Box3(new THREE.Vector3(-50, -1, -2), new THREE.Vector3(50, 17, 3));
    const landscape = calculateTreeCameraMaxDistance(tree, {
      viewportWidth: 1200,
      viewportHeight: 700,
      fieldOfView: 38,
      padding: 1.1,
    });
    const portrait = calculateTreeCameraMaxDistance(tree, {
      viewportWidth: 500,
      viewportHeight: 900,
      fieldOfView: 38,
      padding: 1.1,
    });

    expect(landscape).toBeGreaterThan(0);
    expect(portrait).toBeGreaterThan(landscape);
  });

  it('fits meaningful trees and groves without including oversized background terrain', () => {
    const tree = new THREE.Box3(new THREE.Vector3(-4, -1, -4), new THREE.Vector3(4, 18, 4));
    const grove = new THREE.Box3(new THREE.Vector3(22, -1, 18), new THREE.Vector3(31, 15, 27));
    const backgroundTerrain = new THREE.Box3(
      new THREE.Vector3(-500, -2, -500),
      new THREE.Vector3(500, 2, 500),
    );
    const navigable = unionTreeCameraBounds([tree, grove]);
    const withTerrain = unionTreeCameraBounds([tree, grove, backgroundTerrain]);
    const options = { viewportWidth: 1000, viewportHeight: 700, fieldOfView: 38 };

    expect(navigable.containsBox(tree)).toBe(true);
    expect(navigable.containsBox(grove)).toBe(true);
    expect(calculateTreeCameraMaxDistance(navigable, options))
      .toBeLessThan(calculateTreeCameraMaxDistance(withTerrain, options));
  });

  it('derives world pan bounds from all tree and relationship grove bounds', () => {
    const trees = [
      new THREE.Box3(new THREE.Vector3(-5, 0, -4), new THREE.Vector3(3, 18, 5)),
      new THREE.Box3(new THREE.Vector3(20, 0, 14), new THREE.Vector3(26, 13, 20)),
    ];
    const groves = [
      new THREE.Box3(new THREE.Vector3(-30, -0.2, 10), new THREE.Vector3(-24, 5, 16)),
      new THREE.Box3(new THREE.Vector3(34, -0.2, -20), new THREE.Vector3(40, 5, -14)),
    ];
    const bounds = createTreeCameraBounds(unionTreeCameraBounds([...trees, ...groves]), 8);

    expect(bounds.minX).toBeLessThan(groves[0].min.x);
    expect(bounds.maxX).toBeGreaterThan(groves[1].max.x);
    expect(bounds.minZ).toBeLessThan(groves[1].min.z);
    expect(bounds.maxZ).toBeGreaterThan(groves[0].max.z);
  });

  it('keeps camera and target together while allowing horizontal travel within world bounds', () => {
    const bounds = {
      minX: -50, maxX: 50, minY: -10, maxY: 40, minZ: -50, maxZ: 50,
    };
    const position = new THREE.Vector3(0, 8, 12);
    const target = new THREE.Vector3(0, 4, 0);
    const cameraOffset = position.clone().sub(target);
    const nextTarget = new THREE.Vector3(32, 4, -24);
    position.add(nextTarget.clone().sub(target));
    target.copy(nextTarget);

    expect(constrainCameraToBounds(position, target, bounds)).toBe(false);
    expect(target.x).toBe(32);
    expect(target.z).toBe(-24);
    expect(position.clone().sub(target).toArray()).toEqual(cameraOffset.toArray());

    const unclampedOffset = position.clone().sub(target);
    const panBeyondBounds = new THREE.Vector3(70, 4, -24);
    position.add(panBeyondBounds.clone().sub(target));
    target.copy(panBeyondBounds);
    expect(constrainCameraToBounds(position, target, bounds)).toBe(true);
    expect(target.x).toBe(50);
    expect(position.clone().sub(target).toArray()).toEqual(unclampedOffset.toArray());
  });

  it('preserves horizontal movement while raising both camera and target above terrain', () => {
    const position = new THREE.Vector3(18, -1, -12);
    const target = new THREE.Vector3(14, -2, -10);
    const horizontal = [position.x, position.z, target.x, target.z];

    expect(constrainCameraAboveTerrain(position, target, () => 0.3)).toBe(true);
    expect([position.x, position.z, target.x, target.z]).toEqual(horizontal);
    expect(position.y).toBeCloseTo(0.65);
    expect(target.y).toBeGreaterThanOrEqual(0.42);
  });

  it('keeps near clipping close and extends far clipping with the navigable forest', () => {
    expect(calculateTreeCameraClipPlanes(20)).toEqual({ near: 0.05, far: 1000 });
    expect(calculateTreeCameraClipPlanes(500, 1200)).toEqual({ near: 0.05, far: 1500 });
  });

  it('keeps orbit at or above the terrain while allowing a near-ground, full-circle view', () => {
    const target = new THREE.Vector3(0, 0.12, 0);
    const distance = 8;

    expect(MAX_TERRAIN_SAFE_POLAR_ANGLE).toBeLessThan(Math.PI / 2);
    expect(MAX_TERRAIN_SAFE_POLAR_ANGLE).toBeGreaterThan(1.5);
    for (let azimuth = 0; azimuth <= Math.PI * 2; azimuth += Math.PI / 4) {
      const position = new THREE.Vector3(
        target.x + Math.sin(MAX_TERRAIN_SAFE_POLAR_ANGLE) * Math.sin(azimuth) * distance,
        target.y + Math.cos(MAX_TERRAIN_SAFE_POLAR_ANGLE) * distance,
        target.z + Math.sin(MAX_TERRAIN_SAFE_POLAR_ANGLE) * Math.cos(azimuth) * distance,
      );
      expect(position.y).toBeGreaterThan(target.y);
      expect(position.y).toBeGreaterThanOrEqual(0.35);
    }
  });

  it('raises a camera and target panned below uneven terrain', () => {
    const elevation = (x: number, z: number) => 0.2 + Math.sin(x + z) * 0.1;
    const position = new THREE.Vector3(2, -4, 1);
    const target = new THREE.Vector3(-3, -2, 4);

    expect(constrainCameraAboveTerrain(position, target, elevation)).toBe(true);
    expect(position.y).toBeGreaterThanOrEqual(elevation(position.x, position.z) + 0.35);
    expect(target.y).toBeGreaterThanOrEqual(elevation(target.x, target.z) + 0.12);
  });

  it('uses the rolling Personal Tree terrain height for camera constraints', () => {
    const position = new THREE.Vector3(85, -8, 41);
    const target = new THREE.Vector3(76, -6, 32);
    const horizontal = [position.x, position.z, target.x, target.z];

    expect(constrainCameraAboveTerrain(
      position,
      target,
      (x, z) => getPersonalForestTerrainElevation('camera-landscape', x, z),
    )).toBe(true);
    expect([position.x, position.z, target.x, target.z]).toEqual(horizontal);
    expect(position.y).toBeGreaterThanOrEqual(
      getPersonalForestTerrainElevation('camera-landscape', position.x, position.z) + 0.35,
    );
    expect(target.y).toBeGreaterThanOrEqual(
      getPersonalForestTerrainElevation('camera-landscape', target.x, target.z) + 0.12,
    );
  });

  it('prevents dolly movement from placing the camera beneath terrain', () => {
    const target = new THREE.Vector3(0, 0.2, 0);
    const position = new THREE.Vector3(0, -0.5, 0);

    expect(constrainCameraAboveTerrain(position, target, () => 0)).toBe(true);
    expect(position.y).toBeGreaterThanOrEqual(0.35);
    expect(target.y).toBeGreaterThanOrEqual(0.2);
  });

  it('keeps every automatic transition frame above terrain', () => {
    const elevation = (x: number, z: number) => 0.3 * Math.sin(x * 0.7) * Math.cos(z * 0.6);
    const startPosition = new THREE.Vector3(-8, 3, 0);
    const endPosition = new THREE.Vector3(8, 3, 0);
    const startTarget = new THREE.Vector3(-4, 1, 0);
    const endTarget = new THREE.Vector3(4, 1, 0);

    for (let step = 0; step <= 20; step += 1) {
      const progress = step / 20;
      const position = startPosition.clone().lerp(endPosition, progress);
      const target = startTarget.clone().lerp(endTarget, progress);
      constrainCameraAboveTerrain(position, target, elevation);
      expect(position.y).toBeGreaterThanOrEqual(elevation(position.x, position.z) + 0.35);
      expect(target.y).toBeGreaterThanOrEqual(elevation(target.x, target.z) + 0.12);
    }
  });

  it('does not clamp valid above-ground exploration', () => {
    const target = new THREE.Vector3(2, 0.5, -3);
    const polarAngle = Math.PI / 2 - 0.1;
    const position = new THREE.Vector3(
      target.x + Math.sin(polarAngle) * 5,
      target.y + Math.cos(polarAngle) * 5,
      target.z,
    );

    expect(constrainCameraAboveTerrain(position, target, () => 0)).toBe(false);
    expect(position.y).toBeGreaterThan(0.35);
  });

  it('keeps the free-explore camera outside major tree geometry and within world bounds', () => {
    const plan = buildTreePlan([], 0, 'camera-collision');
    const colliders = createTreeCameraColliders(plan.height, [
      {
        id: 'test-major-branch',
        kind: 'scaffold',
        start: [3, 2, 3],
        control: [4, 2, 3],
        end: [5, 2, 3],
        radius: 0.2,
      },
    ]);
    const cameraPosition = new THREE.Vector3(0, plan.height / 2, 0);
    const cameraTarget = new THREE.Vector3(0, plan.height / 2, 5);
    expect(keepCameraOutsideTree(cameraPosition, cameraTarget, colliders)).toBe(true);
    const trunkAxisPoint = new THREE.Vector3(
      0,
      THREE.MathUtils.clamp(cameraPosition.y, 0, plan.height),
      0,
    );
    expect(cameraPosition.distanceTo(trunkAxisPoint)).toBeGreaterThan(0.88);

    cameraPosition.set(4, 2, 3);
    cameraTarget.set(4, 2, 7);
    expect(keepCameraOutsideTree(cameraPosition, cameraTarget, colliders)).toBe(true);
    expect(cameraPosition.distanceTo(new THREE.Vector3(4, 2, 3))).toBeGreaterThan(0.35);

    const bounds = { minX: -10, maxX: 10, minY: -2, maxY: 20, minZ: -10, maxZ: 10 };
    cameraTarget.set(30, 30, -30);
    expect(clampCameraTarget(cameraTarget, bounds)).toBe(true);
    expect(cameraTarget.toArray()).toEqual([10, 20, -10]);
    expect(clampCameraTarget(cameraTarget, bounds)).toBe(false);
  });

  it('frames the measured trunk, roots, branches, and canopy within the safe viewport', () => {
    const plan = buildTreePlan([], 0, 'camera-test');
    const bounds = createTreeVisualBounds(plan);
    const center = bounds.getCenter(new THREE.Vector3());
    const frame = calculateTreeCameraFrame(bounds, {
      viewportWidth: 960,
      viewportHeight: 640,
      fieldOfView: 37,
      topOcclusionPixels: 104,
    });

    expect(bounds.min.y).toBeLessThan(0);
    expect(bounds.max.y).toBeGreaterThan(plan.height * 0.85);
    expect(frame.target.x).toBeCloseTo(center.x);
    expect(frame.target.z).toBeCloseTo(center.z);
    expect(frame.target.y).toBeGreaterThan(center.y);
    expect(frame.position.distanceTo(frame.target)).toBeCloseTo(frame.distance);

    const portraitFrame = calculateTreeCameraFrame(bounds, {
      viewportWidth: 400,
      viewportHeight: 800,
      fieldOfView: 37,
      topOcclusionPixels: 104,
    });
    const portraitCamera = new THREE.PerspectiveCamera(37, 400 / 800, 0.1, 200);
    portraitCamera.position.copy(portraitFrame.position);
    portraitCamera.lookAt(portraitFrame.target);
    portraitCamera.updateProjectionMatrix();
    portraitCamera.updateMatrixWorld();
    const portraitCorners = Array.from({ length: 8 }, (_, index) => new THREE.Vector3(
      index & 1 ? bounds.max.x : bounds.min.x,
      index & 2 ? bounds.max.y : bounds.min.y,
      index & 4 ? bounds.max.z : bounds.min.z,
    ).project(portraitCamera));
    expect(Math.max(...portraitCorners.map((point) => point.x))).toBeLessThan(1);
    expect(Math.min(...portraitCorners.map((point) => point.x))).toBeGreaterThan(-1);
    expect(Math.max(...portraitCorners.map((point) => point.y))).toBeLessThan(1 - (2 * 104) / 800);
    expect(Math.min(...portraitCorners.map((point) => point.y))).toBeGreaterThan(-1);
  });

  it('uses the available viewport efficiently while keeping every tree bound inside the safe area', () => {
    const bounds = createTreeVisualBounds(buildTreePlan([], 0, 'safe-frame'));
    const viewport = { width: 960, height: 640, top: 104 };
    const frame = calculateTreeCameraFrame(bounds, {
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      fieldOfView: 37,
      topOcclusionPixels: viewport.top,
      padding: 1.25,
    });
    const camera = new THREE.PerspectiveCamera(37, viewport.width / viewport.height, 0.1, 200);
    camera.position.copy(frame.position);
    camera.lookAt(frame.target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const projected = new THREE.Vector3();
    const corners = [];
    for (let index = 0; index < 8; index += 1) {
      projected.set(
        index & 1 ? bounds.max.x : bounds.min.x,
        index & 2 ? bounds.max.y : bounds.min.y,
        index & 4 ? bounds.max.z : bounds.min.z,
      ).project(camera);
      corners.push(projected.clone());
    }

    const topLimit = 1 - (2 * viewport.top) / viewport.height;
    const minY = Math.min(...corners.map((point) => point.y));
    const maxY = Math.max(...corners.map((point) => point.y));
    const usedHeight = (maxY - minY) / (2 * (1 - viewport.top / viewport.height));
    expect(Math.max(...corners.map((point) => point.x))).toBeLessThan(1);
    expect(Math.min(...corners.map((point) => point.x))).toBeGreaterThan(-1);
    expect(maxY).toBeLessThan(topLimit);
    expect(minY).toBeGreaterThan(-1);
    expect(usedHeight).toBeGreaterThanOrEqual(0.7);
    expect(usedHeight).toBeLessThanOrEqual(0.82);
  });

  it('sizes collection photo leaves 1.2 to 1.4 times the primary photo leaf', () => {
    const [width, height] = getMemoryLeafWorldSize();
    const photoFrameDiagonal = Math.hypot(width, height);
    const largestDecorativeLeaf = 0.18;
    const relativeSize = photoFrameDiagonal / largestDecorativeLeaf;
    const [collectionWidth, collectionHeight] = getMemoryLeafWorldSize(true);

    expect(relativeSize).toBeGreaterThanOrEqual(1.5);
    expect(relativeSize).toBeLessThanOrEqual(2);
    expect(collectionWidth / width).toBeGreaterThanOrEqual(1.2);
    expect(collectionWidth / width).toBeLessThanOrEqual(1.4);
    expect(collectionHeight / height).toBeGreaterThanOrEqual(1.2);
    expect(collectionHeight / height).toBeLessThanOrEqual(1.4);
    expect(MEMORY_LEAF_PRESENTATION.hoverScale).toBeLessThanOrEqual(1.05);
    expect(isMemoryLeafClick({ x: 10, y: 10 }, { x: 13, y: 13 })).toBe(true);
    expect(isMemoryLeafClick({ x: 10, y: 10 }, { x: 20, y: 20 })).toBe(false);
    expect(isMemoryLeafClick(null, { x: 0, y: 0 })).toBe(true);
  });

  it('scales new memory leaves and branches from a visible bud to full growth', () => {
    expect(getMemoryGrowthScale(-1)).toBeCloseTo(0.06);
    expect(getMemoryGrowthScale(0)).toBeCloseTo(0.06);
    expect(getMemoryGrowthScale(0.5)).toBeGreaterThan(0.85);
    expect(getMemoryGrowthScale(1)).toBe(1);
    expect(getMemoryGrowthScale(2)).toBe(1);
  });

  it('includes photo and collection leaf silhouettes in the fitted tree bounds', () => {
    const memory: Memory = {
      id: 'camera-photo',
      imageUrl: 'owner/camera-photo/cover.webp',
      imageUrls: ['owner/camera-photo/cover.webp', 'owner/camera-photo/second.webp'],
      isCollection: true,
      description: 'Camera bounds fixture',
      emotion: 'Normal',
      timestamp: new Date('2024-06-15T12:00:00'),
      memoryDate: '2024-06-15',
    };
    const plan = buildTreePlan([memory], 0, 'photo-bounds-test');
    const node = plan.memories[0];
    const bounds = createTreeVisualBounds(plan);
    const geometry = createLeafShapeGeometry();
    geometry.computeBoundingBox();
    const leafBounds = geometry.boundingBox;

    expect(leafBounds).not.toBeNull();
    if (!leafBounds) return;
    const photoPositions = [node.position, ...node.collectionLeaves];
    photoPositions.forEach((position, index) => {
      const [width, height] = getMemoryLeafWorldSize(index > 0);
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(...position),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...getMemoryLeafRotation(position, memory.id, index))),
        new THREE.Vector3(width, height, MEMORY_LEAF_PRESENTATION.primary.depth),
      );
      const silhouette = leafBounds.clone().applyMatrix4(matrix);
      expect(bounds.containsBox(silhouette)).toBe(true);
    });
    geometry.dispose();
  });
});
