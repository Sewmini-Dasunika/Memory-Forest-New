import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type ErrorInfo, type ReactNode, type SetStateAction } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { Maximize, Moon, RotateCcw, Sun, Clock3, Sprout } from 'lucide-react';
import type { Emotion, Memory, Season } from '@/types/memory';
import { isBirthdayToday } from '@/types/memory';
import {
  createBranchNetworkGeometry,
  createDistantForest,
  createForestTerrainGeometry,
  createGroundDetails,
  createFoliageInstanceMatrices,
  createLeafShapeGeometry,
  createLeafStemGeometry,
  createLeafVeinGeometry,
  createPlaySymbolGeometry,
  createTreeBarkMaterial,
  createTreeTrunkGeometry,
  createTreeVisualBounds,
  getPersonalForestTerrainElevation,
} from '@/lib/treeGeometry';
import {
  buildTreePlan,
  filterTreeMemories,
  getAlwaysVisiblePhotoMemoryIds,
  PERSONAL_TREE_SIZE_MULTIPLIER,
  selectDetailedMemoryIds,
  type MemoryLeafPlan,
  type TreePlan,
} from '@/lib/treeModel';
import {
  calculateTreeCameraClipPlanes,
  calculateTreeCameraFrame,
  calculateTreeCameraMaxDistance,
  constrainCameraAboveTerrain,
  constrainCameraToBounds,
  createTreeCameraBounds,
  createTreeCameraColliders,
  keepCameraOutsideTree,
  MAX_TERRAIN_SAFE_POLAR_ANGLE,
  type TreeCameraBounds,
} from '@/lib/treeCamera';
import { isMemoryLeafClick } from '@/lib/memoryLeafSizing';
import { getSeasonTheme } from '@/lib/seasonTheme';
import { MEMORY_EMOTION_PALETTE } from '@/lib/treeColors';
import { FallingLeaves, useDayNightCycle, WindEffect, type LightingMode } from '@/components/TreeEffects';
import { PersonalForestLandscape } from '@/components/PersonalForestLandscape';
import { MemoryLeaf } from '@/components/MemoryLeaf';
import {
  resolveEnvironmentSeason,
  SHARED_FOREST_DEFAULT_SEASON,
  type EnvironmentQuality,
  type EnvironmentSeason,
  type EnvironmentSeasonSelection,
} from '@/lib/livingForest';

interface MemoryTree3DProps {
  memories: Memory[];
  onLeafClick?: (memory: Memory) => void;
  userAge?: number;
  userBirthdate?: string;
  displayName?: string;
  initialLightingMode?: LightingMode;
  initialVisualSeason?: 'Natural' | Season;
  onLightingModeChange?: (mode: LightingMode) => void;
  onVisualSeasonChange?: (season: 'Natural' | Season) => void;
  seed?: string;
  recentMemoryId?: string;
  isModalOpen?: boolean;
  localPreviewTextures?: boolean;
}

const EMOTIONS: Array<Emotion | 'All'> = ['All', 'Normal', 'Happy', 'Sad', 'Special'];
function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

function MemoryMarkers({
  nodes,
  activeMemoryId,
  hiddenMemoryIds,
  geometry,
  onMemoryClick,
}: {
  nodes: MemoryLeafPlan[];
  activeMemoryId?: string;
  hiddenMemoryIds: Set<string>;
  geometry: THREE.BufferGeometry;
  onMemoryClick: (memory: Memory) => void;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const [hoveredMemoryId, setHoveredMemoryId] = useState<string>();
  const markers = useMemo(() => nodes
    .filter((node) => !hiddenMemoryIds.has(node.memory.id))
    .flatMap((node) => [
      { node, position: node.position, primary: true },
      ...node.collectionLeaves.map((position) => ({ node, position, primary: false })),
    ]), [hiddenMemoryIds, nodes]);

  useLayoutEffect(() => {
    if (!meshRef.current) return;
    markers.forEach((marker, index) => {
      const { position } = marker;
      dummy.position.set(position[0], position[1], position[2]);
      dummy.rotation.set(0, Math.atan2(position[2], position[0]), marker.primary ? -0.5 : 0.6);
      const size = marker.primary ? 0.12 : 0.09;
      dummy.scale.set(size, size * 1.45, 0.45);
      dummy.updateMatrix();
      meshRef.current?.setMatrixAt(index, dummy.matrix);

      const color = new THREE.Color(MEMORY_EMOTION_PALETTE[marker.node.memory.emotion].leaf);
      if (marker.node.memory.id === activeMemoryId) color.set('#fff1b8');
      else if (marker.node.memory.id === hoveredMemoryId) color.lerp(new THREE.Color('#ffffff'), 0.3);
      meshRef.current?.setColorAt(index, color);
    });
    meshRef.current.count = markers.length;
    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  }, [activeMemoryId, dummy, hoveredMemoryId, markers]);

  const getNode = useCallback((instanceId?: number) => (
    instanceId === undefined ? null : markers[instanceId]?.node || null
  ), [markers]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, Math.max(markers.length, 1)]}
      castShadow
      onPointerDown={(event) => {
        pointerStart.current = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY };
      }}
      onClick={(event) => {
        const start = pointerStart.current;
        pointerStart.current = null;
        if (!isMemoryLeafClick(start, {
          x: event.nativeEvent.clientX,
          y: event.nativeEvent.clientY,
        })) return;
        event.stopPropagation();
        const node = getNode(event.instanceId);
        if (node) onMemoryClick(node.memory);
      }}
      onPointerOver={(event) => {
        const node = getNode(event.instanceId);
        if (node) {
          event.stopPropagation();
          setHoveredMemoryId(node.memory.id);
        }
      }}
      onPointerOut={() => setHoveredMemoryId(undefined)}
    >
      <primitive object={geometry} attach="geometry" />
      <meshStandardMaterial
        attach="material-0"
        color="#ffffff"
        roughness={0.82}
        emissive="#1c2b16"
        emissiveIntensity={0.06}
      />
      <meshStandardMaterial attach="material-1" color="#ffffff" roughness={0.9} />
      <meshStandardMaterial attach="material-2" color="#ffffff" roughness={0.9} />
    </instancedMesh>
  );
}

