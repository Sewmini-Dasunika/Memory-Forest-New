import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { LivingForestEnvironment } from '@/components/LivingForestEnvironment';
import {
  createBranchNetworkGeometry,
  createLeafShapeGeometry,
  createOrnamentalFoliageInstanceMatrices,
  createPersonalForestTerrainGeometry,
  createTreeBarkMaterial,
  createTreeTrunkGeometry,
  createTreeVisualBounds,
  getForestTerrainElevation,
  getOrnamentalTreeBarkColor,
  ORNAMENTAL_TREE_BARK_COLORS,
  getOrnamentalFoliageLeafBudget,
  getOrnamentalTreeTargetHeight,
  getPersonalForestTerrainElevation,
} from '@/lib/treeGeometry';
import {
  createForestBoundaryTreePlan,
  createPersonalWoodlandTreePlan,
  FOREST_FOLIAGE_COLORS,
  SHARED_FOREST_VISUAL_THEME,
  type ForestPlacementConstraints,
  type EnvironmentQuality,
  type EnvironmentSeason,
  type ForestVisualTheme,
  type WoodlandTreePlacement,
} from '@/lib/livingForest';
import {
  buildTreePlan,
  PERSONAL_TREE_SIZE_MULTIPLIER,
  TREE_BASE_HEIGHT,
  type TreeBranchPlan,
  type TreePlan,
} from '@/lib/treeModel';
import {
  getProtectedForestMountainRadius,
  type ProtectedForestRegion,
} from '@/lib/relationshipCategories';

const NO_RAYCAST = () => {};
const TERRAIN_SIZE = 620;
const TERRAIN_SEGMENTS = 96;

interface PersonalForestLandscapeProps {
  seed: string;
  season: EnvironmentSeason;
  quality: EnvironmentQuality;
  isNight: boolean;
  terrainSize?: number;
  socialRegion?: ProtectedForestRegion;
  visualTheme?: ForestVisualTheme;
  isolated?: boolean;
  functionalTreeHeight?: number;
}

export function PersonalForestLandscape({
  seed,
  season,
  quality,
  isNight,
  terrainSize: requestedTerrainSize,
  socialRegion,
  visualTheme = 'personal',
  isolated = false,
  functionalTreeHeight,
}: PersonalForestLandscapeProps) {
  const treeHeightReference = functionalTreeHeight
    ?? TREE_BASE_HEIGHT * PERSONAL_TREE_SIZE_MULTIPLIER;
  const [pondLocationState, setPondLocationState] = useState<{
    seed: string;
    region: ProtectedForestRegion | undefined;
    location: { x: number; z: number } | null;
  } | null>(null);
  const pondLocationReady = pondLocationState?.seed === seed && pondLocationState.region === socialRegion;
  const pondLocation = pondLocationReady ? pondLocationState.location : null;
  const reportPondLocation = useCallback((location: { x: number; z: number } | null) => {
    setPondLocationState({ seed, region: socialRegion, location });
  }, [seed, socialRegion]);
  const groundElevation = useMemo(
    () => socialRegion
      ? (x: number, z: number) => getForestTerrainElevation(seed, x, z)
      : (x: number, z: number) => getPersonalForestTerrainElevation(seed, x, z),
    [seed, socialRegion],
  );
  const mountainRadius = socialRegion
    ? getProtectedForestMountainRadius(socialRegion.outerRadius)
    : 246;
  const landscapeRadius = socialRegion
    ? mountainRadius - 50
    : TERRAIN_SIZE / 2 - 20;
  const terrainSize = Math.max(
    TERRAIN_SIZE,
    requestedTerrainSize ?? 0,
    socialRegion ? (mountainRadius + 100) * 2 : 0,
  );
  const placementConstraints = useMemo<ForestPlacementConstraints>(
    () => {
      if (socialRegion) return {
        radius: landscapeRadius,
        treeMinRadius: socialRegion.outerRadius + 18,
        treeMaxRadius: mountainRadius - 44,
        protectionZones: socialRegion.zones,
        treeExclusionZones: [...socialRegion.zones, ...socialRegion.visibilityZones],
        rootZones: socialRegion.rootZones,
      };
      return isolated ? { radius: 116, rootZones: [{ x: 0, z: 0, radius: 16 }] } : {};
    },
    [isolated, landscapeRadius, mountainRadius, socialRegion],
  );
  const terrain = useMemo(
    () => createPersonalForestTerrainGeometry(
      seed,
      terrainSize,
      TERRAIN_SEGMENTS,
      groundElevation,
      socialRegion
        ? socialRegion.zones.map(({ x, z, radius }) => ({ x, z, radius }))
        : [{ x: 0, z: 0, radius: 24 }],
    ),
    [groundElevation, seed, socialRegion, terrainSize],
  );
  const terrainMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    roughness: 1,
    metalness: 0,
    vertexColors: true,
    flatShading: true,
  }), []);
  const trees = useMemo(
    () => {
      const outerTrees = createPersonalWoodlandTreePlan(
        seed,
        quality,
        groundElevation,
        placementConstraints,
      );
      if (!socialRegion) return outerTrees;
      const boundaryTrees = createForestBoundaryTreePlan(
        seed,
        groundElevation,
        socialRegion.outerRadius,
        [...socialRegion.zones, ...socialRegion.visibilityZones],
        mountainRadius - 30,
        outerTrees,
      );
      return [...outerTrees, ...boundaryTrees];
    },
    [groundElevation, mountainRadius, placementConstraints, quality, seed, socialRegion],
  );

  useEffect(() => () => terrain.dispose(), [terrain]);
  useEffect(() => () => terrainMaterial.dispose(), [terrainMaterial]);

  return (
    <group>
      <SkyDome isNight={isNight} />
      <mesh geometry={terrain} material={terrainMaterial} receiveShadow />
      {(isolated || socialRegion) && (
        <LivingForestEnvironment
          seed={seed}
          seasonSelection={season}
          quality={quality}
          groundElevation={groundElevation}
          constraints={placementConstraints}
          visualTheme={visualTheme}
        />
      )}
      {!isolated && (
        <>
          <MountainRing
            seed={seed}
            isNight={isNight}
            radius={mountainRadius}
            groundElevation={groundElevation}
            season={season}
          />
          {socialRegion && (
            <BoundaryRockClusters
              seed={seed}
              radius={mountainRadius - 28}
              groundElevation={groundElevation}
              protectionZones={[...socialRegion.zones, ...socialRegion.visibilityZones]}
            />
          )}
          {socialRegion && (
            <ForestFloorCluster
              seed={seed}
              groundElevation={groundElevation}
              protectedRegion={socialRegion}
              outerRadius={mountainRadius - 38}
            />
          )}
          {socialRegion && pondLocationReady && (
            <NaturalPineCluster
              seed={seed}
              groundElevation={groundElevation}
              protectedRegion={socialRegion}
              outerRadius={mountainRadius - 38}
              pondLocation={pondLocation ?? undefined}
              functionalTreeHeight={treeHeightReference}
            />
          )}
          {socialRegion && pondLocationReady && (
            <NaturalPineCluster
              seed={`${seed}:hill-gap-pines`}
              groundElevation={groundElevation}
              protectedRegion={socialRegion}
              outerRadius={mountainRadius - 38}
              pondLocation={pondLocation ?? undefined}
              outerGapFill
              treeCount={800}
              existingTrees={trees}
              functionalTreeHeight={treeHeightReference}
            />
          )}
          {socialRegion && pondLocationReady && (
            <NaturalPineCluster
              seed={`${seed}:outer-pines`}
              groundElevation={groundElevation}
              protectedRegion={socialRegion}
              outerRadius={mountainRadius - 38}
              pondLocation={pondLocation ?? undefined}
              sectorIndex={6}
              isOuterCluster
              functionalTreeHeight={treeHeightReference}
            />
          )}
          {socialRegion && pondLocationReady && (
            <NaturalBroadleafCluster
              seed={seed}
              groundElevation={groundElevation}
              protectedRegion={socialRegion}
              outerRadius={mountainRadius - 38}
              pondLocation={pondLocation ?? undefined}
              sectorIndex={1}
              functionalTreeHeight={treeHeightReference}
            />
          )}
          {socialRegion && pondLocationReady && (
            <NaturalBroadleafCluster
              seed={`${seed}:second-broadleaf`}
              groundElevation={groundElevation}
              protectedRegion={socialRegion}
              outerRadius={mountainRadius - 38}
              pondLocation={pondLocation ?? undefined}
              sectorIndex={2}
              functionalTreeHeight={treeHeightReference}
            />
          )}
          {socialRegion && pondLocationReady && (
            <NaturalBroadleafCluster
              seed={`${seed}:outer-broadleaf`}
              groundElevation={groundElevation}
              protectedRegion={socialRegion}
              outerRadius={mountainRadius - 38}
              pondLocation={pondLocation ?? undefined}
              sectorIndex={6}
              isOuterCluster
              functionalTreeHeight={treeHeightReference}
            />
          )}
          {socialRegion && pondLocationReady && (
            <NaturalBroadleafCluster
              seed={`${seed}:outer-birch-aspen`}
              groundElevation={groundElevation}
              protectedRegion={socialRegion}
              outerRadius={mountainRadius - 38}
              pondLocation={pondLocation ?? undefined}
              sectorIndex={0}
              isOuterCluster
              treeType="birch"
              functionalTreeHeight={treeHeightReference}
            />
          )}
          {socialRegion && pondLocationReady && (
            <NaturalBroadleafCluster
              seed={`${seed}:outer-seasonal-accent`}
              groundElevation={groundElevation}
              protectedRegion={socialRegion}
              outerRadius={mountainRadius - 38}
              pondLocation={pondLocation ?? undefined}
              sectorIndex={3}
              isOuterCluster
              treeType="seasonal"
              functionalTreeHeight={treeHeightReference}
            />
          )}
          {socialRegion && pondLocationReady && (
            <NaturalBlossomCluster
              seed={seed}
              groundElevation={groundElevation}
              protectedRegion={socialRegion}
              outerRadius={mountainRadius - 38}
              pondLocation={pondLocation ?? undefined}
              sectorIndex={3}
              functionalTreeHeight={treeHeightReference}
            />
          )}
          {socialRegion && (
            <NaturalPalmCluster
              seed={seed}
              groundElevation={groundElevation}
              protectedRegion={socialRegion}
              outerRadius={mountainRadius - 38}
              sectorIndex={4}
              woodlandTrees={trees}
              functionalTreeHeight={treeHeightReference}
              onPondLocationChange={reportPondLocation}
            />
          )}
          {socialRegion && pondLocationReady && (
            <NaturalGnarledCluster
              seed={seed}
              groundElevation={groundElevation}
              protectedRegion={socialRegion}
              outerRadius={mountainRadius - 38}
              pondLocation={pondLocation ?? undefined}
              sectorIndex={5}
              functionalTreeHeight={treeHeightReference}
            />
          )}
          {socialRegion && pondLocationReady && (
            <WeepingWillowClusters
              seed={seed}
              groundElevation={groundElevation}
              protectedRegion={socialRegion}
              outerRadius={mountainRadius - 38}
              pondLocation={pondLocation ?? undefined}
              woodlandTrees={trees}
              functionalTreeHeight={treeHeightReference}
            />
          )}
          {socialRegion
            ? (
              <OrnamentalForestTrees
                seed={seed}
                season={season}
                trees={trees}
                visualTheme={visualTheme}
                functionalTreeHeight={treeHeightReference}
              />
            )
            : <WoodlandTrees seed={seed} season={season} trees={trees} />}
        </>
      )}
      <CloudLayer seed={seed} isNight={isNight} quality={quality} />
    </group>
  );
}

function createDataTexture(
  data: Uint8Array<ArrayBuffer>,
  size: number,
  seed: string,
  repeat: number,
  color = false,
): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  texture.name = `${seed}-personal-forest-${color ? 'albedo' : 'surface'}`;
  return texture;
}

function textureNoise(x: number, y: number, seed: string, salt: number): number {
  let value = Math.imul(x + salt, 0x45d9f3b) ^ Math.imul(y - salt, 0x119de1f3);
  for (let index = 0; index < seed.length; index += 1) {
    value = Math.imul(value ^ seed.charCodeAt(index), 0x01000193);
  }
  value ^= value >>> 16;
  value = Math.imul(value, 0x7feb352d);
  value ^= value >>> 15;
  return (value >>> 0) / 4294967295;
}

function createSoftCloudTexture(seed: string): THREE.DataTexture {
  const width = 256;
  const height = 128;
  const data = new Uint8Array(width * height * 4);
  const lobes = [
    { x: 0.18, y: 0.58, rx: 0.13, ry: 0.2, weight: 0.72 },
    { x: 0.34, y: 0.46, rx: 0.16, ry: 0.28, weight: 0.9 },
    { x: 0.52, y: 0.4, rx: 0.18, ry: 0.33, weight: 1 },
    { x: 0.7, y: 0.48, rx: 0.16, ry: 0.26, weight: 0.88 },
    { x: 0.85, y: 0.58, rx: 0.12, ry: 0.19, weight: 0.68 },
    { x: 0.42, y: 0.68, rx: 0.2, ry: 0.17, weight: 0.58 },
    { x: 0.64, y: 0.67, rx: 0.19, ry: 0.17, weight: 0.55 },
  ];

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const u = x / (width - 1);
      const v = y / (height - 1);
      const density = lobes.reduce((total, lobe) => {
        const dx = (u - lobe.x) / lobe.rx;
        const dy = (v - lobe.y) / lobe.ry;
        return total + lobe.weight * Math.exp(-2.2 * (dx * dx + dy * dy));
      }, 0);
      const edgeNoise = (textureNoise(x, y, seed, 71) - 0.5) * 0.1;
      const alpha = THREE.MathUtils.smoothstep(density + edgeNoise, 0.28, 0.9);
      const offset = (y * width + x) * 4;
      const shade = THREE.MathUtils.smoothstep(v, 0.42, 0.98) * 0.45;
      data[offset] = Math.round(255 + (216 - 255) * shade);
      data[offset + 1] = Math.round(255 + (232 - 255) * shade);
      data[offset + 2] = Math.round(255 + (247 - 255) * shade);
      data[offset + 3] = Math.round(alpha * 255);
    }
  }

  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  texture.name = `${seed}-soft-clouds`;
  return texture;
}

function SkyDome({ isNight }: { isNight: boolean }) {
  const geometry = useMemo(() => {
    const sky = new THREE.SphereGeometry(800, 40, 24);
    const positions = sky.getAttribute('position');
    const colors = new Float32Array(positions.count * 3);
    const top = new THREE.Color(
      isNight ? SHARED_FOREST_VISUAL_THEME.sky.nightTop : SHARED_FOREST_VISUAL_THEME.sky.dayTop,
    );
    const middle = new THREE.Color(
      isNight ? SHARED_FOREST_VISUAL_THEME.sky.nightMiddle : SHARED_FOREST_VISUAL_THEME.sky.dayMiddle,
    );
    const horizon = new THREE.Color(
      isNight ? SHARED_FOREST_VISUAL_THEME.sky.nightHorizon : SHARED_FOREST_VISUAL_THEME.sky.dayHorizon,
    );
    for (let index = 0; index < positions.count; index += 1) {
      const height = THREE.MathUtils.clamp((positions.getY(index) + 60) / 620, 0, 1);
      const color = height <= 0.5
        ? horizon.clone().lerp(middle, THREE.MathUtils.smoothstep(height, 0.02, 0.5))
        : middle.clone().lerp(top, THREE.MathUtils.smoothstep(height, 0.5, 0.86));
      colors[index * 3] = color.r;
      colors[index * 3 + 1] = color.g;
      colors[index * 3 + 2] = color.b;
    }
    sky.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return sky;
  }, [isNight]);
  const material = useMemo(() => new THREE.MeshBasicMaterial({
    side: THREE.BackSide,
    vertexColors: true,
    depthWrite: false,
    fog: false,
  }), []);
  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);
  return <mesh geometry={geometry} material={material} frustumCulled={false} raycast={NO_RAYCAST} />;
}

function CloudLayer({
  seed,
  isNight,
  quality,
}: {
  seed: string;
  isNight: boolean;
  quality: EnvironmentQuality;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const cloudCount = quality === 'Low' ? 8 : quality === 'High' ? 21 : 15;
  const cloudTexture = useMemo(() => createSoftCloudTexture(`${seed}:clouds`), [seed]);
  const cloudMaterial = useMemo(() => new THREE.SpriteMaterial({
    map: cloudTexture,
    color: isNight ? '#A7B9C9' : '#FFFFFF',
    transparent: true,
    opacity: isNight ? 0.58 : 0.78,
    depthWrite: false,
    fog: true,
  }), [cloudTexture, isNight]);
  const clouds = useMemo(() => {
    const random = seededRandom(`${seed}:clouds`);
    const clusterCount = Math.ceil(cloudCount / 3);
    const clusters = Array.from({ length: clusterCount }, (_, index) => {
      const angle = (index / clusterCount) * Math.PI * 2 + (random() - 0.5) * 0.5;
      const radius = 155 + random() * 110;
      return {
        x: Math.cos(angle) * radius,
        y: 170 + random() * 36,
        z: Math.sin(angle) * radius,
        speed: 0.65 + random() * 1.15,
        phase: random() * Math.PI * 2,
        direction: random() > 0.18 ? 1 : -1,
      };
    });
    return Array.from({ length: cloudCount }, (_, index) => {
      const cluster = clusters[Math.floor(index / 3)];
      const offsetAngle = random() * Math.PI * 2;
      const offsetRadius = 14 + random() * 25;
      return {
        position: [
          cluster.x + Math.cos(offsetAngle) * offsetRadius,
          cluster.y + (random() - 0.5) * 8,
          cluster.z + Math.sin(offsetAngle) * offsetRadius,
        ] as [number, number, number],
        sizeScale: index % 6 === 1 ? 1.55 : index % 6 === 4 ? 1.3 : 1,
        width: 28 + random() * 18,
        height: 11 + random() * 6,
        speed: cluster.speed,
        phase: cluster.phase + (random() - 0.5) * 0.18,
        direction: cluster.direction,
      };
    });
  }, [cloudCount, seed]);

  useEffect(() => () => {
    cloudTexture.dispose();
    cloudMaterial.dispose();
  }, [cloudMaterial, cloudTexture]);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    groupRef.current.children.forEach((child, index) => {
      const cloud = clouds[index];
      child.position.x += delta * cloud.speed * cloud.direction;
      child.position.y = cloud.position[1] + Math.sin(state.clock.elapsedTime * 0.12 + cloud.phase) * 1.4;
      child.position.z += Math.cos(state.clock.elapsedTime * 0.08 + cloud.phase) * delta * 0.12;
      if (cloud.direction > 0 && child.position.x > 360) child.position.x = -360;
      if (cloud.direction < 0 && child.position.x < -360) child.position.x = 360;
    });
  });

  return (
    <group ref={groupRef}>
      {clouds.map((cloud, index) => (
        <sprite
          key={index}
          position={cloud.position}
          scale={[cloud.width * cloud.sizeScale, cloud.height * cloud.sizeScale, 1]}
          material={cloudMaterial}
          raycast={NO_RAYCAST}
        />
      ))}
    </group>
  );
}

