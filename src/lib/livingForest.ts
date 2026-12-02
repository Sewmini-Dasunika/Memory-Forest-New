export type EnvironmentSeason = 'Spring' | 'Summer' | 'Autumn' | 'Winter';
export type EnvironmentSeasonSelection = 'Auto' | EnvironmentSeason;
export type EnvironmentQuality = 'Low' | 'Medium' | 'High';
export type ForestVisualTheme = 'personal' | 'shared';
export const SHARED_FOREST_DEFAULT_SEASON: EnvironmentSeason = 'Spring';
export const SOCIAL_FOREST_DEFAULT_SEASON = SHARED_FOREST_DEFAULT_SEASON;
export const FOREST_GRASS_HEIGHT_SCALE = 0.065;
export const FOREST_MAX_PLACEMENT_SCALE = 1.45;
export const FOREST_MAX_GRASS_HEIGHT = FOREST_GRASS_HEIGHT_SCALE * FOREST_MAX_PLACEMENT_SCALE;
export type LivingForestPropKind =
  | 'grass'
  | 'flower'
  | 'fern'
  | 'mushroom'
  | 'bush'
  | 'fallen-leaf'
  | 'rock'
  | 'moss';
export interface LivingForestPlacement {
  x: number;
  y: number;
  z: number;
  rotation: number;
  scale: number;
  phase: number;
  colorIndex: number;
}

export interface ForestProtectionZone {
  x: number;
  z: number;
  radius: number;
}

export interface ForestPlacementConstraints {
  radius?: number;
  treeMinRadius?: number;
  treeMaxRadius?: number;
  protectionZones?: readonly ForestProtectionZone[];
  treeExclusionZones?: readonly ForestProtectionZone[];
  rootZones?: readonly ForestProtectionZone[];
}

export interface LivingForestPlan {
  props: Record<LivingForestPropKind, LivingForestPlacement[]>;
}

export interface LivingForestPlanOptions {
  visualTheme?: ForestVisualTheme;
  season?: EnvironmentSeason;
}

export interface LivingForestPalette {
  grass: string;
  plant: string;
  bush: string;
  mushroom: string;
  mushroomStem: string;
  rock: string;
  moss: string;
  flowerColors: string[];
  leafColors: string[];
}

export const SHARED_FOREST_VISUAL_THEME = {
  sky: {
    dayTop: '#A8DDF5',
    dayHorizon: '#FFF5DF',
    nightTop: '#20344B',
    nightHorizon: '#71869C',
  },
  fog: {
    day: '#D8EBDD',
    night: '#526A78',
  },
  terrain: {
    Spring: { grass: '#79B949', soil: '#8A6745' },
    Summer: { grass: '#70AF43', soil: '#8D6C46' },
    Autumn: { grass: '#A98A4B', soil: '#86603F' },
    Winter: { grass: '#EFF3E9', soil: '#C7D5CE' },
  } satisfies Record<EnvironmentSeason, { grass: string; soil: string }>,
  mountain: {
    day: '#DDEAD2',
    night: '#9BB3CA',
  },
  lighting: {
    day: {
      ambientColor: '#FFF5DF',
      ambientIntensity: 0.72,
      hemisphereColor: '#A8DDF5',
      hemisphereGround: '#60794E',
      hemisphereIntensity: 0.93,
      directionalColor: '#FFE1A0',
      directionalIntensity: 1.6,
      fillColor: '#EAF5DD',
      fillIntensity: 0.18,
    },
    night: {
      ambientColor: '#C5D8F0',
      ambientIntensity: 0.66,
      hemisphereColor: '#91B7D9',
      hemisphereGround: '#344A42',
      hemisphereIntensity: 0.82,
      directionalColor: '#D7E5F8',
      directionalIntensity: 1.1,
      fillColor: '#8EACD3',
      fillIntensity: 0.14,
    },
  },
} as const;

export interface WoodlandTreePlacement {
  x: number;
  y: number;
  z: number;
  height: number;
  width: number;
  evergreen: boolean;
  phase: number;
  colorIndex: number;
  leanX?: number;
  leanZ?: number;
}

