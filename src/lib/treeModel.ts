import { getSeason } from '@/types/memory';
import type { Emotion, Memory, Season } from '@/types/memory';

export type TreePoint = [number, number, number];
export type TreeBranchKind = 'scaffold' | 'year' | 'season' | 'month' | 'event' | 'memory' | 'root';
export const TREE_BASE_HEIGHT = 6.4;
export const FRIEND_TREE_HEIGHT_RATIO = 0.86;
export const PERSONAL_TREE_SIZE_MULTIPLIER = 2;
export const FRIEND_TREE_SIZE_MULTIPLIER = 1.85;

export interface TreeCanopyPlacement {
  id: string;
  x: number;
  z: number;
  radius: number;
  isSelf: boolean;
}

export function getFriendTreeScale(referenceHeight: number, treeHeight: number): number {
  if (!Number.isFinite(referenceHeight) || referenceHeight <= 0
    || !Number.isFinite(treeHeight) || treeHeight <= 0) {
    throw new RangeError('Tree visual heights must be positive finite numbers.');
  }
  return referenceHeight * FRIEND_TREE_HEIGHT_RATIO / treeHeight;
}

export function resolveTreeCanopyOverlaps<T extends TreeCanopyPlacement>(
  placements: readonly T[],
  clearance = 0.6,
): T[] {
  if (!Number.isFinite(clearance) || clearance < 0) {
    throw new RangeError('Canopy clearance must be a non-negative finite number.');
  }
  placements.forEach(({ x, z, radius }) => {
    if (![x, z, radius].every(Number.isFinite) || radius <= 0) {
      throw new RangeError('Canopy positions and radii must be finite, with positive radii.');
    }
  });
  if (placements.filter(({ isSelf }) => isSelf).length > 1) {
    throw new RangeError('Canopy placement can contain at most one owner tree.');
  }

  const resolved: T[] = [];
  [...placements]
    .sort((first, second) => Number(second.isSelf) - Number(first.isSelf))
    .forEach((placement) => {
      if (placement.isSelf || !resolved.some((other) => canopiesOverlap(placement, other, clearance))) {
        resolved.push({ ...placement });
        return;
      }

      const step = Math.max(0.5, (placement.radius * 2 + clearance) / 8);
      const maximumSearchRadius = resolved.reduce((maximum, other) => Math.max(
        maximum,
        Math.hypot(other.x - placement.x, other.z - placement.z) + other.radius + placement.radius + clearance,
      ), 0);
      const angleOffset = createSeededRandom(placement.id)() * Math.PI * 2;
      const candidatesPerRing = 32;

      for (let ring = 1; ring * step <= maximumSearchRadius + step; ring += 1) {
        for (let candidate = 0; candidate < candidatesPerRing; candidate += 1) {
          const angle = angleOffset + (candidate * Math.PI * 2) / candidatesPerRing;
          const candidatePlacement = {
            ...placement,
            x: placement.x + Math.cos(angle) * ring * step,
            z: placement.z + Math.sin(angle) * ring * step,
          };
          if (resolved.some((other) => canopiesOverlap(candidatePlacement, other, clearance))) continue;
          resolved.push(candidatePlacement);
          return;
        }
      }

      throw new Error(`Could not find a non-overlapping location for tree "${placement.id}".`);
    });

  return resolved;
}

function canopiesOverlap(
  first: TreeCanopyPlacement,
  second: TreeCanopyPlacement,
  clearance: number,
): boolean {
  return Math.hypot(first.x - second.x, first.z - second.z) < first.radius + second.radius + clearance;
}

export interface EventGroup {
  eventName: string | null;
  memories: Memory[];
}

export interface MonthGroup {
  month: number;
  season: Season;
  events: EventGroup[];
  memories: Memory[];
}

export interface SeasonGroup {
  season: Season;
  months: MonthGroup[];
  memories: Memory[];
}