function WoodlandTrees({
  seed,
  season,
  trees,
}: {
  seed: string;
  season: EnvironmentSeason;
  trees: ReturnType<typeof createPersonalWoodlandTreePlan>;
}) {
  const broadleafRef = useRef<THREE.InstancedMesh>(null);
  const evergreenRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const branchRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const geometries = useMemo(() => ({
    trunk: new THREE.CylinderGeometry(0.25, 0.42, 1, 8, 4),
    branch: new THREE.CylinderGeometry(0.04, 0.11, 1, 6, 2),
    broadleaf: createIrregularCanopyGeometry(),
    evergreen: createEvergreenGeometry(),
  }), []);
  const materials = useMemo(() => ({
    trunk: new THREE.MeshStandardMaterial({ color: '#ffffff', map: createBarkTexture(seed), roughness: 0.94 }),
    crown: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.91 }),
  }), [seed]);
  const crownColors = useMemo(() => getWoodlandCrownColors(season), [season]);
  const instanceCounts = useMemo(() => ({
    broadleaf: trees.filter((tree) => !tree.evergreen).length * 5,
    evergreen: trees.filter((tree) => tree.evergreen).length,
    branches: trees.length * 4,
  }), [trees]);

  useEffect(() => () => Object.values(geometries).forEach((geometry) => geometry.dispose()), [geometries]);
  useEffect(() => () => {
    materials.trunk.map?.dispose();
    materials.trunk.dispose();
    materials.crown.dispose();
  }, [materials]);

  useLayoutEffect(() => {
    const broadleaves: Array<{
      position: THREE.Vector3;
      scale: THREE.Vector3;
      rotation: number;
      color: string;
      leanX: number;
      leanZ: number;
    }> = [];
    const evergreens: Array<{ tree: typeof trees[number]; index: number }> = [];
    const branchInstances: Array<{ position: THREE.Vector3; direction: THREE.Vector3; length: number; radius: number }> = [];
    trees.forEach((tree) => {
      const leanX = tree.leanX ?? 0;
      const leanZ = tree.leanZ ?? 0;
      const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(leanX, 0, leanZ));
      const root = new THREE.Vector3(tree.x, tree.y, tree.z);
      for (let branch = 0; branch < 4; branch += 1) {
        const angle = tree.phase + branch * Math.PI / 2 + 0.2;
        const startHeight = tree.height * (0.42 + branch * 0.055);
        const length = tree.width * (0.45 + (branch % 2) * 0.12);
        const startOffset = new THREE.Vector3(0, startHeight, 0);
        const endOffset = startOffset.clone().add(
          new THREE.Vector3(Math.cos(angle) * length, tree.height * 0.13, Math.sin(angle) * length),
        );
        const start = startOffset.applyQuaternion(lean).add(root);
        const end = endOffset.applyQuaternion(lean).add(root);
        const direction = end.clone().sub(start);
        branchInstances.push({
          position: start.clone().add(end).multiplyScalar(0.5),
          direction,
          length: direction.length(),
          radius: tree.width * 0.035,
        });
      }

      if (tree.evergreen) {
        evergreens.push({ tree, index: evergreens.length });
        return;
      }
      for (let crown = 0; crown < 5; crown += 1) {
        const angle = tree.phase + crown * Math.PI * 2 / 5;
        const ring = crown < 4 ? tree.width * 0.22 : 0;
        const center = new THREE.Vector3(
          Math.cos(angle) * ring,
          tree.height * (0.66 + (crown === 4 ? 0.13 : (crown % 2) * 0.04)),
          Math.sin(angle) * ring,
        ).applyQuaternion(lean).add(root);
        broadleaves.push({
          position: center,
          scale: new THREE.Vector3(tree.width * (0.35 + (crown % 2) * 0.05), tree.height * 0.24, tree.width * 0.35),
          rotation: angle,
          color: crownColors[(tree.colorIndex + crown) % crownColors.length],
          leanX,
          leanZ,
        });
      }
    });

    trees.forEach((tree, index) => {
      const leanX = tree.leanX ?? 0;
      const leanZ = tree.leanZ ?? 0;
      dummy.position.set(0, tree.height * 0.42, 0)
        .applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(leanX, 0, leanZ)))
        .add(new THREE.Vector3(tree.x, tree.y, tree.z));
      dummy.rotation.set(leanX, tree.phase, leanZ);
      dummy.scale.set(tree.width * 0.15, tree.height * 0.84, tree.width * 0.15);
      dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(index, dummy.matrix);
    });
    broadleaves.forEach((crown, index) => {
      dummy.position.copy(crown.position);
      dummy.rotation.set(crown.leanX, crown.rotation, crown.leanZ);
      dummy.scale.copy(crown.scale);
      dummy.updateMatrix();
      broadleafRef.current?.setMatrixAt(index, dummy.matrix);
      broadleafRef.current?.setColorAt(index, new THREE.Color(crown.color));
    });
    evergreens.forEach(({ tree }, index) => {
      const leanX = tree.leanX ?? 0;
      const leanZ = tree.leanZ ?? 0;
      dummy.position.set(0, tree.height * 0.52, 0)
        .applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(leanX, 0, leanZ)))
        .add(new THREE.Vector3(tree.x, tree.y, tree.z));
      dummy.rotation.set(leanX, tree.phase, leanZ);
      dummy.scale.set(tree.width * 0.7, tree.height * 0.92, tree.width * 0.7);
      dummy.updateMatrix();
      evergreenRef.current?.setMatrixAt(index, dummy.matrix);
      evergreenRef.current?.setColorAt(index, new THREE.Color(crownColors[tree.colorIndex % crownColors.length]));
    });
    branchInstances.forEach((branch, index) => {
      dummy.position.copy(branch.position);
      dummy.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, branch.direction.normalize());
      dummy.scale.set(branch.radius, branch.length, branch.radius);
      dummy.updateMatrix();
      branchRef.current?.setMatrixAt(index, dummy.matrix);
    });
    if (trunkRef.current) trunkRef.current.instanceMatrix.needsUpdate = true;
    if (branchRef.current) branchRef.current.instanceMatrix.needsUpdate = true;
    if (broadleafRef.current) {
      broadleafRef.current.instanceMatrix.needsUpdate = true;
      if (broadleafRef.current.instanceColor) broadleafRef.current.instanceColor.needsUpdate = true;
    }
    if (evergreenRef.current) {
      evergreenRef.current.instanceMatrix.needsUpdate = true;
      if (evergreenRef.current.instanceColor) evergreenRef.current.instanceColor.needsUpdate = true;
    }
    trunkRef.current?.computeBoundingSphere();
    branchRef.current?.computeBoundingSphere();
    broadleafRef.current?.computeBoundingSphere();
    evergreenRef.current?.computeBoundingSphere();
  }, [crownColors, dummy, trees]);

  return (
    <>
      <instancedMesh ref={trunkRef} args={[geometries.trunk, materials.trunk, trees.length]} castShadow receiveShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={branchRef} args={[geometries.branch, materials.trunk, instanceCounts.branches]} raycast={NO_RAYCAST} />
      <instancedMesh ref={broadleafRef} args={[geometries.broadleaf, materials.crown, instanceCounts.broadleaf]} raycast={NO_RAYCAST} />
      <instancedMesh ref={evergreenRef} args={[geometries.evergreen, materials.crown, instanceCounts.evergreen]} raycast={NO_RAYCAST} />
    </>
  );
}

interface OrnamentalTreeTemplate {
  plan: TreePlan;
  trunk: THREE.BufferGeometry;
  branches: THREE.BufferGeometry;
  foliage: THREE.Matrix4[];
  bounds: THREE.Box3;
}

interface OrnamentalTreeInstance {
  placement: WoodlandTreePlacement;
  template: OrnamentalTreeTemplate;
  transform: THREE.Matrix4;
  colorIndex: number;
  barkColor: string;
  visualHeight: number;
}

const ORNAMENTAL_TEMPLATE_COUNT = 4;

function getOrnamentalHeightVariation(height: number, minHeight: number, maxHeight: number): number {
  return THREE.MathUtils.clamp((height - minHeight) / (maxHeight - minHeight), 0, 1);
}

function getNaturalOrnamentalModelHeight(
  functionalTreeHeight: number,
  sourceHeight: number,
  minHeight: number,
  maxHeight: number,
  crownHeightFactor: number,
): number {
  return getOrnamentalTreeTargetHeight(
    functionalTreeHeight,
    getOrnamentalHeightVariation(sourceHeight, minHeight, maxHeight),
  ) / crownHeightFactor;
}

function OrnamentalForestTrees({
  seed,
  season,
  trees,
  visualTheme,
  functionalTreeHeight,
}: {
  seed: string;
  season: EnvironmentSeason;
  trees: WoodlandTreePlacement[];
  visualTheme: ForestVisualTheme;
  functionalTreeHeight: number;
}) {
  const templates = useMemo<OrnamentalTreeTemplate[]>(() => (
    Array.from({ length: ORNAMENTAL_TEMPLATE_COUNT }, (_, index) => {
      const templateSeed = `${seed}:ornamental-tree:${index}`;
      const plan = buildTreePlan([], 0, templateSeed);
      const foliage = createOrnamentalFoliageInstanceMatrices(plan, templateSeed);
      return {
        plan,
        trunk: createTreeTrunkGeometry(plan.height, hashSeed(templateSeed)),
        branches: createBranchNetworkGeometry(plan.branches),
        foliage,
        bounds: createTreeVisualBounds(plan, hashSeed(templateSeed), foliage),
      };
    })
  ), [seed]);
  const leafGeometry = useMemo(() => createLeafShapeGeometry(4, 2), []);
  const bark = useMemo(() => {
    const material = createTreeBarkMaterial(hashSeed(`${seed}:ornamental-bark`));
    material.material.vertexColors = false;
    return material;
  }, [seed]);
  const leafMaterials = useMemo(() => [
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 }),
    new THREE.MeshStandardMaterial({ color: '#f1f7e9', roughness: 0.92 }),
    new THREE.MeshStandardMaterial({ color: '#dce8ce', roughness: 0.94 }),
  ], []);
  const foliageColors = useMemo(() => {
    return getWoodlandCrownColors(season);
  }, [season]);
  const groupedInstances = useMemo(() => {
    const groups = Array.from({ length: ORNAMENTAL_TEMPLATE_COUNT }, () => [] as OrnamentalTreeInstance[]);
    trees.forEach((placement, index) => {
      const variant = hashSeed(`${seed}:woodland:${index}:${placement.x.toFixed(2)}:${placement.z.toFixed(2)}`)
        % ORNAMENTAL_TEMPLATE_COUNT;
      const template = templates[variant];
      const widthScale = placement.width / 5;
      const position = new THREE.Vector3(placement.x, placement.y, placement.z);
      const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(
        placement.leanX ?? 0,
        placement.phase,
        placement.leanZ ?? 0,
      ));
      const horizontalTransform = new THREE.Matrix4().compose(
        position,
        rotation,
        new THREE.Vector3(widthScale, 1, widthScale),
      );
      const unitBounds = template.bounds.clone().applyMatrix4(horizontalTransform);
      const unitHeight = unitBounds.getSize(new THREE.Vector3()).y;
      const visualHeight = getOrnamentalTreeTargetHeight(
        functionalTreeHeight,
        getOrnamentalHeightVariation(placement.height, 8, 24),
      );
      const scale = visualHeight / unitHeight;
      const transform = new THREE.Matrix4().compose(
        position,
        rotation,
        new THREE.Vector3(scale * widthScale, scale, scale * widthScale),
      );
      groups[variant].push({
        placement,
        template,
        transform,
        colorIndex: placement.colorIndex,
        barkColor: getOrnamentalTreeBarkColor(
          `${seed}:${placement.x.toFixed(2)}:${placement.z.toFixed(2)}`,
        ),
        visualHeight,
      });
    });
    return groups;
  }, [functionalTreeHeight, seed, templates, trees]);

  useEffect(() => () => {
    templates.forEach(({ trunk, branches }) => {
      trunk.dispose();
      branches.dispose();
    });
    leafGeometry.dispose();
  }, [leafGeometry, templates]);
  useEffect(() => () => bark.dispose(), [bark]);
  useEffect(() => () => leafMaterials.forEach((material) => material.dispose()), [leafMaterials]);

  return (
    <group>
      {groupedInstances.map((instances, index) => (
        <InstancedOrnamentalTreeVariant
          key={`${seed}:ornamental-variant:${index}`}
          instances={instances}
          leafGeometry={leafGeometry}
          leafMaterials={leafMaterials}
          barkMaterial={bark.material}
          foliageColors={foliageColors}
        />
      ))}
    </group>
  );
}

