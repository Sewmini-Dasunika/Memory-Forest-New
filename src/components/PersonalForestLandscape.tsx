import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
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
  getForestTerrainElevation,
  getOrnamentalTreeBarkColor,
  getOrnamentalFoliageLeafBudget,
  getPersonalForestTerrainElevation,
} from '@/lib/treeGeometry';
import {
  createForestBoundaryTreePlan,
  createPersonalWoodlandTreePlan,
  SHARED_FOREST_VISUAL_THEME,
  type ForestPlacementConstraints,
  type EnvironmentQuality,
  type EnvironmentSeason,
  type ForestVisualTheme,
  type WoodlandTreePlacement,
} from '@/lib/livingForest';
import { buildTreePlan, type TreePlan } from '@/lib/treeModel';
import {
  getProtectedForestMountainRadius,
  type ProtectedForestRegion,
} from '@/lib/relationshipCategories';

const NO_RAYCAST = () => {};
const TERRAIN_SIZE = 620;
const TERRAIN_SEGMENTS = 256;

interface PersonalForestLandscapeProps {
  seed: string;
  season: EnvironmentSeason;
  quality: EnvironmentQuality;
  isNight: boolean;
  terrainSize?: number;
  socialRegion?: ProtectedForestRegion;
  visualTheme?: ForestVisualTheme;
}

interface GroundTextures {
  color: THREE.DataTexture;
  normal: THREE.DataTexture;
  roughness: THREE.DataTexture;
}

export function PersonalForestLandscape({
  seed,
  season,
  quality,
  isNight,
  terrainSize: requestedTerrainSize,
  socialRegion,
  visualTheme = 'personal',
}: PersonalForestLandscapeProps) {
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
    () => socialRegion
      ? {
        radius: landscapeRadius,
        treeMinRadius: socialRegion.outerRadius + 18,
        treeMaxRadius: mountainRadius - 44,
        protectionZones: socialRegion.zones,
        treeExclusionZones: [...socialRegion.zones, ...socialRegion.visibilityZones],
        rootZones: socialRegion.rootZones,
      }
      : {},
    [landscapeRadius, socialRegion],
  );
  const terrain = useMemo(
    () => createPersonalForestTerrainGeometry(seed, terrainSize, TERRAIN_SEGMENTS, groundElevation),
    [groundElevation, seed, terrainSize],
  );
  const textures = useMemo(
    () => createGroundTextures(seed, season, visualTheme),
    [seed, season, visualTheme],
  );
  const terrainMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    map: textures.color,
    normalMap: textures.normal,
    roughnessMap: textures.roughness,
    roughness: 0.94,
    metalness: 0,
    vertexColors: true,
  }), [textures]);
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
    [groundElevation, placementConstraints, quality, seed, socialRegion],
  );

  useEffect(() => () => terrain.dispose(), [terrain]);
  useEffect(() => () => terrainMaterial.dispose(), [terrainMaterial]);
  useEffect(() => () => {
    textures.color.dispose();
    textures.normal.dispose();
    textures.roughness.dispose();
  }, [textures]);

  return (
    <group>
      <SkyDome isNight={isNight} visualTheme={visualTheme} />
      <mesh geometry={terrain} material={terrainMaterial} receiveShadow />
      {socialRegion && (
        <LivingForestEnvironment
          seed={seed}
          seasonSelection={season}
          quality={quality}
          groundElevation={groundElevation}
          constraints={placementConstraints}
          visualTheme={visualTheme}
        />
      )}
      <MountainRing
        seed={seed}
        isNight={isNight}
        radius={mountainRadius}
        groundElevation={groundElevation}
        season={season}
        visualTheme={visualTheme}
      />
      {socialRegion
        ? (
          <OrnamentalForestTrees
            seed={seed}
            season={season}
            trees={trees}
            visualTheme={visualTheme}
          />
        )
        : <WoodlandTrees seed={seed} season={season} trees={trees} visualTheme={visualTheme} />}
      <CloudLayer seed={seed} isNight={isNight} quality={quality} />
    </group>
  );
}