export interface YearGroup {
  year: number;
  seasons: SeasonGroup[];
  memories: Memory[];
}

export interface TreeBranchPlan {
  id: string;
  kind: TreeBranchKind;
  parentId?: string;
  start: TreePoint;
  control: TreePoint;
  end: TreePoint;
  radius: number;
  season?: Season;
  emotion?: Emotion;
  memoryId?: string;
}

export interface MemoryLeafPlan {
  memory: Memory;
  year: number;
  season: Season;
  month: number;
  eventName: string | null;
  position: TreePoint;
  collectionLeaves: TreePoint[];
}

export interface TreeFocusTarget {
  id: string;
  label: string;
  position: TreePoint;
  group: 'year' | 'season' | 'month' | 'event' | 'memory';
}

export interface TreePlan {
  height: number;
  years: YearGroup[];
  branches: TreeBranchPlan[];
  memories: MemoryLeafPlan[];
  foliage: TreePoint[];
  focusTargets: TreeFocusTarget[];
}

interface DateParts {
  year: number;
  month: number;
  time: number;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function getDateParts(memory: Memory): DateParts {
  const parsed = new Date(`${memory.memoryDate}T00:00:00`);
  const timestamp = new Date(memory.timestamp);
  const date = Number.isNaN(parsed.getTime()) ? timestamp : parsed;
  if (Number.isNaN(date.getTime())) return { year: 0, month: 1, time: 0 };
  return { year: date.getFullYear(), month: date.getMonth() + 1, time: date.getTime() };
}

export function createSeededRandom(seed: string | number): () => number {
  const text = String(seed);
  let state = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    state ^= text.charCodeAt(index);
    state = Math.imul(state, 16777619);
  }

  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildMemoryHierarchy(memories: Memory[]): YearGroup[] {
  const unique = new Map<string, Memory>();
  for (const memory of memories) {
    if (!unique.has(memory.id)) unique.set(memory.id, memory);
  }
  const ordered = [...unique.values()].sort((first, second) => {
    const firstDate = getDateParts(first);
    const secondDate = getDateParts(second);
    return firstDate.time - secondDate.time || first.id.localeCompare(second.id);
  });

  const years = new Map<number, Map<number, Map<string, Memory[]>>>();
  for (const memory of ordered) {
    const { year, month } = getDateParts(memory);
    let months = years.get(year);
    if (!months) {
      months = new Map();
      years.set(year, months);
    }
    let eventGroups = months.get(month);
    if (!eventGroups) {
      eventGroups = new Map();
      months.set(month, eventGroups);
    }
    const normalizedName = memory.eventName?.trim() || '';
    const eventKey = normalizedName.toLowerCase();
    const group = eventGroups.get(eventKey) || [];
    group.push(memory);
    eventGroups.set(eventKey, group);
  }

  return [...years.entries()].sort(([first], [second]) => first - second).map(([year, months]) => {
    const seasonMap = new Map<Season, MonthGroup[]>();
    for (const [month, eventGroups] of [...months.entries()].sort(([first], [second]) => first - second)) {
      const monthMemories = [...eventGroups.values()].flat();
      const season = getSeason(`${year}-${String(month).padStart(2, '0')}-01`);
      const events: EventGroup[] = [...eventGroups.entries()]
        .sort(([first], [second]) => first.localeCompare(second))
        .map(([key, group]) => ({
          eventName: key ? group[0].eventName?.trim() || null : null,
          memories: group,
        }));
      const seasonMonths = seasonMap.get(season) || [];
      seasonMonths.push({ month, season, events, memories: monthMemories });
      seasonMap.set(season, seasonMonths);
    }

    const seasons = [...seasonMap.entries()]
      .sort(([, firstMonths], [, secondMonths]) => firstMonths[0].month - secondMonths[0].month)
      .map(([season, seasonMonths]) => {
        return {
          season,
          months: seasonMonths,
          memories: seasonMonths.flatMap((month) => month.memories),
        };
      });
    return { year, seasons, memories: seasons.flatMap((season) => season.memories) };
  });
}

function add(first: TreePoint, second: TreePoint): TreePoint {
  return [first[0] + second[0], first[1] + second[1], first[2] + second[2]];
}

function scale(point: TreePoint, factor: number): TreePoint {
  return [point[0] * factor, point[1] * factor, point[2] * factor];
}

function midpoint(first: TreePoint, second: TreePoint): TreePoint {
  return scale(add(first, second), 0.5);
}

function branchControl(start: TreePoint, end: TreePoint, lift: number, sway: number): TreePoint {
  const middle = midpoint(start, end);
  return [middle[0] + sway, middle[1] + lift, middle[2] - sway * 0.38];
}

function quadraticPoint(branch: TreeBranchPlan, amount: number): TreePoint {
  const inverse = 1 - amount;
  return [
    inverse * inverse * branch.start[0] + 2 * inverse * amount * branch.control[0] + amount * amount * branch.end[0],
    inverse * inverse * branch.start[1] + 2 * inverse * amount * branch.control[1] + amount * amount * branch.end[1],
    inverse * inverse * branch.start[2] + 2 * inverse * amount * branch.control[2] + amount * amount * branch.end[2],
  ];
}

function horizontalDirection(angle: number, elevation: number): TreePoint {
  const horizontal = Math.cos(elevation);
  return [Math.cos(angle) * horizontal, Math.sin(elevation), Math.sin(angle) * horizontal];
}

function appendBranch(
  branches: TreeBranchPlan[],
  id: string,
  kind: TreeBranchKind,
  start: TreePoint,
  end: TreePoint,
  radius: number,
  lift: number,
  sway: number,
  season?: Season,
  emotion?: Emotion,
  memoryId?: string,
  parentId?: string,
): TreeBranchPlan {
  const branch: TreeBranchPlan = {
    id,
    kind,
    parentId,
    start,
    control: branchControl(start, end, lift, sway),
    end,
    radius,
    season,
    emotion,
    memoryId,
  };
  branches.push(branch);
  return branch;
}

function listFoliage(branches: TreeBranchPlan[], random: () => number, density: number): TreePoint[] {
  const foliage: TreePoint[] = [];
  for (const branch of branches) {
    if (branch.kind === 'root') continue;
    const dx = branch.end[0] - branch.start[0];
    const dy = branch.end[1] - branch.start[1];
    const dz = branch.end[2] - branch.start[2];
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const count = Math.max(1, Math.ceil(length * density * (branch.kind === 'scaffold' ? 1.5 : 0.8)));
    for (let index = 0; index < count; index += 1) {
      const amount = 0.14 + (index / Math.max(count - 1, 1)) * 0.72;
      const point = quadraticPoint(branch, amount);
      const angle = random() * Math.PI * 2;
      const offset = branch.kind === 'scaffold' ? 0.11 : 0.065;
      foliage.push([
        point[0] + Math.cos(angle) * offset * (0.4 + random()),
        point[1] + (random() - 0.25) * offset,
        point[2] + Math.sin(angle) * offset * (0.4 + random()),
      ]);
    }

    if (branch.kind !== 'scaffold' || branch.radius < 0.065) continue;
    const isCrown = branch.id.startsWith('scaffold-crown-');
    const isCrownLeader = branch.id.startsWith('scaffold-crown-leader-');
    const isMain = branch.id.startsWith('scaffold-main-');
    const leavesPerCluster = isCrownLeader ? 18 : isCrown ? 24 : isMain ? (branch.radius > 0.14 ? 38 : 20) : 20;
    const clusterCenter = quadraticPoint(branch, isCrownLeader || isCrown ? 0.7 : 0.78);
    const spread = isCrownLeader ? 0.2 : isCrown ? 0.26 : isMain ? 0.34 : 0.24;
    for (let index = 0; index < leavesPerCluster; index += 1) {
      const azimuth = random() * Math.PI * 2;
      const elevation = Math.asin(random() * 2 - 1);
      const distance = Math.cbrt(random());
      const horizontal = Math.cos(elevation) * distance;
      foliage.push([
        clusterCenter[0] + Math.cos(azimuth) * horizontal * spread * (0.82 + random() * 0.45),
        clusterCenter[1] + Math.sin(elevation) * spread * 0.78 + (random() - 0.5) * 0.08,
        clusterCenter[2] + Math.sin(azimuth) * horizontal * spread * (0.82 + random() * 0.45),
      ]);
    }
  }
  return foliage;
}

export function filterTreeMemories(memories: Memory[], emotion: Emotion | 'All'): Memory[] {
  return emotion === 'All' ? memories : memories.filter((memory) => memory.emotion === emotion);
}

export function getAlwaysVisiblePhotoMemoryIds(nodes: MemoryLeafPlan[]): string[] {
  return nodes
    .filter(({ memory }) => memory.isCollection || (memory.imageUrls?.length ?? 0) > 1)
    .map(({ memory }) => memory.id);
}

export function selectDetailedMemoryIds(
  nodes: MemoryLeafPlan[],
  cameraPosition: TreePoint,
  recentMemoryId?: string,
): string[] {
  const maximumCount = 31;
  const maximumDistance = 30;
  const alwaysVisibleIds = getAlwaysVisiblePhotoMemoryIds(nodes);
  const alwaysVisibleSet = new Set(alwaysVisibleIds);
  const remainingCount = Math.max(0, maximumCount - alwaysVisibleIds.length);
  const nearby = nodes.map((node) => {
    const dx = cameraPosition[0] - node.position[0];
    const dy = cameraPosition[1] - node.position[1];
    const dz = cameraPosition[2] - node.position[2];
    return { id: node.memory.id, distance: Math.sqrt(dx * dx + dy * dy + dz * dz) };
  })
    .filter((node) => node.distance < maximumDistance && !alwaysVisibleSet.has(node.id))
    .sort((first, second) => first.distance - second.distance || first.id.localeCompare(second.id))
    .map((node) => node.id);
  const detailedNearby = nearby.filter((id) => !alwaysVisibleSet.has(id)).slice(0, remainingCount);

  if (recentMemoryId
    && nodes.some((node) => node.memory.id === recentMemoryId)
    && !alwaysVisibleSet.has(recentMemoryId)
    && !detailedNearby.includes(recentMemoryId)) {
    return [...alwaysVisibleIds, recentMemoryId, ...detailedNearby.slice(0, Math.max(0, remainingCount - 1))];
  }
  return [...alwaysVisibleIds, ...detailedNearby];
}

export function buildTreePlan(
  memories: Memory[],
  userAge = 0,
  seed: string | number = 'memory-forest',
): TreePlan {
  const years = buildMemoryHierarchy(memories);
  const totalMemories = years.reduce((sum, year) => sum + year.memories.length, 0);
  const age = Number.isFinite(userAge) ? Math.max(0, userAge) : 0;
  const height = TREE_BASE_HEIGHT + Math.min(age * 0.03, 1.1) + Math.min(years.length * 0.05, 0.4);
  const random = createSeededRandom(seed);
  const branches: TreeBranchPlan[] = [];
  const focusTargets: TreeFocusTarget[] = [];
  const memoryLeaves: MemoryLeafPlan[] = [];
  const rootCount = 8;

  for (let index = 0; index < rootCount; index += 1) {
    const angle = (index / rootCount) * Math.PI * 2 + 0.17;
    const length = 1.05 + random() * 0.42;
    appendBranch(
      branches,
      `root-${index}`,
      'root',
      [0, 0.14, 0],
      [Math.cos(angle) * length, -0.07, Math.sin(angle) * length],
      0.19 + random() * 0.07,
      -0.08,
      Math.cos(angle) * 0.12,
    );
  }

  const scaffoldCount = Math.min(9, 7 + Math.floor(totalMemories / 30));
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let index = 0; index < scaffoldCount; index += 1) {
    const angle = index * goldenAngle + random() * 0.16;
    const level = index % 5;
    const startY = height * (0.18 + level * 0.13);
    const start: TreePoint = [0, startY, 0];
    const direction = horizontalDirection(angle, 0.17 + random() * 0.1 + level * 0.035);
    const canopyBalance = 1.08 - Math.abs(level - 2) * 0.08;
    const length = (1.72 + random() * 0.38 + Math.min(totalMemories * 0.0015, 0.18)) * canopyBalance;
    const end = add(start, scale(direction, length));
    end[1] += height * (0.03 + level * 0.005);
    const branch = appendBranch(
      branches,
      `scaffold-main-${index}`,
      'scaffold',
      start,
      end,
      0.205 - level * 0.024,
      0.31 + random() * 0.2,
      (random() - 0.5) * 0.45,
    );

    if (index % 3 !== 0) continue;
    const childStart = quadraticPoint(branch, 0.56);
    const side = index % 2 === 0 ? -1 : 1;
    const childAngle = angle + side * (0.56 + random() * 0.28);
    const childEnd = add(childStart, scale(horizontalDirection(childAngle, 0.38 + random() * 0.12), 0.9 + random() * 0.22));
    childEnd[1] += 0.22;
    const secondary = appendBranch(
      branches,
      `scaffold-secondary-${index}`,
      'scaffold',
      childStart,
      childEnd,
      0.068 + random() * 0.012,
      0.22,
      side * 0.13,
      undefined,
      undefined,
      undefined,
      branch.id,
    );
    if (index === 3) continue;
    const twigStart = quadraticPoint(secondary, 0.62);
    const twigAngle = childAngle + side * 0.52;
    const twigEnd = add(twigStart, scale(horizontalDirection(twigAngle, 0.48), 0.52 + random() * 0.18));
    twigEnd[1] += 0.13;
    appendBranch(
      branches,
      `scaffold-twig-${index}`,
      'scaffold',
      twigStart,
      twigEnd,
      0.03,
      0.12,
      (random() - 0.5) * 0.14,
      undefined,
      undefined,
      undefined,
      secondary.id,
    );
  }