const QUALITY_SCALE: Record<EnvironmentQuality, number> = {
  Low: 0.35,
  Medium: 1,
  High: 1.65,
};

const PALETTES: Record<EnvironmentSeason, LivingForestPalette> = {
  Spring: {
    grass: '#78a968',
    plant: '#589b65',
    bush: '#628b55',
    mushroom: '#df927c',
    mushroomStem: '#e5d7b9',
    rock: '#898b78',
    moss: '#76965b',
    flowerColors: ['#f8f2de', '#f3c75e', '#ef8b9b', '#a88bd4', '#6d9fc7', '#ee835c', '#c74855'],
    leafColors: ['#e89b56', '#e5c15f', '#ca8061'],
  },
  Summer: {
    grass: '#56884d',
    plant: '#39824e',
    bush: '#467548',
    mushroom: '#dc8d60',
    mushroomStem: '#ded0b3',
    rock: '#777d6b',
    moss: '#5e854d',
    flowerColors: ['#f5eedb', '#f2d164', '#dc8ab5', '#a98bce', '#729bbd', '#ed7e4c', '#c84743'],
    leafColors: ['#d58c45', '#c8783e', '#d2ad54'],
  },
  Autumn: {
    grass: '#8a7951',
    plant: '#8b8050',
    bush: '#887047',
    mushroom: '#c86e49',
    mushroomStem: '#d8c8a9',
    rock: '#817c69',
    moss: '#78804d',
    flowerColors: ['#e0c58d', '#d6ad4d', '#bd815b', '#aa7fa9', '#7b8fa1', '#dc7647', '#ae4739'],
    leafColors: ['#ce703d', '#df9b3d', '#a96f43'],
  },
  Winter: {
    grass: '#aabbb0',
    plant: '#879b8b',
    bush: '#84958a',
    mushroom: '#a9867a',
    mushroomStem: '#d7d9d0',
    rock: '#a4aaa3',
    moss: '#9eae99',
    flowerColors: ['#d7c8bf', '#dbd6bc', '#c9c3d9', '#e6e4d7', '#aebfca', '#e4c3a9', '#c7a6a4'],
    leafColors: ['#b2b6ae', '#c4c6bc', '#a8b2ad'],
  },
};

const SHARED_PALETTES: Record<EnvironmentSeason, LivingForestPalette> = {
  Spring: {
    grass: '#82C94D',
    plant: '#278B50',
    bush: '#3E923F',
    mushroom: '#F58B48',
    mushroomStem: '#FFF5DF',
    rock: '#858A71',
    moss: '#63A83D',
    flowerColors: ['#EF75AF', '#FFD43B', '#A46BDB', '#F58B40', '#E85858', '#649FE8', '#FFF9E9'],
    leafColors: ['#F58B48', '#FFD34E', '#ED7171'],
  },
  Summer: {
    grass: '#63A83D',
    plant: '#278B50',
    bush: '#307F45',
    mushroom: '#F58B48',
    mushroomStem: '#FFF5DF',
    rock: '#727C67',
    moss: '#548A43',
    flowerColors: ['#EF75AF', '#FFD43B', '#A46BDB', '#F58B40', '#E85858', '#649FE8', '#FFF9E9'],
    leafColors: ['#D9873F', '#C9713D', '#B85942'],
  },
  Autumn: {
    grass: '#A98A4B',
    plant: '#9A7546',
    bush: '#976240',
    mushroom: '#ED7171',
    mushroomStem: '#FFF5DF',
    rock: '#86765F',
    moss: '#83804A',
    flowerColors: ['#EF75AF', '#FFD43B', '#A46BDB', '#F58B40', '#E85858', '#649FE8', '#FFF9E9'],
    leafColors: ['#F58B48', '#FFD34E', '#ED7171'],
  },
  Winter: {
    grass: '#E4ECE6',
    plant: '#608C78',
    bush: '#557A68',
    mushroom: '#D9B8A2',
    mushroomStem: '#EDF1E9',
    rock: '#9EAEB3',
    moss: '#839784',
    flowerColors: ['#F3C6D7', '#C9B9EE', '#F6E29A', '#E8B28D', '#E7A0A0', '#AFC5EB', '#FFF8E8'],
    leafColors: ['#F3F0E5', '#D5DEDC', '#B3C7C7'],
  },
};