function InstancedOrnamentalTreeVariant({
  instances,
  leafGeometry,
  leafMaterials,
  barkMaterial,
  foliageColors,
}: {
  instances: OrnamentalTreeInstance[];
  leafGeometry: THREE.BufferGeometry;
  leafMaterials: THREE.Material[];
  barkMaterial: THREE.MeshStandardMaterial;
  foliageColors: string[];
}) {
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const branchRef = useRef<THREE.InstancedMesh>(null);
  const foliageRef = useRef<THREE.InstancedMesh>(null);
  const camera = useThree((state) => state.camera);
  const budgetsRef = useRef<number[]>([]);
  const scratchMatrix = useMemo(() => new THREE.Matrix4(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const barkTint = useMemo(() => new THREE.Color(), []);
  const capacity = instances.length * getOrnamentalFoliageLeafBudget(0);

  const updateFoliage = useCallback((cameraPosition: THREE.Vector3, force = false) => {
    const nextBudgets = instances.map((instance) => {
      const { placement } = instance;
      const dx = cameraPosition.x - placement.x;
      const dy = cameraPosition.y - placement.y - instance.visualHeight * 0.5;
      const dz = cameraPosition.z - placement.z;
      const distanceSquared = dx * dx + dy * dy + dz * dz;
      return getOrnamentalFoliageLeafBudget(Math.sqrt(distanceSquared));
    });
    if (!force && nextBudgets.every((budget, index) => budget === budgetsRef.current[index])) return;

    const mesh = foliageRef.current;
    if (!mesh) return;
    let instanceIndex = 0;
    instances.forEach((instance, treeIndex) => {
      const leafCount = Math.min(
        nextBudgets[treeIndex],
        instance.template.foliage.length,
      );
      for (let leaf = 0; leaf < leafCount; leaf += 1) {
        const sourceIndex = Math.floor((leaf * instance.template.foliage.length) / leafCount);
        scratchMatrix.multiplyMatrices(instance.transform, instance.template.foliage[sourceIndex]);
        mesh.setMatrixAt(instanceIndex, scratchMatrix);
        scratchColor.set(foliageColors[(instance.colorIndex + sourceIndex) % foliageColors.length]);
        mesh.setColorAt(instanceIndex, scratchColor);
        instanceIndex += 1;
      }
    });
    mesh.count = instanceIndex;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    budgetsRef.current = nextBudgets;
  }, [foliageColors, instances, scratchColor, scratchMatrix]);

  useLayoutEffect(() => {
    instances.forEach((instance, index) => {
      trunkRef.current?.setMatrixAt(index, instance.transform);
      branchRef.current?.setMatrixAt(index, instance.transform);
      barkTint.set(instance.barkColor);
      trunkRef.current?.setColorAt(index, barkTint);
      branchRef.current?.setColorAt(index, barkTint);
    });
    if (trunkRef.current) {
      trunkRef.current.instanceMatrix.needsUpdate = true;
      if (trunkRef.current.instanceColor) trunkRef.current.instanceColor.needsUpdate = true;
      trunkRef.current.computeBoundingSphere();
    }
    if (branchRef.current) {
      branchRef.current.instanceMatrix.needsUpdate = true;
      if (branchRef.current.instanceColor) branchRef.current.instanceColor.needsUpdate = true;
      branchRef.current.computeBoundingSphere();
    }
    budgetsRef.current = [];
    updateFoliage(camera.position, true);
  }, [barkTint, camera.position, instances, updateFoliage]);

  useFrame(({ camera: activeCamera }) => updateFoliage(activeCamera.position));

  if (instances.length === 0) return null;
  return (
    <>
      <instancedMesh
        ref={trunkRef}
        args={[instances[0].template.trunk, barkMaterial, instances.length]}
        castShadow
        receiveShadow
        raycast={NO_RAYCAST}
      />
      <instancedMesh
        ref={branchRef}
        args={[instances[0].template.branches, barkMaterial, instances.length]}
        castShadow
        raycast={NO_RAYCAST}
      />
      <instancedMesh
        ref={foliageRef}
        args={[leafGeometry, leafMaterials, capacity]}
        raycast={NO_RAYCAST}
      />
    </>
  );
}

function getWoodlandCrownColors(season: EnvironmentSeason): string[] {
  const freshLeaves = [
    FOREST_FOLIAGE_COLORS[2],
    FOREST_FOLIAGE_COLORS[1],
    FOREST_FOLIAGE_COLORS[0],
    FOREST_FOLIAGE_COLORS[3],
    FOREST_FOLIAGE_COLORS[1],
  ];
  if (season === 'Autumn') return [freshLeaves[2], freshLeaves[1], freshLeaves[0], freshLeaves[3], freshLeaves[1]];
  if (season === 'Winter') return [freshLeaves[2], freshLeaves[1], freshLeaves[1], freshLeaves[0], freshLeaves[2]];
  return freshLeaves;
}

function hashSeed(value: string): number {
  let state = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    state = Math.imul(state ^ value.charCodeAt(index), 0x01000193);
  }
  return state >>> 0;
}

function createIrregularCanopyGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const positions = geometry.getAttribute('position');
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const y = positions.getY(index);
    const z = positions.getZ(index);
    const irregularity = 1 + Math.sin(x * 7.3 + z * 4.1) * 0.09 + Math.cos(y * 6.2 + x * 3.4) * 0.06;
    positions.setXYZ(index, x * irregularity, y * irregularity, z * irregularity);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function createEvergreenGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const levels = [
    { y: -0.5, radius: 0.36 },
    { y: -0.14, radius: 0.49 },
    { y: -0.08, radius: 0.3 },
    { y: 0.18, radius: 0.37 },
    { y: 0.24, radius: 0.2 },
    { y: 0.46, radius: 0.26 },
    { y: 0.5, radius: 0 },
  ];
  const sides = 12;
  levels.forEach((level, ring) => {
    for (let side = 0; side < sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2;
      const scallop = 1 + Math.sin(angle * 3 + ring * 0.7) * 0.08;
      positions.push(
        Math.cos(angle) * level.radius * scallop,
        level.y,
        Math.sin(angle) * level.radius * scallop,
      );
      if (ring < levels.length - 1) {
        const current = ring * sides + side;
        const nextSide = ring * sides + (side + 1) % sides;
        const upper = (ring + 1) * sides + side;
        const upperNext = (ring + 1) * sides + (side + 1) % sides;
        indices.push(current, upper, nextSide, nextSide, upper, upperNext);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createBarkTexture(seed: string): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = (y * size + x) * 4;
      const grain = textureNoise(x, y, seed, 53);
      const groove = Math.sin(x * 0.33 + Math.sin(y * 0.08) * 2 + seed.length) * 12;
      const value = THREE.MathUtils.clamp(105 + grain * 50 + groove, 55, 180);
      data[index] = value;
      data[index + 1] = value * 0.72;
      data[index + 2] = value * 0.48;
      data[index + 3] = 255;
    }
  }
  return createDataTexture(data, size, seed, 1, true);
}

function createNaturalPineCrownGeometry(seed: string): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const rings = [
    { y: -0.48, radius: 0.28 },
    { y: -0.28, radius: 0.42 },
    { y: -0.08, radius: 0.34 },
    { y: 0.12, radius: 0.28 },
    { y: 0.32, radius: 0.19 },
    { y: 0.48, radius: 0.06 },
  ];
  const sides = 18;
  rings.forEach((ring, ringIndex) => {
    for (let side = 0; side < sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2;
      const jitter = Math.sin(side * 2.13 + ringIndex * 1.71 + seed.length) * 0.11
        + Math.cos(side * 4.37 - ringIndex * 0.83 + seed.length * 0.2) * 0.06;
      const droop = ringIndex > 1 ? Math.sin(angle * 3 + ringIndex) * 0.035 : 0;
      positions.push(
        Math.cos(angle) * ring.radius * (1 + jitter),
        ring.y + droop,
        Math.sin(angle) * ring.radius * (1 + jitter * 0.72),
      );
      if (ringIndex < rings.length - 1) {
        const current = ringIndex * sides + side;
        const nextSide = ringIndex * sides + (side + 1) % sides;
        const upper = (ringIndex + 1) * sides + side;
        const upperNext = (ringIndex + 1) * sides + (side + 1) % sides;
        indices.push(current, upper, nextSide, nextSide, upper, upperNext);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

type BarkPattern = 'conifer' | 'broadleaf' | 'birch' | 'palm' | 'blossom' | 'fantasy';

function createNaturalBarkTexture(seed: string, pattern: BarkPattern): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const random = seededRandom(`${seed}:bark:${pattern}`);
  const phase = random() * Math.PI * 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const verticalGrain = Math.sin(u * Math.PI * 2 * 19 + Math.sin(v * 18 + phase) * 0.65);
      const fineGrain = Math.sin(u * Math.PI * 2 * 43 + v * 13 + phase);
      const barkRings = Math.sin(v * Math.PI * 2 * 7 + Math.sin(u * 21 + phase) * 0.18);
      const twistedGrain = Math.sin((u * 15 + v * 4 + Math.sin(v * 9 + phase) * 0.3) * Math.PI * 2);
      const barkPlates = Math.sin(u * Math.PI * 2 * 7 + Math.sin(v * 12 + phase) * 0.55)
        * Math.sin(v * Math.PI * 2 * 5 + Math.sin(u * 8 + phase) * 0.4);
      const verticalCracks = Math.pow(
        Math.max(0, Math.sin(u * Math.PI * 2 * 13 + Math.sin(v * 9 + phase) * 0.7)),
        12,
      );
      const noise = random() * 2 - 1;
      let grain: number;
      switch (pattern) {
        case 'palm':
          grain = barkRings * 0.2 + fineGrain * 0.035 + noise * 0.05;
          break;
        case 'blossom':
          grain = verticalGrain * 0.085 + barkRings * 0.075 + fineGrain * 0.04 + noise * 0.045;
          break;
        case 'fantasy':
          grain = twistedGrain * 0.15 + fineGrain * 0.05 + noise * 0.055;
          break;
        case 'broadleaf':
          grain = verticalGrain * 0.16 + fineGrain * 0.055 + noise * 0.065;
          break;
        case 'birch':
          grain = verticalGrain * 0.04 + fineGrain * 0.025 + noise * 0.025;
          break;
        case 'conifer':
          grain = verticalGrain * 0.15 + barkPlates * 0.17 + fineGrain * 0.07
            - verticalCracks * 0.28 + noise * 0.11;
          break;
        default:
          grain = verticalGrain * 0.13 + fineGrain * 0.06 + noise * 0.045;
      }
      const markCellX = Math.floor(u * 10);
      const markCellY = Math.floor(v * 42);
      const markHash = Math.sin((markCellX * 127.1 + markCellY * 311.7 + phase) * 0.1)
        * 43758.5453;
      const markFraction = markHash - Math.floor(markHash);
      const markCenter = markFraction * 0.72 + 0.14;
      const markWidth = 0.08 + markFraction * 0.18;
      const markPosition = (u * 10) % 1;
      const markRowPosition = (v * 42) % 1;
      const birchMark = pattern === 'birch'
        ? THREE.MathUtils.clamp(
          (1 - Math.abs(markPosition - markCenter) / markWidth)
            * (1 - Math.abs(markRowPosition - 0.5) / 0.16),
          0,
          1,
        )
        : 0;
      const shade = Math.round(pattern === 'birch'
        ? THREE.MathUtils.lerp(244 + grain * 45, 70, birchMark)
        : THREE.MathUtils.clamp(216 + grain * 95, 0, 255));
      const index = (y * size + x) * 4;
      data[index] = shade;
      data[index + 1] = shade;
      data[index + 2] = shade;
      data[index + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const PINE_BARK_PALETTES = [
  ...ORNAMENTAL_TREE_BARK_COLORS.map((color, index) => ({
    lower: ORNAMENTAL_TREE_BARK_COLORS[(index + 5) % ORNAMENTAL_TREE_BARK_COLORS.length],
    middle: color,
    upper: ORNAMENTAL_TREE_BARK_COLORS[(index + 9) % ORNAMENTAL_TREE_BARK_COLORS.length],
  })),
];

function createNaturalPineTrunkGeometry(seed: string): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(0.22, 0.42, 1, 16, 8);
  const positions = geometry.getAttribute('position');
  const phase = hashSeed(`${seed}:pine-trunk-profile`) * 0.0001;
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const y = positions.getY(index);
    const z = positions.getZ(index);
    const angle = Math.atan2(z, x);
    const height = y + 0.5;
    const verticalGroove = Math.sin(angle * 7 + Math.sin(height * 5 + phase) * 0.5);
    const barkPlate = Math.sin(angle * 5 + phase)
      * Math.sin(height * Math.PI * 10 + Math.sin(angle * 3) * 0.45);
    const rootFlare = Math.pow(1 - height, 2) * Math.sin(angle * 5 + phase) * 0.1;
    const irregularity = 1
      + verticalGroove * 0.035
      + barkPlate * 0.025
      + Math.sin(angle * 13 + height * 8 + phase) * 0.018
      + rootFlare;
    positions.setXYZ(index, x * irregularity, y, z * irregularity);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function NaturalPineCluster({
  seed,
  groundElevation,
  protectedRegion,
  outerRadius,
  sectorIndex = 0,
  isOuterCluster = false,
  outerGapFill = false,
  treeCount,
  anchorLocation,
  pondLocation,
  existingTrees,
  functionalTreeHeight,
}: {
  seed: string;
  groundElevation: (x: number, z: number) => number;
  protectedRegion: ProtectedForestRegion;
  outerRadius: number;
  sectorIndex?: number;
  isOuterCluster?: boolean;
  outerGapFill?: boolean;
  treeCount?: number;
  anchorLocation?: { x: number; z: number };
  pondLocation?: { x: number; z: number };
  existingTrees?: readonly WoodlandTreePlacement[];
  functionalTreeHeight: number;
}) {
  const crownGeometry = useMemo(() => createNaturalPineCrownGeometry(seed), [seed]);
  const barkTexture = useMemo(() => createNaturalBarkTexture(seed, 'conifer'), [seed]);
  const trunkGeometry = useMemo(() => createNaturalPineTrunkGeometry(seed), [seed]);
  const branchGeometry = useMemo(() => new THREE.CylinderGeometry(0.035, 0.18, 1, 8, 3), []);
  const crownMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.9,
    flatShading: true,
  }), []);
  const trunkMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#80583C',
    roughness: 0.95,
    map: barkTexture,
    bumpMap: barkTexture,
    bumpScale: 0.14,
  }), [barkTexture]);
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const branchRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);

  const trees = useMemo(() => {
    const random = seededRandom(`${seed}:natural-pines`);
    const groveZones = protectedRegion.zones.filter((zone) => zone.category !== null);
    const sortedAngles = groveZones
      .map((zone) => Math.atan2(zone.z, zone.x))
      .sort((first, second) => first - second);
    const openSectors = sortedAngles.map((angle, index) => {
      const next = sortedAngles[(index + 1) % sortedAngles.length];
      let gap = next - angle;
      if (index === sortedAngles.length - 1) gap = next + Math.PI * 2 - angle;
      return { angle: angle + gap * 0.5, gap };
    }).sort((first, second) => second.gap - first.gap);
    const sector = openSectors[sectorIndex]
      ?? openSectors[0]
      ?? { angle: random() * Math.PI * 2, gap: 0.82 };

    const clusterRadius = outerGapFill
      ? outerRadius - 20
      : isOuterCluster
        ? Math.min(outerRadius - 28, protectedRegion.outerRadius + 64)
        : Math.max(
          150,
          Math.min(outerRadius - 28, protectedRegion.outerRadius * 0.72),
        );
    const clusterSize = treeCount ?? (isOuterCluster ? 36 : 72);
    const angleSpread = isOuterCluster ? Math.min(0.38, sector.gap * 0.4) : 0.82;
    const outerGapPhase = outerGapFill ? random() * Math.PI * 2 : 0;
    const outerGapTreesPerCluster = 200;
    const outerGapClusterCount = Math.ceil(clusterSize / outerGapTreesPerCluster);
    const outerGapClusterCenters = outerGapFill
      ? Array.from({ length: outerGapClusterCount }, (_, index) => {
        const angle = outerGapPhase
          + index * Math.PI * 2 / outerGapClusterCount
          + (random() - 0.5) * 0.4;
        return { angle };
      })
      : [];
    const outerGapMicroCenters = outerGapClusterCenters.map((center) => {
      const maxOffset = Math.min(105, clusterRadius * 0.55);
      return Array.from({ length: 6 }, () => ({
        angle: center.angle + (random() - 0.5) * maxOffset * 2 / clusterRadius,
        radius: clusterRadius + (random() - 0.5) * 8,
      }));
    });
    const outerGapClusterTreeCounts = outerGapClusterCenters.map(() => 0);
    const outerGapClusterAttempts = outerGapClusterCenters.map(() => 0);
    let outerGapClusterIndex = 0;
    const anchorAngle = anchorLocation
      ? Math.atan2(
        anchorLocation.z - (pondLocation?.z ?? 0),
        anchorLocation.x - (pondLocation?.x ?? 0),
      )
      : sector.angle;
    const exclusion = [
      ...protectedRegion.zones,
      ...protectedRegion.visibilityZones,
      ...protectedRegion.rootZones,
    ];
    const placements: Array<{
      x: number;
      y: number;
      z: number;
      height: number;
      width: number;
      phase: number;
      barkPalette: number;
      trunkScale: number;
      trunkHeight: number;
      branchScale: number;
    }> = [];
    let attempts = 0;
    const maxAttempts = anchorLocation
      ? clusterSize * 120
      : outerGapFill
        ? clusterSize * 100
        : isOuterCluster
          ? clusterSize * 32
          : 2200;
    while (
      (outerGapFill ? outerGapClusterIndex < outerGapClusterCount : placements.length < clusterSize)
      && attempts < maxAttempts
    ) {
      if (outerGapFill) {
        const clusterTreeLimit = Math.min(
          outerGapTreesPerCluster,
          clusterSize - outerGapClusterIndex * outerGapTreesPerCluster,
        );
        if (outerGapClusterTreeCounts[outerGapClusterIndex] >= clusterTreeLimit) {
          outerGapClusterIndex += 1;
          continue;
        }
        outerGapClusterAttempts[outerGapClusterIndex] += 1;
        if (outerGapClusterAttempts[outerGapClusterIndex] > clusterTreeLimit * 100) {
          outerGapClusterIndex += 1;
          continue;
        }
      }
      attempts += 1;
      const angle = anchorLocation
        ? anchorAngle + (random() - 0.5) * 1.8
        : outerGapFill
          ? 0
          : sector.angle + (random() - 0.5) * angleSpread;
      const distance = anchorLocation
        ? 34 + random() * 36
        : outerGapFill
          ? 0
          : clusterRadius + (random() - 0.5) * 25;
      const gapMicroCenter = outerGapFill
        ? outerGapMicroCenters[outerGapClusterIndex][
          Math.floor(random() * outerGapMicroCenters[outerGapClusterIndex].length)
        ]
        : null;
      const gapAngle = outerGapFill
        ? gapMicroCenter!.angle + (random() - 0.5) * 72 / clusterRadius
        : 0;
      const gapRadius = outerGapFill
        ? gapMicroCenter!.radius + (random() - 0.5) * 18
        : 0;
      const x = anchorLocation
        ? anchorLocation.x + Math.cos(angle) * distance
        : outerGapFill
          ? Math.cos(gapAngle) * gapRadius
          : Math.cos(angle) * distance;
      const z = anchorLocation
        ? anchorLocation.z + Math.sin(angle) * distance
        : outerGapFill
          ? Math.sin(gapAngle) * gapRadius
          : Math.sin(angle) * distance;
      if (Math.hypot(x, z) > outerRadius) continue;
      if (
        outerGapFill
        && Math.abs(Math.hypot(x, z) - clusterRadius) > 14
      ) continue;
      if (anchorLocation && Math.hypot(x - anchorLocation.x, z - anchorLocation.z) < 31) continue;
      if (pondLocation && Math.hypot(x - pondLocation.x, z - pondLocation.z) < 38) continue;
      if (exclusion.some((zone) => (
        Math.hypot(x - zone.x, z - zone.z) < zone.radius + 8
      ))) continue;
      if (placements.some((pine) => (
        Math.hypot(x - pine.x, z - pine.z) < (outerGapFill ? 5.5 : 5.6)
      ))) continue;
      if (existingTrees?.some((tree) => (
        Math.hypot(x - tree.x, z - tree.z) < tree.width * (outerGapFill ? 0.6 : 0.32) + 3.5
      ))) continue;
      const sourceHeight = 11 + random() * 8;
      const heightScale = outerGapFill ? 0.78 + random() * 0.44 : 1;
      placements.push({
        x,
        y: groundElevation(x, z),
        z,
        height: getNaturalOrnamentalModelHeight(
          functionalTreeHeight,
          sourceHeight,
          11,
          19,
          1.04,
        ) * heightScale,
        width: 3.8 + random() * 2.8,
        phase: random() * Math.PI * 2,
        barkPalette: Math.floor(random() * PINE_BARK_PALETTES.length),
        trunkScale: 0.92 + random() * 0.34,
        trunkHeight: 0.92 + random() * 0.08,
        branchScale: 0.84 + random() * 0.32,
      });
      if (outerGapFill) outerGapClusterTreeCounts[outerGapClusterIndex] += 1;
    }
    return placements;
  }, [
    functionalTreeHeight,
    anchorLocation,
    existingTrees,
    groundElevation,
    isOuterCluster,
    outerGapFill,
    outerRadius,
    pondLocation,
    protectedRegion,
    sectorIndex,
    seed,
    treeCount,
  ]);

  useLayoutEffect(() => {
    trees.forEach((pine, pineIndex) => {
      for (let crown = 0; crown < 5; crown += 1) {
        const index = pineIndex * 5 + crown;
        dummy.position.set(
          pine.x,
          pine.y + pine.height * (0.52 + crown * 0.095),
          pine.z,
        );
        dummy.rotation.set(0, pine.phase + crown * 0.7, 0);
        dummy.scale.set(
          pine.width * (0.76 - crown * 0.105),
          pine.height * (0.24 - crown * 0.014),
          pine.width * (0.76 - crown * 0.105),
        );
        dummy.updateMatrix();
        crownRef.current?.setMatrixAt(index, dummy.matrix);
        scratchColor.set(FOREST_FOLIAGE_COLORS[pineIndex % FOREST_FOLIAGE_COLORS.length]);
        crownRef.current?.setColorAt(index, scratchColor);
      }

      const trunkSegments = 8;
      const trunkPath = Array.from({ length: trunkSegments + 1 }, (_, step) => {
        const progress = step / trunkSegments;
        return new THREE.Vector3(
          pine.x
            + Math.sin(progress * Math.PI * 1.15 + pine.phase) * pine.width * 0.055 * progress
            + Math.sin(progress * 7.5 + pine.phase) * pine.width * 0.018,
          pine.y + progress * pine.height * pine.trunkHeight,
          pine.z
            + Math.sin(progress * Math.PI * 0.9 + pine.phase * 0.6) * pine.width * 0.045 * progress
            + Math.sin(progress * 5.2 + pine.phase * 0.75) * pine.width * 0.012,
        );
      });
      for (let segment = 0; segment < trunkSegments; segment += 1) {
        const start = trunkPath[segment];
        const end = trunkPath[segment + 1];
        const direction = end.clone().sub(start);
        const taper = (1 - (segment / trunkSegments) * 0.62)
          * (1 + Math.sin(segment * 2.4 + pine.phase) * 0.06);
        dummy.position.copy(start).add(end).multiplyScalar(0.5);
        dummy.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, direction.clone().normalize());
        const trunkRadius = pine.width * 0.09 * pine.trunkScale * taper;
        dummy.scale.set(trunkRadius, direction.length(), trunkRadius);
        dummy.updateMatrix();
        const instance = pineIndex * trunkSegments + segment;
        trunkRef.current?.setMatrixAt(instance, dummy.matrix);
        const bark = PINE_BARK_PALETTES[pine.barkPalette];
        const progress = segment / trunkSegments;
        const barkTone = progress < 0.34
          ? bark.lower
          : progress > 0.72 ? bark.upper : bark.middle;
        scratchColor.set(barkTone).offsetHSL(0, 0, Math.sin(pine.phase + segment * 1.3) * 0.035);
        trunkRef.current?.setColorAt(instance, scratchColor);
      }
      for (let branch = 0; branch < 8; branch += 1) {
        const angle = pine.phase + branch * Math.PI / 4 + Math.sin(branch * 2.3 + pine.phase) * 0.12;
        const branchHeight = pine.height * (0.34 + (branch % 4) * 0.13);
        const length = pine.width * (0.36 + (branch % 2) * 0.08) * pine.branchScale;
        const progress = branchHeight / (pine.height * pine.trunkHeight);
        const pathIndex = Math.min(trunkSegments - 1, Math.floor(progress * trunkSegments));
        const start = trunkPath[pathIndex].clone().lerp(
          trunkPath[pathIndex + 1],
          progress * trunkSegments - pathIndex,
        );
        const end = start.clone().add(new THREE.Vector3(
          Math.cos(angle) * length,
          -pine.height * (0.025 + (branch % 3) * 0.008),
          Math.sin(angle) * length,
        ));
        const direction = end.clone().sub(start);
        dummy.position.copy(start).add(end).multiplyScalar(0.5);
        dummy.quaternion.setFromUnitVectors(
          THREE.Object3D.DEFAULT_UP,
          direction.clone().normalize(),
        );
        const branchRadius = pine.width * (0.028 + (branch % 3) * 0.003);
        dummy.scale.set(branchRadius, direction.length(), branchRadius);
        dummy.updateMatrix();
        branchRef.current?.setMatrixAt(pineIndex * 8 + branch, dummy.matrix);
        scratchColor.set(getOrnamentalTreeBarkColor(`${seed}:pine-branch:${pineIndex}:${branch}`));
        branchRef.current?.setColorAt(pineIndex * 8 + branch, scratchColor);
      }
    });
    if (crownRef.current) {
      crownRef.current.count = trees.length * 5;
      crownRef.current.instanceMatrix.needsUpdate = true;
      if (crownRef.current.instanceColor) crownRef.current.instanceColor.needsUpdate = true;
      crownRef.current.computeBoundingSphere();
    }
    if (trunkRef.current) {
      trunkRef.current.count = trees.length * 8;
      trunkRef.current.instanceMatrix.needsUpdate = true;
      if (trunkRef.current.instanceColor) trunkRef.current.instanceColor.needsUpdate = true;
      trunkRef.current.computeBoundingSphere();
    }
    if (branchRef.current) {
      branchRef.current.count = trees.length * 8;
      branchRef.current.instanceMatrix.needsUpdate = true;
      if (branchRef.current.instanceColor) branchRef.current.instanceColor.needsUpdate = true;
      branchRef.current.computeBoundingSphere();
    }
  }, [dummy, scratchColor, seed, trees]);
  useEffect(() => () => {
    crownGeometry.dispose();
    barkTexture.dispose();
    trunkGeometry.dispose();
    branchGeometry.dispose();
    crownMaterial.dispose();
    trunkMaterial.dispose();
  }, [barkTexture, branchGeometry, crownGeometry, crownMaterial, trunkGeometry, trunkMaterial]);

  if (trees.length === 0) return null;
  return (
    <group>
      <instancedMesh
        ref={trunkRef}
        args={[trunkGeometry, trunkMaterial, trees.length * 8]}
        castShadow
        receiveShadow
        raycast={NO_RAYCAST}
      />
      <instancedMesh
        ref={branchRef}
        args={[branchGeometry, trunkMaterial, trees.length * 8]}
        castShadow
        raycast={NO_RAYCAST}
      />
      <instancedMesh
        ref={crownRef}
        args={[crownGeometry, crownMaterial, trees.length * 5]}
        castShadow
        receiveShadow
        raycast={NO_RAYCAST}
      />
    </group>
  );
}