function createGroundTextures(
  seed: string,
  season: EnvironmentSeason,
  visualTheme: ForestVisualTheme,
): GroundTextures {
  const sharedTerrain = visualTheme === 'shared' ? SHARED_FOREST_VISUAL_THEME.terrain[season] : null;
  const base = sharedTerrain?.grass ?? (season === 'Winter' ? '#9baea5'
    : season === 'Autumn' ? '#77704b'
      : season === 'Spring' ? '#466c3f' : '#3f6941');
  const soil = sharedTerrain?.soil ?? (season === 'Winter' ? '#c1cbc4'
    : season === 'Autumn' ? '#806044' : '#70533a');
  const color = createColorTexture(seed, base, soil, true);
  const size = 256;
  const rough = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = (y * size + x) * 4;
      const value = tiledNoise(x, y, size, seed, 29);
      const nextX = tiledNoise((x + 1) % size, y, size, seed, 29);
      const nextY = tiledNoise(x, (y + 1) % size, size, seed, 29);
      const dx = (value - nextX) * 0.8;
      const dy = (value - nextY) * 0.8;
      rough[index] = rough[index + 1] = rough[index + 2] = Math.round(205 + tiledNoise(x, y, size, seed, 41) * 40);
      rough[index + 3] = 255;
      normal[index] = Math.round(128 + dx * 40);
      normal[index + 1] = Math.round(128 + dy * 40);
      normal[index + 2] = 245;
      normal[index + 3] = 255;
    }
  }
  return {
    color,
    normal: createDataTexture(normal, size, seed, 16),
    roughness: createDataTexture(rough, size, seed, 16),
  };
}

function createColorTexture(
  seed: string,
  grassColor: string,
  soilColor: string,
  withPatches: boolean,
): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const grass = new THREE.Color(grassColor);
  const soil = new THREE.Color(soilColor);
  const color = new THREE.Color();
  const srgb = { r: 0, g: 0, b: 0 };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = (y * size + x) * 4;
      const broadNoise = (Math.sin((x + seed.length * 9) * 0.039) * Math.cos((y - seed.length * 3) * 0.047) + 1) * 0.5;
      const grain = tiledNoise(x, y, size, seed, 13);
      const soilBlend = withPatches ? THREE.MathUtils.smoothstep(broadNoise * 0.54 + grain * 0.46, 0.67, 0.94) * 0.48 : 0;
      color.copy(grass).lerp(soil, soilBlend);
      const brightness = 0.86 + grain * 0.24;
      color.multiplyScalar(brightness).getRGB(srgb, THREE.SRGBColorSpace);
      data[index] = Math.round(THREE.MathUtils.clamp(srgb.r, 0, 1) * 255);
      data[index + 1] = Math.round(THREE.MathUtils.clamp(srgb.g, 0, 1) * 255);
      data[index + 2] = Math.round(THREE.MathUtils.clamp(srgb.b, 0, 1) * 255);
      data[index + 3] = 255;
    }
  }
  return createDataTexture(data, size, seed, 16, true);
}