export function resolveEnvironmentSeason(
  selection: EnvironmentSeasonSelection,
  month = new Date().getMonth(),
): EnvironmentSeason {
  if (selection !== 'Auto') return selection;
  if (month < 0 || month > 11) throw new RangeError('Calendar month must be between 0 and 11.');
  if (month >= 2 && month <= 4) return 'Spring';
  if (month >= 5 && month <= 7) return 'Summer';
  if (month >= 8 && month <= 10) return 'Autumn';
  return 'Winter';
}

export function getLivingForestPalette(
  season: EnvironmentSeason,
  theme: ForestVisualTheme = 'personal',
): LivingForestPalette {
  return theme === 'shared' ? SHARED_PALETTES[season] : PALETTES[season];
}

export function getSeasonalLivingForestInstanceCount(
  kind: LivingForestPropKind,
  count: number,
  season: EnvironmentSeason,
): number {
  if (kind === 'grass' && season === 'Winter') return Math.ceil(count / 4);
  if (season === 'Winter' && ['flower', 'fern', 'mushroom'].includes(kind)) return 0;
  if (kind === 'mushroom') {
    if (season === 'Spring') return 0;
    if (season === 'Summer') return Math.round(count * 0.35);
  }
  if (kind === 'fallen-leaf') {
    if (season === 'Spring' || season === 'Summer') return Math.round(count * 0.08);
    if (season === 'Winter') return Math.round(count * 0.3);
  }
  return count;
}

export function isSeasonalLivingForestPlacementVisible(
  kind: LivingForestPropKind,
  index: number,
  season: EnvironmentSeason,
): boolean {
  return kind !== 'grass' || season !== 'Winter' || index % 4 === 0;
}