  for (let index = 0; index < 3; index += 1) {
    const angle = goldenAngle * (index + 1.5) + random() * 0.12;
    const start: TreePoint = [0, height * (0.82 + index * 0.03), 0];
    const leaderEnd = add(start, scale(horizontalDirection(angle, 0.72 + index * 0.025), 0.68 + random() * 0.12));
    leaderEnd[1] += height * 0.018;
    const leader = appendBranch(
      branches,
      `scaffold-crown-leader-${index}`,
      'scaffold',
      start,
      leaderEnd,
      0.066,
      0.13,
      (random() - 0.5) * 0.12,
    );
    const twigStart = quadraticPoint(leader, 0.58);
    const twigAngle = angle + (index % 2 === 0 ? -0.5 : 0.5);
    const twigEnd = add(twigStart, scale(horizontalDirection(twigAngle, 0.68), 0.38 + random() * 0.1));
    twigEnd[1] += height * 0.012;
    appendBranch(
      branches,
      `scaffold-crown-leader-twig-${index}`,
      'scaffold',
      twigStart,
      twigEnd,
      0.025,
      0.08,
      (random() - 0.5) * 0.08,
      undefined,
      undefined,
      undefined,
      leader.id,
    );
  }

  for (let index = 0; index < 3; index += 1) {
    const angle = goldenAngle * (index + 2) + random() * 0.1;
    const start: TreePoint = [0, height * (0.78 + (index % 2) * 0.04), 0];
    const branchEnd = add(start, scale(horizontalDirection(angle, 0.48 + (index % 2) * 0.12), 0.92 + random() * 0.2));
    branchEnd[1] += height * 0.025;
    const crown = appendBranch(
      branches,
      `scaffold-crown-${index}`,
      'scaffold',
      start,
      branchEnd,
      0.074 + random() * 0.01,
      0.17,
      (random() - 0.5) * 0.2,
    );
    const twigStart = quadraticPoint(crown, 0.58);
    const twigEnd = add(twigStart, scale(horizontalDirection(angle + (index % 2 === 0 ? -0.62 : 0.62), 0.58), 0.48 + random() * 0.16));
    twigEnd[1] += 0.12;
    appendBranch(
      branches,
      `scaffold-crown-twig-${index}`,
      'scaffold',
      twigStart,
      twigEnd,
      0.028,
      0.1,
      (random() - 0.5) * 0.12,
      undefined,
      undefined,
      undefined,
      crown.id,
    );
  }