function createWeepingWillowCurtainGeometry(seed: string): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [];
  const indices: number[] = [];
  const ringCount = 13;
  const radialSegments = 7;
  const phase = (hashSeed(seed) / 0xffffffff) * Math.PI * 2;

  for (let ring = 0; ring < ringCount; ring += 1) {
    const progress = ring / (ringCount - 1);
    const radius = (0.08 + Math.sin(Math.PI * (0.08 + progress * 0.84)) * 0.27)
      * (1 - progress * 0.34);
    const centerX = Math.sin(progress * 4.2 + phase) * progress * 0.13;
    const centerZ = Math.cos(progress * 3.3 + phase * 0.7) * progress * 0.11;
    for (let radial = 0; radial < radialSegments; radial += 1) {
      const angle = (radial / radialSegments) * Math.PI * 2;
      const unevenness = 1 + Math.sin(angle * 3 + progress * 12 + phase) * 0.11;
      positions.push(
        centerX + Math.cos(angle) * radius * unevenness,
        0.5 - progress,
        centerZ + Math.sin(angle) * radius * unevenness,
      );
      if (ring < ringCount - 1) {
        const current = ring * radialSegments + radial;
        const next = ring * radialSegments + (radial + 1) % radialSegments;
        const below = current + radialSegments;
        const belowNext = next + radialSegments;
        indices.push(current, next, below, next, belowNext, below);
      }
    }
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function WeepingWillowClusters({
  seed,
  groundElevation,
  protectedRegion,
  outerRadius,
  pondLocation,
  woodlandTrees,
  functionalTreeHeight,
}: {
  seed: string;
  groundElevation: (x: number, z: number) => number;
  protectedRegion: ProtectedForestRegion;
  outerRadius: number;
  pondLocation?: { x: number; z: number };
  woodlandTrees: readonly WoodlandTreePlacement[];
  functionalTreeHeight: number;
}) {
  const trunkGeometry = useMemo(() => new THREE.CylinderGeometry(0.82, 1, 1, 8, 2), []);
  const branchGeometry = useMemo(() => new THREE.CylinderGeometry(0.32, 1, 1, 6, 1), []);
  const curtainGeometry = useMemo(() => createWeepingWillowCurtainGeometry(seed), [seed]);
  const crownGeometry = useMemo(() => createNaturalBroadleafGeometry(`${seed}:willow-crowns`), [seed]);
  const barkTexture = useMemo(() => createNaturalBarkTexture(`${seed}:willows`, 'broadleaf'), [seed]);
  const barkMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.96,
    map: barkTexture,
    bumpMap: barkTexture,
    bumpScale: 0.075,
    vertexColors: true,
  }), [barkTexture]);
  const foliageMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.9,
    flatShading: true,
  }), []);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const branchRef = useRef<THREE.InstancedMesh>(null);
  const curtainRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const foliageColors = useMemo(
    () => ['#4F9147', '#66A84D', '#83BD58', '#9BCF68', '#B4D978'],
    [],
  );
  const plan = useMemo(() => {
    type Willow = {
      x: number;
      y: number;
      z: number;
      height: number;
      spread: number;
      phase: number;
      tiltX: number;
      tiltZ: number;
      variant: 'graceful' | 'broad' | 'dense';
    };
    type Segment = {
      start: [number, number, number];
      end: [number, number, number];
      radius: number;
      color: string;
    };
    type Curtain = {
      x: number;
      y: number;
      z: number;
      length: number;
      width: number;
      depth: number;
      rotation: [number, number, number];
      colorIndex: number;
    };
    type Crown = {
      x: number;
      y: number;
      z: number;
      scale: [number, number, number];
      rotation: number;
      colorIndex: number;
    };

    const random = seededRandom(`${seed}:weeping-willow-clusters`);
    const exclusions = [
      ...protectedRegion.zones,
      ...protectedRegion.visibilityZones,
      ...protectedRegion.rootZones,
    ];
    const minRadius = protectedRegion.outerRadius + 32;
    const maxRadius = outerRadius - 42;
    if (maxRadius <= minRadius) {
      return { trunks: [] as Segment[], branches: [] as Segment[], curtains: [] as Curtain[], crowns: [] as Crown[] };
    }

    const trees: Willow[] = [];
    const clusterCenters: Array<{ x: number; z: number; radius: number }> = [];
    const targetClusterCount = 5;
    for (let clusterIndex = 0; clusterIndex < targetClusterCount; clusterIndex += 1) {
      const clusterRadius = 21 + random() * 6;
      let center: { x: number; z: number } | null = null;
      let bestDensity = Number.POSITIVE_INFINITY;
      for (let candidate = 0; candidate < 220; candidate += 1) {
        const angle = random() * Math.PI * 2;
        const radius = minRadius + random() * (maxRadius - minRadius);
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        if (pondLocation && Math.hypot(x - pondLocation.x, z - pondLocation.z) < 55) continue;
        const canopyClearance = clusterRadius + 18;
        if (exclusions.some((zone) => (
          Math.hypot(x - zone.x, z - zone.z) < zone.radius + canopyClearance + 8
        ))) continue;
        if (Math.hypot(x, z) + canopyClearance > outerRadius) continue;
        if (clusterCenters.some((existing) => (
          Math.hypot(x - existing.x, z - existing.z) < clusterRadius + existing.radius + 14
        ))) continue;
        const nearbyTreeCount = woodlandTrees.reduce((count, tree) => (
          count + (Math.hypot(x - tree.x, z - tree.z) < clusterRadius + tree.width + 12 ? 1 : 0)
        ), 0);
        if (nearbyTreeCount < bestDensity) {
          center = { x, z };
          bestDensity = nearbyTreeCount;
        }
      }
      if (!center) continue;

      const targetTreeCount = 3 + Math.floor(random() * 6);
      const clusterTrees: Willow[] = [];
      const clusterWoodlandTrees = woodlandTrees.filter((tree) => (
        Math.hypot(center.x - tree.x, center.z - tree.z) < clusterRadius + tree.width * 0.55 + 20
      ));
      let attempts = 0;
      while (clusterTrees.length < targetTreeCount && attempts < 1400) {
        attempts += 1;
        const angle = random() * Math.PI * 2;
        const distance = Math.sqrt(random()) * clusterRadius;
        const x = center.x + Math.cos(angle) * distance;
        const z = center.z + Math.sin(angle) * distance;
        if (pondLocation && Math.hypot(x - pondLocation.x, z - pondLocation.z) < 45) continue;
        const variantRoll = random();
        const variant: Willow['variant'] = variantRoll < 0.34
          ? 'graceful'
          : variantRoll < 0.68
            ? 'broad'
            : 'dense';
        const sourceHeight = 16 + random() * 8;
        const heightScale = variant === 'graceful' ? 1.12 : variant === 'broad' ? 0.96 : 0.9;
        const height = getNaturalOrnamentalModelHeight(
          functionalTreeHeight,
          sourceHeight,
          16,
          24,
          1,
        ) * heightScale;
        const spread = (variant === 'broad' ? 13 : variant === 'dense' ? 11.5 : 10)
          * (0.88 + random() * 0.24);
        const canopyClearance = spread + 5;
        if (Math.hypot(x, z) + canopyClearance > outerRadius - 8) continue;
        if (exclusions.some((zone) => (
          Math.hypot(x - zone.x, z - zone.z) < zone.radius + canopyClearance + 8
        ))) continue;
        if (clusterWoodlandTrees.some((tree) => (
          Math.hypot(x - tree.x, z - tree.z) < canopyClearance + tree.width * 0.55 + 3
        ))) continue;
        if (trees.some((tree) => (
          Math.hypot(x - tree.x, z - tree.z) < spread * 0.72 + tree.spread * 0.72 + 3
        )) || clusterTrees.some((tree) => (
          Math.hypot(x - tree.x, z - tree.z) < spread * 0.72 + tree.spread * 0.72 + 3
        ))) continue;

        clusterTrees.push({
          x,
          y: groundElevation(x, z),
          z,
          height,
          spread,
          phase: random() * Math.PI * 2,
          tiltX: (random() - 0.5) * 0.075,
          tiltZ: (random() - 0.5) * 0.075,
          variant,
        });
      }
      if (clusterTrees.length >= 3) {
        trees.push(...clusterTrees);
        clusterCenters.push({ ...center, radius: clusterRadius });
      }
    }

    const trunks: Segment[] = [];
    const branches: Segment[] = [];
    const curtains: Curtain[] = [];
    const crowns: Crown[] = [];
    trees.forEach((tree, treeIndex) => {
      const trunkHeight = tree.height * 0.73;
      const trunkPath = Array.from({ length: 9 }, (_, step) => {
        const progress = step / 8;
        const bend = Math.sin(progress * Math.PI * 1.35 + tree.phase) * tree.spread * 0.045 * progress;
        return [
          tree.x + bend + Math.sin(progress * 8 + tree.phase) * tree.spread * 0.012,
          tree.y + progress * trunkHeight,
          tree.z + Math.sin(progress * Math.PI * 1.1 + tree.phase * 0.7) * tree.spread * 0.035 * progress,
        ] as [number, number, number];
      });
      for (let segment = 0; segment < trunkPath.length - 1; segment += 1) {
        trunks.push({
          start: trunkPath[segment],
          end: trunkPath[segment + 1],
          radius: tree.spread * 0.047 * (1 - segment * 0.055),
          color: getOrnamentalTreeBarkColor(`${seed}:willow-trunk:${treeIndex}:${segment}`),
        });
      }

      const mainBranchCount = 7 + Math.floor(random() * 3);
      for (let branchIndex = 0; branchIndex < mainBranchCount; branchIndex += 1) {
        const angle = tree.phase + branchIndex * Math.PI * 2 / mainBranchCount
          + (random() - 0.5) * 0.32;
        const progress = 0.68 + random() * 0.15;
        const root = trunkPath[Math.round(progress * 8)];
        const branchLength = tree.spread * (0.48 + random() * 0.24);
        const end: [number, number, number] = [
          root[0] + Math.cos(angle) * branchLength,
          root[1] + tree.height * (0.035 + random() * 0.045),
          root[2] + Math.sin(angle) * branchLength,
        ];
        branches.push({
          start: root,
          end,
          radius: tree.spread * 0.021,
          color: getOrnamentalTreeBarkColor(`${seed}:willow-branch:${treeIndex}:${branchIndex}`),
        });
      }

      const curtainCount = tree.variant === 'graceful'
        ? 8 + Math.floor(random() * 2)
        : tree.variant === 'broad'
          ? 9 + Math.floor(random() * 3)
          : 12 + Math.floor(random() * 3);
      const crownTop = tree.y + tree.height * 0.78;
      const curtainLengthFactor = tree.variant === 'graceful' ? 0.56 : tree.variant === 'broad' ? 0.44 : 0.48;
      for (let curtainIndex = 0; curtainIndex < curtainCount; curtainIndex += 1) {
        const angle = tree.phase + curtainIndex * Math.PI * 2 / curtainCount
          + (random() - 0.5) * 0.42;
        const radialOffset = tree.spread * (0.34 + random() * 0.25);
        const length = tree.height * curtainLengthFactor * (0.78 + random() * 0.38);
        const baseWidth = tree.spread * (tree.variant === 'dense' ? 0.3 : 0.25);
        const positionX = tree.x + Math.cos(angle) * radialOffset;
        const positionZ = tree.z + Math.sin(angle) * radialOffset;
        curtains.push({
          x: positionX,
          y: crownTop - length * 0.5 + (random() - 0.5) * tree.height * 0.035,
          z: positionZ,
          length,
          width: baseWidth * (0.82 + random() * 0.42),
          depth: baseWidth * (0.78 + random() * 0.42),
          rotation: [
            tree.tiltX + Math.sin(angle) * 0.1,
            angle,
            tree.tiltZ + Math.cos(angle) * 0.1,
          ],
          colorIndex: Math.floor(random() * foliageColors.length),
        });
      }

      const crownCount = tree.variant === 'dense' ? 6 : 5;
      for (let crownIndex = 0; crownIndex < crownCount; crownIndex += 1) {
        const angle = tree.phase + crownIndex * Math.PI * 2 / crownCount;
        const offset = crownIndex === 0 ? 0 : tree.spread * 0.3;
        const scale = tree.spread * (crownIndex === 0 ? 0.46 : 0.38);
        crowns.push({
          x: tree.x + Math.cos(angle) * offset,
          y: tree.y + tree.height * (0.75 + random() * 0.04),
          z: tree.z + Math.sin(angle) * offset,
          scale: [scale, tree.height * 0.12, scale * (0.88 + random() * 0.24)],
          rotation: angle,
          colorIndex: Math.floor(random() * foliageColors.length),
        });
      }
    });
    return { trunks, branches, curtains, crowns };
  }, [foliageColors.length, functionalTreeHeight, groundElevation, outerRadius, pondLocation, protectedRegion, seed, woodlandTrees]);

  useLayoutEffect(() => {
    const applySegments = (
      mesh: THREE.InstancedMesh | null,
      segments: Array<{ start: [number, number, number]; end: [number, number, number]; radius: number; color: string }>,
    ) => {
      segments.forEach((segment, index) => {
        const start = new THREE.Vector3(...segment.start);
        const end = new THREE.Vector3(...segment.end);
        const direction = end.clone().sub(start);
        dummy.position.copy(start).add(end).multiplyScalar(0.5);
        dummy.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, direction.clone().normalize());
        dummy.scale.set(segment.radius, direction.length(), segment.radius);
        dummy.updateMatrix();
        mesh?.setMatrixAt(index, dummy.matrix);
        scratchColor.set(segment.color);
        mesh?.setColorAt(index, scratchColor);
      });
      if (!mesh) return;
      mesh.count = segments.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    };
    applySegments(trunkRef.current, plan.trunks);
    applySegments(branchRef.current, plan.branches);

    plan.curtains.forEach((curtain, index) => {
      dummy.position.set(curtain.x, curtain.y, curtain.z);
      dummy.rotation.set(...curtain.rotation);
      dummy.scale.set(curtain.width, curtain.length, curtain.depth);
      dummy.updateMatrix();
      curtainRef.current?.setMatrixAt(index, dummy.matrix);
      scratchColor.set(foliageColors[curtain.colorIndex]);
      curtainRef.current?.setColorAt(index, scratchColor);
    });
    plan.crowns.forEach((crown, index) => {
      dummy.position.set(crown.x, crown.y, crown.z);
      dummy.rotation.set(0, crown.rotation, Math.sin(crown.rotation * 2) * 0.08);
      dummy.scale.set(...crown.scale);
      dummy.updateMatrix();
      crownRef.current?.setMatrixAt(index, dummy.matrix);
      scratchColor.set(foliageColors[crown.colorIndex]);
      crownRef.current?.setColorAt(index, scratchColor);
    });

    ([
      [curtainRef.current, plan.curtains.length],
      [crownRef.current, plan.crowns.length],
    ] as const).forEach(([mesh, count]) => {
      if (!mesh) return;
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [dummy, foliageColors, plan, scratchColor]);

  useEffect(() => () => {
    trunkGeometry.dispose();
    branchGeometry.dispose();
    curtainGeometry.dispose();
    crownGeometry.dispose();
    barkTexture.dispose();
    barkMaterial.dispose();
    foliageMaterial.dispose();
  }, [barkMaterial, barkTexture, branchGeometry, crownGeometry, curtainGeometry, foliageMaterial, trunkGeometry]);

  if (plan.trunks.length === 0) return null;
  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunkGeometry, barkMaterial, plan.trunks.length]} castShadow receiveShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={branchRef} args={[branchGeometry, barkMaterial, plan.branches.length]} castShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={curtainRef} args={[curtainGeometry, foliageMaterial, plan.curtains.length]} castShadow receiveShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={crownRef} args={[crownGeometry, foliageMaterial, plan.crowns.length]} castShadow receiveShadow raycast={NO_RAYCAST} />
    </group>
  );
}

