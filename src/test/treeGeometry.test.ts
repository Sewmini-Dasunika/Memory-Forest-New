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
  getPersonalForestTerrainElevation,
  ORNAMENTAL_TREE_BARK_COLORS,
  personalTerrainElevation,
} from '@/lib/treeGeometry';
import type { TreeBranchPlan } from '@/lib/treeModel';
import { buildTreePlan } from '@/lib/treeModel';
import { MEMORY_EMOTION_PALETTE } from '@/lib/treeColors';

describe('procedural tree geometry', () => {
  it('assigns stable ornamental bark colors from the requested natural palette', () => {
    const colors = Array.from({ length: 128 }, (_, index) => (
      getOrnamentalTreeBarkColor(`ornamental-tree-${index}`)
    ));

    expect(ORNAMENTAL_TREE_BARK_COLORS).toEqual([
      '#166821',
      '#2C8B29',
      '#679B31',
      '#9EB444',
      '#83B44B',
      '#5F9950',
      '#E6E6E6',
      '#5C3419',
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

  it('creates pointed, curved leaf surfaces with bounded UVs and a shallow ridge', () => {
    const leaf = createLeafShapeGeometry();
    const lowDetailLeaf = createLeafShapeGeometry(4, 2);
    const positions = leaf.getAttribute('position');
    const uvs = leaf.getAttribute('uv');
    const depths = Array.from({ length: positions.count }, (_, index) => positions.getZ(index));

    expect(lowDetailLeaf.getAttribute('position').count).toBeLessThan(positions.count);
    expect(lowDetailLeaf.groups).toHaveLength(3);
    expect(() => createLeafShapeGeometry(0, 3)).toThrow(RangeError);
    expect(leaf.groups).toHaveLength(3);
    expect(uvs.count).toBe(positions.count);
    expect(Array.from(uvs.array).every((value) => value >= 0 && value <= 1)).toBe(true);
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

      expect(foliage.length).toBeGreaterThanOrEqual(900);
      expect(midUpperLeaves.length).toBeGreaterThan(450);
      expect(Math.min(...leafHeights)).toBeLessThan(plan.height * 0.3);
      expect(Math.max(...leafHeights)).toBeGreaterThan(plan.height * 0.9);
    }
  });

  it('keeps ornamental foliage dense at all camera LOD distances', () => {
    expect(getOrnamentalFoliageLeafBudget(0)).toBe(900);
    expect(getOrnamentalFoliageLeafBudget(119.99)).toBe(900);
    expect(getOrnamentalFoliageLeafBudget(120)).toBe(720);
    expect(getOrnamentalFoliageLeafBudget(259.99)).toBe(720);
    expect(getOrnamentalFoliageLeafBudget(260)).toBe(560);
    expect(() => getOrnamentalFoliageLeafBudget(-1)).toThrow(RangeError);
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
