export type EnvironmentSeason = 'Spring' | 'Summer' | 'Autumn' | 'Winter';
export type EnvironmentSeasonSelection = 'Auto' | EnvironmentSeason;
export type EnvironmentQuality = 'Low' | 'Medium' | 'High';
export type ForestVisualTheme = 'personal' | 'shared';
export const SHARED_FOREST_DEFAULT_SEASON: EnvironmentSeason = 'Spring';
export const SOCIAL_FOREST_DEFAULT_SEASON = SHARED_FOREST_DEFAULT_SEASON;
export const FOREST_GRASS_HEIGHT_SCALE = 0.105;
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
  groundPlantColors?: readonly string[];
}

export const FOREST_FLOWER_COLORS = [
  '#EF75AF',
  '#FFD43B',
  '#A46BDB',
  '#F58B40',
  '#E85858',
  '#649FE8',
  '#FFF9E9',
] as const;

export const FOREST_FOLIAGE_COLORS = [
  '#8BCF5B',
  '#5FAE46',
  '#347A36',
  '#B7E36B',
] as const;

export const FOREST_GROUND_PALETTE = {
  baseGrass: '#79B85D',
  secondaryGrass: '#6EAA52',
  shadowMoss: '#4D7D3A',
  dryGrass: '#9ED67A',
  soil: '#5C8F44',
} as const;