function createNaturalBroadleafGeometry(seed: string): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 2);
  const positions = geometry.getAttribute('position');
  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const y = positions.getY(index);
    const z = positions.getZ(index);
    const irregularity = 1
      + Math.sin(x * 8.3 + z * 5.7 + seed.length) * 0.09
      + Math.cos(y * 6.1 - x * 4.2 + seed.length * 0.4) * 0.055;
    positions.setXYZ(
      index,
      x * irregularity,
      y * irregularity * (0.88 + Math.sin(x * 4 + z * 3) * 0.06),
      z * irregularity,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

function NaturalBroadleafCluster({
  seed,
  groundElevation,
  protectedRegion,
  outerRadius,
  pondLocation,
  sectorIndex,
  isOuterCluster = false,
  treeType = 'broadleaf',
  functionalTreeHeight,
}: {
  seed: string;
  groundElevation: (x: number, z: number) => number;
  protectedRegion: ProtectedForestRegion;
  outerRadius: number;
  pondLocation?: { x: number; z: number };
  sectorIndex: number;
  isOuterCluster?: boolean;
  treeType?: 'broadleaf' | 'birch' | 'seasonal';
  functionalTreeHeight: number;
}) {
  const crownGeometry = useMemo(() => createNaturalBroadleafGeometry(seed), [seed]);
  const barkTexture = useMemo(
    () => createNaturalBarkTexture(seed, treeType === 'seasonal' ? 'broadleaf' : treeType),
    [seed, treeType],
  );
  const trunkGeometry = useMemo(
    () => createTreeTrunkGeometry(1, hashSeed(`${seed}:rounded-canopy-trunk`)),
    [seed],
  );
  const branchGeometry = useMemo(() => new THREE.CylinderGeometry(0.018, 0.075, 1, 6, 2), []);
  const crownMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.92,
    flatShading: true,
  }), []);
  const trunkMaterialBundle = useMemo(
    () => createTreeBarkMaterial(hashSeed(`${seed}:rounded-canopy-bark`)),
    [seed],
  );
  const trunkMaterial = trunkMaterialBundle.material;
  const branchMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: treeType === 'birch' ? '#ffffff' : '#80583C',
    roughness: 0.95,
    map: barkTexture,
    bumpMap: barkTexture,
    bumpScale: 0.075,
  }), [barkTexture, treeType]);
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const branchRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const trees = useMemo(() => {
    const random = seededRandom(`${seed}:natural-broadleaf-cluster`);
    const groveAngles = protectedRegion.zones
      .filter((zone) => zone.category !== null)
      .map((zone) => Math.atan2(zone.z, zone.x))
      .sort((first, second) => first - second);
    const openSectors = groveAngles.map((angle, index) => {
      const next = groveAngles[(index + 1) % groveAngles.length];
      const gap = index === groveAngles.length - 1
        ? next + Math.PI * 2 - angle
        : next - angle;
      return { angle: angle + gap * 0.5, gap };
    }).sort((first, second) => second.gap - first.gap);
    const sector = openSectors[sectorIndex] ?? openSectors[0] ?? { angle: random() * Math.PI * 2, gap: 0.8 };
    const exclusion = [
      ...protectedRegion.zones,
      ...protectedRegion.visibilityZones,
      ...protectedRegion.rootZones,
    ];
    const clusterRadius = isOuterCluster
      ? Math.min(outerRadius - 28, protectedRegion.outerRadius + 104)
      : Math.max(175, Math.min(outerRadius - 28, outerRadius * 0.86));
    const clusterSize = isOuterCluster ? (treeType === 'seasonal' ? 28 : 32) : 54;
    const placements: Array<{
      x: number;
      y: number;
      z: number;
      height: number;
      width: number;
      phase: number;
      colorIndex: number;
      leafless: boolean;
      trunkScale: number;
      trunkHeight: number;
      branchScale: number;
    }> = [];
    let attempts = 0;
    const angleSpread = isOuterCluster
      ? Math.min(treeType === 'seasonal' ? 0.9 : 0.38, sector.gap * (treeType === 'seasonal' ? 0.8 : 0.4))
      : Math.min(0.7, sector.gap * 0.7);
    const maxAttempts = isOuterCluster ? clusterSize * 32 : 1800;
    while (placements.length < clusterSize && attempts < maxAttempts) {
      attempts += 1;
      const angle = sector.angle + (random() - 0.5) * angleSpread;
      const distanceSpread = treeType === 'seasonal' ? 30 : 26;
      const distance = clusterRadius + (random() - 0.5) * distanceSpread;
      const x = Math.cos(angle) * distance;
      const z = Math.sin(angle) * distance;
      if (Math.hypot(x, z) > outerRadius) continue;
      if (pondLocation && Math.hypot(x - pondLocation.x, z - pondLocation.z) < 38) continue;
      if (exclusion.some((zone) => Math.hypot(x - zone.x, z - zone.z) < zone.radius + 9)) continue;
      if (placements.some((tree) => Math.hypot(x - tree.x, z - tree.z) < 6.2)) continue;
      const sourceHeight = 10 + random() * 8;
      placements.push({
        x,
        y: groundElevation(x, z),
        z,
        height: getNaturalOrnamentalModelHeight(
          functionalTreeHeight,
          sourceHeight,
          10,
          18,
          1.08,
        ),
        width: 4.4 + random() * 3.2,
        phase: random() * Math.PI * 2,
        colorIndex: Math.floor(random() * 5),
        leafless: treeType === 'seasonal' && random() < 0.32,
        trunkScale: 0.9 + random() * 0.36,
        trunkHeight: 0.88 + random() * 0.1,
        branchScale: 0.82 + random() * 0.36,
      });
    }
    return placements;
  }, [
    functionalTreeHeight,
    groundElevation,
    isOuterCluster,
    outerRadius,
    pondLocation,
    protectedRegion,
    seed,
    sectorIndex,
    treeType,
  ]);
  const foliageColors = useMemo(
    () => treeType === 'birch'
      ? ['#B9E94B', '#A8D83E', '#D2F274', '#93C937']
      : treeType === 'seasonal'
        ? ['#D86B2D', '#E99035', '#E8B747', '#B84132', '#933F2F']
        : [...FOREST_FOLIAGE_COLORS],
    [treeType],
  );

  useLayoutEffect(() => {
    let leafyTreeCount = 0;
    const branchesPerTree = treeType === 'seasonal' ? 16 : 9;
    trees.forEach((tree, treeIndex) => {
      const lobeCount = 9;
      if (!tree.leafless) {
        for (let lobe = 0; lobe < lobeCount; lobe += 1) {
          const angle = tree.phase + lobe * Math.PI * 2 / 8;
          const isTop = lobe === 8;
          const spread = isTop ? 0 : tree.width * (0.3 + (lobe % 3) * 0.035);
          dummy.position.set(
            tree.x + Math.cos(angle) * spread,
            tree.y + tree.height * (isTop ? 0.78 : 0.58 + (lobe % 3) * 0.035),
            tree.z + Math.sin(angle) * spread,
          );
          dummy.rotation.set(0, angle, Math.sin(angle * 2) * 0.06);
          dummy.scale.set(
            tree.width * (isTop ? 0.48 : 0.44 + (lobe % 2) * 0.06),
            tree.height * (isTop ? 0.25 : 0.28 + (lobe % 2) * 0.02),
            tree.width * (isTop ? 0.46 : 0.44 + (lobe % 2) * 0.06),
          );
          dummy.updateMatrix();
          const instance = leafyTreeCount * lobeCount + lobe;
          crownRef.current?.setMatrixAt(instance, dummy.matrix);
          const baseColor = foliageColors[(tree.colorIndex + lobe) % foliageColors.length];
          scratchColor.set(baseColor).offsetHSL(0, (lobe % 2 ? 1 : -1) * 0.025, (lobe % 3 - 1) * 0.025);
          crownRef.current?.setColorAt(instance, scratchColor);
        }
        leafyTreeCount += 1;
      }

      const trunkSegments = 7;
      const trunkPath = Array.from({ length: trunkSegments + 1 }, (_, step) => {
        const progress = step / trunkSegments;
        const sway = Math.sin(progress * Math.PI * 1.15 + tree.phase) * tree.width * 0.075 * progress;
        return new THREE.Vector3(
          tree.x + sway,
          tree.y + progress * tree.height * tree.trunkHeight,
          tree.z + Math.sin(progress * Math.PI * 1.7 + tree.phase * 0.75) * tree.width * 0.055 * progress,
        );
      });
      dummy.position.set(tree.x, tree.y, tree.z);
      dummy.rotation.set(Math.sin(tree.phase) * 0.025, tree.phase, Math.cos(tree.phase) * 0.025);
      const trunkWidth = tree.width * 0.09 * tree.trunkScale;
      dummy.scale.set(trunkWidth, tree.height * tree.trunkHeight, trunkWidth);
      dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(treeIndex, dummy.matrix);
      scratchColor.set(treeType === 'birch'
        ? '#ffffff'
        : getOrnamentalTreeBarkColor(`${seed}:broadleaf-trunk:${treeIndex}:${tree.x.toFixed(2)}:${tree.z.toFixed(2)}`));
      trunkRef.current?.setColorAt(treeIndex, scratchColor);
      for (let branch = 0; branch < branchesPerTree; branch += 1) {
        const angle = tree.phase + branch * Math.PI * 2 / branchesPerTree + (branch % 2) * 0.22;
        const progress = treeType === 'seasonal'
          ? 0.24 + (branch % 8) * 0.075 + Math.floor(branch / 8) * 0.04
          : 0.28 + (branch % 5) * 0.105;
        const pathIndex = Math.min(trunkSegments - 1, Math.floor(progress * trunkSegments));
        const start = trunkPath[pathIndex].clone().lerp(
          trunkPath[pathIndex + 1],
          progress * trunkSegments - pathIndex,
        );
        const length = tree.width * (
          tree.leafless ? 0.36 + (branch % 3) * 0.1 : 0.28 + (branch % 3) * 0.08
        ) * tree.branchScale;
        const end = start.clone().add(new THREE.Vector3(
          Math.cos(angle) * length + Math.cos(angle + 0.45) * length * 0.14,
          tree.height * (0.08 + (branch % 3) * 0.025),
          Math.sin(angle) * length + Math.sin(angle + 0.45) * length * 0.14,
        ));
        const direction = end.clone().sub(start);
        dummy.position.copy(start).add(end).multiplyScalar(0.5);
        dummy.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, direction.clone().normalize());
        dummy.scale.set(tree.width * 0.018, direction.length(), tree.width * 0.018);
        dummy.updateMatrix();
        branchRef.current?.setMatrixAt(treeIndex * branchesPerTree + branch, dummy.matrix);
        scratchColor.set(treeType === 'birch'
          ? '#ffffff'
          : getOrnamentalTreeBarkColor(`${seed}:broadleaf-branch:${treeIndex}:${branch}:${tree.phase.toFixed(3)}`));
        branchRef.current?.setColorAt(treeIndex * branchesPerTree + branch, scratchColor);
      }
    });

    if (crownRef.current) {
      crownRef.current.count = leafyTreeCount * 9;
      crownRef.current.instanceMatrix.needsUpdate = true;
      if (crownRef.current.instanceColor) crownRef.current.instanceColor.needsUpdate = true;
      crownRef.current.computeBoundingSphere();
    }
    if (trunkRef.current) {
      trunkRef.current.count = trees.length;
      trunkRef.current.instanceMatrix.needsUpdate = true;
      if (trunkRef.current.instanceColor) trunkRef.current.instanceColor.needsUpdate = true;
      trunkRef.current.computeBoundingSphere();
    }
    if (branchRef.current) {
      branchRef.current.count = trees.length * branchesPerTree;
      branchRef.current.instanceMatrix.needsUpdate = true;
      if (branchRef.current.instanceColor) branchRef.current.instanceColor.needsUpdate = true;
      branchRef.current.computeBoundingSphere();
    }
  }, [dummy, foliageColors, scratchColor, seed, treeType, trees]);

  useEffect(() => () => {
    crownGeometry.dispose();
    barkTexture.dispose();
    trunkGeometry.dispose();
    branchGeometry.dispose();
    crownMaterial.dispose();
    branchMaterial.dispose();
    trunkMaterialBundle.dispose();
  }, [barkTexture, branchGeometry, branchMaterial, crownGeometry, crownMaterial, trunkGeometry, trunkMaterialBundle]);

  if (trees.length === 0) return null;
  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunkGeometry, trunkMaterial, trees.length]} castShadow receiveShadow raycast={NO_RAYCAST} />
      <instancedMesh
        ref={branchRef}
        args={[branchGeometry, branchMaterial, trees.length * (treeType === 'seasonal' ? 16 : 9)]}
        castShadow
        raycast={NO_RAYCAST}
      />
      <instancedMesh ref={crownRef} args={[crownGeometry, crownMaterial, trees.length * 9]} castShadow receiveShadow raycast={NO_RAYCAST} />
    </group>
  );
}

function NaturalBlossomCluster({
  seed,
  groundElevation,
  protectedRegion,
  outerRadius,
  pondLocation,
  sectorIndex,
  functionalTreeHeight,
}: {
  seed: string;
  groundElevation: (x: number, z: number) => number;
  protectedRegion: ProtectedForestRegion;
  outerRadius: number;
  pondLocation?: { x: number; z: number };
  sectorIndex: number;
  functionalTreeHeight: number;
}) {
  const crownGeometry = useMemo(() => createNaturalBroadleafGeometry(`${seed}:blossom`), [seed]);
  const barkTexture = useMemo(() => createNaturalBarkTexture(seed, 'blossom'), [seed]);
  const trunkGeometry = useMemo(() => new THREE.CylinderGeometry(0.62, 1, 1, 7, 2), []);
  const branchGeometry = useMemo(() => new THREE.CylinderGeometry(0.22, 0.72, 1, 6, 2), []);
  const crownMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.94,
    flatShading: true,
  }), []);
  const woodMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.95,
    map: barkTexture,
    bumpMap: barkTexture,
    bumpScale: 0.06,
  }), [barkTexture]);
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const branchRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const blossomColors = useMemo(
    () => ['#E99AAF', '#F1AFC1', '#F8C6D2', '#D989A5', '#E8B4D1', '#FFD6DF'],
    [],
  );
  const trees = useMemo(() => {
    const random = seededRandom(`${seed}:cherry-blossom-cluster`);
    const groveAngles = protectedRegion.zones
      .filter((zone) => zone.category !== null)
      .map((zone) => Math.atan2(zone.z, zone.x))
      .sort((first, second) => first - second);
    const openSectors = groveAngles.map((angle, index) => {
      const next = groveAngles[(index + 1) % groveAngles.length];
      const gap = index === groveAngles.length - 1
        ? next + Math.PI * 2 - angle
        : next - angle;
      return { angle: angle + gap * 0.5, gap };
    }).sort((first, second) => second.gap - first.gap);
    const sector = openSectors[sectorIndex] ?? openSectors[0] ?? { angle: random() * Math.PI * 2, gap: 0.8 };
    const exclusion = [
      ...protectedRegion.zones,
      ...protectedRegion.visibilityZones,
      ...protectedRegion.rootZones,
    ];
    const clusterRadius = Math.max(145, Math.min(outerRadius - 30, outerRadius * 0.72));
    const placements: Array<{
      x: number;
      y: number;
      z: number;
      height: number;
      width: number;
      phase: number;
      colorIndex: number;
      trunkScale: number;
      trunkHeight: number;
      branchScale: number;
    }> = [];
    let attempts = 0;
    const angleSpread = Math.min(0.58, sector.gap * 0.58);
    while (placements.length < 42 && attempts < 1600) {
      attempts += 1;
      const angle = sector.angle + (random() - 0.5) * angleSpread;
      const distance = clusterRadius + (random() - 0.5) * 24;
      const x = Math.cos(angle) * distance;
      const z = Math.sin(angle) * distance;
      if (Math.hypot(x, z) > outerRadius) continue;
      if (pondLocation && Math.hypot(x - pondLocation.x, z - pondLocation.z) < 38) continue;
      if (exclusion.some((zone) => Math.hypot(x - zone.x, z - zone.z) < zone.radius + 9)) continue;
      if (placements.some((tree) => Math.hypot(x - tree.x, z - tree.z) < 6.8)) continue;
      const sourceHeight = 8 + random() * 6;
      placements.push({
        x,
        y: groundElevation(x, z),
        z,
        height: getNaturalOrnamentalModelHeight(
          functionalTreeHeight,
          sourceHeight,
          8,
          14,
          1.1,
        ),
        width: 4.5 + random() * 3,
        phase: random() * Math.PI * 2,
        colorIndex: Math.floor(random() * blossomColors.length),
        trunkScale: 0.9 + random() * 0.32,
        trunkHeight: 0.88 + random() * 0.08,
        branchScale: 0.84 + random() * 0.34,
      });
    }
    return placements;
  }, [blossomColors.length, functionalTreeHeight, groundElevation, outerRadius, pondLocation, protectedRegion, seed, sectorIndex]);

  useLayoutEffect(() => {
    trees.forEach((tree, treeIndex) => {
      const crownCount = 9;
      for (let lobe = 0; lobe < crownCount; lobe += 1) {
        const angle = tree.phase + lobe * Math.PI * 2 / 8;
        const topLobe = lobe === 8;
        const spread = topLobe ? tree.width * 0.06 : tree.width * (0.25 + (lobe % 3) * 0.045);
        dummy.position.set(
          tree.x + Math.cos(angle) * spread,
          tree.y + tree.height * (topLobe ? 0.76 : 0.57 + (lobe % 3) * 0.035),
          tree.z + Math.sin(angle) * spread,
        );
        dummy.rotation.set(
          Math.sin(angle * 2) * 0.08,
          angle,
          Math.cos(angle * 1.7) * 0.09,
        );
        dummy.scale.set(
          tree.width * (topLobe ? 0.43 : 0.42 + (lobe % 2) * 0.05),
          tree.height * (topLobe ? 0.24 : 0.26 + (lobe % 3) * 0.02),
          tree.width * (topLobe ? 0.42 : 0.42 + (lobe % 2) * 0.05),
        );
        dummy.updateMatrix();
        const instance = treeIndex * crownCount + lobe;
        crownRef.current?.setMatrixAt(instance, dummy.matrix);
        scratchColor.set(blossomColors[(tree.colorIndex + lobe) % blossomColors.length]);
        crownRef.current?.setColorAt(instance, scratchColor);
      }

      const trunkSegments = 7;
      const trunkPath = Array.from({ length: trunkSegments + 1 }, (_, step) => {
        const progress = step / trunkSegments;
        return new THREE.Vector3(
          tree.x + Math.sin(progress * Math.PI * 0.9 + tree.phase) * tree.width * 0.11 * progress,
          tree.y + progress * tree.height * tree.trunkHeight,
          tree.z + Math.sin(progress * Math.PI * 1.3 + tree.phase * 0.7) * tree.width * 0.08 * progress,
        );
      });
      for (let segment = 0; segment < trunkSegments; segment += 1) {
        const start = trunkPath[segment];
        const end = trunkPath[segment + 1];
        const direction = end.clone().sub(start);
        dummy.position.copy(start).add(end).multiplyScalar(0.5);
        dummy.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, direction.clone().normalize());
        const taper = (1 - (segment / trunkSegments) * 0.68)
          * (1 + Math.sin(segment * 2.7 + tree.phase) * 0.05);
        const trunkRadius = tree.width * 0.065 * tree.trunkScale * taper;
        dummy.scale.set(trunkRadius, direction.length(), trunkRadius);
        dummy.updateMatrix();
        const instance = treeIndex * trunkSegments + segment;
        trunkRef.current?.setMatrixAt(instance, dummy.matrix);
        scratchColor.set(getOrnamentalTreeBarkColor(`${seed}:blossom-trunk:${treeIndex}:${segment}`));
        trunkRef.current?.setColorAt(instance, scratchColor);
      }

      for (let branch = 0; branch < 8; branch += 1) {
        const progress = 0.34 + (branch % 4) * 0.11;
        const pathIndex = Math.min(trunkSegments - 1, Math.floor(progress * trunkSegments));
        const start = trunkPath[pathIndex].clone().lerp(trunkPath[pathIndex + 1], progress * trunkSegments - pathIndex);
        const angle = tree.phase + branch * Math.PI * 2 / 5 + (branch % 2) * 0.28;
        const length = tree.width * (0.28 + (branch % 3) * 0.075) * tree.branchScale;
        const middle = start.clone().add(new THREE.Vector3(
          Math.cos(angle + 0.12) * length * 0.52,
          tree.height * 0.055,
          Math.sin(angle + 0.12) * length * 0.52,
        ));
        const end = middle.clone().add(new THREE.Vector3(
          Math.cos(angle - 0.18) * length * 0.58,
          tree.height * (0.045 + (branch % 3) * 0.015),
          Math.sin(angle - 0.18) * length * 0.58,
        ));
        const branchParts = [start, middle, end];
        for (let part = 0; part < 2; part += 1) {
          const branchStart = branchParts[part];
          const branchEnd = branchParts[part + 1];
          const direction = branchEnd.clone().sub(branchStart);
          dummy.position.copy(branchStart).add(branchEnd).multiplyScalar(0.5);
          dummy.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, direction.clone().normalize());
          const taper = 1 - part * 0.35;
          dummy.scale.set(tree.width * 0.022 * taper, direction.length(), tree.width * 0.022 * taper);
          dummy.updateMatrix();
          const instance = treeIndex * 16 + branch * 2 + part;
          branchRef.current?.setMatrixAt(instance, dummy.matrix);
          scratchColor.set(getOrnamentalTreeBarkColor(`${seed}:blossom-branch:${treeIndex}:${branch}:${part}`));
          branchRef.current?.setColorAt(instance, scratchColor);
        }
      }
    });

    if (crownRef.current) {
      crownRef.current.count = trees.length * 9;
      crownRef.current.instanceMatrix.needsUpdate = true;
      if (crownRef.current.instanceColor) crownRef.current.instanceColor.needsUpdate = true;
      crownRef.current.computeBoundingSphere();
    }
    if (trunkRef.current) {
      trunkRef.current.count = trees.length * 7;
      trunkRef.current.instanceMatrix.needsUpdate = true;
      if (trunkRef.current.instanceColor) trunkRef.current.instanceColor.needsUpdate = true;
      trunkRef.current.computeBoundingSphere();
    }
    if (branchRef.current) {
      branchRef.current.count = trees.length * 16;
      branchRef.current.instanceMatrix.needsUpdate = true;
      if (branchRef.current.instanceColor) branchRef.current.instanceColor.needsUpdate = true;
      branchRef.current.computeBoundingSphere();
    }
  }, [blossomColors, dummy, scratchColor, seed, trees]);

  useEffect(() => () => {
    crownGeometry.dispose();
    barkTexture.dispose();
    trunkGeometry.dispose();
    branchGeometry.dispose();
    crownMaterial.dispose();
    woodMaterial.dispose();
  }, [barkTexture, branchGeometry, crownGeometry, crownMaterial, trunkGeometry, woodMaterial]);

  if (trees.length === 0) return null;
  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunkGeometry, woodMaterial, trees.length * 7]} castShadow receiveShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={branchRef} args={[branchGeometry, woodMaterial, trees.length * 16]} castShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={crownRef} args={[crownGeometry, crownMaterial, trees.length * 9]} castShadow receiveShadow raycast={NO_RAYCAST} />
    </group>
  );
}

function createPalmFrondGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const segments = 12;
  for (let segment = 0; segment <= segments; segment += 1) {
    const progress = segment / segments;
    const width = Math.sin(progress * Math.PI) * (0.12 + Math.sin(progress * Math.PI * 3) * 0.015);
    const droop = -0.32 * progress * progress + Math.sin(progress * Math.PI) * 0.11;
    positions.push(progress, droop, -width, progress, droop + 0.025, 0, progress, droop, width);
    if (segment < segments) {
      const current = segment * 3;
      const next = current + 3;
      indices.push(current, next, current + 1, current + 1, next, next + 1);
      indices.push(current + 1, next, current + 2, current + 2, next, next + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function getPalmFrondVerticalReach(
  geometry: THREE.BufferGeometry,
  width: number,
  branchScale: number,
  phase: number,
): number {
  const positions = geometry.getAttribute('position');
  const frond = new THREE.Object3D();
  const vertex = new THREE.Vector3();
  let maxY = 0;
  for (let index = 0; index < 9; index += 1) {
    const angle = phase + index * Math.PI * 2 / 9 + Math.sin(index * 2.4 + phase) * 0.12;
    const length = width * (0.78 + (index % 3) * 0.08) * branchScale;
    frond.rotation.set(
      Math.sin(angle * 2) * 0.08,
      angle,
      0.12 + Math.sin(angle * 1.7 + phase) * 0.08,
    );
    frond.scale.set(length, length * 0.78, 1 + (index % 2) * 0.12);
    frond.updateMatrix();
    for (let vertexIndex = 0; vertexIndex < positions.count; vertexIndex += 1) {
      vertex.fromBufferAttribute(positions, vertexIndex).applyMatrix4(frond.matrix);
      maxY = Math.max(maxY, vertex.y);
    }
  }
  return maxY;
}

function NaturalPalmCluster({
  seed,
  groundElevation,
  protectedRegion,
  outerRadius,
  sectorIndex,
  woodlandTrees,
  functionalTreeHeight,
  onPondLocationChange,
}: {
  seed: string;
  groundElevation: (x: number, z: number) => number;
  protectedRegion: ProtectedForestRegion;
  outerRadius: number;
  sectorIndex: number;
  woodlandTrees: readonly WoodlandTreePlacement[];
  functionalTreeHeight: number;
  onPondLocationChange: (location: { x: number; z: number } | null) => void;
}) {
  const frondGeometry = useMemo(() => createPalmFrondGeometry(), []);
  const barkTexture = useMemo(() => createNaturalBarkTexture(seed, 'palm'), [seed]);
  const trunkGeometry = useMemo(() => new THREE.CylinderGeometry(0.68, 1, 1, 12, 4), []);
  const frondMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.88,
    side: THREE.DoubleSide,
  }), []);
  const trunkMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.96,
    map: barkTexture,
    bumpMap: barkTexture,
    bumpScale: 0.09,
  }), [barkTexture]);
  const frondRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const frondColors = useMemo(() => [...FOREST_FOLIAGE_COLORS], []);
  const trees = useMemo(() => {
    const random = seededRandom(`${seed}:mountain-palm-cluster`);
    const groveAngles = protectedRegion.zones
      .filter((zone) => zone.category !== null)
      .map((zone) => Math.atan2(zone.z, zone.x))
      .sort((first, second) => first - second);
    const openSectors = groveAngles.map((angle, index) => {
      const next = groveAngles[(index + 1) % groveAngles.length];
      const gap = index === groveAngles.length - 1
        ? next + Math.PI * 2 - angle
        : next - angle;
      return { angle: angle + gap * 0.5, gap };
    }).sort((first, second) => second.gap - first.gap);
    const sector = openSectors[sectorIndex] ?? openSectors[0] ?? { angle: random() * Math.PI * 2, gap: 0.8 };
    const exclusion = [
      ...protectedRegion.zones,
      ...protectedRegion.visibilityZones,
      ...protectedRegion.rootZones,
    ];
    const clusterRadius = Math.max(130, outerRadius - 30);
    const placements: Array<{
      x: number;
      y: number;
      z: number;
      height: number;
      width: number;
      phase: number;
      colorIndex: number;
      trunkScale: number;
      trunkHeight: number;
      branchScale: number;
    }> = [];
    let attempts = 0;
    const angleSpread = Math.min(0.52, sector.gap * 0.52);
    while (placements.length < 384 && attempts < 16800) {
      attempts += 1;
      const angle = sector.angle + (random() - 0.5) * angleSpread;
      const distance = clusterRadius + (random() - 0.5) * 54;
      const x = Math.cos(angle) * distance;
      const z = Math.sin(angle) * distance;
      if (Math.hypot(x, z) > outerRadius - 10) continue;
      if (exclusion.some((zone) => Math.hypot(x - zone.x, z - zone.z) < zone.radius + 10)) continue;
      if (placements.some((tree) => Math.hypot(x - tree.x, z - tree.z) < 7)) continue;
      const sourceHeight = 17 + random() * 9;
      const width = 5.5 + random() * 3.5;
      const phase = random() * Math.PI * 2;
      const colorIndex = Math.floor(random() * frondColors.length);
      const trunkScale = 0.9 + random() * 0.28;
      const trunkHeight = 0.96 + random() * 0.1;
      const branchScale = 0.86 + random() * 0.3;
      const targetHeight = getOrnamentalTreeTargetHeight(
        functionalTreeHeight,
        getOrnamentalHeightVariation(sourceHeight, 17, 26),
      );
      const frondReach = getPalmFrondVerticalReach(frondGeometry, width, branchScale, phase);
      placements.push({
        x,
        y: groundElevation(x, z),
        z,
        height: Math.max(2, (targetHeight - frondReach) / trunkHeight),
        width,
        phase,
        colorIndex,
        trunkScale,
        trunkHeight,
        branchScale,
      });
    }
    return placements;
  }, [frondColors.length, frondGeometry, functionalTreeHeight, groundElevation, outerRadius, protectedRegion, seed, sectorIndex]);
  const pondLocation = useMemo(() => {
    const exclusion = [
      ...protectedRegion.zones,
      ...protectedRegion.visibilityZones,
      ...protectedRegion.rootZones,
    ];
    for (const tree of trees) {
      const radialAngle = Math.atan2(tree.z, tree.x);
      for (const offset of [Math.PI / 2, -Math.PI / 2, Math.PI * 0.75, -Math.PI * 0.75]) {
        const x = tree.x + Math.cos(radialAngle + offset) * 42;
        const z = tree.z + Math.sin(radialAngle + offset) * 42;
        if (exclusion.some((zone) => Math.hypot(x - zone.x, z - zone.z) < zone.radius + 34)) continue;
        if (trees.some((other) => Math.hypot(x - other.x, z - other.z) < 35)) continue;
        return { x, z };
      }
    }
    return null;
  }, [protectedRegion, trees]);
  useEffect(() => {
    onPondLocationChange(pondLocation);
  }, [onPondLocationChange, pondLocation]);

  useLayoutEffect(() => {
    const frondsPerTree = 9;
    const trunkSegments = 9;
    trees.forEach((tree, treeIndex) => {
      const trunkPath = Array.from({ length: trunkSegments + 1 }, (_, step) => {
        const progress = step / trunkSegments;
        const bend = Math.sin(progress * Math.PI * 1.4 + tree.phase) * tree.width * 0.075 * progress
          + Math.sin(progress * 8 + tree.phase) * tree.width * 0.018;
        return new THREE.Vector3(
          tree.x + bend,
          tree.y + progress * tree.height * tree.trunkHeight,
          tree.z + Math.sin(progress * Math.PI * 1.1 + tree.phase * 0.6) * tree.width * 0.045 * progress,
        );
      });
      for (let segment = 0; segment < trunkSegments; segment += 1) {
        const start = trunkPath[segment];
        const end = trunkPath[segment + 1];
        const direction = end.clone().sub(start);
        const taper = (1 - (segment / trunkSegments) * 0.25)
          * (1 + Math.sin(segment * 2.2 + tree.phase) * 0.035);
        dummy.position.copy(start).add(end).multiplyScalar(0.5);
        dummy.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, direction.clone().normalize());
        const trunkRadius = tree.width * 0.065 * tree.trunkScale * taper;
        dummy.scale.set(trunkRadius, direction.length(), trunkRadius);
        dummy.updateMatrix();
        const trunkIndex = treeIndex * trunkSegments + segment;
        trunkRef.current?.setMatrixAt(trunkIndex, dummy.matrix);
        scratchColor.set(segment % 3 === 0 ? '#9C7953' : segment % 3 === 1 ? '#B18A5F' : '#A17E57');
        trunkRef.current?.setColorAt(trunkIndex, scratchColor);
      }

      const crown = trunkPath[trunkSegments];
      for (let frond = 0; frond < frondsPerTree; frond += 1) {
        const angle = tree.phase + frond * Math.PI * 2 / frondsPerTree + Math.sin(frond * 2.4 + tree.phase) * 0.12;
        dummy.position.copy(crown);
        dummy.rotation.set(
          Math.sin(angle * 2) * 0.08,
          angle,
          0.12 + Math.sin(angle * 1.7 + tree.phase) * 0.08,
        );
        const length = tree.width * (0.78 + (frond % 3) * 0.08) * tree.branchScale;
        dummy.scale.set(length, length * 0.78, 1 + (frond % 2) * 0.12);
        dummy.updateMatrix();
        const frondIndex = treeIndex * frondsPerTree + frond;
        frondRef.current?.setMatrixAt(frondIndex, dummy.matrix);
        scratchColor.set(frondColors[(tree.colorIndex + frond) % frondColors.length]);
        frondRef.current?.setColorAt(frondIndex, scratchColor);
      }
    });

    if (trunkRef.current) {
      trunkRef.current.count = trees.length * 9;
      trunkRef.current.instanceMatrix.needsUpdate = true;
      if (trunkRef.current.instanceColor) trunkRef.current.instanceColor.needsUpdate = true;
      trunkRef.current.computeBoundingSphere();
    }
    if (frondRef.current) {
      frondRef.current.count = trees.length * 9;
      frondRef.current.instanceMatrix.needsUpdate = true;
      if (frondRef.current.instanceColor) frondRef.current.instanceColor.needsUpdate = true;
      frondRef.current.computeBoundingSphere();
    }
  }, [dummy, frondColors, scratchColor, trees]);

  useEffect(() => () => {
    frondGeometry.dispose();
    barkTexture.dispose();
    trunkGeometry.dispose();
    frondMaterial.dispose();
    trunkMaterial.dispose();
  }, [barkTexture, frondGeometry, frondMaterial, trunkGeometry, trunkMaterial]);

  if (trees.length === 0) return null;
  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunkGeometry, trunkMaterial, trees.length * 9]} castShadow receiveShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={frondRef} args={[frondGeometry, frondMaterial, trees.length * 9]} castShadow receiveShadow raycast={NO_RAYCAST} />
      {pondLocation && (
        <>
          <PalmPond
            seed={seed}
            x={pondLocation.x}
            z={pondLocation.z}
            groundElevation={groundElevation}
          />
          <PalmFantasyDividerRock
            seed={seed}
            groundElevation={groundElevation}
            protectedRegion={protectedRegion}
            outerRadius={outerRadius}
            palmTrees={trees}
            pondLocation={pondLocation}
            woodlandTrees={woodlandTrees}
            functionalTreeHeight={functionalTreeHeight}
          />
        </>
      )}
    </group>
  );
}

function PalmPond({
  seed,
  x,
  z,
  groundElevation,
}: {
  seed: string;
  x: number;
  z: number;
  groundElevation: (x: number, z: number) => number;
}) {
  const waterGeometry = useMemo(() => new THREE.CircleGeometry(1, 48), []);
  const waterMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#62AEB9',
    roughness: 0.28,
    metalness: 0.04,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  }), []);
  const rockGeometry = useMemo(() => new THREE.DodecahedronGeometry(1, 0), []);
  const rockMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.96,
    flatShading: true,
  }), []);
  const rockRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const rocks = useMemo(() => {
    const random = seededRandom(`${seed}:palm-pond-rocks`);
    const placements: Array<{
      x: number;
      y: number;
      z: number;
      scale: [number, number, number];
      phase: number;
      colorIndex: number;
    }> = [];
    for (let index = 0; index < 64; index += 1) {
      const angle = index * Math.PI * 2 / 64 + (random() - 0.5) * 0.12;
      const rockX = x + Math.cos(angle) * (27.5 + random() * 3.69);
      const rockZ = z + Math.sin(angle) * (19.46 + random() * 3.69);
      const scale: [number, number, number] = [
        0.9 + random() * 1.1,
        0.55 + random() * 0.65,
        0.8 + random() * 1,
      ];
      placements.push({
        x: rockX,
        y: groundElevation(rockX, rockZ),
        z: rockZ,
        scale,
        phase: random() * Math.PI * 2,
        colorIndex: Math.floor(random() * 4),
      });
    }
    return placements;
  }, [groundElevation, seed, x, z]);
  const rockColors = useMemo(() => ['#687A73', '#87948B', '#A4A08A', '#707C78'], []);

  useLayoutEffect(() => {
    rocks.forEach((rock, index) => {
      dummy.position.set(rock.x, rock.y + rock.scale[1] * 0.42, rock.z);
      dummy.rotation.set(rock.phase * 0.12, rock.phase, rock.phase * 0.08);
      dummy.scale.set(...rock.scale);
      dummy.updateMatrix();
      rockRef.current?.setMatrixAt(index, dummy.matrix);
      scratchColor.set(rockColors[rock.colorIndex]);
      rockRef.current?.setColorAt(index, scratchColor);
    });
    if (rockRef.current) {
      rockRef.current.count = rocks.length;
      rockRef.current.instanceMatrix.needsUpdate = true;
      if (rockRef.current.instanceColor) rockRef.current.instanceColor.needsUpdate = true;
      rockRef.current.computeBoundingSphere();
    }
  }, [dummy, rockColors, rocks, scratchColor]);

  useEffect(() => () => {
    waterGeometry.dispose();
    waterMaterial.dispose();
    rockGeometry.dispose();
    rockMaterial.dispose();
  }, [rockGeometry, rockMaterial, waterGeometry, waterMaterial]);

  return (
    <group>
      <mesh
        geometry={waterGeometry}
        material={waterMaterial}
        position={[x, groundElevation(x, z) + 0.22, z]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[26.2, 18.1, 1]}
        raycast={NO_RAYCAST}
      />
      <instancedMesh
        ref={rockRef}
        args={[rockGeometry, rockMaterial, rocks.length]}
        castShadow
        receiveShadow
        raycast={NO_RAYCAST}
      />
    </group>
  );
}

function createRockTopTreeBranches(height: number, phase: number): THREE.BufferGeometry {
  const swayX = Math.sin(phase) * height * 0.045;
  const swayZ = Math.cos(phase) * height * 0.035;
  const branches: TreeBranchPlan[] = [
    {
      id: 'main-trunk',
      kind: 'scaffold',
      start: [0, 0, 0],
      control: [swayX * 0.2 - 0.45, height * 0.34, swayZ * 0.3],
      end: [swayX, height * 0.84, swayZ],
      radius: 0.7,
    },
    {
      id: 'left-crown-branch',
      kind: 'scaffold',
      start: [-0.2, height * 0.48, 0],
      control: [-1.25, height * 0.61, 0.3],
      end: [-3.35, height * 0.76, 0.5],
      radius: 0.4,
    },
    {
      id: 'right-crown-branch',
      kind: 'scaffold',
      start: [swayX * 0.45, height * 0.57, swayZ * 0.35],
      control: [1.35, height * 0.67, -0.25],
      end: [3.1, height * 0.79, -0.45],
      radius: 0.37,
    },
    {
      id: 'upper-left-branch',
      kind: 'scaffold',
      start: [swayX * 0.75, height * 0.69, swayZ * 0.6],
      control: [-1.05, height * 0.79, 0.25],
      end: [-2.15, height * 0.88, 0.6],
      radius: 0.28,
    },
    {
      id: 'upper-right-branch',
      kind: 'scaffold',
      start: [swayX * 0.8, height * 0.73, swayZ * 0.7],
      control: [1.1, height * 0.82, -0.35],
      end: [2.05, height * 0.9, -0.6],
      radius: 0.26,
    },
  ];
  return createBranchNetworkGeometry(branches);
}

function PalmFantasyDividerRock({
  seed,
  groundElevation,
  protectedRegion,
  outerRadius,
  palmTrees,
  pondLocation,
  woodlandTrees,
  functionalTreeHeight,
}: {
  seed: string;
  groundElevation: (x: number, z: number) => number;
  protectedRegion: ProtectedForestRegion;
  outerRadius: number;
  palmTrees: Array<{ x: number; z: number }>;
  pondLocation: { x: number; z: number };
  woodlandTrees: readonly WoodlandTreePlacement[];
  functionalTreeHeight: number;
}) {
  const geometry = useMemo(() => new THREE.DodecahedronGeometry(1, 1), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#81877F',
    roughness: 0.98,
    flatShading: true,
  }), []);
  const location = useMemo(() => {
    if (palmTrees.length === 0) return null;
    const centerX = palmTrees.reduce((sum, tree) => sum + tree.x, 0) / palmTrees.length;
    const centerZ = palmTrees.reduce((sum, tree) => sum + tree.z, 0) / palmTrees.length;
    const palmAngle = Math.atan2(centerZ, centerX);
    const palmRadius = Math.hypot(centerX, centerZ);
    const groveAngles = protectedRegion.zones
      .filter((zone) => zone.category !== null)
      .map((zone) => Math.atan2(zone.z, zone.x))
      .sort((first, second) => first - second);
    const openSectors = groveAngles.map((angle, index) => {
      const next = groveAngles[(index + 1) % groveAngles.length];
      const gap = index === groveAngles.length - 1
        ? next + Math.PI * 2 - angle
        : next - angle;
      return { angle: angle + gap * 0.5, gap };
    }).sort((first, second) => second.gap - first.gap);
    const fantasySector = openSectors[5] ?? openSectors[0] ?? {
      angle: palmAngle + Math.PI,
      gap: Math.PI / 4,
    };
    const fantasyRadius = Math.max(135, Math.min(outerRadius - 32, outerRadius * 0.76));
    const angleDelta = Math.atan2(
      Math.sin(fantasySector.angle - palmAngle),
      Math.cos(fantasySector.angle - palmAngle),
    );
    const middleAngle = palmAngle + angleDelta * 0.5;
    const middleRadius = (palmRadius + fantasyRadius) * 0.5;
    const minRadius = Math.min(palmRadius, fantasyRadius);
    const maxRadius = Math.min(outerRadius - 10, Math.max(palmRadius, fantasyRadius));
    const exclusion = [
      ...protectedRegion.zones,
      ...protectedRegion.visibilityZones,
      ...protectedRegion.rootZones,
    ];

    for (const angleOffset of [0, angleDelta * 0.12, -angleDelta * 0.12, angleDelta * 0.24, -angleDelta * 0.24]) {
      for (const radiusOffset of [0, -8, 8]) {
        const radius = THREE.MathUtils.clamp(middleRadius + radiusOffset, minRadius, maxRadius);
        const angle = middleAngle + angleOffset;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        if (exclusion.some((zone) => Math.hypot(x - zone.x, z - zone.z) < zone.radius + 14)) continue;
        if (Math.hypot(x - pondLocation.x, z - pondLocation.z) < 43) continue;
        return { x, z };
      }
    }

    return {
      x: Math.cos(middleAngle) * middleRadius,
      z: Math.sin(middleAngle) * middleRadius,
    };
  }, [outerRadius, palmTrees, pondLocation, protectedRegion]);
  const rotation = useMemo(
    () => seededRandom(`${seed}:palm-fantasy-divider-rock`)() * Math.PI * 2,
    [seed],
  );
  const rockRotation = useMemo(
    () => new THREE.Euler(rotation * 0.12, rotation, rotation * 0.08),
    [rotation],
  );
  const branchMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.92,
    vertexColors: true,
  }), []);
  const canopyGeometry = useMemo(() => new THREE.DodecahedronGeometry(1, 1), []);
  const canopyMaterials = useMemo(() => [
    '#753B98', '#A64FC1', '#843AA6',
    '#167B88', '#35AFA8', '#27728C',
    '#913EAA', '#CE5AAE', '#6F4AA6',
  ].map((color) => new THREE.MeshStandardMaterial({
    color,
    roughness: 0.86,
    flatShading: true,
  })), []);
  const rockTrees = useMemo(() => {
    if (!location) return [];
    const random = seededRandom(`${seed}:rock-top-twisted-trees`);
    const profiles = [
      { x: -7, z: -2, height: 12, palette: 0 },
      { x: 0, z: 5, height: 14, palette: 3 },
      { x: 7, z: -2, height: 11, palette: 6 },
    ];
    const baseY = groundElevation(location.x, location.z) + 8;
    return profiles.map((profile) => {
      const surfaceRatio = 1 - (profile.x * profile.x) / (26 * 26) - (profile.z * profile.z) / (22 * 22);
      const surfaceY = 18 * Math.sqrt(Math.max(0, surfaceRatio));
      const root = new THREE.Vector3(profile.x, surfaceY + 0.18, profile.z).applyEuler(rockRotation);
      const phase = random() * Math.PI * 2;
      const height = profile.height * (0.94 + random() * 0.12);
      const canopy = [
        {
          position: new THREE.Vector3(-3.1, height * 0.75, 0.35),
          scale: new THREE.Vector3(3.6, 2.45, 3.05),
          materialIndex: profile.palette,
        },
        {
          position: new THREE.Vector3(-0.15, height * 0.87, -0.1),
          scale: new THREE.Vector3(3, 2.35, 2.75),
          materialIndex: profile.palette + 1,
        },
        {
          position: new THREE.Vector3(2.85, height * 0.78, -0.3),
          scale: new THREE.Vector3(2.8, 2.05, 2.55),
          materialIndex: profile.palette + 2,
        },
      ];
      return {
        position: new THREE.Vector3(
          location.x + root.x,
          baseY + root.y,
          location.z + root.z,
        ),
        phase,
        canopy,
        branches: createRockTopTreeBranches(height, phase),
      };
    });
  }, [groundElevation, location, rockRotation, seed]);

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
    branchMaterial.dispose();
    canopyGeometry.dispose();
    canopyMaterials.forEach((canopyMaterial) => canopyMaterial.dispose());
    rockTrees.forEach((tree) => tree.branches.dispose());
  }, [branchMaterial, canopyGeometry, canopyMaterials, geometry, material, rockTrees]);

  if (!location) return null;
  return (
    <group>
      <mesh
        geometry={geometry}
        material={material}
        position={[location.x, groundElevation(location.x, location.z) + 8, location.z]}
        rotation={rockRotation}
        scale={[26, 18, 22]}
        castShadow
        receiveShadow
        raycast={NO_RAYCAST}
      />
      {rockTrees.map((tree, treeIndex) => (
        <group key={`rock-tree-${treeIndex}`} position={tree.position} rotation={[0, tree.phase, 0]}>
          <mesh
            geometry={tree.branches}
            material={branchMaterial}
            castShadow
            receiveShadow
            raycast={NO_RAYCAST}
          />
          {tree.canopy.map((crown, crownIndex) => (
            <mesh
              key={`crown-${crownIndex}`}
              geometry={canopyGeometry}
              material={canopyMaterials[crown.materialIndex]}
              position={crown.position}
              scale={crown.scale}
              castShadow
              receiveShadow
              raycast={NO_RAYCAST}
            />
          ))}
        </group>
      ))}
      <NaturalPineCluster
        seed={`${seed}:rockside-pines`}
        groundElevation={groundElevation}
        protectedRegion={protectedRegion}
        outerRadius={outerRadius}
        treeCount={18}
        anchorLocation={location}
        pondLocation={pondLocation}
        existingTrees={woodlandTrees}
        functionalTreeHeight={functionalTreeHeight}
      />
      <SparseBirchAspenCluster
        seed={`${seed}:rock-opposite-birch-aspen`}
        groundElevation={groundElevation}
        protectedRegion={protectedRegion}
        outerRadius={outerRadius}
        rockLocation={location}
        pondLocation={pondLocation}
        woodlandTrees={woodlandTrees}
        functionalTreeHeight={functionalTreeHeight}
      />
    </group>
  );
}

