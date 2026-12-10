import { describe, expect, it } from 'vitest';
import {
  createForestBoundaryTreePlan,
  createLivingForestPlan,
  FOREST_FOLIAGE_COLORS,
  FOREST_FLOWER_COLORS,
  FOREST_GROUND_PALETTE,
  getLivingForestPalette,
  getSeasonalLivingForestInstanceCount,
  isSeasonalLivingForestPlacementVisible,
  resolveEnvironmentSeason,
  SHARED_FOREST_DEFAULT_SEASON,
  SHARED_FOREST_VISUAL_THEME,
  SOCIAL_FOREST_DEFAULT_SEASON,
} from '@/lib/livingForest';

describe('living forest environment', () => {
  const ground = (x: number, z: number) => 0.04 * x - 0.025 * z;

  it('creates deterministic clustered woodland across the clearing-to-mountain annulus', () => {
    const zones = [
      { x: 34, z: -18, radius: 16 },
      { x: -27, z: 31, radius: 12 },
    ];
    const outerRadius = Math.max(...zones.map((zone) => Math.hypot(zone.x, zone.z) + zone.radius));
    const forestOuterRadius = outerRadius + 150;
    const existingTree = {
      x: 150,
      y: ground(150, 0),
      z: 0,
      height: 15,
      width: 5,
      evergreen: false,
      phase: 0,
      colorIndex: 0,
    };
    const boundary = createForestBoundaryTreePlan(
      'social-boundary',
      ground,
      outerRadius,
      zones,
      forestOuterRadius,
      [existingTree],
    );
    const repeated = createForestBoundaryTreePlan(
      'social-boundary',
      ground,
      outerRadius,
      zones,
      forestOuterRadius,
      [existingTree],
    );
    const radii = boundary.map((tree) => Math.hypot(tree.x, tree.z));
    const radialBands = new Set(radii.map((radius) => Math.floor(radius / 12)));
    const angles = boundary.map((tree) => Math.atan2(tree.z, tree.x)).sort((first, second) => first - second);
    const angularGaps = angles.map((angle, index) => (
      index === angles.length - 1 ? angles[0] + Math.PI * 2 - angle : angles[index + 1] - angle
    ));
    const occupiedSectors = new Set(boundary.map((tree) => (
      Math.min(11, Math.floor(((Math.atan2(tree.z, tree.x) + Math.PI) / (Math.PI * 2)) * 12))
    )));
    const nearestDistances = boundary.slice(0, 60).map((tree) => Math.min(
      ...boundary
        .filter((other) => other !== tree)
        .map((other) => Math.hypot(tree.x - other.x, tree.z - other.z)),
    ));

    expect(boundary).toEqual(repeated);
    expect(boundary.length).toBeGreaterThan(300);
    expect(new Set(boundary.map((tree) => tree.width)).size).toBeGreaterThan(1);
    expect(new Set(boundary.map((tree) => tree.height)).size).toBeGreaterThan(1);
    expect(Math.min(...boundary.map((tree) => tree.height))).toBeGreaterThanOrEqual(8.1);
    expect(Math.max(...boundary.map((tree) => tree.height))).toBeLessThan(9.8);
    expect(Math.min(...boundary.map((tree) => tree.width))).toBeGreaterThanOrEqual(4.1);
    expect(Math.max(...boundary.map((tree) => tree.width))).toBeLessThan(6.7);
    expect(Math.max(...radii)).toBeGreaterThan(forestOuterRadius - 8);
    expect(Math.min(...radii)).toBeGreaterThan(outerRadius + 13);
    expect(radialBands.size).toBeGreaterThan(8);
    expect(Math.max(...angularGaps) - Math.min(...angularGaps)).toBeGreaterThan(0.005);
    expect(Math.min(...nearestDistances)).toBeLessThan(9);
    expect(Math.max(...nearestDistances)).toBeGreaterThan(9);
    expect(boundary.every((tree) => Math.hypot(tree.x - existingTree.x, tree.z - existingTree.z) > 4.2))
      .toBe(true);
    boundary.forEach((tree) => {
      expect(Math.hypot(tree.x, tree.z)).toBeLessThanOrEqual(forestOuterRadius);
      expect(Number.isFinite(tree.leanX)).toBe(true);
      expect(Number.isFinite(tree.leanZ)).toBe(true);
      expect(tree.y).toBeCloseTo(ground(tree.x, tree.z));
      zones.forEach((zone) => {
        expect(Math.hypot(tree.x - zone.x, tree.z - zone.z))
          .toBeGreaterThanOrEqual(zone.radius + tree.width * 1.6 + 2);
      });
    });
    expect(occupiedSectors.size).toBe(12);
    expect(() => createForestBoundaryTreePlan('social-boundary', ground, outerRadius, zones, outerRadius + 10))
      .toThrow(RangeError);
  });

  it('creates deterministic placements across the landscape and scales density by quality', () => {
    const medium = createLivingForestPlan('garden-seed', 'Medium', ground);
    const repeated = createLivingForestPlan('garden-seed', 'Medium', ground);
    const low = createLivingForestPlan('garden-seed', 'Low', ground);
    const high = createLivingForestPlan('garden-seed', 'High', ground);
    const wide = createLivingForestPlan('garden-seed', 'Medium', ground, { radius: 190 });

    expect(medium).toEqual(repeated);
    expect(low.props.grass.length).toBeLessThan(medium.props.grass.length);
    expect(high.props.grass.length).toBeGreaterThan(medium.props.grass.length);
    expect(wide.props.grass.length).toBeGreaterThan(medium.props.grass.length);
    expect(Math.max(...wide.props.grass.map((placement) => Math.hypot(placement.x, placement.z))))
      .toBeGreaterThan(116);
    Object.values(medium.props).flat().forEach((placement) => {
      expect(Math.hypot(placement.x, placement.z)).toBeGreaterThanOrEqual(3);
      expect(Math.abs(placement.x)).toBeLessThanOrEqual(116);
      expect(Math.abs(placement.z)).toBeLessThanOrEqual(116);
      expect(Number.isFinite(placement.y)).toBe(true);
      expect(placement.y).toBeCloseTo(ground(placement.x, placement.z));
    });
  });

  it('adds deterministic vegetation clusters around Social Forest tree roots only', () => {
    const rootZone = { x: 24, z: -16, radius: 3.5 };
    const personal = createLivingForestPlan('root-clusters', 'Low', ground);
    const social = createLivingForestPlan('root-clusters', 'Low', ground, { rootZones: [rootZone] });
    const repeated = createLivingForestPlan('root-clusters', 'Low', ground, { rootZones: [rootZone] });
    const isolatedTree = { x: 0, z: 0, radius: 16 };
    const personalLandscape = createLivingForestPlan(
      'personal-ground-growth',
      'Low',
      ground,
      { radius: 116, rootZones: [isolatedTree] },
      { visualTheme: 'shared', season: 'Spring' },
    );
    const nearbyCount = (plan: typeof social) => Object.values(plan.props).flat().filter(
      (placement) => Math.hypot(placement.x - rootZone.x, placement.z - rootZone.z) < 14,
    ).length;

    expect(social).toEqual(repeated);
    expect(nearbyCount(social)).toBeGreaterThan(nearbyCount(personal));
    expect(personalLandscape.props.flower.length).toBeGreaterThan(150);
    Object.values(personalLandscape.props).flat().forEach((placement) => {
      expect(Math.hypot(placement.x - isolatedTree.x, placement.z - isolatedTree.z))
        .toBeGreaterThanOrEqual(isolatedTree.radius + 2.3);
    });
    Object.values(social.props).flat().forEach((placement) => {
      expect(Math.hypot(placement.x - rootZone.x, placement.z - rootZone.z))
        .toBeGreaterThanOrEqual(rootZone.radius + 2.3);
    });
  });

  it('creates deterministic Spring meadows with grove growth and seasonal density', () => {
    const grove = { x: 24, z: -12, radius: 24 };
    const root = { x: 24, z: -12, radius: 5 };
    const socialConstraints = {
      radius: 150,
      rootZones: [root],
      protectionZones: [grove],
    };
    const personal = createLivingForestPlan('social-meadows', 'Medium', ground, { radius: 150 });
    const spring = createLivingForestPlan('social-meadows', 'Medium', ground, socialConstraints, {
      visualTheme: 'shared',
      season: 'Spring',
    });
    const repeated = createLivingForestPlan('social-meadows', 'Medium', ground, socialConstraints, {
      visualTheme: 'shared',
      season: 'Spring',
    });
    const autumn = createLivingForestPlan('social-meadows', 'Medium', ground, { radius: 150 }, {
      visualTheme: 'shared',
      season: 'Autumn',
    });
    const winter = createLivingForestPlan('social-meadows', 'Medium', ground, { radius: 150 }, {
      visualTheme: 'shared',
      season: 'Winter',
    });

    expect(spring).toEqual(repeated);
    expect(spring.props.grass.length).toBeGreaterThan(personal.props.grass.length);
    expect(spring.props.grass.length).toBeGreaterThan(autumn.props.grass.length);
    expect(autumn.props.grass.length).toBeGreaterThan(winter.props.grass.length);
    expect(spring.props.bush.length).toBeGreaterThan(winter.props.bush.length);
    expect(spring.props.flower.length).toBeGreaterThan(autumn.props.flower.length);
    expect(spring.props.flower.length).toBeGreaterThan(1000);
    expect(autumn.props.flower.length).toBeGreaterThan(winter.props.flower.length);
    expect(SHARED_FOREST_DEFAULT_SEASON).toBe('Spring');
    expect(SOCIAL_FOREST_DEFAULT_SEASON).toBe(SHARED_FOREST_DEFAULT_SEASON);
    expect(resolveEnvironmentSeason('Auto', 11)).toBe('Winter');
    expect(SHARED_FOREST_VISUAL_THEME.sky.dayTop).toBe('#8FD0FF');
    expect(SHARED_FOREST_VISUAL_THEME.sky.dayMiddle).toBe('#B8E3FF');
    expect(SHARED_FOREST_VISUAL_THEME.sky.dayHorizon).toBe('#EAF7FF');
    expect(SHARED_FOREST_VISUAL_THEME.mountain.day).toBe('#829D91');
    expect(SHARED_FOREST_VISUAL_THEME.lighting.day.directionalColor).toBe('#FFF3D6');
    expect(FOREST_GROUND_PALETTE).toEqual({
      baseGrass: '#79B85D',
      secondaryGrass: '#6EAA52',
      shadowMoss: '#4D7D3A',
      dryGrass: '#9ED67A',
      soil: '#5C8F44',
    });
    expect(FOREST_FOLIAGE_COLORS).toEqual(['#8BCF5B', '#5FAE46', '#347A36', '#B7E36B']);
    expect(FOREST_FLOWER_COLORS).toEqual([
      '#EF75AF', '#FFD43B', '#A46BDB', '#F58B40', '#E85858', '#649FE8', '#FFF9E9',
    ]);
    expect(getLivingForestPalette(SOCIAL_FOREST_DEFAULT_SEASON, 'shared').grass).toBe('#79B85D');
    expect(getLivingForestPalette(SOCIAL_FOREST_DEFAULT_SEASON, 'shared').plant).toBe('#5FAE46');
    expect(getLivingForestPalette(SOCIAL_FOREST_DEFAULT_SEASON, 'shared').bush).toBe('#347A36');
    expect(getLivingForestPalette(SOCIAL_FOREST_DEFAULT_SEASON, 'shared').moss).toBe('#5C8F44');
    expect(getLivingForestPalette(SHARED_FOREST_DEFAULT_SEASON, 'shared').flowerColors)
      .toEqual(FOREST_FLOWER_COLORS);
    expect(getLivingForestPalette(SHARED_FOREST_DEFAULT_SEASON).flowerColors)
      .toEqual(FOREST_FLOWER_COLORS);
    expect(getLivingForestPalette('Winter', 'shared').flowerColors)
      .toEqual(FOREST_FLOWER_COLORS);
    expect(getLivingForestPalette(SHARED_FOREST_DEFAULT_SEASON, 'shared').groundPlantColors)
      .toEqual(['#5C8F44', '#9ED67A', '#6EAA52']);
    expect(getSeasonalLivingForestInstanceCount('grass', spring.props.grass.length, 'Spring'))
      .toBe(spring.props.grass.length);
    for (const kind of ['flower', 'fern', 'bush', 'moss'] as const) {
      expect(spring.props[kind].length).toBeGreaterThan(0);
      expect(getSeasonalLivingForestInstanceCount(kind, spring.props[kind].length, 'Spring'))
        .toBeGreaterThan(0);
    }
    Object.values(spring.props).flat().forEach((placement) => {
      expect(placement.y).toBeCloseTo(ground(placement.x, placement.z));
    });
    const isInGrove = (placement: { x: number; z: number }) => {
      const distance = Math.hypot(placement.x - grove.x, placement.z - grove.z);
      return distance > root.radius + 2.3 && distance < grove.radius;
    };

    for (const kind of ['grass', 'flower', 'fern', 'bush', 'moss'] as const) {
      expect(spring.props[kind].some(isInGrove), `${kind} should remain eligible inside groves`).toBe(true);
    }
    expect(spring.props.rock.some(isInGrove)).toBe(false);
    const groveFlowerBush = spring.props.bush.find((bush) => (
      Math.abs(Math.hypot(bush.x - grove.x, bush.z - grove.z) - grove.radius * 0.72) < 0.001
    ));
    expect(groveFlowerBush).toBeDefined();
    const nearbyFlowers = spring.props.flower.filter(
      (flower) => Math.hypot(flower.x - groveFlowerBush!.x, flower.z - groveFlowerBush!.z) < 0.95,
    );
    expect(new Set(nearbyFlowers.map((flower) => flower.colorIndex)).size).toBeGreaterThanOrEqual(3);
    const winterGrassCount = Array.from({ length: 9 }, (_, index) => index)
      .filter((index) => isSeasonalLivingForestPlacementVisible('grass', index, 'Winter')).length;
    expect(winterGrassCount).toBe(getSeasonalLivingForestInstanceCount('grass', 9, 'Winter'));
    expect(winterGrassCount).toBe(5);
    expect(getSeasonalLivingForestInstanceCount('flower', 9, 'Winter')).toBe(0);
  });

  it('resolves calendar seasons and distinct seasonal palettes without changing memory seasons', () => {
    expect(resolveEnvironmentSeason('Auto', 0)).toBe('Winter');
    expect(resolveEnvironmentSeason('Auto', 2)).toBe('Spring');
    expect(resolveEnvironmentSeason('Auto', 5)).toBe('Summer');
    expect(resolveEnvironmentSeason('Auto', 8)).toBe('Autumn');
    expect(resolveEnvironmentSeason('Auto', 11)).toBe('Winter');
    expect(resolveEnvironmentSeason('Autumn', 2)).toBe('Autumn');
    expect(getLivingForestPalette('Spring').grass).not.toBe(getLivingForestPalette('Winter').grass);
    expect(getLivingForestPalette('Spring', 'shared')).not.toEqual(getLivingForestPalette('Spring'));
    expect(getLivingForestPalette('Spring', 'shared').flowerColors).toEqual([
      '#EF75AF', '#FFD43B', '#A46BDB', '#F58B40', '#E85858', '#649FE8', '#FFF9E9',
    ]);
    expect(getLivingForestPalette('Winter', 'shared')).not.toEqual(getLivingForestPalette('Spring', 'shared'));
    expect(getLivingForestPalette('Spring', 'personal')).toEqual(getLivingForestPalette('Spring'));
    expect(getLivingForestPalette('Spring').grass).toBe('#79B85D');
    expect(getLivingForestPalette('Autumn').grass).toBe('#9ED67A');
    expect(() => resolveEnvironmentSeason('Auto', 12)).toThrow(RangeError);
  });

});
