import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  createBranchNetworkGeometry,
  createDistantForest,
  createForestTerrainGeometry,
  createFoliageInstanceMatrices,
  createGroundDetails,
  createLeafShapeGeometry,
  createLeafVeinGeometry,
  createOrnamentalFoliageInstanceMatrices,
  createPersonalForestTerrainGeometry,
  createTreeBarkMaterial,
  createTreeTrunkGeometry,
  createTreeVisualBounds,
  getOrnamentalTreeBarkColor,
  getOrnamentalFoliageLeafBudget,
  getOrnamentalTreeTargetHeight,
  getForestTerrainElevation,
  getPersonalForestTerrainElevation,
  LOW_POLY_TERRAIN_PALETTE,
  ORNAMENTAL_TREE_BARK_COLORS,
  personalTerrainElevation,
} from '@/lib/treeGeometry';
import type { TreeBranchPlan } from '@/lib/treeModel';
import {
  buildTreePlan,
  FRIEND_TREE_SIZE_MULTIPLIER,
  getFriendTreeScale,
  PERSONAL_TREE_SIZE_MULTIPLIER,
} from '@/lib/treeModel';
import { MEMORY_EMOTION_PALETTE } from '@/lib/treeColors';

describe('procedural tree geometry', () => {
  it('assigns stable ornamental bark colors from the requested natural palette', () => {
    const colors = Array.from({ length: 128 }, (_, index) => (
      getOrnamentalTreeBarkColor(`ornamental-tree-${index}`)
    ));

    expect(ORNAMENTAL_TREE_BARK_COLORS).toEqual([
      '#333533',
      '#6E7271',
      '#A5A9A0',
      '#DFD8C9',
      '#F2EFE9',
      '#3D1E16',
      '#7A3524',
      '#A5633C',
      '#C88A55',
      '#DFC3A5',
      '#2E2822',
      '#4A5D3F',
      '#7D8C6D',
      '#A3B178',
      '#8F7E56',
      '#588B4E',
      '#4B797E',
      '#6D4C5D',
      '#B85A3A',
      '#6E4B32',
    ]);
    expect(colors.every((color) => ORNAMENTAL_TREE_BARK_COLORS.includes(color))).toBe(true);
    expect(new Set(colors)).toEqual(new Set(ORNAMENTAL_TREE_BARK_COLORS));
    expect(colors).toEqual(Array.from({ length: 128 }, (_, index) => (
      getOrnamentalTreeBarkColor(`ornamental-tree-${index}`)
    )));
  });

  it('creates a finite tapered trunk and connected branch geometry', () => {
    const trunk = createTreeTrunkGeometry(5.2);
    const branch: TreeBranchPlan = {
      id: 'branch',
      kind: 'year',
      start: [0, 2, 0],
      control: [0.8, 2.8, 0],
      end: [1.5, 3.2, 0.4],
      radius: 0.08,
    };
    const network = createBranchNetworkGeometry([branch]);

    expect(trunk.getAttribute('position').count).toBeGreaterThan(0);
    expect(trunk.boundingSphere?.radius).toBeGreaterThan(0);
    expect(network.getAttribute('position').count).toBeGreaterThan(0);
    expect(network.index?.count).toBeGreaterThan(0);
    expect(Array.from(network.getAttribute('position').array).every(Number.isFinite)).toBe(true);
    trunk.dispose();
    network.dispose();
  });

  it('creates UV-mapped bark geometry and applies distinct emotional branch tints', () => {
    const branch = (emotion: TreeBranchPlan['emotion']): TreeBranchPlan => ({
      id: `branch-${emotion}`,
      kind: 'memory',
      start: [0, 2, 0],
      control: [0.2, 2.4, 0.1],
      end: [0.5, 2.8, 0.2],
      radius: 0.024,
      emotion,
    });
    const happy = createBranchNetworkGeometry([branch('Happy')]);
    const sad = createBranchNetworkGeometry([branch('Sad')]);
    const originalDocument = globalThis.document;
    vi.stubGlobal('document', undefined);
    const bark = createTreeBarkMaterial(4);
    vi.stubGlobal('document', originalDocument);
    const happyColors = Array.from(happy.getAttribute('color').array);
    const sadColors = Array.from(sad.getAttribute('color').array);

    expect(happy.getAttribute('uv').count).toBe(happy.getAttribute('position').count);
    expect(Array.from(happy.getAttribute('uv').array).every(Number.isFinite)).toBe(true);
    expect(happyColors).not.toEqual(sadColors);
    expect(bark.material.roughness).toBeGreaterThan(0.8);
    expect(bark.material.side).toBe(THREE.DoubleSide);
    expect(bark.material.transparent).toBe(false);
    expect(bark.material.opacity).toBe(1);
    expect(MEMORY_EMOTION_PALETTE).toEqual({
      Normal: { leaf: '#56854B', branch: '#827053' },
      Happy: { leaf: '#E5B83B', branch: '#AD8B42' },
      Sad: { leaf: '#568FC7', branch: '#536D86' },
      Special: { leaf: '#B28AD9', branch: '#9172A6' },
    });

    happy.dispose();
    sad.dispose();
    bark.dispose();
  });

  it('generates repeatable ground details for the same seed', () => {
    const first = createGroundDetails('user-seed', 40);
    const second = createGroundDetails('user-seed', 40);
    expect(first).toEqual(second);
    expect(first.grass).toHaveLength(40);
    expect(first.stones.length).toBeGreaterThan(0);
    expect(first.flowers.length).toBeGreaterThan(0);
    expect(first.moss).toHaveLength(12);
  });

  it('creates continuous terrain and a deterministic distant forest backdrop', () => {
    const terrain = createForestTerrainGeometry('forest-seed', 80, 24);
    const first = createDistantForest('forest-seed', 8);
    const second = createDistantForest('forest-seed', 8);

    expect(terrain.boundingSphere?.radius).toBeGreaterThan(50);
    expect(terrain.getAttribute('color').count).toBe(25 * 25);
    expect(first).toEqual(second);
    expect(first).toHaveLength(8);
    expect(first.every((tree) => tree.crowns.length === 3)).toBe(true);
    terrain.dispose();
  });

  it('creates a deterministic rolling Personal Tree landscape with a flat grounded clearing', () => {
    const terrain = createPersonalForestTerrainGeometry('personal-landscape', 100, 24);
    const positions = terrain.getAttribute('position');
    const center = 12 * 25 + 12;

    expect(personalTerrainElevation(0, 0, 2.4)).toBeCloseTo(0);
    const distantHeight = getPersonalForestTerrainElevation('personal-landscape', 70, 32);
    expect(distantHeight).toBe(getPersonalForestTerrainElevation('personal-landscape', 70, 32));
    expect(distantHeight).not.toBe(getPersonalForestTerrainElevation('another-landscape', 70, 32));
    expect(positions.getY(center)).toBeCloseTo(0);
    expect(Math.abs(positions.getY(0))).toBeGreaterThan(0.1);
    expect(terrain.getAttribute('color').count).toBe(positions.count);
    terrain.dispose();
  });

  it('creates seeded low-poly triangles whose vertices match the shared height sampler', () => {
    const heightAt = (x: number, z: number) => 1.2 + x * 0.018 + Math.sin(z * 0.04) * 0.6;
    const terrain = createPersonalForestTerrainGeometry('triangulated-meadow', 80, 16, heightAt);
    const repeated = createPersonalForestTerrainGeometry('triangulated-meadow', 80, 16, heightAt);
    const positions = terrain.getAttribute('position');
    const repeatedPositions = repeated.getAttribute('position');
    const center = 8 * 17 + 8;
    const nominalX = (8 / 16 - 0.5) * 80;

    expect(LOW_POLY_TERRAIN_PALETTE).toEqual([
      '#416C35',
      '#51843C',
      '#69963F',
      '#7DAA47',
      '#94B84F',
      '#B4C65A',
    ]);
    expect(terrain.index?.count).toBe(16 * 16 * 6);
    expect(Array.from(positions.array)).toEqual(Array.from(repeatedPositions.array));
    expect(positions.getX(center)).not.toBeCloseTo(nominalX, 2);
    for (let index = 0; index < positions.count; index += 1) {
      expect(positions.getY(index)).toBeCloseTo(
        heightAt(positions.getX(index), positions.getZ(index)),
        5,
      );
    }

    terrain.dispose();
    repeated.dispose();
  });

  it('keeps the Social Forest clearing level before rolling into the outer meadow', () => {
    const seed = 'friendship-clearing';
    const center = getForestTerrainElevation(seed, 0, 0);
    const clearing = getForestTerrainElevation(seed, 42, -24);
    const outerHeights = [
      [145, 0],
      [-165, 42],
      [208, -74],
      [-112, -228],
      [238, 128],
    ].map(([x, z]) => getForestTerrainElevation(seed, x, z));

    expect(center).toBeCloseTo(0);
    expect(clearing).toBeCloseTo(center);
    expect(Math.max(...outerHeights) - Math.min(...outerHeights)).toBeGreaterThan(1);
  });

  it('darkens terrain around tree zones while leaving open ground lighter', () => {
    const terrain = createPersonalForestTerrainGeometry(
      'tree-shade-ground',
      120,
      60,
      () => 0,
      [{ x: 0, z: 0, radius: 20 }],
    );
    const colors = terrain.getAttribute('color');
    const center = 30 * 61 + 30;
    const openGround = 30 * 61 + 55;
    const luminance = (index: number) => (
      colors.getX(index) * 0.2126
      + colors.getY(index) * 0.7152
      + colors.getZ(index) * 0.0722
    );

    expect(luminance(center)).toBeLessThan(luminance(openGround));
    terrain.dispose();
  });

  it('adds varied elevation across the Social Forest ground', () => {
    const seed = 'uneven-social-forest';
    const samples = [
      [145, 20],
      [-154, 142],
      [208, -118],
      [-192, -215],
      [225, 175],
    ] as const;
    const heights = samples.map(([x, z]) => getForestTerrainElevation(seed, x, z));

    expect(new Set(heights.map((height) => height.toFixed(3)).values()).size).toBe(samples.length);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(1);
  });

  it('creates pointed, curved leaf surfaces with bounded UVs and a shallow ridge', () => {
    const leaf = createLeafShapeGeometry();
    const lowDetailLeaf = createLeafShapeGeometry(4, 2);
    const positions = leaf.getAttribute('position');
    const uvs = leaf.getAttribute('uv');
    const depths = Array.from({ length: positions.count }, (_, index) => positions.getZ(index));
    const faceVertexCount = (24 + 1) * (12 + 1);

    expect(lowDetailLeaf.getAttribute('position').count).toBeLessThan(positions.count);
    expect(lowDetailLeaf.groups).toHaveLength(3);
    expect(() => createLeafShapeGeometry(0, 3)).toThrow(RangeError);
    expect(leaf.groups).toHaveLength(3);
    expect(uvs.count).toBe(positions.count);
    expect(Array.from(uvs.array).every((value) => value >= 0 && value <= 1)).toBe(true);
    expect(uvs.getX(0)).toBeCloseTo(0);
    expect(uvs.getX(faceVertexCount)).toBeCloseTo(1);
    expect(uvs.getX(faceVertexCount + 12)).toBeCloseTo(0);
    expect(leaf.boundingBox?.min.y).toBeCloseTo(0);
    expect(leaf.boundingBox?.max.y).toBeCloseTo(1);
    expect(leaf.boundingBox?.min.x).toBeLessThan(-0.4);
    expect(leaf.boundingBox?.max.x).toBeGreaterThan(0.4);
    expect(positions.getX(6)).toBeCloseTo(0);
    expect(positions.getX(24 * 13 + 6)).toBeCloseTo(0);
    expect(Math.max(...depths)).toBeGreaterThan(0.03);
    expect(Math.min(...depths)).toBeLessThan(-0.002);
    expect(Math.max(...depths) - Math.min(...depths)).toBeLessThan(0.05);
    leaf.dispose();
    lowDetailLeaf.dispose();
  });

  it('fills ornamental tree foliage across the mid and upper canopy', () => {
    for (let index = 0; index < 4; index += 1) {
      const seed = `dense-canopy-test:ornamental-tree:${index}`;
      const plan = buildTreePlan([], 0, seed);
      const foliage = createOrnamentalFoliageInstanceMatrices(plan, seed);
      const leafHeights = foliage.map((matrix) => matrix.elements[13]);
      const midUpperLeaves = leafHeights.filter((height) => (
        height >= plan.height * 0.25 && height <= plan.height * 1.08
      ));

      expect(foliage.length).toBeGreaterThanOrEqual(1400);
      expect(midUpperLeaves.length).toBeGreaterThan(900);
      expect(Math.min(...leafHeights)).toBeLessThan(plan.height * 0.3);
      expect(Math.max(...leafHeights)).toBeGreaterThan(plan.height * 0.9);
    }
  });

  it('keeps ornamental foliage dense at all camera LOD distances', () => {
    expect(getOrnamentalFoliageLeafBudget(0)).toBe(1300);
    expect(getOrnamentalFoliageLeafBudget(119.99)).toBe(1300);
    expect(getOrnamentalFoliageLeafBudget(120)).toBe(900);
    expect(getOrnamentalFoliageLeafBudget(259.99)).toBe(900);
    expect(getOrnamentalFoliageLeafBudget(260)).toBe(560);
    expect(() => getOrnamentalFoliageLeafBudget(-1)).toThrow(RangeError);
  });

  it('sizes ornamental trees from actual functional-tree bounds', () => {
    const ownerPlan = buildTreePlan([], 20, 'measured-owner-tree');
    const friendPlan = buildTreePlan([], 0, 'measured-friend-tree');
    const ownerBounds = createTreeVisualBounds(ownerPlan, 41);
    const friendBounds = createTreeVisualBounds(friendPlan, 73);
    const ownerPlanHeight = ownerBounds.getSize(new THREE.Vector3()).y;
    const friendPlanHeight = friendBounds.getSize(new THREE.Vector3()).y;
    const ownerWorldHeight = ownerPlanHeight * PERSONAL_TREE_SIZE_MULTIPLIER;
    const friendWorldHeight = friendPlanHeight
      * getFriendTreeScale(ownerPlanHeight, friendPlanHeight)
      * FRIEND_TREE_SIZE_MULTIPLIER;
    const ornamentalHeights = [0, 0.5, 1].map((variation) => (
      getOrnamentalTreeTargetHeight(ownerWorldHeight, variation)
    ));

    expect(ownerWorldHeight).toBeGreaterThan(friendWorldHeight);
    expect(ornamentalHeights[0] / ownerWorldHeight).toBeCloseTo(0.6);
    expect(ornamentalHeights[2] / ownerWorldHeight).toBeCloseTo(0.7);
    expect(Math.max(...ornamentalHeights)).toBeLessThan(friendWorldHeight);
    expect(() => getOrnamentalTreeTargetHeight(0, 0.5)).toThrow(RangeError);
  });

  it('adds lightweight instanced vein geometry for the decorative foliage', () => {
    const veins = createLeafVeinGeometry();
    const positions = veins.getAttribute('position');

    expect(positions.count).toBeGreaterThan(80);
    expect(veins.index?.count).toBeGreaterThan(0);
    expect(Array.from(positions.array).every(Number.isFinite)).toBe(true);
    expect(veins.boundingBox?.max.y).toBeGreaterThan(0.95);
    expect(veins.boundingBox?.max.y).toBeLessThan(1);
    veins.dispose();
  });

  it('uses the rendered foliage transforms and photo leaves in tree camera bounds', () => {
    const plan = buildTreePlan([], 0, 'foliage-bounds');
    const matrices = createFoliageInstanceMatrices(plan.foliage, 712);
    const repeatedMatrices = createFoliageInstanceMatrices(plan.foliage, 712);
    const bounds = createTreeVisualBounds(plan, 712, matrices);

    expect(matrices).toHaveLength(plan.foliage.length);
    expect(matrices.map((matrix) => matrix.elements)).toEqual(repeatedMatrices.map((matrix) => matrix.elements));
    for (const matrix of matrices) {
      expect(matrix.elements.every(Number.isFinite)).toBe(true);
    }
    expect(bounds.min.y).toBeLessThan(0);
    expect(bounds.max.y).toBeGreaterThan(plan.height * 0.9);
  });
});