function tiledNoise(x: number, y: number, size: number, seed: string, salt: number): number {
  const u = (x / size) * Math.PI * 2;
  const v = (y / size) * Math.PI * 2;
  let phase = 0;
  for (let index = 0; index < seed.length; index += 1) phase += seed.charCodeAt(index) * (index + 1);
  phase += salt * 0.17;
  return THREE.MathUtils.clamp(
    0.5
      + Math.sin(u * 5 + phase) * Math.cos(v * 7 - phase) * 0.23
      + Math.sin((u * 11 + v * 9) + phase * 0.7) * 0.17
      + Math.cos(v * 17 - u * 13 + phase * 1.3) * 0.11
      + Math.sin(u * 29 + v * 23 + phase * 2.1) * 0.06,
    0,
    1,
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

function SkyDome({ isNight, visualTheme }: { isNight: boolean; visualTheme: ForestVisualTheme }) {
  const geometry = useMemo(() => {
    const sky = new THREE.SphereGeometry(800, 40, 24);
    const positions = sky.getAttribute('position');
    const colors = new Float32Array(positions.count * 3);
    const top = new THREE.Color(visualTheme === 'shared'
      ? isNight ? SHARED_FOREST_VISUAL_THEME.sky.nightTop : SHARED_FOREST_VISUAL_THEME.sky.dayTop
      : isNight ? '#17263d' : '#4d91c4');
    const horizon = new THREE.Color(visualTheme === 'shared'
      ? isNight ? SHARED_FOREST_VISUAL_THEME.sky.nightHorizon : SHARED_FOREST_VISUAL_THEME.sky.dayHorizon
      : isNight ? '#54637a' : '#c6e0e9');
    for (let index = 0; index < positions.count; index += 1) {
      const height = THREE.MathUtils.clamp((positions.getY(index) + 60) / 620, 0, 1);
      const color = horizon.clone().lerp(top, THREE.MathUtils.smoothstep(height, 0.02, 0.86));
      colors[index * 3] = color.r;
      colors[index * 3 + 1] = color.g;
      colors[index * 3 + 2] = color.b;
    }
    sky.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return sky;
  }, [isNight, visualTheme]);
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
  const cloudTexture = useMemo(() => createCloudTexture(seed), [seed]);
  const cloudCount = quality === 'Low' ? 5 : quality === 'High' ? 14 : 9;
  const clouds = useMemo(() => {
    const random = seededRandom(`${seed}:clouds`);
    return Array.from({ length: cloudCount }, (_, index) => {
      const angle = (index / cloudCount) * Math.PI * 2 + (random() - 0.5) * 0.5;
      const radius = 95 + random() * 105;
      return {
        position: [Math.cos(angle) * radius, 38 + random() * 24, Math.sin(angle) * radius] as [number, number, number],
        scale: [16 + random() * 24, 5 + random() * 7, 1] as [number, number, number],
        speed: 0.8 + random() * 1.3,
      };
    });
  }, [cloudCount, seed]);
  const material = useMemo(() => new THREE.SpriteMaterial({
    map: cloudTexture,
    color: isNight ? '#91a5bd' : '#ffffff',
    transparent: true,
    opacity: isNight ? 0.2 : 0.68,
    depthWrite: false,
    fog: true,
  }), [cloudTexture, isNight]);

  useEffect(() => () => cloudTexture.dispose(), [cloudTexture]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    groupRef.current.children.forEach((child, index) => {
      const cloud = clouds[index];
      child.position.x += delta * cloud.speed;
      if (child.position.x > 230) child.position.x = -230;
    });
  });

  return (
    <group ref={groupRef}>
      {clouds.map((cloud, index) => (
        <sprite
          key={index}
          position={cloud.position}
          scale={cloud.scale}
          material={material}
          raycast={NO_RAYCAST}
        />
      ))}
    </group>
  );
}

function createCloudTexture(seed: string): THREE.DataTexture {
  const width = 256;
  const height = 128;
  const data = new Uint8Array(width * height * 4);
  const puffs = [
    [-0.56, 0.13, 0.25, 0.42],
    [-0.3, -0.02, 0.3, 0.6],
    [-0.03, 0.11, 0.32, 0.48],
    [0.26, 0.03, 0.35, 0.55],
    [0.54, 0.17, 0.24, 0.4],
  ];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const nx = (x / width - 0.5) * 2;
      const ny = (y / height - 0.5) * 2;
      let density = 0;
      puffs.forEach(([centerX, centerY, radiusX, radiusY]) => {
        const dx = (nx - centerX) / radiusX;
        const dy = (ny - centerY) / radiusY;
        density += Math.exp(-(dx * dx + dy * dy) * 2.4);
      });
      const turbulence = (tiledNoise(x, y, width, seed, 29) - 0.5) * 0.18;
      const alpha = THREE.MathUtils.clamp((density * 0.36 + turbulence - 0.28) * 2.2, 0, 1);
      const index = (y * width + x) * 4;
      data[index] = data[index + 1] = data[index + 2] = 255;
      data[index + 3] = Math.round(alpha * 255);
    }
  }
  return createDataTexture(data, width, seed, 1, true);
}