export function createLivingForestPlan(
  seed: string,
  quality: EnvironmentQuality,
  groundElevation: (x: number, z: number) => number,
  constraints: ForestPlacementConstraints = {},
  options: LivingForestPlanOptions = {},
): LivingForestPlan {
  const visualTheme = options.visualTheme ?? 'personal';
  const season = options.season ?? 'Summer';
  let state = hashSeed(seed) || 1;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const props: LivingForestPlan['props'] = {
    grass: [],
    flower: [],
    fern: [],
    mushroom: [],
    bush: [],
    'fallen-leaf': [],
    rock: [],
    moss: [],
  };
  const radius = constraints.radius ?? 116;
  const areaScale = Math.min(4, (radius / 116) ** 2);
  const maxRadius = (personalRadius: number) => constraints.radius === undefined ? personalRadius : radius;
  const rootZones = constraints.rootZones ?? [];
  const protectionZones = constraints.protectionZones ?? [];
  const rootCellSize = 24;
  const rootZonesByCell = new Map<string, ForestProtectionZone[]>();
  const maxRootRadius = rootZones.reduce((max, zone) => Math.max(max, zone.radius), 0);
  const cellKey = (x: number, z: number, size: number) => (
    `${Math.floor(x / size)},${Math.floor(z / size)}`
  );
  rootZones.forEach((zone) => {
    const key = cellKey(zone.x, zone.z, rootCellSize);
    const zones = rootZonesByCell.get(key) ?? [];
    zones.push(zone);
    rootZonesByCell.set(key, zones);
  });
  const isRootClear = (x: number, z: number, clearance = 2.3) => {
    const cellX = Math.floor(x / rootCellSize);
    const cellZ = Math.floor(z / rootCellSize);
    const cellRange = Math.ceil((maxRootRadius + clearance) / rootCellSize);
    for (let offsetX = -cellRange; offsetX <= cellRange; offsetX += 1) {
      for (let offsetZ = -cellRange; offsetZ <= cellRange; offsetZ += 1) {
        const zones = rootZonesByCell.get(`${cellX + offsetX},${cellZ + offsetZ}`) ?? [];
        for (const zone of zones) {
          const dx = x - zone.x;
          const dz = z - zone.z;
          const minDistance = zone.radius + clearance;
          if (dx * dx + dz * dz < minDistance * minDistance) return false;
        }
      }
    }
    return true;
  };
  const seasonDensity = visualTheme !== 'shared' ? 1
    : season === 'Spring' ? 1.2
      : season === 'Summer' ? 1
        : season === 'Autumn' ? 0.58 : 0.2;
  const pointInArea = (minRadius: number, maxRadius: number) => {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(minRadius * minRadius + random() * (maxRadius * maxRadius - minRadius * minRadius));
    return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius };
  };
  const addPlacement = (kind: LivingForestPropKind, x: number, z: number, colorIndex?: number) => {
    props[kind].push({
      x,
      y: groundElevation(x, z),
      z,
      rotation: random() * Math.PI * 2,
      scale: 0.65 + random() * 0.8,
      phase: random() * Math.PI * 2,
      colorIndex: colorIndex ?? Math.floor(random() * 7),
    });
  };
  const scaledCount = (count: number) => Math.round(count * QUALITY_SCALE[quality]);
  const addMany = (
    kind: LivingForestPropKind,
    count: number,
    minRadius = 5,
    maxRadius = radius,
    clearance = 2.4,
  ) => {
    const density = visualTheme === 'shared' && ['grass', 'fern', 'bush', 'moss'].includes(kind)
      ? seasonDensity
      : 1;
    const desiredCount = scaledCount(Math.round(count * areaScale * density));
    let attempts = 0;
    while (props[kind].length < desiredCount && attempts < desiredCount * 8) {
      attempts += 1;
      const { x, z } = pointInArea(minRadius, maxRadius);
      if (!isRootClear(x, z, clearance)) continue;
      if (
        kind === 'rock'
        && protectionZones.some((zone) => Math.hypot(x - zone.x, z - zone.z) < zone.radius + clearance)
      ) continue;
      addPlacement(kind, x, z);
    }
  };

  addMany('grass', 6800, 4.5, radius, 2.6);
  const flowerPatchFactor = visualTheme === 'shared'
    ? season === 'Spring' ? 1.15 : season === 'Summer' ? 1 : season === 'Autumn' ? 0.55 : 0
    : 1;
  for (let patch = 0; patch < scaledCount(Math.round(62 * areaScale * flowerPatchFactor)); patch += 1) {
    const center = pointInArea(8, maxRadius(110) - 5);
    if (!isRootClear(center.x, center.z, 3.2)) continue;
    const flowersInPatch = 5 + Math.floor(random() * 5);
    for (let flower = 0; flower < flowersInPatch; flower += 1) {
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random()) * (1.2 + random() * 2.4);
      const x = center.x + Math.cos(angle) * radius;
      const z = center.z + Math.sin(angle) * radius;
      if (isRootClear(x, z, 3.2)) {
        addPlacement('flower', x, z);
      }
    }
  }
  addMany('fern', 360, 6, maxRadius(110), 3.2);
  addMany('mushroom', 72, 5, maxRadius(100), 3.4);
  addMany('bush', 180, 8, maxRadius(112), 5);
  addMany('fallen-leaf', 560, 5, maxRadius(112), 2.4);
  addMany('rock', 150, 6, maxRadius(110), 3.4);
  addMany('moss', 360, 6, maxRadius(110), 3);

  if (visualTheme === 'shared') {
    const rockCellSize = 4;
    const rocksByCell = new Map<string, LivingForestPlacement[]>();
    props.rock.forEach((rock) => {
      const key = cellKey(rock.x, rock.z, rockCellSize);
      const rocks = rocksByCell.get(key) ?? [];
      rocks.push(rock);
      rocksByCell.set(key, rocks);
    });
    const isRockClear = (x: number, z: number) => {
      const cellX = Math.floor(x / rockCellSize);
      const cellZ = Math.floor(z / rockCellSize);
      for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
        for (let offsetZ = -1; offsetZ <= 1; offsetZ += 1) {
          const rocks = rocksByCell.get(`${cellX + offsetX},${cellZ + offsetZ}`) ?? [];
          for (const rock of rocks) {
            const dx = x - rock.x;
            const dz = z - rock.z;
            const minDistance = rock.scale + 0.7;
            if (dx * dx + dz * dz < minDistance * minDistance) return false;
          }
        }
      }
      return true;
    };
    const clusterCount = scaledCount(Math.round(11 * areaScale * seasonDensity));
    const flowerGroup = () => {
      const start = Math.floor(random() * 7);
      return [start, (start + 2) % 7, (start + 5) % 7];
    };
    const forestCoreRadius = Math.min(
      radius - 8,
      Math.max(70, protectionZones.reduce(
        (extent, zone) => Math.max(extent, Math.hypot(zone.x, zone.z) + zone.radius + 12),
        0,
      )),
    );

    for (let cluster = 0; cluster < clusterCount; cluster += 1) {
      const maxClusterRadius = cluster % 3 === 0 ? radius - 8 : forestCoreRadius;
      const center = pointInArea(12, Math.max(14, maxClusterRadius));
      if (!isRootClear(center.x, center.z, 4)) continue;
      const grassCount = 24 + Math.floor(random() * 20);
      for (let blade = 0; blade < grassCount; blade += 1) {
        const angle = random() * Math.PI * 2;
        const distance = Math.sqrt(random()) * (2.5 + random() * 2);
        const x = center.x + Math.cos(angle) * distance;
        const z = center.z + Math.sin(angle) * distance;
        if (isRootClear(x, z) && isRockClear(x, z)) addPlacement('grass', x, z);
      }

      if (season !== 'Winter') {
        const colors = flowerGroup();
        const flowers = 7 + Math.floor(random() * 8);
        for (let flower = 0; flower < flowers; flower += 1) {
          const angle = random() * Math.PI * 2;
          const distance = Math.sqrt(random()) * (1.3 + random() * 1.5);
          const x = center.x + Math.cos(angle) * distance;
          const z = center.z + Math.sin(angle) * distance;
          if (isRootClear(x, z) && isRockClear(x, z)) {
            addPlacement('flower', x, z, colors[flower % colors.length]);
          }
        }

        const undergrowthCount = 1 + Math.floor(random() * 3);
        for (let plant = 0; plant < undergrowthCount; plant += 1) {
          const angle = random() * Math.PI * 2;
          const distance = 2.2 + random() * 3.4;
          const x = center.x + Math.cos(angle) * distance;
          const z = center.z + Math.sin(angle) * distance;
          if (isRootClear(x, z, 2.8) && isRockClear(x, z)) {
            addPlacement('fern', x, z);
          }
        }
      }

      const mossCount = 2 + Math.floor(random() * 4);
      for (let patch = 0; patch < mossCount; patch += 1) {
        const angle = random() * Math.PI * 2;
        const distance = 2 + random() * 3;
        const x = center.x + Math.cos(angle) * distance;
        const z = center.z + Math.sin(angle) * distance;
        if (isRootClear(x, z, 2.8) && isRockClear(x, z)) addPlacement('moss', x, z);
      }
    }

    if (season !== 'Winter' && props.bush.length > 0) {
      const floweringBushes = props.bush.filter(
        (bush) => Math.hypot(bush.x, bush.z) <= forestCoreRadius,
      );
      const shrubs = floweringBushes.length > 0 ? floweringBushes : props.bush;
      const flowerBushCount = Math.min(
        scaledCount(Math.round(4 * areaScale * seasonDensity)),
        shrubs.length,
      );
      for (let bush = 0; bush < flowerBushCount; bush += 1) {
        const shrub = shrubs[Math.floor(random() * shrubs.length)];
        const centerX = shrub.x + (random() - 0.5) * 1.6;
        const centerZ = shrub.z + (random() - 0.5) * 1.6;
        if (!isRootClear(centerX, centerZ, 3.2) || !isRockClear(centerX, centerZ)) continue;
        const colors = flowerGroup();
        const flowers = 9 + Math.floor(random() * 8);
        for (let flower = 0; flower < flowers; flower += 1) {
          const angle = random() * Math.PI * 2;
          const distance = Math.sqrt(random()) * 1.8;
          const x = centerX + Math.cos(angle) * distance;
          const z = centerZ + Math.sin(angle) * distance;
          if (isRootClear(x, z) && isRockClear(x, z)) {
            addPlacement('flower', x, z, colors[flower % colors.length]);
          }
        }

      }
    }

    protectionZones.forEach((zone) => {
      for (let patch = 0; patch < 6; patch += 1) {
        const angle = random() * Math.PI * 2;
        const distance = zone.radius * (0.42 + random() * 0.34);
        const x = zone.x + Math.cos(angle) * distance;
        const z = zone.z + Math.sin(angle) * distance;
        if (!isRootClear(x, z, 2.3) || !isRockClear(x, z)) continue;
        addPlacement(patch % 3 === 0 ? 'moss' : 'grass', x, z);
        if (season !== 'Winter' && patch % 2 === 0) {
          const flowerX = x + Math.cos(angle + 1) * 0.8;
          const flowerZ = z + Math.sin(angle + 1) * 0.8;
          const fernX = x + Math.cos(angle - 1) * 1.1;
          const fernZ = z + Math.sin(angle - 1) * 1.1;
          if (isRootClear(flowerX, flowerZ) && isRockClear(flowerX, flowerZ)) {
            addPlacement('flower', flowerX, flowerZ);
          }
          if (isRootClear(fernX, fernZ) && isRockClear(fernX, fernZ)) {
            addPlacement('fern', fernX, fernZ);
          }
        }
      }

      if (season !== 'Winter') {
        for (let attempt = 0; attempt < 12; attempt += 1) {
          const angle = random() * Math.PI * 2;
          const distance = zone.radius * 0.72;
          const x = zone.x + Math.cos(angle) * distance;
          const z = zone.z + Math.sin(angle) * distance;
          if (!isRootClear(x, z, 5.4) || !isRockClear(x, z)) continue;
          addPlacement('bush', x, z);
          const colors = flowerGroup();
          const flowerCount = 9 + Math.floor(random() * 5);
          for (let flower = 0; flower < flowerCount; flower += 1) {
            const flowerAngle = random() * Math.PI * 2;
            const flowerDistance = Math.sqrt(random()) * 0.95;
            const flowerX = x + Math.cos(flowerAngle) * flowerDistance;
            const flowerZ = z + Math.sin(flowerAngle) * flowerDistance;
            if (isRootClear(flowerX, flowerZ) && isRockClear(flowerX, flowerZ)) {
              addPlacement('flower', flowerX, flowerZ, colors[flower % colors.length]);
            }
          }
          break;
        }
      }
    });

    if (props.rock.length > 0) {
      const rockPatchCount = Math.min(
        scaledCount(Math.round(8 * areaScale * seasonDensity)),
        props.rock.length,
      );
      for (let patch = 0; patch < rockPatchCount; patch += 1) {
        const rock = props.rock[Math.floor(random() * props.rock.length)];
        const undergrowthCount = season === 'Winter' ? 2 : 4 + Math.floor(random() * 3);
        for (let plant = 0; plant < undergrowthCount; plant += 1) {
          const angle = random() * Math.PI * 2;
          const distance = rock.scale + 0.85 + random() * 0.9;
          const x = rock.x + Math.cos(angle) * distance;
          const z = rock.z + Math.sin(angle) * distance;
          if (!isRootClear(x, z, 2.3) || !isRockClear(x, z)) continue;
          addPlacement(season === 'Winter' || plant % 3 !== 0 ? 'moss' : 'fern', x, z);
        }
      }
    }
  }

  if (rootZones.length > 0) {
    const addRootRing = (
      kind: LivingForestPropKind,
      zone: ForestProtectionZone,
      count: number,
      minDistance: number,
      maxDistance: number,
    ) => {
      const desiredCount = scaledCount(count);
      let added = 0;
      let attempts = 0;
      while (added < desiredCount && attempts < desiredCount * 12) {
        attempts += 1;
        const angle = random() * Math.PI * 2;
        const distance = minDistance + random() * (maxDistance - minDistance);
        const x = zone.x + Math.cos(angle) * distance;
        const z = zone.z + Math.sin(angle) * distance;
        if (!isRootClear(x, z)) continue;
        addPlacement(kind, x, z);
        added += 1;
      }
    };

    rootZones.forEach((zone) => {
      addRootRing('grass', zone, 12, zone.radius + 2.3, zone.radius + 7);
      addRootRing('fern', zone, 3, zone.radius + 3, zone.radius + 7);
      addRootRing('moss', zone, 5, zone.radius + 2.3, zone.radius + 5.5);

      for (let patch = 0; patch < scaledCount(2); patch += 1) {
        const angle = random() * Math.PI * 2;
        const distance = zone.radius + 6 + random() * 1.5;
        const centerX = zone.x + Math.cos(angle) * distance;
        const centerZ = zone.z + Math.sin(angle) * distance;
        if (!isRootClear(centerX, centerZ)) continue;
        const flowerCount = 4 + Math.floor(random() * 3);
        for (let flower = 0; flower < flowerCount; flower += 1) {
          const flowerAngle = random() * Math.PI * 2;
          const flowerRadius = Math.sqrt(random()) * 1.4;
          const x = centerX + Math.cos(flowerAngle) * flowerRadius;
          const z = centerZ + Math.sin(flowerAngle) * flowerRadius;
          if (isRootClear(x, z)) {
            addPlacement('flower', x, z);
          }
        }
      }
    });
  }

  return { props };
}