export const SHARED_FOREST_VISUAL_THEME = {
  sky: {
    dayTop: '#8FD0FF',
    dayMiddle: '#B8E3FF',
    dayHorizon: '#EAF7FF',
    nightTop: '#20344B',
    nightMiddle: '#435C74',
    nightHorizon: '#71869C',
  },
  fog: {
    day: '#E3F3FC',
    night: '#526A78',
  },
  terrain: {
    Spring: { grass: FOREST_GROUND_PALETTE.baseGrass, soil: FOREST_GROUND_PALETTE.soil },
    Summer: { grass: FOREST_GROUND_PALETTE.baseGrass, soil: FOREST_GROUND_PALETTE.soil },
    Autumn: { grass: FOREST_GROUND_PALETTE.dryGrass, soil: FOREST_GROUND_PALETTE.soil },
    Winter: { grass: '#EFF3E9', soil: '#C7D5CE' },
  } satisfies Record<EnvironmentSeason, { grass: string; soil: string }>,
  mountain: {
    day: '#829D91',
    night: '#8799A3',
  },
  lighting: {
    day: {
      ambientColor: '#F4FAFF',
      ambientIntensity: 0.68,
      hemisphereColor: '#D9EEFF',
      hemisphereGround: '#4D7D3A',
      hemisphereIntensity: 0.84,
      directionalColor: '#FFF3D6',
      directionalIntensity: 1.22,
      fillColor: '#EAF6E3',
      fillIntensity: 0.2,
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
    grass: FOREST_GROUND_PALETTE.baseGrass,
    plant: '#5FAE46',
    bush: '#347A36',
    mushroom: '#df927c',
    mushroomStem: '#e5d7b9',
    rock: '#898b78',
    moss: '#5C8F44',
    flowerColors: [...FOREST_FLOWER_COLORS],
    leafColors: ['#8BCF5B', '#B7E36B', '#FFD43B'],
  },
  Summer: {
    grass: FOREST_GROUND_PALETTE.baseGrass,
    plant: '#5FAE46',
    bush: '#347A36',
    mushroom: '#dc8d60',
    mushroomStem: '#ded0b3',
    rock: '#777d6b',
    moss: '#5C8F44',
    flowerColors: [...FOREST_FLOWER_COLORS],
    leafColors: ['#8BCF5B', '#B7E36B', '#FFD43B'],
  },
  Autumn: {
    grass: FOREST_GROUND_PALETTE.dryGrass,
    plant: '#8BCF5B',
    bush: '#347A36',
    mushroom: '#c86e49',
    mushroomStem: '#d8c8a9',
    rock: '#817c69',
    moss: '#5C8F44',
    flowerColors: [...FOREST_FLOWER_COLORS],
    leafColors: ['#F58B40', '#FFD43B', '#E85858'],
  },
  Winter: {
    grass: '#aabbb0',
    plant: '#5FAE46',
    bush: '#347A36',
    mushroom: '#a9867a',
    mushroomStem: '#d7d9d0',
    rock: '#a4aaa3',
    moss: '#5C8F44',
    flowerColors: [...FOREST_FLOWER_COLORS],
    leafColors: ['#b2b6ae', '#c4c6bc', '#a8b2ad'],
  },
};

const SHARED_PALETTES: Record<EnvironmentSeason, LivingForestPalette> = {
  Spring: {
    grass: FOREST_GROUND_PALETTE.baseGrass,
    plant: '#5FAE46',
    bush: '#347A36',
    mushroom: '#F58B48',
    mushroomStem: '#FFF5DF',
    rock: '#858A71',
    moss: '#5C8F44',
    flowerColors: [...FOREST_FLOWER_COLORS],
    leafColors: ['#F58B48', '#FFD34E', '#ED7171'],
    groundPlantColors: [
      FOREST_GROUND_PALETTE.soil,
      FOREST_GROUND_PALETTE.dryGrass,
      FOREST_GROUND_PALETTE.secondaryGrass,
    ],
  },
  Summer: {
    grass: FOREST_GROUND_PALETTE.baseGrass,
    plant: '#5FAE46',
    bush: '#347A36',
    mushroom: '#F58B48',
    mushroomStem: '#FFF5DF',
    rock: '#727C67',
    moss: '#5C8F44',
    flowerColors: [...FOREST_FLOWER_COLORS],
    leafColors: ['#D9873F', '#C9713D', '#B85942'],
    groundPlantColors: [
      FOREST_GROUND_PALETTE.soil,
      FOREST_GROUND_PALETTE.dryGrass,
      FOREST_GROUND_PALETTE.secondaryGrass,
    ],
  },
  Autumn: {
    grass: FOREST_GROUND_PALETTE.dryGrass,
    plant: '#8BCF5B',
    bush: '#347A36',
    mushroom: '#ED7171',
    mushroomStem: '#FFF5DF',
    rock: '#86765F',
    moss: '#5C8F44',
    flowerColors: [...FOREST_FLOWER_COLORS],
    leafColors: ['#F58B48', '#FFD34E', '#ED7171'],
    groundPlantColors: [
      FOREST_GROUND_PALETTE.soil,
      FOREST_GROUND_PALETTE.dryGrass,
      FOREST_GROUND_PALETTE.secondaryGrass,
    ],
  },
  Winter: {
    grass: '#E4ECE6',
    plant: '#5FAE46',
    bush: '#347A36',
    mushroom: '#D9B8A2',
    mushroomStem: '#EDF1E9',
    rock: '#9EAEB3',
    moss: '#5C8F44',
    flowerColors: [...FOREST_FLOWER_COLORS],
    leafColors: ['#F3F0E5', '#D5DEDC', '#B3C7C7'],
    groundPlantColors: [
      FOREST_GROUND_PALETTE.soil,
      FOREST_GROUND_PALETTE.dryGrass,
      FOREST_GROUND_PALETTE.secondaryGrass,
    ],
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
  if (kind === 'grass' && season === 'Winter') return Math.ceil(count / 2);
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
  return kind !== 'grass' || season !== 'Winter' || index % 2 === 0;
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
    if (rootZones.length === 0) return true;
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
  const addPatchMany = (
    kind: LivingForestPropKind,
    count: number,
    patchSize: number,
    minRadius = 5,
    maxRadius = radius,
    clearance = 2.4,
  ) => {
    const density = visualTheme === 'shared' && ['grass', 'fern', 'bush', 'moss'].includes(kind)
      ? seasonDensity
      : 1;
    const desiredCount = scaledCount(Math.round(count * areaScale * density));
    const desiredPatches = Math.max(8, Math.ceil(desiredCount / patchSize));
    let added = 0;
    for (let patch = 0; patch < desiredPatches && added < desiredCount; patch += 1) {
      const center = pointInArea(minRadius, maxRadius);
      if (!isRootClear(center.x, center.z, clearance + 1)) continue;
      const remaining = desiredCount - added;
      const plantsInPatch = Math.min(patchSize + Math.floor(random() * 5), remaining);
      for (let plant = 0; plant < plantsInPatch && added < desiredCount; plant += 1) {
        const angle = random() * Math.PI * 2;
        const distance = Math.sqrt(random()) * (1.1 + random() * 1.8);
        const x = center.x + Math.cos(angle) * distance;
        const z = center.z + Math.sin(angle) * distance;
        if (!isRootClear(x, z, clearance)) continue;
        addPlacement(kind, x, z);
        added += 1;
      }
    }
  };

  addMany('grass', 17000, 4.5, radius, 2.4);
  const flowerPatchFactor = visualTheme === 'shared'
    ? season === 'Spring' ? 1.15 : season === 'Summer' ? 1 : season === 'Autumn' ? 0.55 : 0
    : 1;
  for (let patch = 0; patch < scaledCount(Math.round(84 * areaScale * flowerPatchFactor)); patch += 1) {
    const center = pointInArea(8, maxRadius(110) - 5);
    if (!isRootClear(center.x, center.z, 3.2)) continue;
    const flowersInPatch = 6 + Math.floor(random() * 5);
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
  addPatchMany('fern', 1000, 10, 6, maxRadius(110), 2.8);
  addPatchMany('mushroom', 72, 6, 5, maxRadius(100), 3.4);
  addPatchMany('bush', 320, 8, 8, maxRadius(112), 5);
  addMany('fallen-leaf', 560, 5, maxRadius(112), 2.4);
  addMany('rock', 150, 6, maxRadius(110), 3.4);
  addPatchMany('moss', 1000, 12, 6, maxRadius(110), 2.6);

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
    const clusterCount = scaledCount(Math.round(36 * areaScale * seasonDensity));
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
      const grassCount = 58 + Math.floor(random() * 36);
      for (let blade = 0; blade < grassCount; blade += 1) {
        const angle = random() * Math.PI * 2;
        const distance = Math.sqrt(random()) * (2.5 + random() * 2);
        const x = center.x + Math.cos(angle) * distance;
        const z = center.z + Math.sin(angle) * distance;
        if (isRootClear(x, z) && isRockClear(x, z)) addPlacement('grass', x, z);
      }

      if (season !== 'Winter') {
        const colors = flowerGroup();
        const flowers = 8 + Math.floor(random() * 9);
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
        scaledCount(Math.round(6 * areaScale * seasonDensity)),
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
      addRootRing('grass', zone, 36, zone.radius + 2.4, zone.radius + 7);
      addRootRing('fern', zone, 9, zone.radius + 3, zone.radius + 7);
      addRootRing('moss', zone, 14, zone.radius + 2.1, zone.radius + 5.5);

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