function WoodlandTrees({
  seed,
  season,
  trees,
  visualTheme,
}: {
  seed: string;
  season: EnvironmentSeason;
  trees: ReturnType<typeof createPersonalWoodlandTreePlan>;
  visualTheme: ForestVisualTheme;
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
  const crownColors = useMemo(() => {
    return getWoodlandCrownColors(season, visualTheme);
  }, [season, visualTheme]);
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
}

interface OrnamentalTreeInstance {
  placement: WoodlandTreePlacement;
  template: OrnamentalTreeTemplate;
  transform: THREE.Matrix4;
  colorIndex: number;
  barkColor: string;
}

const ORNAMENTAL_TEMPLATE_COUNT = 4;

function OrnamentalForestTrees({
  seed,
  season,
  trees,
  visualTheme,
}: {
  seed: string;
  season: EnvironmentSeason;
  trees: WoodlandTreePlacement[];
  visualTheme: ForestVisualTheme;
}) {
  const templates = useMemo<OrnamentalTreeTemplate[]>(() => (
    Array.from({ length: ORNAMENTAL_TEMPLATE_COUNT }, (_, index) => {
      const templateSeed = `${seed}:ornamental-tree:${index}`;
      const plan = buildTreePlan([], 0, templateSeed);
      return {
        plan,
        trunk: createTreeTrunkGeometry(plan.height, hashSeed(templateSeed)),
        branches: createBranchNetworkGeometry(plan.branches),
        foliage: createOrnamentalFoliageInstanceMatrices(plan, templateSeed),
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
    const colors = getWoodlandCrownColors(season, visualTheme);
    if (visualTheme !== 'shared') return colors;
    const softGreen = new THREE.Color('#a5b49b');
    return colors.map((value) => `#${new THREE.Color(value).lerp(softGreen, 0.14).getHexString()}`);
  }, [season, visualTheme]);
  const groupedInstances = useMemo(() => {
    const groups = Array.from({ length: ORNAMENTAL_TEMPLATE_COUNT }, () => [] as OrnamentalTreeInstance[]);
    trees.forEach((placement, index) => {
      const variant = hashSeed(`${seed}:woodland:${index}:${placement.x.toFixed(2)}:${placement.z.toFixed(2)}`)
        % ORNAMENTAL_TEMPLATE_COUNT;
      const template = templates[variant];
      const scale = placement.height / template.plan.height;
      const widthScale = placement.width / 5;
      const transform = new THREE.Matrix4().compose(
        new THREE.Vector3(placement.x, placement.y, placement.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(
          placement.leanX ?? 0,
          placement.phase,
          placement.leanZ ?? 0,
        )),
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
      });
    });
    return groups;
  }, [seed, templates, trees]);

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
    const nextBudgets = instances.map(({ placement }) => {
      const dx = cameraPosition.x - placement.x;
      const dy = cameraPosition.y - placement.y - placement.height * 0.5;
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

function getWoodlandCrownColors(season: EnvironmentSeason, visualTheme: ForestVisualTheme): string[] {
  if (visualTheme === 'shared') {
    if (season === 'Autumn') return ['#B76538', '#D2843B', '#D8A846', '#8D793C', '#C84F3B'];
    if (season === 'Winter') return ['#54796C', '#6F9382', '#8EAB9A', '#46685C', '#B4C9BB'];
    if (season === 'Spring') return ['#278B50', '#3F9B4D', '#70B83E', '#4E9C45', '#C9D85A'];
    return ['#187849', '#278B50', '#4D9C3F', '#70B83E', '#C9D85A'];
  }
  if (season === 'Autumn') return ['#a86638', '#bc7c3d', '#cf9a4f', '#7d733f', '#b65e35'];
  if (season === 'Winter') return ['#697d6b', '#788a7b', '#8d9d8e', '#526b5c', '#9cae9f'];
  if (season === 'Spring') return ['#47784a', '#5b9151', '#6b9f5a', '#39714b', '#82a968'];
  return ['#356443', '#477b49', '#56874a', '#32614a', '#6d9250'];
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

function MountainRing({
  seed,
  isNight,
  radius,
  groundElevation,
  season,
  visualTheme,
}: {
  seed: string;
  isNight: boolean;
  radius: number;
  groundElevation: (x: number, z: number) => number;
  season: EnvironmentSeason;
  visualTheme: ForestVisualTheme;
}) {
  const count = 34;
  const geometry = useMemo(
    () => createMountainGeometry(season, visualTheme),
    [season, visualTheme],
  );
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    color: visualTheme === 'shared'
      ? isNight ? SHARED_FOREST_VISUAL_THEME.mountain.night : SHARED_FOREST_VISUAL_THEME.mountain.day
      : isNight ? '#94a6b8' : '#829b8d',
    vertexColors: true,
    roughness: 1,
    flatShading: true,
    side: THREE.DoubleSide,
  }), [isNight, visualTheme]);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const mountains = useMemo(() => {
    const random = seededRandom(`${seed}:mountains`);
    return Array.from({ length: count }, (_, index) => {
      const angle = (index / count) * Math.PI * 2 + (random() - 0.5) * 0.08;
      const mountainRadius = radius + random() * 24;
      return {
        x: Math.cos(angle) * mountainRadius,
        z: Math.sin(angle) * mountainRadius,
        ground: groundElevation(Math.cos(angle) * mountainRadius, Math.sin(angle) * mountainRadius),
        scale: [28 + random() * 32, 34 + random() * 48, 25 + random() * 25] as [number, number, number],
        rotation: angle,
      };
    });
  }, [groundElevation, radius, seed]);
  useLayoutEffect(() => {
    if (!meshRef.current) return;
    mountains.forEach((mountain, index) => {
      dummy.position.set(mountain.x, mountain.ground + mountain.scale[1] * 0.42, mountain.z);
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

function createMountainGeometry(
  season: EnvironmentSeason,
  visualTheme: ForestVisualTheme,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const color = new THREE.Color();
  const rings = [
    { y: -0.5, radius: 0.46 },
    { y: -0.28, radius: 0.5 },
    { y: 0.12, radius: 0.28 },
    { y: 0.44, radius: 0.12 },
    { y: 0.5, radius: 0.02 },
  ];
  const sides = 14;
  rings.forEach((ring, ringIndex) => {
    for (let side = 0; side < sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2;
      const variation = 1 + Math.sin(angle * 5 + ringIndex) * 0.12 + Math.cos(angle * 3) * 0.06;
      positions.push(Math.cos(angle) * ring.radius * variation, ring.y, Math.sin(angle) * ring.radius * variation);
      if (visualTheme === 'shared') {
        if (season === 'Autumn') {
          color.setHSL(0.095 + Math.sin(angle * 2 + ringIndex) * 0.025, 0.36, 0.36 + ringIndex * 0.035);
        } else if (season === 'Winter') {
          color.setHSL(0.56 + Math.sin(angle * 2 + ringIndex) * 0.035, 0.2, 0.61 + ringIndex * 0.035);
        } else {
          color.setHSL(0.31 + Math.sin(angle * 2 + ringIndex) * 0.025, 0.36, 0.37 + ringIndex * 0.035);
        }
      } else {
        color.setHSL(0.29 + Math.sin(angle * 2 + ringIndex) * 0.015, 0.15, 0.34 + ringIndex * 0.025);
      }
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