  for (const [yearIndex, year] of years.entries()) {
    const yearHeight = height * (0.2 + ((yearIndex + 0.5) / Math.max(years.length, 1)) * 0.68);
    const angle = yearIndex * goldenAngle + 0.4;
    const start: TreePoint = [0, yearHeight, 0];
    const direction = horizontalDirection(angle, 0.18 + (yearIndex % 3) * 0.08);
    const yearLength = 1.2 + Math.min(year.memories.length * 0.025, 0.8);
    const end = add(start, scale(direction, yearLength));
    end[1] += 0.32;
    const yearBranch = appendBranch(
      branches,
      `year-${year.year}`,
      'year',
      start,
      end,
      0.12,
      0.25,
      Math.sin(angle) * 0.25,
    );
    focusTargets.push({ id: `year:${year.year}`, label: `${year.year} · ${year.memories.length} memories`, position: end, group: 'year' });

    for (const [seasonIndex, season] of year.seasons.entries()) {
      const seasonT = 0.38 + (seasonIndex / Math.max(year.seasons.length, 1)) * 0.42;
      const seasonStart = quadraticPoint(yearBranch, seasonT);
      const seasonAngle = angle + (seasonIndex - (year.seasons.length - 1) / 2) * 0.42 + Math.PI / 2;
      const seasonEnd = add(seasonStart, scale(horizontalDirection(seasonAngle, 0.32), 0.95 + season.memories.length * 0.012));
      seasonEnd[1] += 0.18;
      const seasonBranch = appendBranch(
        branches,
        `season-${year.year}-${season.season}`,
        'season',
        seasonStart,
        seasonEnd,
        0.075,
        0.18,
        Math.cos(seasonAngle) * 0.12,
        season.season,
        undefined,
        undefined,
        yearBranch.id,
      );
      focusTargets.push({
        id: `season:${year.year}:${season.season}`,
        label: `${year.year} · ${season.season} · ${season.memories.length}`,
        position: seasonEnd,
        group: 'season',
      });

      for (const [monthIndex, month] of season.months.entries()) {
        const monthT = 0.3 + ((monthIndex + 1) / (season.months.length + 1)) * 0.5;
        const monthStart = quadraticPoint(seasonBranch, monthT);
        const monthAngle = seasonAngle + (monthIndex % 2 === 0 ? -0.62 : 0.62);
        const monthEnd = add(monthStart, scale(horizontalDirection(monthAngle, 0.42), 0.5 + Math.min(month.memories.length * 0.01, 0.35)));
        monthEnd[1] += 0.12;
        const monthBranch = appendBranch(
          branches,
          `month-${year.year}-${month.month}`,
          'month',
          monthStart,
          monthEnd,
          0.042,
          0.13,
          Math.sin(monthAngle) * 0.1,
          season.season,
          undefined,
          undefined,
          seasonBranch.id,
        );
        const monthLabel = MONTH_NAMES[month.month - 1];
        focusTargets.push({
          id: `month:${year.year}:${month.month}`,
          label: `${year.year} · ${monthLabel} · ${month.memories.length}`,
          position: monthEnd,
          group: 'month',
        });

        for (const [eventIndex, event] of month.events.entries()) {
          const eventName = event.eventName;
          let leafAnchor = monthEnd;
          let leafAnchorParentId = monthBranch.id;
          if (eventName) {
            const eventT = 0.25 + ((eventIndex + 1) / (month.events.length + 1)) * 0.45;
            const eventStart = quadraticPoint(monthBranch, eventT);
            const eventSide = eventIndex % 2 === 0 ? -1 : 1;
            const eventAngle = monthAngle + eventSide * (0.85 + (eventIndex % 3) * 0.1);
            leafAnchor = add(eventStart, scale(horizontalDirection(eventAngle, 0.48), 0.43));
            leafAnchor[1] += 0.14;
            const eventBranch = appendBranch(
              branches,
              `event-${year.year}-${month.month}-${eventIndex}`,
              'event',
              eventStart,
              leafAnchor,
              0.028,
              0.1,
              eventSide * 0.08,
              season.season,
              undefined,
              undefined,
              monthBranch.id,
            );
            leafAnchorParentId = eventBranch.id;
            focusTargets.push({
              id: `event:${year.year}:${month.month}:${eventName.toLowerCase()}`,
              label: `${year.year} · ${monthLabel} · ${eventName}`,
              position: leafAnchor,
              group: 'event',
            });
          }

          for (const [memoryIndex, memory] of event.memories.entries()) {
            const total = event.memories.length;
            const spread = total <= 1 ? 0 : (memoryIndex - (total - 1) / 2) * 0.11;
            const memoryPosition: TreePoint = [
              leafAnchor[0] + spread + (random() - 0.5) * 0.045,
              leafAnchor[1] + (random() - 0.5) * 0.08,
              leafAnchor[2] + (random() - 0.5) * 0.11,
            ];
            const memoryBranchStart = eventName ? leafAnchor : quadraticPoint(monthBranch, 0.72);
            const memoryParentId = eventName ? leafAnchorParentId : monthBranch.id;
            appendBranch(
              branches,
              `memory-${memory.id}`,
              'memory',
              memoryBranchStart,
              memoryPosition,
              0.024,
              0.095,
              spread * 0.35,
              season.season,
              memory.emotion,
              memory.id,
              memoryParentId,
            );
            const collectionLeaves: TreePoint[] = [];
            const mediaCount = Math.min(memory.imageUrls?.length || 1, 5);
            for (let leafIndex = 1; leafIndex < mediaCount; leafIndex += 1) {
              const leafAngle = (leafIndex / mediaCount) * Math.PI * 2 + random() * 0.2;
              collectionLeaves.push([
                memoryPosition[0] + Math.cos(leafAngle) * 0.34,
                memoryPosition[1] + (leafIndex % 2 ? 0.12 : -0.1),
                memoryPosition[2] + Math.sin(leafAngle) * 0.34,
              ]);
            }
            memoryLeaves.push({
              memory,
              year: year.year,
              season: season.season,
              month: month.month,
              eventName,
              position: memoryPosition,
              collectionLeaves,
            });
            focusTargets.push({
              id: `memory:${memory.id}`,
              label: `${year.year} · ${monthLabel}${eventName ? ` · ${eventName}` : ''} · ${memory.description.slice(0, 34)}`,
              position: memoryPosition,
              group: 'memory',
            });
          }
        }
      }
    }
  }

  const density = Math.min(1.35 + totalMemories * 0.002, 1.6);
  const foliage = listFoliage(branches, random, density);

  return { height, years, branches, memories: memoryLeaves, foliage, focusTargets };
}