export function createPersonalWoodlandTreePlan(
  seed: string,
  quality: EnvironmentQuality,
  groundElevation: (x: number, z: number) => number,
  constraints: ForestPlacementConstraints = {},
): WoodlandTreePlacement[] {
  let state = hashSeed(`${seed}:canopy`) || 1;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const scale = QUALITY_SCALE[quality];
  const treeExclusionZones = constraints.treeExclusionZones ?? constraints.protectionZones;
  const protectedOuterRadius = treeExclusionZones?.reduce(
    (outer, zone) => Math.max(outer, Math.hypot(zone.x, zone.z) + zone.radius),
    0,
  ) ?? 0;
  const minRadius = constraints.treeMinRadius
    ?? (constraints.radius ? Math.max(62, constraints.radius * 0.36, protectedOuterRadius + 24) : 62);
  const maxRadius = constraints.treeMaxRadius
    ?? (constraints.radius ? Math.max(minRadius + 25, constraints.radius * 0.82) : 154);
  const centers = Array.from({ length: 10 }, () => {
    const angle = random() * Math.PI * 2;
    const radius = minRadius + random() * (maxRadius - minRadius);
    return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius };
  });
  const trees: WoodlandTreePlacement[] = [];
  const targetCount = Math.round(220 * scale * (constraints.radius ? Math.min(2.4, constraints.radius / 195) : 1));
  let attempts = 0;
  while (trees.length < targetCount && attempts < targetCount * 12) {
    attempts += 1;
    const center = centers[Math.floor(random() * centers.length)];
    const x = center.x + (random() + random() + random() + random() - 2) * 17;
    const z = center.z + (random() + random() + random() + random() - 2) * 17;
    const radius = Math.hypot(x, z);
    if (
      radius < (constraints.radius ? minRadius - 16 : 38)
      || radius > (constraints.radius ? maxRadius + 20 : 195)
      ||       treeExclusionZones?.some((zone) => (
        Math.hypot(x - zone.x, z - zone.z) < zone.radius + 8 + 0.7 * 6.8
      ))
    ) continue;
    trees.push({
      x,
      y: groundElevation(x, z),
      z,
      height: 8 + random() * 16,
      width: 3 + random() * 3.8,
      evergreen: random() < 0.27,
      phase: random() * Math.PI * 2,
      colorIndex: Math.floor(random() * 5),
    });
  }
  return trees;
}