function TreeTrunk({ plan, seed, material }: { plan: TreePlan; seed: string; material: THREE.MeshStandardMaterial }) {
  const geometry = useMemo(() => createTreeTrunkGeometry(plan.height, hashSeed(seed)), [plan.height, seed]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />;
}

function TreeBranches({
  plan,
  material,
  recentMemoryId,
}: {
  plan: TreePlan;
  material: THREE.MeshStandardMaterial;
  recentMemoryId?: string;
}) {
  const branches = useMemo(
    () => plan.branches.filter((branch) => !recentMemoryId || branch.memoryId !== recentMemoryId),
    [plan.branches, recentMemoryId],
  );
  const geometry = useMemo(() => createBranchNetworkGeometry(branches), [branches]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} castShadow receiveShadow />;
}

function MemoryBranchGrowth({
  plan,
  material,
  recentMemoryId,
}: {
  plan: TreePlan;
  material: THREE.MeshStandardMaterial;
  recentMemoryId?: string;
}) {
  const branch = useMemo(
    () => plan.branches.find((item) => item.kind === 'memory' && item.memoryId === recentMemoryId),
    [plan.branches, recentMemoryId],
  );
  const groupRef = useRef<THREE.Group>(null);
  const growthStarted = useRef<number | null>(null);
  const geometry = useMemo(() => {
    if (!branch) return null;
    const result = createBranchNetworkGeometry([branch]);
    result.translate(-branch.start[0], -branch.start[1], -branch.start[2]);
    return result;
  }, [branch]);
  const highlightMaterial = useMemo(() => {
    if (!branch?.emotion) return null;
    const highlighted = material.clone();
    highlighted.emissive.set(MEMORY_EMOTION_PALETTE[branch.emotion].leaf);
    highlighted.emissiveIntensity = 0.35;
    return highlighted;
  }, [branch?.emotion, material]);

  useEffect(() => () => geometry?.dispose(), [geometry]);
  useEffect(() => () => highlightMaterial?.dispose(), [highlightMaterial]);
  useLayoutEffect(() => {
    if (groupRef.current) groupRef.current.scale.setScalar(recentMemoryId ? 0.001 : 1);
    growthStarted.current = null;
  }, [recentMemoryId, branch]);

  useFrame((state) => {
    if (!recentMemoryId || !branch || !geometry || !groupRef.current || !highlightMaterial) return;
    if (growthStarted.current === null) growthStarted.current = state.clock.elapsedTime;
    const elapsed = state.clock.elapsedTime - growthStarted.current;
    const growth = THREE.MathUtils.clamp(elapsed / 0.85, 0, 1);
    groupRef.current.scale.setScalar(1 - Math.pow(1 - growth, 3));
    highlightMaterial.emissiveIntensity = 0.35 * (1 - THREE.MathUtils.clamp(elapsed / 2.8, 0, 1));
  });

  if (!branch || !geometry || !highlightMaterial) return null;
  return (
    <group ref={groupRef} position={branch.start}>
      <mesh geometry={geometry} material={highlightMaterial} castShadow receiveShadow />
    </group>
  );
}

function Foliage({
  plan,
  palette,
  seed,
  matrices,
  geometry,
  isNight,
}: {
  plan: TreePlan;
  palette: string[];
  seed: string;
  matrices: THREE.Matrix4[];
  geometry: THREE.BufferGeometry;
  isNight: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    if (!meshRef.current) return;
    const random = createRandom(seed);
    matrices.forEach((matrix, index) => {
      meshRef.current?.setMatrixAt(index, matrix);
      const paletteIndex = random() < 0.1 ? palette.length - 1 : Math.floor(random() * (palette.length - 1));
      meshRef.current?.setColorAt(index, new THREE.Color(palette[paletteIndex]));
    });
    meshRef.current.count = plan.foliage.length;
    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  }, [matrices, palette, plan.foliage.length, seed]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, Math.max(plan.foliage.length, 1)]}>
      <primitive object={geometry} attach="geometry" />
      <meshStandardMaterial
        attach="material-0"
        color="#ffffff"
        roughness={0.88}
        emissive={isNight ? '#244b30' : '#000000'}
        emissiveIntensity={isNight ? 0.24 : 0}
      />
      <meshStandardMaterial attach="material-1" color="#ffffff" roughness={0.9} />
      <meshStandardMaterial attach="material-2" color="#ffffff" roughness={0.9} />
    </instancedMesh>
  );
}

function FoliageVeins({
  count,
  matrices,
  geometry,
  isNight,
}: {
  count: number;
  matrices: THREE.Matrix4[];
  geometry: THREE.BufferGeometry;
  isNight: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    if (!meshRef.current) return;
    matrices.forEach((matrix, index) => meshRef.current?.setMatrixAt(index, matrix));
    meshRef.current.count = count;
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [count, matrices]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, Math.max(count, 1)]}>
      <primitive object={geometry} attach="geometry" />
      <meshStandardMaterial
        color="#c7d7a2"
        roughness={0.9}
        side={THREE.DoubleSide}
        transparent
        opacity={isNight ? 0.45 : 0.3}
        depthWrite={false}
        emissive={isNight ? '#547b44' : '#000000'}
        emissiveIntensity={isNight ? 0.12 : 0}
      />
    </instancedMesh>
  );
}

interface GroundAndDetailsProps {
  seed: string;
  terrainSize?: number;
  personal?: boolean;
  season?: EnvironmentSeason;
  quality?: EnvironmentQuality;
  isNight?: boolean;
}

export function GroundAndDetails({
  seed,
  terrainSize = 400,
  personal = false,
  season = 'Summer',
  quality = 'Medium',
  isNight = false,
}: GroundAndDetailsProps) {
  if (personal) return (
    <PersonalForestLandscape
      seed={seed}
      season={season}
      quality={quality}
      isNight={isNight}
      visualTheme="shared"
      isolated
    />
  );
  return <LegacyGroundAndDetails seed={seed} terrainSize={terrainSize} />;
}