function SparseBirchAspenCluster({
  seed,
  groundElevation,
  protectedRegion,
  outerRadius,
  rockLocation,
  pondLocation,
  woodlandTrees,
  functionalTreeHeight,
}: {
  seed: string;
  groundElevation: (x: number, z: number) => number;
  protectedRegion: ProtectedForestRegion;
  outerRadius: number;
  rockLocation: { x: number; z: number };
  pondLocation: { x: number; z: number };
  woodlandTrees: readonly WoodlandTreePlacement[];
  functionalTreeHeight: number;
}) {
  const trunkGeometry = useMemo(() => new THREE.CylinderGeometry(0.76, 1, 1, 7, 3), []);
  const branchGeometry = useMemo(() => new THREE.CylinderGeometry(0.35, 1, 1, 5, 1), []);
  const canopyGeometry = useMemo(() => createNaturalBroadleafGeometry(`${seed}:birch-crowns`), [seed]);
  const barkTexture = useMemo(() => createNaturalBarkTexture(seed, 'birch'), [seed]);
  const barkMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.94,
    map: barkTexture,
    bumpMap: barkTexture,
    bumpScale: 0.075,
    flatShading: true,
  }), [barkTexture]);
  const canopyMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.9,
    flatShading: true,
  }), []);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const branchRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const plan = useMemo(() => {
    type BirchTree = {
      x: number;
      y: number;
      z: number;
      height: number;
      trunkRadius: number;
      phase: number;
      width: number;
    };
    type Canopy = {
      x: number;
      y: number;
      z: number;
      scale: [number, number, number];
      rotation: number;
      colorIndex: number;
    };
    type Branch = {
      start: [number, number, number];
      end: [number, number, number];
      radius: number;
    };

    const random = seededRandom(`${seed}:rock-opposite-birch-aspen`);
    const exclusions = [
      ...protectedRegion.zones,
      ...protectedRegion.visibilityZones,
      ...protectedRegion.rootZones,
    ];
    const rockToPondX = rockLocation.x - pondLocation.x;
    const rockToPondZ = rockLocation.z - pondLocation.z;
    const rockToPondLength = Math.hypot(rockToPondX, rockToPondZ);
    const awayX = rockToPondLength > 0.001
      ? rockToPondX / rockToPondLength
      : Math.cos(Math.atan2(rockLocation.z, rockLocation.x));
    const awayZ = rockToPondLength > 0.001
      ? rockToPondZ / rockToPondLength
      : Math.sin(Math.atan2(rockLocation.z, rockLocation.x));
    const sideX = -awayZ;
    const sideZ = awayX;
    let center: { x: number; z: number } | null = null;
    let clusterRadius = 36;

    for (const candidateRadius of [36, 32, 28, 24, 20, 16, 12, 8]) {
      let lowestNearbyTreeCount = Number.POSITIVE_INFINITY;
      for (let candidate = 0; candidate < 240; candidate += 1) {
        const distanceFromRock = 42 + random() * 70;
        const sideOffset = (random() - 0.5) * 48;
        const x = rockLocation.x + awayX * distanceFromRock + sideX * sideOffset;
        const z = rockLocation.z + awayZ * distanceFromRock + sideZ * sideOffset;
        if (Math.hypot(x, z) + candidateRadius + 8 > outerRadius) continue;
        if (Math.hypot(x - pondLocation.x, z - pondLocation.z) < candidateRadius + 34) continue;
        if (exclusions.some((zone) => (
          Math.hypot(x - zone.x, z - zone.z) < zone.radius + candidateRadius + 8
        ))) continue;
        const nearbyTreeCount = woodlandTrees.reduce((count, tree) => (
          count + (Math.hypot(x - tree.x, z - tree.z) < candidateRadius + 14 ? 1 : 0)
        ), 0);
        if (nearbyTreeCount < lowestNearbyTreeCount) {
          center = { x, z };
          clusterRadius = candidateRadius;
          lowestNearbyTreeCount = nearbyTreeCount;
        }
      }
      if (center) break;
    }
    if (!center) return { trees: [], canopies: [], branches: [] };

    const trees: BirchTree[] = [];
    const canopies: Canopy[] = [];
    const branches: Branch[] = [];
    let attempts = 0;
    let placementPass = 0;
    while (trees.length < 40 && placementPass < 4) {
      if (attempts >= 24000) {
        placementPass += 1;
        attempts = 0;
        continue;
      }
      attempts += 1;
      const angle = random() * Math.PI * 2;
      const offset = Math.sqrt(random()) * clusterRadius;
      const x = center.x + Math.cos(angle) * offset;
      const z = center.z + Math.sin(angle) * offset;
      const width = 2.8 + random() * 1.25;
      if (Math.hypot(x, z) + width * 0.8 > outerRadius - 8) continue;
      if (Math.hypot(x - pondLocation.x, z - pondLocation.z) < 34) continue;
      if (exclusions.some((zone) => (
        Math.hypot(x - zone.x, z - zone.z) < zone.radius + width * 0.8 + 8
      ))) continue;
      const woodlandClearance = placementPass === 0
        ? width * 0.65
        : placementPass === 1
          ? width * 0.36
          : 0;
      if (woodlandTrees.some((tree) => (
        Math.hypot(x - tree.x, z - tree.z) < woodlandClearance + tree.width * (placementPass === 0 ? 0.6 : 0.36) + 0.5
      ))) continue;
      const groveClearance = placementPass === 0
        ? width * 0.62 + 0.8
        : placementPass === 1
          ? width * 0.45 + 0.5
          : placementPass === 2
            ? width * 0.32 + 0.25
            : width * 0.22 + 0.2;
      if (trees.some((tree) => (
        Math.hypot(x - tree.x, z - tree.z) < groveClearance + tree.width * (
          placementPass === 0 ? 0.62 : placementPass === 1 ? 0.45 : placementPass === 2 ? 0.32 : 0.22
        )
      ))) continue;

      const y = groundElevation(x, z);
      const height = getNaturalOrnamentalModelHeight(
        functionalTreeHeight,
        10 + random() * 6,
        10,
        16,
        1.04,
      );
      const phase = random() * Math.PI * 2;
      trees.push({
        x,
        y,
        z,
        height,
        trunkRadius: width * (0.055 + random() * 0.015),
        phase,
        width,
      });

      const canopyCount = 3 + Math.floor(random() * 3);
      for (let canopy = 0; canopy < canopyCount; canopy += 1) {
        const canopyAngle = random() * Math.PI * 2;
        const canopyOffset = canopy === 0 ? 0 : width * (0.2 + random() * 0.16);
        const canopyWidth = width * (0.4 + random() * 0.1);
        canopies.push({
          x: x + Math.cos(canopyAngle) * canopyOffset,
          y: y + height * (0.66 + random() * 0.17),
          z: z + Math.sin(canopyAngle) * canopyOffset,
          scale: [
            canopyWidth,
            height * (0.14 + random() * 0.045),
            canopyWidth * (0.92 + random() * 0.12),
          ],
          rotation: random() * Math.PI * 2,
          colorIndex: Math.floor(random() * 4),
        });
      }

      const branchCount = 3 + Math.floor(random() * 3);
      for (let branch = 0; branch < branchCount; branch += 1) {
        const branchAngle = random() * Math.PI * 2;
        const branchProgress = 0.48 + random() * 0.27;
        const branchLength = width * (0.34 + random() * 0.35);
        const startY = y + height * branchProgress;
        branches.push({
          start: [
            x + Math.sin(branchProgress * Math.PI + phase) * width * 0.035,
            startY,
            z + Math.sin(branchProgress * Math.PI * 1.4 + phase) * width * 0.025,
          ],
          end: [
            x + Math.cos(branchAngle) * branchLength,
            startY + height * (0.035 + random() * 0.055),
            z + Math.sin(branchAngle) * branchLength,
          ],
          radius: width * 0.018,
        });
      }
    }
    return { trees, canopies, branches };
  }, [
    functionalTreeHeight,
    groundElevation,
    outerRadius,
    pondLocation,
    protectedRegion,
    rockLocation,
    seed,
    woodlandTrees,
  ]);
  const foliageColors = useMemo(() => ['#B9E94B', '#A8D83E', '#D2F274', '#93C937'], []);

  useLayoutEffect(() => {
    plan.trees.forEach((tree, index) => {
      dummy.position.set(tree.x, tree.y + tree.height * 0.5, tree.z);
      dummy.rotation.set(0, tree.phase, 0);
      dummy.scale.set(tree.trunkRadius, tree.height, tree.trunkRadius);
      dummy.updateMatrix();
      trunkRef.current?.setMatrixAt(index, dummy.matrix);
    });
    plan.branches.forEach((branch, index) => {
      const start = new THREE.Vector3(...branch.start);
      const end = new THREE.Vector3(...branch.end);
      const direction = end.clone().sub(start);
      dummy.position.copy(start).add(end).multiplyScalar(0.5);
      dummy.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, direction.clone().normalize());
      dummy.scale.set(branch.radius, direction.length(), branch.radius);
      dummy.updateMatrix();
      branchRef.current?.setMatrixAt(index, dummy.matrix);
    });
    plan.canopies.forEach((canopy, index) => {
      dummy.position.set(canopy.x, canopy.y, canopy.z);
      dummy.rotation.set(0, canopy.rotation, Math.sin(canopy.rotation * 2) * 0.05);
      dummy.scale.set(...canopy.scale);
      dummy.updateMatrix();
      canopyRef.current?.setMatrixAt(index, dummy.matrix);
      scratchColor.set(foliageColors[canopy.colorIndex]);
      canopyRef.current?.setColorAt(index, scratchColor);
    });

    const meshes = [
      [trunkRef.current, plan.trees.length],
      [branchRef.current, plan.branches.length],
      [canopyRef.current, plan.canopies.length],
    ] as const;
    meshes.forEach(([mesh, count]) => {
      if (!mesh) return;
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [dummy, foliageColors, plan, scratchColor]);

  useEffect(() => () => {
    trunkGeometry.dispose();
    branchGeometry.dispose();
    canopyGeometry.dispose();
    barkTexture.dispose();
    barkMaterial.dispose();
    canopyMaterial.dispose();
  }, [barkMaterial, barkTexture, branchGeometry, canopyGeometry, canopyMaterial, trunkGeometry]);

  if (plan.trees.length === 0) return null;

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunkGeometry, barkMaterial, plan.trees.length]} castShadow receiveShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={branchRef} args={[branchGeometry, barkMaterial, plan.branches.length]} castShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={canopyRef} args={[canopyGeometry, canopyMaterial, plan.canopies.length]} castShadow receiveShadow raycast={NO_RAYCAST} />
    </group>
  );
}

function NaturalGnarledCluster({
  seed,
  groundElevation,
  protectedRegion,
  outerRadius,
  pondLocation,
  sectorIndex,
  functionalTreeHeight,
}: {
  seed: string;
  groundElevation: (x: number, z: number) => number;
  protectedRegion: ProtectedForestRegion;
  outerRadius: number;
  pondLocation?: { x: number; z: number };
  sectorIndex: number;
  functionalTreeHeight: number;
}) {
  const barkTexture = useMemo(() => createNaturalBarkTexture(seed, 'fantasy'), [seed]);
  const trunkGeometry = useMemo(() => new THREE.CylinderGeometry(0.68, 1.18, 1, 9, 3), []);
  const branchGeometry = useMemo(() => new THREE.CylinderGeometry(0.08, 0.72, 1, 6, 1), []);
  const canopyGeometry = useMemo(() => createNaturalBroadleafGeometry(`${seed}:fantasy-canopy`), [seed]);
  const woodMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.94,
    map: barkTexture,
    bumpMap: barkTexture,
    bumpScale: 0.085,
  }), [barkTexture]);
  const canopyMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.92,
    flatShading: true,
  }), []);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const branchRef = useRef<THREE.InstancedMesh>(null);
  const canopyRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const barkColors = useMemo(() => [...ORNAMENTAL_TREE_BARK_COLORS], []);
  const branchColors = useMemo(() => ['#8A4FC1', '#4E9ED1', '#D04F9A', '#8A6FCB', '#4EB7A5'], []);
  const foliageColors = useMemo(() => [...FOREST_FOLIAGE_COLORS], []);
  const trees = useMemo(() => {
    const random = seededRandom(`${seed}:gnarled-fantasy-cluster`);
    const groveAngles = protectedRegion.zones
      .filter((zone) => zone.category !== null)
      .map((zone) => Math.atan2(zone.z, zone.x))
      .sort((first, second) => first - second);
    const openSectors = groveAngles.map((angle, index) => {
      const next = groveAngles[(index + 1) % groveAngles.length];
      const gap = index === groveAngles.length - 1
        ? next + Math.PI * 2 - angle
        : next - angle;
      return { angle: angle + gap * 0.5, gap };
    }).sort((first, second) => second.gap - first.gap);
    const sector = openSectors[sectorIndex] ?? openSectors[0] ?? { angle: random() * Math.PI * 2, gap: 0.8 };
    const exclusion = [
      ...protectedRegion.zones,
      ...protectedRegion.visibilityZones,
      ...protectedRegion.rootZones,
    ];
    const clusterRadius = Math.max(135, Math.min(outerRadius - 32, outerRadius * 0.76));
    const placements: Array<{
      x: number;
      y: number;
      z: number;
      height: number;
      width: number;
      phase: number;
      colorIndex: number;
      trunkScale: number;
      trunkHeight: number;
      branchScale: number;
    }> = [];
    let attempts = 0;
    const angleSpread = Math.min(0.48, sector.gap * 0.48);
    while (placements.length < 30 && attempts < 1400) {
      attempts += 1;
      const angle = sector.angle + (random() - 0.5) * angleSpread;
      const distance = clusterRadius + (random() - 0.5) * 22;
      const x = Math.cos(angle) * distance;
      const z = Math.sin(angle) * distance;
      if (Math.hypot(x, z) > outerRadius) continue;
      if (pondLocation && Math.hypot(x - pondLocation.x, z - pondLocation.z) < 40) continue;
      if (exclusion.some((zone) => Math.hypot(x - zone.x, z - zone.z) < zone.radius + 10)) continue;
      if (placements.some((tree) => Math.hypot(x - tree.x, z - tree.z) < 6.4)) continue;
      const sourceHeight = 11 + random() * 8;
      placements.push({
        x,
        y: groundElevation(x, z),
        z,
        height: getNaturalOrnamentalModelHeight(
          functionalTreeHeight,
          sourceHeight,
          11,
          19,
          1.1,
        ),
        width: 3.8 + random() * 3.2,
        phase: random() * Math.PI * 2,
        colorIndex: Math.floor(random() * branchColors.length),
        trunkScale: 0.92 + random() * 0.34,
        trunkHeight: 0.92 + random() * 0.12,
        branchScale: 0.86 + random() * 0.34,
      });
    }
    return placements;
  }, [branchColors.length, functionalTreeHeight, groundElevation, outerRadius, pondLocation, protectedRegion, seed, sectorIndex]);

  useLayoutEffect(() => {
    const trunkSegments = 7;
    const branchesPerTree = 12;
    const branchSegments = 3;
    const canopyLobes = 11;
    trees.forEach((tree, treeIndex) => {
      for (let lobe = 0; lobe < canopyLobes; lobe += 1) {
        const topLobe = lobe === canopyLobes - 1;
        const angle = tree.phase + lobe * Math.PI * 2 / (canopyLobes - 1);
        const spread = topLobe ? 0 : tree.width * (0.2 + (lobe % 3) * 0.035);
        dummy.position.set(
          tree.x + Math.cos(angle) * spread,
          tree.y + tree.height * (topLobe ? 0.81 : 0.58 + (lobe % 3) * 0.035),
          tree.z + Math.sin(angle) * spread,
        );
        dummy.rotation.set(0, angle, Math.sin(angle * 2) * 0.08);
        dummy.scale.set(
          tree.width * (topLobe ? 0.36 : 0.32 + (lobe % 2) * 0.025),
          tree.height * (topLobe ? 0.2 : 0.2 + (lobe % 3) * 0.015),
          tree.width * (topLobe ? 0.35 : 0.32 + (lobe % 2) * 0.025),
        );
        dummy.updateMatrix();
        const instance = treeIndex * canopyLobes + lobe;
        canopyRef.current?.setMatrixAt(instance, dummy.matrix);
        scratchColor.set(foliageColors[(tree.colorIndex + lobe) % foliageColors.length]);
        canopyRef.current?.setColorAt(instance, scratchColor);
      }

      const trunkPath = Array.from({ length: trunkSegments + 1 }, (_, step) => {
        const progress = step / trunkSegments;
        const bend = Math.sin(progress * Math.PI * 1.7 + tree.phase) * tree.width * 0.13 * progress;
        return new THREE.Vector3(
          tree.x + bend + Math.sin(progress * 10 + tree.phase) * tree.width * 0.025,
          tree.y + progress * tree.height * tree.trunkHeight,
          tree.z + Math.sin(progress * Math.PI * 1.25 + tree.phase * 0.7) * tree.width * 0.11 * progress,
        );
      });

      for (let segment = 0; segment < trunkSegments; segment += 1) {
        const start = trunkPath[segment];
        const end = trunkPath[segment + 1];
        const direction = end.clone().sub(start);
        const taper = (1 - (segment / trunkSegments) * 0.6)
          * (1 + Math.sin(segment * 2.5 + tree.phase) * 0.055);
        dummy.position.copy(start).add(end).multiplyScalar(0.5);
        dummy.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, direction.clone().normalize());
        const trunkRadius = tree.width * 0.078 * tree.trunkScale * taper;
        dummy.scale.set(trunkRadius, direction.length(), trunkRadius);
        dummy.updateMatrix();
        const instance = treeIndex * trunkSegments + segment;
        trunkRef.current?.setMatrixAt(instance, dummy.matrix);
        scratchColor.set(barkColors[(tree.colorIndex + segment) % barkColors.length]);
        trunkRef.current?.setColorAt(instance, scratchColor);
      }

      for (let branch = 0; branch < branchesPerTree; branch += 1) {
        const progress = 0.3 + (branch % 6) * 0.105 + Math.floor(branch / 6) * 0.035;
        const pathIndex = Math.min(trunkSegments - 1, Math.floor(progress * trunkSegments));
        const start = trunkPath[pathIndex].clone().lerp(
          trunkPath[pathIndex + 1],
          progress * trunkSegments - pathIndex,
        );
        const angle = tree.phase + branch * 2.399 + Math.sin(branch * 3.1 + tree.phase) * 0.24;
        const length = tree.width * (0.52 + (branch % 4) * 0.13) * tree.branchScale;
        const points = [
          start,
          start.clone().add(new THREE.Vector3(
            Math.cos(angle) * length * 0.38,
            tree.height * (0.055 + (branch % 3) * 0.022),
            Math.sin(angle) * length * 0.38,
          )),
          start.clone().add(new THREE.Vector3(
            Math.cos(angle + 0.16) * length * 0.72,
            tree.height * (0.12 + (branch % 4) * 0.025),
            Math.sin(angle + 0.16) * length * 0.72,
          )),
          start.clone().add(new THREE.Vector3(
            Math.cos(angle - 0.12) * length,
            tree.height * (0.17 + (branch % 5) * 0.022),
            Math.sin(angle - 0.12) * length,
          )),
        ];
        for (let part = 0; part < branchSegments; part += 1) {
          const from = points[part];
          let to = points[part + 1];
          if (part === branchSegments - 1) {
            const twigAngle = angle + (branch % 2 ? 0.62 : -0.62);
            to = to.clone().add(new THREE.Vector3(
              Math.cos(twigAngle) * length * 0.2,
              tree.height * 0.055,
              Math.sin(twigAngle) * length * 0.2,
            ));
          }
          const direction = to.clone().sub(from);
          dummy.position.copy(from).add(to).multiplyScalar(0.5);
          dummy.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, direction.clone().normalize());
          const taper = 1 - part * 0.22;
          dummy.scale.set(tree.width * 0.023 * taper, direction.length(), tree.width * 0.023 * taper);
          dummy.updateMatrix();
          const instance = treeIndex * branchesPerTree * branchSegments + branch * branchSegments + part;
          branchRef.current?.setMatrixAt(instance, dummy.matrix);
          scratchColor.set(branchColors[(tree.colorIndex + branch + part) % branchColors.length]);
          branchRef.current?.setColorAt(instance, scratchColor);
        }
      }
    });

    if (trunkRef.current) {
      trunkRef.current.count = trees.length * trunkSegments;
      trunkRef.current.instanceMatrix.needsUpdate = true;
      if (trunkRef.current.instanceColor) trunkRef.current.instanceColor.needsUpdate = true;
      trunkRef.current.computeBoundingSphere();
    }
    if (branchRef.current) {
      branchRef.current.count = trees.length * branchesPerTree * branchSegments;
      branchRef.current.instanceMatrix.needsUpdate = true;
      if (branchRef.current.instanceColor) branchRef.current.instanceColor.needsUpdate = true;
      branchRef.current.computeBoundingSphere();
    }
    if (canopyRef.current) {
      canopyRef.current.count = trees.length * canopyLobes;
      canopyRef.current.instanceMatrix.needsUpdate = true;
      if (canopyRef.current.instanceColor) canopyRef.current.instanceColor.needsUpdate = true;
      canopyRef.current.computeBoundingSphere();
    }
  }, [barkColors, branchColors, dummy, foliageColors, scratchColor, trees]);

  useEffect(() => () => {
    trunkGeometry.dispose();
    branchGeometry.dispose();
    canopyGeometry.dispose();
    barkTexture.dispose();
    woodMaterial.dispose();
    canopyMaterial.dispose();
  }, [barkTexture, branchGeometry, canopyGeometry, canopyMaterial, trunkGeometry, woodMaterial]);

  if (trees.length === 0) return null;
  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunkGeometry, woodMaterial, trees.length * 7]} castShadow receiveShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={branchRef} args={[branchGeometry, woodMaterial, trees.length * 12 * 3]} castShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={canopyRef} args={[canopyGeometry, canopyMaterial, trees.length * 11]} castShadow receiveShadow raycast={NO_RAYCAST} />
    </group>
  );
}