export function createForestBoundaryTreePlan(
  seed: string,
  groundElevation: (x: number, z: number) => number,
  protectedOuterRadius: number,
  protectionZones: readonly ForestProtectionZone[],
  forestOuterRadius = protectedOuterRadius + 110,
  existingTrees: readonly WoodlandTreePlacement[] = [],
): WoodlandTreePlacement[] {
  if (!Number.isFinite(protectedOuterRadius) || protectedOuterRadius < 0) {
    throw new RangeError('Protected forest extent must be a non-negative finite number.');
  }
  if (!Number.isFinite(forestOuterRadius) || forestOuterRadius <= protectedOuterRadius + 14) {
    throw new RangeError('Ornamental woodland must extend beyond the protected forest boundary.');
  }
  let state = hashSeed(`${seed}:friendship-boundary`) || 1;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const innerRadius = protectedOuterRadius + 14;
  const area = Math.PI * (forestOuterRadius ** 2 - innerRadius ** 2);
  const targetCount = Math.min(900, Math.max(300, Math.round(area / 235)));
  const clusterCount = Math.max(32, Math.ceil(targetCount / 4));
  const averageClusterSpacing = Math.sqrt(area / clusterCount);
  const clusterCenters: Array<{ x: number; z: number; spread: number }> = [];
  let centerAttempts = 0;
  while (clusterCenters.length < clusterCount && centerAttempts < clusterCount * 80) {
    centerAttempts += 1;
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(innerRadius ** 2 + random() * (forestOuterRadius ** 2 - innerRadius ** 2));
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const minimumCenterSpacing = averageClusterSpacing * (0.32 + random() * 0.18);
    if (clusterCenters.some((center) => (
      Math.hypot(x - center.x, z - center.z) < minimumCenterSpacing
    ))) continue;
    clusterCenters.push({ x, z, spread: 8 + random() * 9 });
  }
  if (clusterCenters.length === 0) {
    throw new Error('Could not generate Social Forest woodland clusters.');
  }

  const trees: WoodlandTreePlacement[] = [];
  const occupied = [...existingTrees];
  let attempts = 0;
  while (trees.length < targetCount && attempts < targetCount * 40) {
    const cluster = clusterCenters[attempts % clusterCenters.length];
    attempts += 1;
    const x = cluster.x + (random() + random() + random() + random() - 2) * cluster.spread;
    const z = cluster.z + (random() + random() + random() + random() - 2) * cluster.spread;
    const radius = Math.hypot(x, z);
    if (radius < innerRadius || radius > forestOuterRadius) continue;

    const width = 4.1 + random() * 2.6;
    const canopyRadius = width * 1.6;
    if (protectionZones.some((zone) => (
      Math.hypot(x - zone.x, z - zone.z) < zone.radius + canopyRadius + 2
    ))) continue;
    const minimumSpacing = 4.2 + random() * 3.8;
    if (occupied.some((tree) => (
      Math.hypot(x - tree.x, z - tree.z) < minimumSpacing + Math.min(width, tree.width) * 0.12
    ))) continue;

    const tree = {
      x,
      y: groundElevation(x, z),
      z,
      height: 8.1 + random() * 1.7,
      width,
      evergreen: random() < 0.27,
      phase: random() * Math.PI * 2,
      colorIndex: Math.floor(random() * 5),
      leanX: (random() - 0.5) * 0.11,
      leanZ: (random() - 0.5) * 0.11,
    };
    trees.push(tree);
    occupied.push(tree);
  }
  if (trees.length < targetCount) {
    throw new Error(`Generated ${trees.length} of ${targetCount} Social Forest woodland trees.`);
  }
  return trees;
}

function hashSeed(seed: string): number {
  let state = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    state = Math.imul(state ^ seed.charCodeAt(index), 0x01000193);
  }
  return state >>> 0;
}