function LegacyGroundAndDetails({ seed, terrainSize }: { seed: string; terrainSize: number }) {
  const grassRef = useRef<THREE.InstancedMesh>(null);
  const stoneRef = useRef<THREE.InstancedMesh>(null);
  const flowerRef = useRef<THREE.InstancedMesh>(null);
  const mossRef = useRef<THREE.InstancedMesh>(null);
  const forestTrunkRef = useRef<THREE.InstancedMesh>(null);
  const forestCrownRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const details = useMemo(() => createGroundDetails(seed, 760), [seed]);
  const distantTrees = useMemo(() => createDistantForest(seed), [seed]);
  const distantCrowns = useMemo(() => distantTrees.flatMap((tree) => tree.crowns), [distantTrees]);
  const terrain = useMemo(
    () => createForestTerrainGeometry(seed, terrainSize, Math.max(96, Math.ceil(terrainSize * 0.8))),
    [seed, terrainSize],
  );

  useEffect(() => () => terrain.dispose(), [terrain]);

  useLayoutEffect(() => {
    if (grassRef.current) {
      details.grass.forEach((grass, index) => {
        dummy.position.set(grass.position[0], grass.position[1] + 0.065, grass.position[2]);
        dummy.rotation.set(0, grass.rotation, grass.rotation * 0.18);
        const height = 0.12 * grass.scale;
        dummy.scale.set(0.52, height, 0.52);
        dummy.updateMatrix();
        grassRef.current?.setMatrixAt(index, dummy.matrix);
      });
      grassRef.current.instanceMatrix.needsUpdate = true;
    }

    if (stoneRef.current) {
      details.stones.forEach((stone, index) => {
        dummy.position.set(stone.position[0], stone.position[1] + stone.scale[1] * 0.7, stone.position[2]);
        dummy.rotation.set(...stone.rotation);
        dummy.scale.set(...stone.scale);
        dummy.updateMatrix();
        stoneRef.current?.setMatrixAt(index, dummy.matrix);
        stoneRef.current?.setColorAt(index, new THREE.Color(index % 3 === 0 ? '#8a8b73' : '#686c56'));
      });
      stoneRef.current.instanceMatrix.needsUpdate = true;
      if (stoneRef.current.instanceColor) stoneRef.current.instanceColor.needsUpdate = true;
    }

    if (flowerRef.current) {
      details.flowers.forEach((flower, index) => {
        dummy.position.set(flower.position[0], flower.position[1] + 0.12, flower.position[2]);
        dummy.scale.setScalar(0.035 * flower.scale);
        dummy.updateMatrix();
        flowerRef.current?.setMatrixAt(index, dummy.matrix);
        flowerRef.current?.setColorAt(index, new THREE.Color(flower.color));
      });
      flowerRef.current.instanceMatrix.needsUpdate = true;
      if (flowerRef.current.instanceColor) flowerRef.current.instanceColor.needsUpdate = true;
    }

    if (mossRef.current) {
      details.moss.forEach((patch, index) => {
        dummy.position.set(patch.position[0], patch.position[1], patch.position[2]);
        dummy.rotation.set(0, patch.rotation, 0);
        dummy.scale.set(...patch.scale);
        dummy.updateMatrix();
        mossRef.current?.setMatrixAt(index, dummy.matrix);
      });
      mossRef.current.instanceMatrix.needsUpdate = true;
    }

    if (forestTrunkRef.current) {
      distantTrees.forEach((tree, index) => {
        dummy.position.set(...tree.trunkPosition);
        dummy.rotation.set(0, Math.atan2(tree.trunkPosition[0], tree.trunkPosition[2]), 0);
        dummy.scale.set(...tree.trunkScale);
        dummy.updateMatrix();
        forestTrunkRef.current?.setMatrixAt(index, dummy.matrix);
      });
      forestTrunkRef.current.instanceMatrix.needsUpdate = true;
    }

    if (forestCrownRef.current) {
      distantCrowns.forEach((crown, index) => {
        dummy.position.set(...crown.position);
        dummy.rotation.set(0, index * 0.73, 0);
        dummy.scale.set(...crown.scale);
        dummy.updateMatrix();
        forestCrownRef.current?.setMatrixAt(index, dummy.matrix);
        forestCrownRef.current?.setColorAt(index, new THREE.Color(index % 3 === 0 ? '#43624a' : '#38583f'));
      });
      forestCrownRef.current.instanceMatrix.needsUpdate = true;
      if (forestCrownRef.current.instanceColor) forestCrownRef.current.instanceColor.needsUpdate = true;
    }
  }, [details, distantCrowns, distantTrees, dummy]);

  return (
    <>
      <mesh geometry={terrain} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.98} />
      </mesh>
      <instancedMesh ref={forestTrunkRef} args={[undefined, undefined, distantTrees.length]}>
        <coneGeometry args={[0.48, 1, 9]} />
        <meshStandardMaterial color="#665641" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={forestCrownRef} args={[undefined, undefined, distantCrowns.length]}>
        <sphereGeometry args={[1, 20, 14]} />
        <meshStandardMaterial color="#ffffff" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={grassRef} args={[undefined, undefined, details.grass.length]}>
        <coneGeometry args={[0.028, 0.2, 5]} />
        <meshStandardMaterial color="#71884d" roughness={0.96} />
      </instancedMesh>
      <instancedMesh ref={stoneRef} args={[undefined, undefined, details.stones.length]} castShadow receiveShadow>
        <sphereGeometry args={[1, 16, 10]} />
        <meshStandardMaterial color="#777764" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={mossRef} args={[undefined, undefined, details.moss.length]}>
        <sphereGeometry args={[1, 16, 10]} />
        <meshStandardMaterial color="#66834d" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={flowerRef} args={[undefined, undefined, details.flowers.length]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.7} emissive="#8a6136" emissiveIntensity={0.08} />
      </instancedMesh>
    </>
  );
}