function BoundaryRockClusters({
  seed,
  radius,
  groundElevation,
  protectionZones,
}: {
  seed: string;
  radius: number;
  groundElevation: (x: number, z: number) => number;
  protectionZones: Array<{ x: number; z: number; radius: number }>;
}) {
  const geometry = useMemo(() => new THREE.DodecahedronGeometry(1, 0), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#8E9888',
    roughness: 0.96,
    flatShading: true,
  }), []);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const rocks = useMemo(() => {
    const random = seededRandom(`${seed}:boundary-rocks`);
    const placements: Array<{ x: number; y: number; z: number; scale: [number, number, number]; phase: number }> = [];
    for (let cluster = 0; cluster < 34 && placements.length < 260; cluster += 1) {
      const angle = random() * Math.PI * 2;
      const clusterRadius = radius - 2 + random() * 16;
      const centerX = Math.cos(angle) * clusterRadius;
      const centerZ = Math.sin(angle) * clusterRadius;
      const clusterSize = 3 + random() * 4;
      for (let rock = 0; rock < clusterSize; rock += 1) {
        const rockAngle = random() * Math.PI * 2;
        const distance = 1.5 + random() * 5.5;
        const x = centerX + Math.cos(rockAngle) * distance;
        const z = centerZ + Math.sin(rockAngle) * distance;
        if (protectionZones.some((zone) => Math.hypot(x - zone.x, z - zone.z) < zone.radius + 5)) continue;
        placements.push({
          x,
          y: groundElevation(x, z),
          z,
          scale: [1.2 + random() * 2.8, 0.7 + random() * 1.8, 1 + random() * 2.4],
          phase: random() * Math.PI * 2,
        });
      }
    }
    return placements;
  }, [groundElevation, protectionZones, radius, seed]);

  useLayoutEffect(() => {
    rocks.forEach((rock, index) => {
      dummy.position.set(rock.x, rock.y + rock.scale[1] * 0.45, rock.z);
      dummy.rotation.set(rock.phase * 0.12, rock.phase, rock.phase * 0.08);
      dummy.scale.set(...rock.scale);
      dummy.updateMatrix();
      meshRef.current?.setMatrixAt(index, dummy.matrix);
    });
    if (meshRef.current) {
      meshRef.current.count = rocks.length;
      meshRef.current.instanceMatrix.needsUpdate = true;
      meshRef.current.computeBoundingSphere();
    }
  }, [dummy, rocks]);
  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);

  if (rocks.length === 0) return null;
  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, rocks.length]}
      castShadow
      receiveShadow
      raycast={NO_RAYCAST}
    />
  );
}

function ForestFloorCluster({
  seed,
  groundElevation,
  protectedRegion,
  outerRadius,
}: {
  seed: string;
  groundElevation: (x: number, z: number) => number;
  protectedRegion: ProtectedForestRegion;
  outerRadius: number;
}) {
  const bushGeometry = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  const logGeometry = useMemo(() => new THREE.CylinderGeometry(0.78, 0.9, 1, 7, 2), []);
  const logEndGeometry = useMemo(() => new THREE.CircleGeometry(1, 8), []);
  const stumpGeometry = useMemo(() => new THREE.CylinderGeometry(0.72, 0.9, 1, 8, 2), []);
  const stumpTopGeometry = useMemo(() => new THREE.CylinderGeometry(0.78, 0.78, 0.08, 8), []);
  const rockGeometry = useMemo(() => new THREE.DodecahedronGeometry(1, 0), []);
  const bushMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.95,
    flatShading: true,
  }), []);
  const barkTexture = useMemo(() => createNaturalBarkTexture(`${seed}:forest-floor`, 'broadleaf'), [seed]);
  const barkMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.96,
    map: barkTexture,
    bumpMap: barkTexture,
    bumpScale: 0.08,
    flatShading: true,
  }), [barkTexture]);
  const logEndMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#C9A678',
    roughness: 1,
    side: THREE.DoubleSide,
    flatShading: true,
  }), []);
  const stumpTopMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#B9915F',
    roughness: 1,
    flatShading: true,
  }), []);
  const rockMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.97,
    flatShading: true,
  }), []);
  const bushRef = useRef<THREE.InstancedMesh>(null);
  const logRef = useRef<THREE.InstancedMesh>(null);
  const logEndRef = useRef<THREE.InstancedMesh>(null);
  const stumpRef = useRef<THREE.InstancedMesh>(null);
  const stumpTopRef = useRef<THREE.InstancedMesh>(null);
  const rockRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const details = useMemo(() => {
    type FloorPoint = { x: number; y: number; z: number; rotation: number };
    type Bush = FloorPoint & { scale: number; colorIndex: number };
    type Log = FloorPoint & { length: number; radius: number };
    type Stump = FloorPoint & { height: number; radius: number };
    type Rock = FloorPoint & { scale: [number, number, number]; colorIndex: number };

    const random = seededRandom(`${seed}:outer-forest-floor`);
    const groveAngles = protectedRegion.zones
      .filter((zone) => zone.category !== null)
      .map((zone) => Math.atan2(zone.z, zone.x))
      .sort((first, second) => first - second);
    const openSectors = groveAngles.map((angle, index) => {
      const next = groveAngles[(index + 1) % groveAngles.length];
      const gap = index === groveAngles.length - 1
        ? next + Math.PI * 2 - angle
        : next - angle;
      return { angle: angle + gap * 0.5, gap };
    }).sort((first, second) => second.gap - first.gap);
    const sector = openSectors[4] ?? openSectors[0] ?? { angle: random() * Math.PI * 2, gap: 0.8 };
    const clusterAngle = sector.angle + (random() - 0.5) * Math.min(0.24, sector.gap * 0.3);
    const clusterRadius = Math.min(outerRadius - 48, protectedRegion.outerRadius + 52);
    const centerX = Math.cos(clusterAngle) * clusterRadius;
    const centerZ = Math.sin(clusterAngle) * clusterRadius;
    const occupied: Array<{ x: number; z: number; clearance: number }> = [];
    const exclusionZones = [
      ...protectedRegion.zones,
      ...protectedRegion.visibilityZones,
      ...protectedRegion.rootZones,
    ];
    const place = (clearance: number): FloorPoint | null => {
      for (let attempt = 0; attempt < 120; attempt += 1) {
        const offset = Math.sqrt(random()) * 14;
        const angle = random() * Math.PI * 2;
        const x = centerX + Math.cos(angle) * offset;
        const z = centerZ + Math.sin(angle) * offset;
        if (Math.hypot(x, z) + clearance > outerRadius - 24) continue;
        if (exclusionZones.some((zone) => (
          Math.hypot(x - zone.x, z - zone.z) < zone.radius + clearance + 3
        ))) continue;
        if (occupied.some((item) => (
          Math.hypot(x - item.x, z - item.z) < clearance + item.clearance + 0.8
        ))) continue;
        occupied.push({ x, z, clearance });
        return { x, y: groundElevation(x, z), z, rotation: random() * Math.PI * 2 };
      }
      return null;
    };
    const bushes: Bush[] = [];
    const logs: Log[] = [];
    const stumps: Stump[] = [];
    const rocks: Rock[] = [];

    for (let index = 0; index < 2; index += 1) {
      const point = place(5.5);
      if (point) logs.push({ ...point, length: 8 + random() * 3, radius: 0.55 + random() * 0.25 });
    }
    for (let index = 0; index < 2; index += 1) {
      const point = place(2.4);
      if (point) stumps.push({ ...point, height: 1.2 + random() * 0.9, radius: 0.75 + random() * 0.35 });
    }
    for (let index = 0; index < 9; index += 1) {
      const point = place(2.2);
      if (point) bushes.push({ ...point, scale: 1.1 + random() * 0.75, colorIndex: index % 4 });
    }
    for (let index = 0; index < 12; index += 1) {
      const point = place(1.7);
      if (point) {
        rocks.push({
          ...point,
          scale: [0.8 + random() * 1.2, 0.45 + random() * 0.65, 0.7 + random() * 1.1],
          colorIndex: index % 4,
        });
      }
    }
    return { bushes, logs, stumps, rocks };
  }, [groundElevation, outerRadius, protectedRegion, seed]);

  useLayoutEffect(() => {
    const { bushes, logs, stumps, rocks } = details;
    bushes.forEach((bush, index) => {
      dummy.position.set(bush.x, bush.y + bush.scale * 0.38, bush.z);
      dummy.rotation.set(0, bush.rotation, 0);
      dummy.scale.set(bush.scale, bush.scale * 0.78, bush.scale);
      dummy.updateMatrix();
      bushRef.current?.setMatrixAt(index, dummy.matrix);
      scratchColor.set(['#3F783C', '#568B43', '#6D9A4B', '#477F43'][bush.colorIndex]);
      bushRef.current?.setColorAt(index, scratchColor);
    });
    if (bushRef.current) {
      bushRef.current.count = bushes.length;
      bushRef.current.instanceMatrix.needsUpdate = true;
      if (bushRef.current.instanceColor) bushRef.current.instanceColor.needsUpdate = true;
      bushRef.current.computeBoundingSphere();
    }

    const axis = new THREE.Vector3();
    const normal = new THREE.Vector3(0, 0, 1);
    logs.forEach((log, index) => {
      const baseY = log.y + log.radius * 0.78;
      dummy.position.set(log.x, baseY, log.z);
      dummy.rotation.set(0, log.rotation, Math.PI / 2);
      dummy.scale.set(log.radius, log.length, log.radius);
      dummy.updateMatrix();
      logRef.current?.setMatrixAt(index, dummy.matrix);

      axis.set(-Math.cos(log.rotation), 0, Math.sin(log.rotation));
      for (let end = 0; end < 2; end += 1) {
        const direction = end === 0 ? -1 : 1;
        dummy.position.set(
          log.x + axis.x * log.length * 0.5 * direction,
          baseY,
          log.z + axis.z * log.length * 0.5 * direction,
        );
        dummy.quaternion.setFromUnitVectors(normal, axis);
        dummy.scale.setScalar(log.radius * 0.82);
        dummy.updateMatrix();
        logEndRef.current?.setMatrixAt(index * 2 + end, dummy.matrix);
      }
    });
    if (logRef.current) {
      logRef.current.count = logs.length;
      logRef.current.instanceMatrix.needsUpdate = true;
      logRef.current.computeBoundingSphere();
    }
    if (logEndRef.current) {
      logEndRef.current.count = logs.length * 2;
      logEndRef.current.instanceMatrix.needsUpdate = true;
      logEndRef.current.computeBoundingSphere();
    }

    stumps.forEach((stump, index) => {
      dummy.position.set(stump.x, stump.y + stump.height * 0.5, stump.z);
      dummy.rotation.set(0, stump.rotation, 0);
      dummy.scale.set(stump.radius, stump.height, stump.radius);
      dummy.updateMatrix();
      stumpRef.current?.setMatrixAt(index, dummy.matrix);

      dummy.position.set(stump.x, stump.y + stump.height - 0.015, stump.z);
      dummy.scale.set(stump.radius * 0.86, 0.08, stump.radius * 0.86);
      dummy.updateMatrix();
      stumpTopRef.current?.setMatrixAt(index, dummy.matrix);
    });
    if (stumpRef.current) {
      stumpRef.current.count = stumps.length;
      stumpRef.current.instanceMatrix.needsUpdate = true;
      stumpRef.current.computeBoundingSphere();
    }
    if (stumpTopRef.current) {
      stumpTopRef.current.count = stumps.length;
      stumpTopRef.current.instanceMatrix.needsUpdate = true;
      stumpTopRef.current.computeBoundingSphere();
    }

    const rockColors = ['#687A73', '#87948B', '#A4A08A', '#707C78'];
    rocks.forEach((rock, index) => {
      dummy.position.set(rock.x, rock.y + rock.scale[1] * 0.4, rock.z);
      dummy.rotation.set(rock.rotation * 0.18, rock.rotation, rock.rotation * 0.12);
      dummy.scale.set(...rock.scale);
      dummy.updateMatrix();
      rockRef.current?.setMatrixAt(index, dummy.matrix);
      scratchColor.set(rockColors[rock.colorIndex]);
      rockRef.current?.setColorAt(index, scratchColor);
    });
    if (rockRef.current) {
      rockRef.current.count = rocks.length;
      rockRef.current.instanceMatrix.needsUpdate = true;
      if (rockRef.current.instanceColor) rockRef.current.instanceColor.needsUpdate = true;
      rockRef.current.computeBoundingSphere();
    }
  }, [details, dummy, scratchColor]);

  useEffect(() => () => {
    bushGeometry.dispose();
    logGeometry.dispose();
    logEndGeometry.dispose();
    stumpGeometry.dispose();
    stumpTopGeometry.dispose();
    rockGeometry.dispose();
    bushMaterial.dispose();
    barkTexture.dispose();
    barkMaterial.dispose();
    logEndMaterial.dispose();
    stumpTopMaterial.dispose();
    rockMaterial.dispose();
  }, [
    barkMaterial,
    barkTexture,
    bushGeometry,
    bushMaterial,
    logEndGeometry,
    logEndMaterial,
    logGeometry,
    rockGeometry,
    rockMaterial,
    stumpGeometry,
    stumpTopGeometry,
    stumpTopMaterial,
  ]);

  return (
    <group>
      <instancedMesh ref={bushRef} args={[bushGeometry, bushMaterial, details.bushes.length]} castShadow receiveShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={logRef} args={[logGeometry, barkMaterial, details.logs.length]} castShadow receiveShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={logEndRef} args={[logEndGeometry, logEndMaterial, details.logs.length * 2]} raycast={NO_RAYCAST} />
      <instancedMesh ref={stumpRef} args={[stumpGeometry, barkMaterial, details.stumps.length]} castShadow receiveShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={stumpTopRef} args={[stumpTopGeometry, stumpTopMaterial, details.stumps.length]} castShadow raycast={NO_RAYCAST} />
      <instancedMesh ref={rockRef} args={[rockGeometry, rockMaterial, details.rocks.length]} castShadow receiveShadow raycast={NO_RAYCAST} />
    </group>
  );
}

function MountainRing({
  seed,
  isNight,
  radius,
  groundElevation,
  season,
}: {
  seed: string;
  isNight: boolean;
  radius: number;
  groundElevation: (x: number, z: number) => number;
  season: EnvironmentSeason;
}) {
  const count = 48;
  const geometry = useMemo(
    () => createMountainGeometry(season),
    [season],
  );
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    color: isNight ? '#748694' : '#FFFFFF',
    vertexColors: true,
    roughness: 1,
    flatShading: true,
    side: THREE.DoubleSide,
  }), [isNight]);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const mountains = useMemo(() => {
    const random = seededRandom(`${seed}:mountains`);
    return Array.from({ length: count }, (_, index) => {
      const angle = (index / count) * Math.PI * 2 + (random() - 0.5) * 0.08;
      const mountainRadius = radius + random() * 18;
      return {
        x: Math.cos(angle) * mountainRadius,
        z: Math.sin(angle) * mountainRadius,
        ground: groundElevation(Math.cos(angle) * mountainRadius, Math.sin(angle) * mountainRadius),
        scale: [44 + random() * 42, 25 + random() * 34, 38 + random() * 40] as [number, number, number],
        rotation: angle,
      };
    });
  }, [groundElevation, radius, seed]);
  useLayoutEffect(() => {
    if (!meshRef.current) return;
    mountains.forEach((mountain, index) => {
      dummy.position.set(mountain.x, mountain.ground + mountain.scale[1] * 0.5, mountain.z);
      dummy.rotation.set(0, mountain.rotation, 0);
      dummy.scale.set(...mountain.scale);
      dummy.updateMatrix();
      meshRef.current?.setMatrixAt(index, dummy.matrix);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy, mountains]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, count]}
      raycast={NO_RAYCAST}
      frustumCulled={false}
    />
  );
}

function createMountainGeometry(season: EnvironmentSeason): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const baseColor = new THREE.Color(season === 'Winter'
    ? '#95A8A6'
    : season === 'Autumn' ? '#899984' : SHARED_FOREST_VISUAL_THEME.mountain.day);
  const color = new THREE.Color();
  const rings = [
    { y: -0.5, radius: 0.48, offsetX: 0, offsetZ: 0 },
    { y: -0.27, radius: 0.54, offsetX: -0.025, offsetZ: 0.015 },
    { y: -0.02, radius: 0.41, offsetX: 0.015, offsetZ: -0.01 },
    { y: 0.16, radius: 0.29, offsetX: 0.035, offsetZ: -0.025 },
    { y: 0.28, radius: 0.18, offsetX: -0.025, offsetZ: 0.02 },
    { y: 0.34, radius: 0.09, offsetX: 0.01, offsetZ: 0 },
  ];
  const sides = 18;
  rings.forEach((ring, ringIndex) => {
    for (let side = 0; side < sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2;
      const variation = 1 + Math.sin(angle * 5 + ringIndex) * 0.1 + Math.cos(angle * 3) * 0.055;
      const ridge = Math.sin(angle * 2 + 0.4) * 0.055 + Math.cos(angle * 5 + 0.8) * 0.025;
      const height = ring.y + ridge * THREE.MathUtils.clamp((ringIndex - 2) / 3, 0, 1);
      positions.push(
        ring.offsetX + Math.cos(angle) * ring.radius * variation,
        height,
        ring.offsetZ + Math.sin(angle) * ring.radius * variation,
      );
      const light = 0.91 + ringIndex * 0.018 + Math.sin(angle * 3 + ringIndex) * 0.025;
      color.copy(baseColor).multiplyScalar(light);
      colors.push(color.r, color.g, color.b);
      if (ringIndex < rings.length - 1) {
        const current = ringIndex * sides + side;
        const nextSide = ringIndex * sides + (side + 1) % sides;
        const upper = (ringIndex + 1) * sides + side;
        const upperNext = (ringIndex + 1) * sides + (side + 1) % sides;
        indices.push(current, nextSide, upper, nextSide, upperNext, upper);
      }
    }
  });
  const centerIndex = positions.length / 3;
  positions.push(0, 0.31, 0);
  const centerColor = baseColor.clone().multiplyScalar(0.98);
  colors.push(centerColor.r, centerColor.g, centerColor.b);
  const crestStart = (rings.length - 1) * sides;
  for (let side = 0; side < sides; side += 1) {
    indices.push(crestStart + side, crestStart + ((side + 1) % sides), centerIndex);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function seededRandom(seed: string): () => number {
  let state = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    state = Math.imul(state ^ seed.charCodeAt(index), 0x01000193);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