function Fireflies({ seed, enabled }: { seed: string; enabled: boolean }) {
  const count = enabled ? 26 : 12;
  const pointsRef = useRef<THREE.Points>(null);
  const basePositions = useMemo(() => {
    let state = hashSeed(seed) || 1;
    const random = () => {
      state = (state + 0x6d2b79f5) | 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
    const values = new Float32Array(count * 3);
    for (let index = 0; index < count; index += 1) {
      values[index * 3] = (random() - 0.5) * 7;
      values[index * 3 + 1] = 1 + random() * 4.5;
      values[index * 3 + 2] = (random() - 0.5) * 7;
    }
    return values;
  }, [count, seed]);
  const geometry = useMemo(() => {
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.BufferAttribute(basePositions.slice(), 3));
    return result;
  }, [basePositions]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame((state) => {
    const attribute = pointsRef.current?.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!attribute) return;
    const positions = attribute.array as Float32Array;
    const time = state.clock.elapsedTime;
    for (let index = 0; index < count; index += 1) {
      positions[index * 3] = basePositions[index * 3] + Math.sin(time * 0.5 + index) * 0.18;
      positions[index * 3 + 1] = basePositions[index * 3 + 1] + Math.sin(time * 0.8 + index * 1.7) * 0.22;
      positions[index * 3 + 2] = basePositions[index * 3 + 2] + Math.cos(time * 0.45 + index) * 0.17;
    }
    attribute.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial color="#f4ce79" size={enabled ? 0.048 : 0.025} transparent opacity={enabled ? 0.52 : 0.15} sizeAttenuation />
    </points>
  );
}

function BirthdayBlooms({ height }: { height: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const count = 18;
  useFrame((state) => {
    if (!meshRef.current) return;
    const time = state.clock.elapsedTime;
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2 + time * 0.08;
      const radius = 1.5 + (index % 4) * 0.28;
      dummy.position.set(
        Math.cos(angle) * radius,
        height * 0.7 + Math.sin(time * 1.2 + index) * 0.16,
        Math.sin(angle) * radius,
      );
      dummy.scale.setScalar(0.035 + (index % 3) * 0.008);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(index, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <sphereGeometry args={[1, 6, 6]} />
      <meshBasicMaterial color="#ffe7a3" transparent opacity={0.8} />
    </instancedMesh>
  );
}

function SadRain({ seed }: { seed: string }) {
  const count = 54;
  const pointsRef = useRef<THREE.Points>(null);
  const base = useMemo(() => {
    const random = createRandom(seed);
    const values = new Float32Array(count * 3);
    for (let index = 0; index < count; index += 1) {
      values[index * 3] = (random() - 0.5) * 6;
      values[index * 3 + 1] = random() * 6;
      values[index * 3 + 2] = (random() - 0.5) * 6;
    }
    return values;
  }, [seed]);
  const geometry = useMemo(() => {
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
    return result;
  }, [base]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame((state) => {
    const attribute = pointsRef.current?.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!attribute) return;
    const positions = attribute.array as Float32Array;
    for (let index = 0; index < count; index += 1) {
      positions[index * 3] = base[index * 3];
      positions[index * 3 + 1] = 6 - ((base[index * 3 + 1] + state.clock.elapsedTime * 2.4) % 6);
      positions[index * 3 + 2] = base[index * 3 + 2];
    }
    attribute.needsUpdate = true;
  });
  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial color="#9dccf2" size={0.018} transparent opacity={0.38} sizeAttenuation />
    </points>
  );
}

function MemoryThumbnailLOD({
  visible,
  recentMemoryId,
  detailIds,
  setDetailIds,
  geometry,
  stemGeometry,
  playGeometry,
  localPreviewTextures,
  onMemoryClick,
}: {
  visible: MemoryLeafPlan[];
  recentMemoryId?: string;
  detailIds: string[];
  setDetailIds: Dispatch<SetStateAction<string[]>>;
  geometry: THREE.BufferGeometry;
  stemGeometry: THREE.BufferGeometry;
  playGeometry: THREE.BufferGeometry;
  localPreviewTextures: boolean;
  onMemoryClick: (memoryId: string) => void;
}) {
  const camera = useThree((state) => state.camera);
  const lastUpdate = useRef(-1);
  const nodesById = useMemo(() => new Map(visible.map((node) => [node.memory.id, node])), [visible]);

  useFrame((state) => {
    if (state.clock.elapsedTime - lastUpdate.current < 0.45) return;
    lastUpdate.current = state.clock.elapsedTime;
    const selectedIds = selectDetailedMemoryIds(
      visible,
      [camera.position.x, camera.position.y, camera.position.z],
      recentMemoryId,
    );
    setDetailIds((previous) => previous.length === selectedIds.length && previous.every((item, index) => item === selectedIds[index])
      ? previous
      : selectedIds);
  });

  return (
    <>
      {detailIds.map((id) => {
        const node = nodesById.get(id);
        return node ? (
          <MemoryLeaf
            key={node.memory.id}
            node={node}
            geometry={geometry}
            stemGeometry={stemGeometry}
            playGeometry={playGeometry}
            localPreviewTextures={localPreviewTextures}
            recent={node.memory.id === recentMemoryId}
            onClick={onMemoryClick}
          />
        ) : null;
      })}
    </>
  );
}

function CameraRig({
  bounds,
  colliders,
  cameraBounds,
  seed,
  focusCameraRef,
  controls,
  cameraMode,
  transitionKey,
  animationRef,
  userInteractedRef,
  isModalOpen,
}: {
  bounds: THREE.Box3;
  colliders: ReturnType<typeof createTreeCameraColliders>;
  cameraBounds: TreeCameraBounds;
  seed: string;
  focusCameraRef: React.MutableRefObject<((point: THREE.Vector3) => void) | null>;
  controls: React.RefObject<OrbitControlsImpl | null>;
  cameraMode: 'fit' | 'reset';
  transitionKey: number;
  animationRef: React.MutableRefObject<boolean>;
  userInteractedRef: React.MutableRefObject<boolean>;
  isModalOpen: boolean;
}) {
  const { camera, size } = useThree();
  const groundElevation = useMemo(
    () => (x: number, z: number) => getPersonalForestTerrainElevation(seed, x, z),
    [seed],
  );
  const targetPosition = useRef(new THREE.Vector3());
  const cameraPosition = useRef(new THREE.Vector3());
  const modalWasOpen = useRef(false);
  const previousFrame = useRef<{
    bounds: THREE.Box3;
    width: number;
    height: number;
    cameraMode: 'fit' | 'reset';
    transitionKey: number;
  } | null>(null);

  useEffect(() => {
    if (isModalOpen) animationRef.current = false;
  }, [animationRef, isModalOpen]);

  useLayoutEffect(() => {
    const focusCameraAt = (point: THREE.Vector3) => {
      const currentControls = controls.current;
      if (!currentControls || isModalOpen) return;
      const nextTarget = point.clone();
      const nextPosition = camera.position.clone().sub(currentControls.target).add(nextTarget);
      constrainCameraToBounds(nextPosition, nextTarget, cameraBounds);
      constrainCameraAboveTerrain(nextPosition, nextTarget, groundElevation);
      targetPosition.current.copy(nextTarget);
      cameraPosition.current.copy(nextPosition);
      userInteractedRef.current = true;
      animationRef.current = true;
    };
    focusCameraRef.current = focusCameraAt;
    return () => {
      if (focusCameraRef.current === focusCameraAt) focusCameraRef.current = null;
    };
  }, [
    animationRef,
    camera,
    cameraBounds,
    controls,
    focusCameraRef,
    groundElevation,
    isModalOpen,
    userInteractedRef,
  ]);

  useLayoutEffect(() => {
    if (isModalOpen) {
      modalWasOpen.current = true;
      previousFrame.current = {
        bounds,
        width: size.width,
        height: size.height,
        cameraMode,
        transitionKey,
      };
      return;
    }
    const previous = previousFrame.current;
    const initialFrame = previous === null;
    const viewportChanged = previous !== null && (previous.width !== size.width || previous.height !== size.height);
    const cameraCommand = previous !== null && (
      previous.cameraMode !== cameraMode
      || previous.transitionKey !== transitionKey
    );
    const explicitChange = previous === null
      || cameraCommand
      || viewportChanged;
    const treeChangedWithoutCommand = previous !== null
      && previous.bounds !== bounds
      && !cameraCommand
      && !viewportChanged;
    const unchangedAfterModal = modalWasOpen.current && previous?.bounds === bounds && !explicitChange;
    modalWasOpen.current = false;
    if (unchangedAfterModal) return;
    if (previous && previous.bounds !== bounds && userInteractedRef.current && !explicitChange) {
      previousFrame.current = {
        bounds,
        width: size.width,
        height: size.height,
        cameraMode,
        transitionKey,
      };
      return;
    }

    if (cameraCommand) userInteractedRef.current = false;
    previousFrame.current = {
      bounds,
      width: size.width,
      height: size.height,
      cameraMode,
      transitionKey,
    };
    const frameOptions = {
      viewportWidth: size.width,
      viewportHeight: size.height,
      fieldOfView: camera instanceof THREE.PerspectiveCamera ? camera.fov : 37,
      topOcclusionPixels: 104,
      padding: cameraMode === 'fit' ? 1.2 : 1.25,
    };
    const frame = calculateTreeCameraFrame(bounds, frameOptions);
    const maxDistance = calculateTreeCameraMaxDistance(bounds, frameOptions);
    if (camera instanceof THREE.PerspectiveCamera) {
      const clipPlanes = calculateTreeCameraClipPlanes(maxDistance, camera.far);
      camera.near = clipPlanes.near;
      camera.far = clipPlanes.far;
      camera.updateProjectionMatrix();
    }
    targetPosition.current.copy(frame.target);
    cameraPosition.current.copy(frame.position);
    constrainCameraAboveTerrain(
      cameraPosition.current,
      targetPosition.current,
      groundElevation,
    );
    if (controls.current) controls.current.maxDistance = maxDistance;
    if (controls.current && (initialFrame || (treeChangedWithoutCommand && !userInteractedRef.current))) {
      camera.position.copy(cameraPosition.current);
      controls.current.target.copy(targetPosition.current);
      controls.current.update();
      animationRef.current = false;
    } else {
      animationRef.current = true;
    }
  }, [
    animationRef,
    bounds,
    camera,
    cameraMode,
    cameraBounds,
    focusCameraRef,
    size.height,
    size.width,
    groundElevation,
    transitionKey,
    controls,
    userInteractedRef,
    isModalOpen,
  ]);

  useFrame((_, delta) => {
    if (isModalOpen || !controls.current) return;
    if (animationRef.current) {
      const amount = 1 - Math.exp(-delta * 3.6);
      camera.position.lerp(cameraPosition.current, amount);
      controls.current.target.lerp(targetPosition.current, amount);
      controls.current.update();
      if (camera.position.distanceTo(cameraPosition.current) < 0.025
        && controls.current.target.distanceTo(targetPosition.current) < 0.025) {
        animationRef.current = false;
      }
    }
    if (constrainCameraToBounds(camera.position, controls.current.target, cameraBounds)) controls.current.update();
    if (keepCameraOutsideTree(camera.position, controls.current.target, colliders)) controls.current.update();
    if (constrainCameraAboveTerrain(
      camera.position,
      controls.current.target,
      groundElevation,
    )) camera.lookAt(controls.current.target);
  });
  return null;
}

function TreeScene({
  plan,
  visibleMemories,
  seed,
  focusCameraRef,
  visualSeason,
  environmentSeason,
  environmentQuality,
  lightingMode,
  controlsRef,
  cameraMode,
  transitionKey,
  animationRef,
  userInteractedRef,
  emotionFilter,
  onMemoryClick,
  recentMemoryId,
  userBirthdate,
  localPreviewTextures,
  isModalOpen,
}: {
  plan: TreePlan;
  visibleMemories: Memory[];
  seed: string;
  focusCameraRef: React.MutableRefObject<((point: THREE.Vector3) => void) | null>;
  visualSeason: 'Natural' | Season;
  environmentSeason: EnvironmentSeasonSelection;
  environmentQuality: EnvironmentQuality;
  lightingMode: LightingMode;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  cameraMode: 'fit' | 'reset';
  transitionKey: number;
  animationRef: React.MutableRefObject<boolean>;
  userInteractedRef: React.MutableRefObject<boolean>;
  emotionFilter: Emotion | 'All';
  onMemoryClick: (memory: Memory) => void;
  recentMemoryId?: string;
  userBirthdate?: string;
  localPreviewTextures: boolean;
  isModalOpen: boolean;
}) {
  const lighting = useDayNightCycle(lightingMode);
  const forestSeason = resolveEnvironmentSeason(environmentSeason);
  const { camera, size } = useThree();
  const theme = useMemo(
    () => getSeasonTheme(visibleMemories, visualSeason === 'Natural' ? 'Spring' : visualSeason),
    [visibleMemories, visualSeason],
  );
  const filteredNodes = useMemo(() => {
    const filteredIds = new Set(filterTreeMemories(visibleMemories, emotionFilter).map((memory) => memory.id));
    return plan.memories.filter((node) => filteredIds.has(node.memory.id));
  }, [emotionFilter, plan.memories, visibleMemories]);
  const birthday = userBirthdate ? isBirthdayToday(userBirthdate) : false;
  const [detailIds, setDetailIds] = useState<string[]>([]);
  const alwaysVisiblePhotoIds = useMemo(
    () => getAlwaysVisiblePhotoMemoryIds(filteredNodes),
    [filteredNodes],
  );
  const renderedDetailIds = useMemo(
    () => Array.from(new Set([...alwaysVisiblePhotoIds, ...detailIds])),
    [alwaysVisiblePhotoIds, detailIds],
  );
  const hiddenMemoryIds = useMemo(() => new Set(renderedDetailIds), [renderedDetailIds]);
  const leafGeometry = useMemo(() => createLeafShapeGeometry(), []);
  const stemGeometry = useMemo(() => createLeafStemGeometry(), []);
  const playGeometry = useMemo(() => createPlaySymbolGeometry(), []);
  const veinGeometry = useMemo(() => createLeafVeinGeometry(), []);
  const barkBundle = useMemo(() => createTreeBarkMaterial(hashSeed(seed)), [seed]);
  const treeScaleMatrix = useMemo(
    () => new THREE.Matrix4().makeScale(
      PERSONAL_TREE_SIZE_MULTIPLIER,
      PERSONAL_TREE_SIZE_MULTIPLIER,
      PERSONAL_TREE_SIZE_MULTIPLIER,
    ),
    [],
  );
  const foliageMatrices = useMemo(
    () => createFoliageInstanceMatrices(plan.foliage, hashSeed(seed)),
    [plan.foliage, seed],
  );
  const treeBounds = useMemo(
    () => createTreeVisualBounds(plan, hashSeed(seed), foliageMatrices).applyMatrix4(treeScaleMatrix),
    [foliageMatrices, plan, seed, treeScaleMatrix],
  );
  const cameraColliders = useMemo(
    () => createTreeCameraColliders(plan.height, plan.branches, treeScaleMatrix),
    [plan.branches, plan.height, treeScaleMatrix],
  );
  const cameraBounds = useMemo<TreeCameraBounds>(() => {
    const navigationBounds = createTreeCameraBounds(treeBounds, 220);
    navigationBounds.maxY = treeBounds.max.y + 10;
    return navigationBounds;
  }, [treeBounds]);
  const overviewDistance = useMemo(() => calculateTreeCameraMaxDistance(treeBounds, {
    viewportWidth: size.width,
    viewportHeight: size.height,
    fieldOfView: camera instanceof THREE.PerspectiveCamera ? camera.fov : 37,
    topOcclusionPixels: 104,
    padding: 1.2,
  }), [camera, size.height, size.width, treeBounds]);
  const handleMemoryClick = useCallback((memory: Memory) => onMemoryClick(memory), [onMemoryClick]);

  useEffect(() => () => {
    leafGeometry.dispose();
    stemGeometry.dispose();
    playGeometry.dispose();
    veinGeometry.dispose();
    barkBundle.dispose();
  }, [barkBundle, leafGeometry, playGeometry, stemGeometry, veinGeometry]);

  return (
    <group onDoubleClick={(event) => {
      event.stopPropagation();
      focusCameraRef.current?.(event.point);
    }}>
      <color attach="background" args={[lighting.skyColor]} />
      <fog attach="fog" args={[
        lighting.fogColor,
        Math.max(78, overviewDistance * 1.1),
        Math.max(lighting.isNight ? 230 : 340, overviewDistance * 2.8),
      ]} />
      <ambientLight color={lighting.ambientColor} intensity={lighting.ambientIntensity} />
      <hemisphereLight
        color={lighting.hemisphereColor}
        groundColor={lighting.hemisphereGround}
        intensity={lighting.hemisphereIntensity}
      />
      <directionalLight
        color={lighting.directionalColor}
        intensity={lighting.directionalIntensity}
        position={[6, 10, 5]}
        castShadow={environmentQuality !== 'Low'}
        shadow-mapSize-width={environmentQuality === 'High' ? 2048 : 1024}
        shadow-mapSize-height={environmentQuality === 'High' ? 2048 : 1024}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={11}
        shadow-camera-bottom={-7}
        shadow-bias={-0.00015}
      />
      <directionalLight
        color={lighting.fillColor}
        intensity={lighting.fillIntensity}
        position={[-6, 5, -5]}
      />
      <pointLight color="#f3c779" intensity={lighting.isNight ? 0.52 : 0.12} distance={10} position={[0, 2.8, 1.5]} />

      <GroundAndDetails
        seed={seed}
        terrainSize={620}
        personal
        season={forestSeason}
        quality={environmentQuality}
        isNight={lighting.isNight}
      />
      <group scale={PERSONAL_TREE_SIZE_MULTIPLIER}>
        <WindEffect>
          <TreeTrunk plan={plan} seed={seed} material={barkBundle.material} />
          <TreeBranches plan={plan} material={barkBundle.material} recentMemoryId={recentMemoryId} />
          <MemoryBranchGrowth plan={plan} material={barkBundle.material} recentMemoryId={recentMemoryId} />
          <Foliage
            plan={plan}
            palette={theme.foliageColors}
            seed={seed}
            matrices={foliageMatrices}
            geometry={leafGeometry}
            isNight={lighting.isNight}
          />
          <FoliageVeins
            count={foliageMatrices.length}
            matrices={foliageMatrices}
            geometry={veinGeometry}
            isNight={lighting.isNight}
          />
        </WindEffect>

        {!isModalOpen && (
          <>
            <MemoryMarkers
              nodes={filteredNodes}
              hiddenMemoryIds={hiddenMemoryIds}
              geometry={leafGeometry}
              onMemoryClick={handleMemoryClick}
            />
            <MemoryThumbnailLOD
              visible={filteredNodes}
              recentMemoryId={recentMemoryId}
              detailIds={renderedDetailIds}
              setDetailIds={setDetailIds}
              geometry={leafGeometry}
              stemGeometry={stemGeometry}
              playGeometry={playGeometry}
              localPreviewTextures={localPreviewTextures}
              onMemoryClick={(memoryId) => {
                const memory = visibleMemories.find((item) => item.id === memoryId);
                if (memory) handleMemoryClick(memory);
              }}
            />
          </>
        )}
        {birthday && <BirthdayBlooms height={plan.height} />}
      </group>

      <FallingLeaves
        count={lighting.isNight ? 4 : theme.season === 'Autumn' ? 12 : 5}
        bounds={6}
        season={theme.season}
        seed={hashSeed(seed)}
      />
      <Fireflies seed={seed} enabled={lighting.isNight} />
      {emotionFilter === 'Sad' && visibleMemories.length > 0 && <SadRain seed={seed} />}

      <CameraRig
        bounds={treeBounds}
        colliders={cameraColliders}
        cameraBounds={cameraBounds}
        seed={seed}
        focusCameraRef={focusCameraRef}
        controls={controlsRef}
        cameraMode={cameraMode}
        transitionKey={transitionKey}
        animationRef={animationRef}
        userInteractedRef={userInteractedRef}
        isModalOpen={isModalOpen}
      />
    </group>
  );
}

function createRandom(seed: string): () => number {
  let state = hashSeed(seed) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

class TreeErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    console.error('Memory tree rendering failed:', error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function MemoryTree3D({
  memories,
  onLeafClick,
  userAge = 0,
  userBirthdate,
  displayName = 'Your Memory Grove',
  initialLightingMode = 'day',
  initialVisualSeason = 'Natural',
  onLightingModeChange,
  onVisualSeasonChange,
  seed = 'memory-forest',
  recentMemoryId,
  isModalOpen = false,
  localPreviewTextures = false,
}: MemoryTree3DProps) {
  const [lightingMode, setLightingMode] = useState<LightingMode>(initialLightingMode);
  const [visualSeason, setVisualSeason] = useState<'Natural' | Season>(initialVisualSeason);
  const [environmentSeason, setEnvironmentSeason] = useState<EnvironmentSeasonSelection>(SHARED_FOREST_DEFAULT_SEASON);
  const [environmentQuality, setEnvironmentQuality] = useState<EnvironmentQuality>('Medium');
  const [emotionFilter, setEmotionFilter] = useState<Emotion | 'All'>('All');
  const [cameraMode, setCameraMode] = useState<'fit' | 'reset'>('fit');
  const [transitionKey, setTransitionKey] = useState(0);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const cameraAnimationRef = useRef(false);
  const cameraUserInteractedRef = useRef(false);
  const cameraFocusRef = useRef<((point: THREE.Vector3) => void) | null>(null);
  const cameraGestureStartRef = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const plan = useMemo(() => buildTreePlan(memories, userAge, seed), [memories, seed, userAge]);
  const visibleMemories = useMemo(() => filterTreeMemories(memories, emotionFilter), [emotionFilter, memories]);
  const theme = useMemo(
    () => getSeasonTheme(memories, visualSeason === 'Natural' ? 'Spring' : visualSeason),
    [memories, visualSeason],
  );
  const totalCount = memories.length;

  useEffect(() => setLightingMode(initialLightingMode), [initialLightingMode]);
  useEffect(() => setVisualSeason(initialVisualSeason), [initialVisualSeason]);

  const handleMemoryClick = useCallback((memory: Memory) => {
    onLeafClick?.(memory);
  }, [onLeafClick]);

  const resetCamera = () => {
    setCameraMode('reset');
    setTransitionKey((current) => current + 1);
  };
  const fitTree = () => {
    setCameraMode('fit');
    setTransitionKey((current) => current + 1);
  };
  const changeLightingMode = (mode: LightingMode) => {
    setLightingMode(mode);
    onLightingModeChange?.(mode);
  };
  const changeVisualSeason = (season: 'Natural' | Season) => {
    setVisualSeason(season);
    onVisualSeasonChange?.(season);
  };

  const fallback = (
    <div role="alert" className="flex h-full min-h-64 flex-col items-center justify-center gap-3 rounded-2xl bg-gradient-to-br from-forest-dark to-emerald-950 px-6 text-center text-amber-50">
      <Sprout className="h-9 w-9 text-amber-200" />
      <p className="font-display text-xl">Your forest is ready in a simpler view</p>
      <p className="max-w-sm text-sm text-amber-50/75">This device could not start the 3D canvas. Your memories are safe; switch to Timeline to explore them.</p>
    </div>
  );

  return (
    <div
      className="relative h-full min-h-[420px] w-full overflow-hidden rounded-2xl"
      style={{ background: 'linear-gradient(155deg, #10271e 0%, #1b3526 54%, #263b2b 100%)' }}
    >
      <TreeErrorBoundary fallback={fallback}>
        <Canvas
          camera={{ position: [0, 3.8, 10], fov: 37, near: 0.05, far: 1000 }}
          shadows
          dpr={[1, 1.45]}
          gl={{ antialias: true, powerPreference: 'default', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.12 }}
          fallback={fallback}
          className="absolute inset-0"
          style={{ touchAction: 'none' }}
        >
          <OrbitControls
            ref={controlsRef}
            enabled={!isModalOpen}
            enablePan
            enableRotate
            enableZoom
            enableDamping
            dampingFactor={0.08}
            minDistance={0.65}
            minAzimuthAngle={-Infinity}
            maxAzimuthAngle={Infinity}
            minPolarAngle={0.03}
            maxPolarAngle={MAX_TERRAIN_SAFE_POLAR_ANGLE}
            screenSpacePanning
            zoomToCursor
            mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN }}
            touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
            rotateSpeed={0.62}
            zoomSpeed={0.72}
            onStart={() => {
              cameraAnimationRef.current = false;
              cameraUserInteractedRef.current = true;
              const controls = controlsRef.current;
              cameraGestureStartRef.current = controls ? {
                position: controls.object.position.clone(),
                target: controls.target.clone(),
              } : null;
            }}
            onEnd={() => {
              const controls = controlsRef.current;
              const start = cameraGestureStartRef.current;
              if (controls && start && (
                controls.object.position.distanceTo(start.position) > 0.04
                || controls.target.distanceTo(start.target) > 0.04
              )) {
                cameraUserInteractedRef.current = true;
              }
              cameraGestureStartRef.current = null;
            }}
          />
          <TreeScene
            plan={plan}
            visibleMemories={visibleMemories}
            seed={seed}
            focusCameraRef={cameraFocusRef}
            visualSeason={visualSeason}
            environmentSeason={environmentSeason}
            environmentQuality={environmentQuality}
            lightingMode={lightingMode}
            controlsRef={controlsRef}
            cameraMode={cameraMode}
            transitionKey={transitionKey}
            animationRef={cameraAnimationRef}
            userInteractedRef={cameraUserInteractedRef}
            emotionFilter={emotionFilter}
            onMemoryClick={handleMemoryClick}
            recentMemoryId={recentMemoryId}
            userBirthdate={userBirthdate}
            localPreviewTextures={localPreviewTextures}
            isModalOpen={isModalOpen}
          />
        </Canvas>
      </TreeErrorBoundary>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-3 bg-gradient-to-b from-slate-950/55 to-transparent p-3 sm:p-5">
        <section className="pointer-events-none min-w-0 rounded-2xl border border-white/10 bg-slate-950/55 px-3 py-2.5 text-amber-50 shadow-xl backdrop-blur-md sm:px-4">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-emerald-300/15 p-1.5 text-emerald-200"><Sprout className="h-4 w-4" /></span>
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold tracking-wide text-amber-50 sm:text-base">{displayName}</p>
              <p className="text-[10px] text-amber-50/70">{totalCount} {totalCount === 1 ? 'memory' : 'memories'} · {plan.years.length} {plan.years.length === 1 ? 'year' : 'years'} · Free Explore</p>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Filter memories by emotion">
            {EMOTIONS.map((emotion) => (
              <button
                type="button"
                key={emotion}
                aria-pressed={emotionFilter === emotion}
                onClick={() => setEmotionFilter(emotion)}
                className={`pointer-events-auto rounded-full border px-2 py-1 text-[10px] transition ${emotionFilter === emotion ? 'border-amber-100/70 bg-amber-100/15 text-amber-50' : 'border-white/10 text-amber-50/65 hover:border-white/30 hover:text-amber-50'}`}
              >
                {emotion}
              </button>
            ))}
          </div>
        </section>

        <section className="pointer-events-none flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-white/10 bg-slate-950/55 p-2 text-amber-50 shadow-xl backdrop-blur-md">
          <div className="pointer-events-auto flex rounded-xl border border-white/10 bg-black/20 p-0.5" role="group" aria-label="Scene lighting">
            {([
              ['day', Sun, 'Day'],
              ['night', Moon, 'Night'],
              ['auto', Clock3, 'Auto'],
            ] as const).map(([mode, Icon, label]) => (
              <button
                type="button"
                key={mode}
                aria-label={`${label} lighting`}
                aria-pressed={lightingMode === mode}
                title={`${label} lighting`}
                onClick={() => changeLightingMode(mode)}
                className={`flex h-8 items-center gap-1 rounded-lg px-2 text-[10px] transition sm:px-2.5 ${lightingMode === mode ? 'bg-amber-200/20 text-amber-100' : 'text-amber-50/65 hover:text-amber-50'}`}
              >
                <Icon className="h-3.5 w-3.5" /> <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
          <span className="pointer-events-none hidden rounded-lg border border-white/10 bg-black/20 px-2.5 py-2 text-[9px] text-amber-50/70 xl:inline">
            Drag: rotate · Right/middle: pan · Wheel: zoom
          </span>
          <label className="sr-only" htmlFor="tree-season">Foliage season</label>
          <select
            id="tree-season"
            value={visualSeason}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'Natural' || value === 'Spring' || value === 'Summer' || value === 'Autumn' || value === 'Winter') {
                changeVisualSeason(value);
              }
            }}
            title="Foliage season"
            className="pointer-events-auto h-8 max-w-32 rounded-lg border border-white/10 bg-slate-900 px-2 text-[10px] text-amber-50 outline-none focus:border-amber-200/60"
          >
            <option value="Natural">Natural green</option>
            <option value="Spring">Spring</option>
            <option value="Summer">Summer</option>
            <option value="Autumn">Autumn</option>
            <option value="Winter">Winter</option>
          </select>
          <label className="sr-only" htmlFor="environment-season">Environment season</label>
          <select
            id="environment-season"
            value={environmentSeason}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'Auto' || value === 'Spring' || value === 'Summer' || value === 'Autumn' || value === 'Winter') {
                setEnvironmentSeason(value);
              }
            }}
            title="Environment season"
            className="pointer-events-auto h-8 max-w-32 rounded-lg border border-white/10 bg-slate-900 px-2 text-[10px] text-amber-50 outline-none focus:border-amber-200/60"
          >
            <option value="Auto">Woodland · Auto</option>
            <option value="Spring">Woodland · Spring</option>
            <option value="Summer">Woodland · Summer</option>
            <option value="Autumn">Woodland · Autumn</option>
            <option value="Winter">Woodland · Winter</option>
          </select>
          <label className="sr-only" htmlFor="environment-quality">Environment quality</label>
          <select
            id="environment-quality"
            value={environmentQuality}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'Low' || value === 'Medium' || value === 'High') {
                setEnvironmentQuality(value);
              }
            }}
            title="Environment quality"
            className="pointer-events-auto h-8 max-w-24 rounded-lg border border-white/10 bg-slate-900 px-2 text-[10px] text-amber-50 outline-none focus:border-amber-200/60"
          >
            <option value="Low">Low detail</option>
            <option value="Medium">Medium detail</option>
            <option value="High">High detail</option>
          </select>
          <button type="button" onClick={resetCamera} title="Reset camera" aria-label="Reset camera" className="pointer-events-auto grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-amber-50/75 transition hover:border-amber-100/40 hover:text-amber-50">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={fitTree} title="Fit entire tree" aria-label="Fit entire tree" className="pointer-events-auto grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-amber-50/75 transition hover:border-amber-100/40 hover:text-amber-50">
            <Maximize className="h-3.5 w-3.5" />
          </button>
        </section>
      </div>

      {totalCount === 0 && (
        <div className="pointer-events-none absolute bottom-6 left-1/2 z-10 w-[min(90%,420px)] -translate-x-1/2 rounded-2xl border border-amber-100/20 bg-slate-950/65 px-4 py-3 text-center text-amber-50 shadow-xl backdrop-blur-md">
          <p className="font-display text-lg">A forest begins with one memory</p>
          <p className="mt-1 text-xs text-amber-50/70">Plant a seed to grow a new branch in your story.</p>
        </div>
      )}
      {emotionFilter !== 'All' && visibleMemories.length === 0 && totalCount > 0 && (
        <div className="pointer-events-none absolute bottom-6 left-1/2 z-10 -translate-x-1/2 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2 text-xs text-amber-50/80 backdrop-blur-md">
          No {emotionFilter.toLowerCase()} memories yet
        </div>
      )}
    </div>
  );
}
