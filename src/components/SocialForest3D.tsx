import { Component, useEffect, useLayoutEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { Clock3, Focus, Maximize, Moon, RotateCcw, Sprout, Sun } from 'lucide-react';
import type { Emotion, Memory, Season } from '@/types/memory';
import type { LightingMode } from '@/components/TreeEffects';
import { useDayNightCycle, WindEffect } from '@/components/TreeEffects';
import { MemoryLeaf } from '@/components/MemoryLeaf';
import { PersonalForestLandscape } from '@/components/PersonalForestLandscape';
import {
  createBranchNetworkGeometry,
  createFoliageInstanceMatrices,
  createLeafShapeGeometry,
  createLeafStemGeometry,
  createLeafVeinGeometry,
  createPlaySymbolGeometry,
  createTreeBarkMaterial,
  createTreeTrunkGeometry,
  createTreeVisualBounds,
  getForestTerrainElevation,
} from '@/lib/treeGeometry';
import {
  buildTreePlan,
  FRIEND_TREE_SIZE_MULTIPLIER,
  getAlwaysVisiblePhotoMemoryIds,
  getFriendTreeScale,
  PERSONAL_TREE_SIZE_MULTIPLIER,
  resolveTreeCanopyOverlaps,
  selectDetailedMemoryIds,
  TREE_BASE_HEIGHT,
  type TreePlan,
} from '@/lib/treeModel';
import {
  calculateTreeCameraClipPlanes,
  calculateTreeCameraFrame,
  calculateTreeCameraMaxDistance,
  constrainCameraAboveTerrain,
  constrainCameraToBounds,
  createCenteredTreeCameraBounds,
  createTreeCameraBounds,
  createTreeCameraColliders,
  keepCameraOutsideTree,
  MAX_TERRAIN_SAFE_POLAR_ANGLE,
  unionTreeCameraBounds,
  type TreeCameraBounds,
  type TreeCameraCollider,
} from '@/lib/treeCamera';
import { getSeasonTheme } from '@/lib/seasonTheme';
import { getMemoryGrowthScale, isMemoryLeafClick } from '@/lib/memoryLeafSizing';
import {
  type ForestPosition,
} from '@/lib/socialForest';
import {
  createProtectedForestRegion,
  RELATIONSHIP_CATEGORIES,
  RELATIONSHIP_CATEGORY_LABELS,
  type RelationshipCategory,
  type RelationshipGrove,
  type ProtectedForestRegion,
} from '@/lib/relationshipCategories';
import {
  SOCIAL_FOREST_DEFAULT_SEASON,
  SHARED_FOREST_VISUAL_THEME,
} from '@/lib/livingForest';

export interface ForestTreeData extends ForestPosition {
  name: string;
  memories: Memory[];
  sharedCount: number;
  pendingCount: number;
  emotionCounts: Record<Emotion, number>;
  category: RelationshipCategory | null;
}

export interface ForestCameraRequest {
  type: 'fit' | 'reset' | 'focus' | 'focus-grove';
  treeId?: string;
  category?: RelationshipCategory;
  version: number;
}

interface PlannedTree extends ForestTreeData {
  y: number;
  plan: TreePlan;
  foliageMatrices: THREE.Matrix4[];
  bounds: THREE.Box3;
  worldBounds: THREE.Box3;
  scale: number;
  cameraColliders: TreeCameraCollider[];
}

interface SocialForest3DProps {
  trees: ForestTreeData[];
  friends: Array<{ id: string; name: string }>;
  groves: RelationshipGrove[];
  selectedFriendId: string | null;
  selectedCategory: RelationshipCategory | null;
  cameraRequest: ForestCameraRequest;
  onTreeSelect: (id: string) => void;
  onGroveSelect: (category: RelationshipCategory | null) => void;
  onCameraRequest: (request: Omit<ForestCameraRequest, 'version'>) => void;
  onMemoryClick: (memory: Memory) => void;
  userId: string;
  seed: string;
  recentMemoryId?: string;
  isModalOpen: boolean;
  lightingMode: LightingMode;
  onLightingModeChange: (mode: LightingMode) => void;
  visualSeason: 'Natural' | Season;
  userAge: number;
  localPreviewTextures?: boolean;
}

const LIGHTING_OPTIONS = [
  ['day', Sun, 'Day'],
  ['night', Moon, 'Night'],
  ['auto', Clock3, 'Auto'],
] as const;

const NO_RAYCAST = () => {};

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

function transformBounds(bounds: THREE.Box3, matrix: THREE.Matrix4): THREE.Box3 {
  return bounds.clone().applyMatrix4(matrix);
}

function GrowingMemoryBranch({
  branch,
  geometry,
  material,
}: {
  branch: TreePlan['branches'][number];
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const startedAt = useRef<number | null>(null);
  useLayoutEffect(() => {
    startedAt.current = null;
    groupRef.current?.scale.setScalar(0.06);
  }, [branch]);
  useFrame((state) => {
    if (!groupRef.current) return;
    if (startedAt.current === null) startedAt.current = state.clock.elapsedTime;
    const progress = Math.min((state.clock.elapsedTime - startedAt.current) / 0.55, 1);
    groupRef.current.scale.setScalar(getMemoryGrowthScale(progress));
  });
  return (
    <group ref={groupRef} position={branch.start}>
      <mesh geometry={geometry} material={material} castShadow receiveShadow />
    </group>
  );
}

function ForestCameraRig({
  bounds,
  initialBounds,
  treeBounds,
  groveBounds,
  request,
  seed,
  focusCameraRef,
  cameraColliders,
  cameraBounds,
  controlsRef,
  isModalOpen,
  userInteractedRef,
  animationRef,
}: {
  bounds: THREE.Box3;
  initialBounds: THREE.Box3;
  treeBounds: ReadonlyMap<string, THREE.Box3>;
  groveBounds: ReadonlyMap<RelationshipCategory, THREE.Box3>;
  request: ForestCameraRequest;
  seed: string;
  focusCameraRef: React.MutableRefObject<((point: THREE.Vector3) => void) | null>;
  cameraColliders: TreeCameraCollider[];
  cameraBounds: TreeCameraBounds;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  isModalOpen: boolean;
  userInteractedRef: React.MutableRefObject<boolean>;
  animationRef: React.MutableRefObject<boolean>;
}) {
  const { camera, size } = useThree();
  const groundElevation = useMemo(
    () => (x: number, z: number) => getForestTerrainElevation(seed, x, z),
    [seed],
  );
  const targetRef = useRef(new THREE.Vector3());
  const positionRef = useRef(new THREE.Vector3());
  const previous = useRef<{
    bounds: THREE.Box3;
    width: number;
    height: number;
    requestVersion: number;
  } | null>(null);

  useLayoutEffect(() => {
    const focusCameraAt = (point: THREE.Vector3) => {
      const currentControls = controlsRef.current;
      if (!currentControls || isModalOpen) return;
      const nextTarget = point.clone();
      const nextPosition = camera.position.clone().sub(currentControls.target).add(nextTarget);
      constrainCameraToBounds(nextPosition, nextTarget, cameraBounds);
      constrainCameraAboveTerrain(nextPosition, nextTarget, groundElevation);
      targetRef.current.copy(nextTarget);
      positionRef.current.copy(nextPosition);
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
    controlsRef,
    focusCameraRef,
    groundElevation,
    isModalOpen,
    userInteractedRef,
  ]);

  useLayoutEffect(() => {
    const last = previous.current;
    const initialFrame = last === null;
    const viewportChanged = last !== null && (last.width !== size.width || last.height !== size.height);
    const explicitRequest = last === null || last.requestVersion !== request.version;
    const boundsChanged = last !== null && last.bounds !== bounds;
    previous.current = {
      bounds,
      width: size.width,
      height: size.height,
      requestVersion: request.version,
    };

    if (isModalOpen) {
      animationRef.current = false;
      return;
    }
    if (!explicitRequest && !viewportChanged && boundsChanged && userInteractedRef.current) return;
    if (!explicitRequest && !viewportChanged && !boundsChanged) return;
    if (explicitRequest) userInteractedRef.current = false;

    const focusBounds = request.type === 'focus' && request.treeId
      ? treeBounds.get(request.treeId)
      : request.type === 'focus-grove' && request.category
        ? groveBounds.get(request.category)
        : undefined;
    const shouldUseInitialOverview = request.type === 'fit'
      && request.version === 0
      && (initialFrame || !userInteractedRef.current);
    const frameBounds = shouldUseInitialOverview
      ? initialBounds
      : focusBounds || bounds;
    if (frameBounds.isEmpty()) return;

    const frameOptions = {
      viewportWidth: size.width,
      viewportHeight: size.height,
      fieldOfView: camera instanceof THREE.PerspectiveCamera ? camera.fov : 38,
      topOcclusionPixels: 116,
      padding: request.type === 'focus' || request.type === 'focus-grove'
        ? 1.48
        : request.type === 'reset' ? 1.24 : 1.08,
    };
    const frame = calculateTreeCameraFrame(frameBounds, frameOptions);
    const maxDistance = calculateTreeCameraMaxDistance(bounds, {
      ...frameOptions,
      padding: request.type === 'fit' ? 1.08 : 1.24,
    });
    if (camera instanceof THREE.PerspectiveCamera) {
      const clipPlanes = calculateTreeCameraClipPlanes(maxDistance, camera.far);
      camera.near = clipPlanes.near;
      camera.far = clipPlanes.far;
      camera.updateProjectionMatrix();
    }
    targetRef.current.copy(frame.target);
    positionRef.current.copy(frame.position);
    constrainCameraAboveTerrain(
      positionRef.current,
      targetRef.current,
      groundElevation,
    );
    if (controlsRef.current) {
      controlsRef.current.minDistance = 0.65;
      controlsRef.current.maxDistance = maxDistance;
    }
    if (initialFrame && controlsRef.current) {
      camera.position.copy(positionRef.current);
      controlsRef.current.target.copy(targetRef.current);
      controlsRef.current.update();
      animationRef.current = false;
    } else {
      animationRef.current = true;
    }
  }, [
    animationRef,
    bounds,
    initialBounds,
    camera,
    controlsRef,
    cameraBounds,
    focusCameraRef,
    isModalOpen,
    groveBounds,
    request,
    groundElevation,
    size.height,
    size.width,
    treeBounds,
    userInteractedRef,
  ]);

  useEffect(() => {
    if (isModalOpen) animationRef.current = false;
  }, [animationRef, isModalOpen]);

  useFrame((_, delta) => {
    if (isModalOpen || !controlsRef.current) return;
    if (animationRef.current) {
      const amount = 1 - Math.exp(-delta * 3.2);
      camera.position.lerp(positionRef.current, amount);
      controlsRef.current.target.lerp(targetRef.current, amount);
      controlsRef.current.update();
      if (
        camera.position.distanceTo(positionRef.current) < 0.025
        && controlsRef.current.target.distanceTo(targetRef.current) < 0.025
      ) animationRef.current = false;
    }
    if (constrainCameraToBounds(camera.position, controlsRef.current.target, cameraBounds)) {
      controlsRef.current.update();
    }
    if (keepCameraOutsideTree(camera.position, controlsRef.current.target, cameraColliders)) {
      controlsRef.current.update();
    }
    if (constrainCameraAboveTerrain(
      camera.position,
      controlsRef.current.target,
      groundElevation,
    )) camera.lookAt(controlsRef.current.target);
  });

  return null;
}

function ForestFoliage({
  plan,
  matrices,
  geometry,
  veinGeometry,
  palette,
  seed,
  isNight,
}: {
  plan: TreePlan;
  matrices: THREE.Matrix4[];
  geometry: THREE.BufferGeometry;
  veinGeometry: THREE.BufferGeometry;
  palette: string[];
  seed: string;
  isNight: boolean;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const veinRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = meshRef.current;
    const veins = veinRef.current;
    if (!mesh || !veins) return;
    let state = hashSeed(seed) || 1;
    const random = () => {
      state = (state + 0x6d2b79f5) | 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
    matrices.forEach((matrix, index) => {
      mesh.setMatrixAt(index, matrix);
      const paletteIndex = random() < 0.1
        ? palette.length - 1
        : Math.floor(random() * Math.max(1, palette.length - 1));
      mesh.setColorAt(index, new THREE.Color(palette[paletteIndex]));
      veins.setMatrixAt(index, matrix);
    });
    mesh.count = plan.foliage.length;
    veins.count = plan.foliage.length;
    mesh.instanceMatrix.needsUpdate = true;
    veins.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [matrices, palette, plan.foliage.length, seed]);

  return (
    <>
      <instancedMesh ref={meshRef} args={[undefined, undefined, Math.max(1, plan.foliage.length)]} castShadow>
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
      <instancedMesh ref={veinRef} args={[undefined, undefined, Math.max(1, plan.foliage.length)]}>
        <primitive object={veinGeometry} attach="geometry" />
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
    </>
  );
}

function ForestTreeModel({
  tree,
  selected,
  visualSeason,
  lightingIsNight,
  barkMaterial,
  foliageGeometry,
  veinGeometry,
  leafGeometry,
  stemGeometry,
  playGeometry,
  recentMemoryId,
  isModalOpen,
  onTreeSelect,
  onMemoryClick,
  localPreviewTextures = false,
}: {
  tree: PlannedTree;
  selected: boolean;
  visualSeason: 'Natural' | Season;
  lightingIsNight: boolean;
  barkMaterial: THREE.MeshStandardMaterial;
  foliageGeometry: THREE.BufferGeometry;
  veinGeometry: THREE.BufferGeometry;
  leafGeometry: THREE.BufferGeometry;
  stemGeometry: THREE.BufferGeometry;
  playGeometry: THREE.BufferGeometry;
  localPreviewTextures: boolean;
  recentMemoryId?: string;
  isModalOpen: boolean;
  onTreeSelect: (id: string) => void;
  onMemoryClick: (memory: Memory) => void;
}) {
  const treeRef = useRef<THREE.Group>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const camera = useThree((state) => state.camera);
  const [detailIds, setDetailIds] = useState<string[]>([]);
  const lastDetailUpdate = useRef(-1);
  const rotation = useMemo(() => new THREE.Euler(0, tree.rotation, 0), [tree.rotation]);
  const theme = useMemo(
    () => getSeasonTheme(tree.memories, visualSeason === 'Natural' ? undefined : visualSeason),
    [tree.memories, visualSeason],
  );
  const trunkGeometry = useMemo(
    () => createTreeTrunkGeometry(tree.plan.height, hashSeed(tree.id)),
    [tree.id, tree.plan.height],
  );
  const growthBranch = useMemo(
    () => recentMemoryId
      ? tree.plan.branches.find((branch) => branch.memoryId === recentMemoryId)
      : undefined,
    [recentMemoryId, tree.plan.branches],
  );
  const branchesGeometry = useMemo(
    () => createBranchNetworkGeometry(
      growthBranch
        ? tree.plan.branches.filter((branch) => branch.memoryId !== growthBranch.memoryId)
        : tree.plan.branches,
    ),
    [growthBranch, tree.plan.branches],
  );
  const growthGeometry = useMemo(() => {
    if (!growthBranch) return null;
    const [x, y, z] = growthBranch.start;
    return createBranchNetworkGeometry([{
      ...growthBranch,
      start: [0, 0, 0],
      control: [growthBranch.control[0] - x, growthBranch.control[1] - y, growthBranch.control[2] - z],
      end: [growthBranch.end[0] - x, growthBranch.end[1] - y, growthBranch.end[2] - z],
    }]);
  }, [growthBranch]);
  const memoryNodes = useMemo(
    () => new Map(tree.plan.memories.map((node) => [node.memory.id, node])),
    [tree.plan.memories],
  );
  const renderedDetailIds = useMemo(
    () => Array.from(new Set([
      ...getAlwaysVisiblePhotoMemoryIds(tree.plan.memories),
      ...(selected ? detailIds : []),
    ])),
    [detailIds, selected, tree.plan.memories],
  );

  useEffect(() => () => {
    trunkGeometry?.dispose();
    branchesGeometry?.dispose();
    growthGeometry?.dispose();
  }, [branchesGeometry, growthGeometry, trunkGeometry]);

  useEffect(() => {
    if (!selected || isModalOpen || tree.plan.memories.length === 0) setDetailIds([]);
  }, [isModalOpen, selected, tree.plan.memories.length]);

  useFrame((state) => {
    if (!selected || isModalOpen || tree.plan.memories.length === 0) return;
    if (state.clock.elapsedTime - lastDetailUpdate.current < 0.45) return;
    lastDetailUpdate.current = state.clock.elapsedTime;
    const scale = tree.scale;
    const localCamera = camera.position.clone()
      .sub(new THREE.Vector3(tree.x, tree.y, tree.z))
      .applyEuler(new THREE.Euler(0, -tree.rotation, 0))
      .divideScalar(scale);
    const visibleIds = selectDetailedMemoryIds(
      tree.plan.memories,
      [localCamera.x, localCamera.y, localCamera.z],
      recentMemoryId,
    );
    setDetailIds((previous) => previous.length === visibleIds.length
      && previous.every((id, index) => id === visibleIds[index])
      ? previous
      : visibleIds);
  });

  return (
    <group
      ref={treeRef}
      position={[tree.x, tree.y, tree.z]}
      rotation={rotation}
      scale={tree.scale}
      onPointerDown={(event) => {
        pointerStart.current = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY };
      }}
      onClick={(event) => {
        event.stopPropagation();
        const start = pointerStart.current;
        pointerStart.current = null;
        if (!isMemoryLeafClick(start, {
          x: event.nativeEvent.clientX,
          y: event.nativeEvent.clientY,
        })) return;
        onTreeSelect(tree.id);
      }}
    >
      <WindEffect>
        <mesh geometry={trunkGeometry} material={barkMaterial} castShadow receiveShadow />
        <mesh
          geometry={branchesGeometry}
          material={barkMaterial}
          castShadow
          receiveShadow
        />
        {growthBranch && growthGeometry && (
          <GrowingMemoryBranch
            branch={growthBranch}
            geometry={growthGeometry}
            material={barkMaterial}
          />
        )}
        <ForestFoliage
          plan={tree.plan}
          matrices={tree.foliageMatrices}
          geometry={foliageGeometry}
          veinGeometry={veinGeometry}
          palette={theme.foliageColors}
          seed={tree.id}
          isNight={lightingIsNight}
        />
      </WindEffect>

      {!isModalOpen && renderedDetailIds.map((id) => {
        const node = memoryNodes.get(id);
        return node ? (
          <MemoryLeaf
            key={node.memory.id}
            node={node}
            geometry={leafGeometry}
            stemGeometry={stemGeometry}
            playGeometry={playGeometry}
            localPreviewTextures={localPreviewTextures}
            recent={node.memory.id === recentMemoryId}
            onClick={(memoryId) => {
              const memory = memoryNodes.get(memoryId)?.memory;
              if (memory) onMemoryClick(memory);
            }}
          />
        ) : null;
      })}

      <Html
        position={[0, tree.plan.height + 1.2, 0]}
        center
        pointerEvents="none"
        zIndexRange={[10, 0]}
      >
        <span
          aria-label={tree.isSelf ? `${tree.name}, You` : tree.name}
          className={`pointer-events-none inline-block max-w-32 truncate whitespace-nowrap rounded-md px-2 py-1 text-[11px] leading-none ${
            tree.isSelf
              ? 'border border-amber-100/35 bg-amber-950/75 font-semibold text-amber-100 shadow-md'
              : 'bg-slate-950/55 font-medium text-[#f5f0e2]'
          }`}
        >
          {tree.isSelf ? `${tree.name} · You` : tree.name}
        </span>
      </Html>

    </group>
  );
}

function CentralForestFireflies({ tree }: { tree: PlannedTree }) {
  const pointsRef = useRef<THREE.Points>(null);
  const particles = useMemo(() => Array.from({ length: 12 }, (_, index) => {
    const phase = (hashSeed(`${tree.id}:firefly:${index}:phase`) / 0x100000000) * Math.PI * 2;
    const radius = 4 + (hashSeed(`${tree.id}:firefly:${index}:radius`) / 0x100000000) * 4.5;
    const height = (0.18 + (hashSeed(`${tree.id}:firefly:${index}:height`) / 0x100000000) * 0.56)
      * tree.plan.height * tree.scale;
    return { phase, radius, height };
  }), [tree.id, tree.plan.height, tree.scale]);
  const geometry = useMemo(() => {
    const value = new THREE.BufferGeometry();
    const positions = new THREE.BufferAttribute(new Float32Array(particles.length * 3), 3);
    particles.forEach((particle, index) => {
      const angle = particle.phase;
      positions.setXYZ(index, Math.cos(angle) * particle.radius, particle.height, Math.sin(angle) * particle.radius);
    });
    value.setAttribute('position', positions);
    return value;
  }, [particles]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ clock }) => {
    const positions = pointsRef.current?.geometry.getAttribute('position');
    if (!positions) return;
    particles.forEach((particle, index) => {
      const angle = particle.phase + clock.elapsedTime * 0.16;
      positions.setXYZ(
        index,
        Math.cos(angle) * particle.radius,
        particle.height + Math.sin(clock.elapsedTime * 0.7 + particle.phase) * 0.45,
        Math.sin(angle) * particle.radius,
      );
    });
    positions.needsUpdate = true;
  });

  return (
    <points
      ref={pointsRef}
      position={[tree.x, tree.y, tree.z]}
      geometry={geometry}
      raycast={NO_RAYCAST}
    >
      <pointsMaterial
        color="#ffdda0"
        size={0.1}
        sizeAttenuation
        transparent
        opacity={0.62}
        depthWrite={false}
      />
    </points>
  );
}

function ForestScene({
  trees,
  groves,
  selectedFriendId,
  request,
  seed,
  focusCameraRef,
  recentMemoryId,
  isModalOpen,
  lightingMode,
  visualSeason,
  controlsRef,
  animationRef,
  userInteractedRef,
  onTreeSelect,
  onMemoryClick,
  localPreviewTextures,
  cameraColliders,
}: {
  trees: PlannedTree[];
  groves: RelationshipGrove[];
  selectedFriendId: string | null;
  request: ForestCameraRequest;
  seed: string;
  focusCameraRef: React.MutableRefObject<((point: THREE.Vector3) => void) | null>;
  recentMemoryId?: string;
  isModalOpen: boolean;
  lightingMode: LightingMode;
  visualSeason: 'Natural' | Season;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  animationRef: React.MutableRefObject<boolean>;
  userInteractedRef: React.MutableRefObject<boolean>;
  onTreeSelect: (id: string) => void;
  onMemoryClick: (memory: Memory) => void;
  localPreviewTextures: boolean;
  cameraColliders: TreeCameraCollider[];
}) {
  const lighting = useDayNightCycle(lightingMode);
  const sceneLighting = lighting.isNight
    ? SHARED_FOREST_VISUAL_THEME.lighting.night
    : SHARED_FOREST_VISUAL_THEME.lighting.day;
  const sceneFogColor = lighting.isNight
    ? SHARED_FOREST_VISUAL_THEME.fog.night
    : SHARED_FOREST_VISUAL_THEME.fog.day;
  const sceneSkyColor = lighting.isNight
    ? SHARED_FOREST_VISUAL_THEME.sky.nightTop
    : SHARED_FOREST_VISUAL_THEME.sky.dayTop;
  const { camera, size } = useThree();
  const personalTree = trees.find((tree) => tree.isSelf);
  const functionalTreeHeight = Math.max(
    TREE_BASE_HEIGHT * PERSONAL_TREE_SIZE_MULTIPLIER,
    personalTree
      ? personalTree.worldBounds.getSize(new THREE.Vector3()).y
      : Math.max(0, ...trees.map((tree) => tree.worldBounds.getSize(new THREE.Vector3()).y)),
  );
  const layoutPositions = useMemo(
    () => trees.map(({ id, x, z, rotation, isSelf, category, worldBounds }) => {
      const radiusX = Math.max(Math.abs(worldBounds.min.x - x), Math.abs(worldBounds.max.x - x));
      const radiusZ = Math.max(Math.abs(worldBounds.min.z - z), Math.abs(worldBounds.max.z - z));
      return {
        id,
        x,
        z,
        rotation,
        isSelf,
        category,
        canopyRadius: Math.hypot(radiusX, radiusZ),
      };
    }),
    [trees],
  );
  const socialRegion = useMemo<ProtectedForestRegion>(
    () => createProtectedForestRegion(layoutPositions, groves),
    [groves, layoutPositions],
  );
  const leafGeometry = useMemo(() => createLeafShapeGeometry(), []);
  const stemGeometry = useMemo(() => createLeafStemGeometry(), []);
  const playGeometry = useMemo(() => createPlaySymbolGeometry(), []);
  const veinGeometry = useMemo(() => createLeafVeinGeometry(), []);
  const barkBundle = useMemo(() => createTreeBarkMaterial(hashSeed(seed)), [seed]);
  const treeBounds = useMemo(
    () => new Map(trees.map((tree) => [tree.id, tree.worldBounds])),
    [trees],
  );
  const groveBounds = useMemo(() => new Map(groves.map((grove) => {
    const bounds = new THREE.Box3();
    trees
      .filter((tree) => tree.category === grove.category)
      .forEach((tree) => bounds.union(tree.worldBounds));
    if (bounds.isEmpty()) {
      const center = new THREE.Vector3(
        grove.x,
        getForestTerrainElevation(seed, grove.x, grove.z) + 2.2,
        grove.z,
      );
      bounds.setFromCenterAndSize(center, new THREE.Vector3(8, 6, 8));
    } else {
      bounds.expandByScalar(2.2);
    }
    return [grove.category, bounds] as const;
  })), [groves, seed, trees]);
  const forestBounds = useMemo(
    () => unionTreeCameraBounds([
      ...trees.map((tree) => tree.worldBounds),
      ...groveBounds.values(),
    ]),
    [groveBounds, trees],
  );
  const initialOverviewBounds = useMemo(() => {
    const memoryTreeBounds = unionTreeCameraBounds(trees.map((tree) => tree.worldBounds));
    if (memoryTreeBounds.isEmpty()) return forestBounds;
    const ownerTree = trees.find((tree) => tree.isSelf);
    return ownerTree
      ? createCenteredTreeCameraBounds(
        memoryTreeBounds,
        new THREE.Vector3(ownerTree.x, ownerTree.y, ownerTree.z),
      )
      : memoryTreeBounds;
  }, [forestBounds, trees]);
  const cameraBounds = useMemo(() => createTreeCameraBounds(
    forestBounds,
    Math.max(12, forestBounds.getSize(new THREE.Vector3()).length() * 0.1),
  ), [forestBounds]);
  const extent = Math.max(
    26,
    ...groves.map((grove) => Math.hypot(grove.x, grove.z) + 3),
    ...trees.map((tree) => Math.max(
      Math.abs(tree.worldBounds.min.x),
      Math.abs(tree.worldBounds.max.x),
      Math.abs(tree.worldBounds.min.z),
      Math.abs(tree.worldBounds.max.z),
    ) + 6),
  );
  const terrainSize = Math.max(320, extent * 2 + 320);
  const overviewDistance = useMemo(() => calculateTreeCameraMaxDistance(forestBounds, {
    viewportWidth: size.width,
    viewportHeight: size.height,
    fieldOfView: camera instanceof THREE.PerspectiveCamera ? camera.fov : 38,
    topOcclusionPixels: 116,
    padding: 1.08,
  }), [camera, forestBounds, size.height, size.width]);
  const labels = trees.map((tree) => (
    <ForestTreeModel
      key={tree.id}
      tree={tree}
      selected={tree.isSelf || selectedFriendId === tree.id}
      visualSeason={visualSeason}
      lightingIsNight={lighting.isNight}
      barkMaterial={barkBundle.material}
      foliageGeometry={leafGeometry}
      veinGeometry={veinGeometry}
      leafGeometry={leafGeometry}
      stemGeometry={stemGeometry}
      playGeometry={playGeometry}
      localPreviewTextures={localPreviewTextures}
      recentMemoryId={recentMemoryId}
      isModalOpen={isModalOpen}
      onTreeSelect={onTreeSelect}
      onMemoryClick={onMemoryClick}
    />
  ));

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
      <color attach="background" args={[sceneSkyColor]} />
      <fog attach="fog" args={[sceneFogColor, Math.max(extent * 0.55, overviewDistance * 1.2), Math.max(extent * 3 + 62, overviewDistance * 3)]} />
      <ambientLight color={sceneLighting.ambientColor} intensity={sceneLighting.ambientIntensity} />
      <hemisphereLight color={sceneLighting.hemisphereColor} groundColor={sceneLighting.hemisphereGround} intensity={sceneLighting.hemisphereIntensity} />
      <directionalLight
        color={sceneLighting.directionalColor}
        intensity={sceneLighting.directionalIntensity}
        position={[extent * 0.42, extent * 0.7, extent * 0.36]}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-bias={-0.00015}
      />
      <directionalLight
        color={sceneLighting.fillColor}
        intensity={sceneLighting.fillIntensity * 1.25}
        position={[-extent * 0.28, extent * 0.48, extent * 0.16]}
      />
      {personalTree && (
        <pointLight
          color="#FFD27A"
          intensity={lighting.isNight ? 0.42 : 0.26}
          distance={lighting.isNight ? 28 : 24}
          decay={2}
          position={[
            personalTree.x,
            personalTree.y + personalTree.plan.height * personalTree.scale * 0.56,
            personalTree.z,
          ]}
        />
      )}
      {lighting.isNight && personalTree && <CentralForestFireflies tree={personalTree} />}
      <PersonalForestLandscape
        seed={seed}
        season={SOCIAL_FOREST_DEFAULT_SEASON}
        quality="Medium"
        isNight={lighting.isNight}
        terrainSize={terrainSize}
        socialRegion={socialRegion}
        visualTheme="shared"
        functionalTreeHeight={functionalTreeHeight}
      />
      {labels}
      <ForestCameraRig
        bounds={forestBounds}
        initialBounds={initialOverviewBounds}
        treeBounds={treeBounds}
        groveBounds={groveBounds}
        request={request}
        cameraColliders={cameraColliders}
        cameraBounds={cameraBounds}
        seed={seed}
        focusCameraRef={focusCameraRef}
        controlsRef={controlsRef}
        isModalOpen={isModalOpen}
        userInteractedRef={userInteractedRef}
        animationRef={animationRef}
      />
    </group>
  );
}

class ForestErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    console.error('Social Forest rendering failed:', error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function SocialForest3D({
  trees: treeData,
  friends,
  groves,
  selectedFriendId,
  selectedCategory,
  cameraRequest,
  onTreeSelect,
  onGroveSelect,
  onCameraRequest,
  onMemoryClick,
  userId,
  seed,
  recentMemoryId,
  isModalOpen,
  lightingMode,
  onLightingModeChange,
  visualSeason,
  userAge,
  localPreviewTextures = false,
}: SocialForest3DProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const animationRef = useRef(false);
  const userInteractedRef = useRef(false);
  const cameraFocusRef = useRef<((point: THREE.Vector3) => void) | null>(null);
  const gestureStartRef = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const plannedTrees = useMemo<PlannedTree[]>(() => {
    const treePlans = treeData.map((tree) => {
      const plan = buildTreePlan(tree.memories, tree.isSelf ? userAge : 0, tree.id);
      const foliageMatrices = createFoliageInstanceMatrices(plan.foliage, hashSeed(tree.id));
      const bounds = createTreeVisualBounds(plan, hashSeed(tree.id), foliageMatrices);
      return { tree, plan, foliageMatrices, bounds };
    });
    const ownerTree = treePlans.find(({ tree }) => tree.isSelf);
    const referenceHeight = ownerTree
      ? ownerTree.bounds.getSize(new THREE.Vector3()).y
      : Math.max(0, ...treePlans.map(({ bounds }) => bounds.getSize(new THREE.Vector3()).y));

    const scaledPlans = treePlans.map(({ tree, plan, foliageMatrices, bounds }) => {
      const treeHeight = bounds.getSize(new THREE.Vector3()).y;
      const scale = tree.isSelf
        ? PERSONAL_TREE_SIZE_MULTIPLIER
        : getFriendTreeScale(referenceHeight, treeHeight) * FRIEND_TREE_SIZE_MULTIPLIER;
      const radiusX = Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x));
      const radiusZ = Math.max(Math.abs(bounds.min.z), Math.abs(bounds.max.z));
      const canopyRadius = Math.hypot(radiusX, radiusZ) * scale;
      return { tree, plan, foliageMatrices, bounds, scale, canopyRadius };
    });
    const separatedPositions = resolveTreeCanopyOverlaps(scaledPlans.map(({ tree, canopyRadius }) => ({
      id: tree.id,
      x: tree.x,
      z: tree.z,
      radius: canopyRadius,
      isSelf: tree.isSelf,
    })));
    const positionById = new Map(separatedPositions.map(({ id, x, z }) => [id, { x, z }]));

    return scaledPlans.map(({ tree, plan, foliageMatrices, bounds, scale }) => {
      const position = positionById.get(tree.id);
      if (!position) throw new Error(`Missing resolved forest position for tree "${tree.id}".`);
      const y = getForestTerrainElevation(seed, position.x, position.z);
      const transform = new THREE.Matrix4().compose(
        new THREE.Vector3(position.x, y, position.z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tree.rotation),
        new THREE.Vector3(scale, scale, scale),
      );
      return {
        ...tree,
        x: position.x,
        z: position.z,
        y,
        plan,
        foliageMatrices,
        bounds,
        worldBounds: transformBounds(bounds, transform),
        scale,
        cameraColliders: createTreeCameraColliders(plan.height, plan.branches, transform),
      };
    });
  }, [seed, treeData, userAge]);

  const cameraColliders = useMemo(
    () => plannedTrees.flatMap((tree) => tree.cameraColliders),
    [plannedTrees],
  );
  const selectedFriendName = friends.find((friend) => friend.id === selectedFriendId)?.name;
  const fallback = (
    <div role="alert" className="grid h-full min-h-[420px] place-items-center bg-gradient-to-br from-forest-dark to-emerald-950 px-6 text-center text-amber-50">
      <div>
        <Sprout className="mx-auto h-9 w-9 text-amber-200" />
        <p className="mt-3 font-display text-xl">Your Social Forest is ready in a simpler view</p>
        <p className="mt-1 text-sm text-amber-50/75">This device could not start the 3D canvas. Your memories are safe.</p>
      </div>
    </div>
  );

  return (
    <div className="relative h-full min-h-[420px] w-full overflow-hidden rounded-2xl bg-[#14291f]">
      <ForestErrorBoundary fallback={fallback}>
        <Canvas
          camera={{ position: [0, 10, 28], fov: 38, near: 0.05, far: 1200 }}
          shadows
          dpr={[1, 1.25]}
          gl={{ antialias: true, powerPreference: 'default', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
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
              animationRef.current = false;
              userInteractedRef.current = true;
              const controls = controlsRef.current;
              gestureStartRef.current = controls ? {
                position: controls.object.position.clone(),
                target: controls.target.clone(),
              } : null;
            }}
            onEnd={() => {
              const controls = controlsRef.current;
              const start = gestureStartRef.current;
              if (controls && start && (
                controls.object.position.distanceTo(start.position) > 0.04
                || controls.target.distanceTo(start.target) > 0.04
              )) userInteractedRef.current = true;
              gestureStartRef.current = null;
            }}
          />
          <ForestScene
            trees={plannedTrees}
            groves={groves}
            selectedFriendId={selectedFriendId}
            request={cameraRequest}
            seed={seed}
            focusCameraRef={cameraFocusRef}
            recentMemoryId={recentMemoryId}
            isModalOpen={isModalOpen}
            lightingMode={lightingMode}
            visualSeason={visualSeason}
            controlsRef={controlsRef}
            cameraColliders={cameraColliders}
            animationRef={animationRef}
            userInteractedRef={userInteractedRef}
            onTreeSelect={onTreeSelect}
            onMemoryClick={onMemoryClick}
            localPreviewTextures={localPreviewTextures}
          />
        </Canvas>
      </ForestErrorBoundary>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-2 bg-gradient-to-b from-slate-950/65 via-slate-950/25 to-transparent p-2.5 sm:p-4">
        <div className="pointer-events-none max-w-[48%] rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-amber-50 shadow-lg backdrop-blur-md">
          <p className="flex items-center gap-1.5 text-xs font-semibold sm:text-sm">
            <Sprout className="h-3.5 w-3.5 text-emerald-200" /> Social Forest
          </p>
          <p className="mt-0.5 truncate text-[10px] text-amber-50/70">
            {selectedFriendName ? `${selectedFriendName} · approved shared memories · Free Explore` : 'Free Explore'}
          </p>
        </div>
        <div className="pointer-events-none flex max-w-[68%] flex-wrap items-center justify-end gap-1.5 rounded-xl border border-white/10 bg-slate-950/60 p-1.5 text-amber-50 shadow-lg backdrop-blur-md">
          <label className="sr-only" htmlFor="social-forest-focus">Select a friend or focus a forest tree</label>
          <select
            id="social-forest-focus"
            value={cameraRequest.type === 'focus' ? cameraRequest.treeId || '' : ''}
            onChange={(event) => {
              const id = event.target.value;
              onTreeSelect(id);
            }}
            title="Focus a tree"
            className="pointer-events-auto h-8 max-w-36 rounded-lg border border-white/10 bg-slate-900 px-2 text-[10px] text-amber-50 outline-none focus:border-amber-200/60 sm:max-w-48"
          >
            <option value="">Entire forest</option>
            <option value={userId}>My Tree</option>
            {friends.map((friend) => <option key={friend.id} value={friend.id}>{friend.name}</option>)}
          </select>
          <span className="pointer-events-none hidden rounded-lg border border-white/10 bg-black/20 px-2.5 py-2 text-[9px] text-amber-50/70 xl:inline">
            Drag: rotate · Right/middle: pan · Wheel: zoom
          </span>
          <label className="sr-only" htmlFor="social-forest-grove">Focus a relationship grove</label>
          <select
            id="social-forest-grove"
            value={selectedCategory || ''}
            onChange={(event) => {
              const value = event.target.value;
              if (!value) {
                onGroveSelect(null);
                return;
              }
              if (RELATIONSHIP_CATEGORIES.includes(value as RelationshipCategory)) {
                onGroveSelect(value as RelationshipCategory);
              }
            }}
            title="Focus a relationship grove"
            className="pointer-events-auto h-8 max-w-36 rounded-lg border border-white/10 bg-slate-900 px-2 text-[10px] text-amber-50 outline-none focus:border-amber-200/60"
          >
            <option value="">All groves</option>
            {RELATIONSHIP_CATEGORIES.map((category) => (
              <option key={category} value={category}>{RELATIONSHIP_CATEGORY_LABELS[category]}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onTreeSelect(userId)}
            title="Focus on My Tree"
            aria-label="Focus on My Tree"
            className="pointer-events-auto grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-amber-50/80 hover:border-amber-100/40 hover:text-amber-50"
          >
            <Focus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onTreeSelect('')}
            title="Fit Entire Forest"
            aria-label="Fit Entire Forest"
            className="pointer-events-auto grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-amber-50/80 hover:border-amber-100/40 hover:text-amber-50"
          >
            <Maximize className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              onTreeSelect('');
              onCameraRequest({ type: 'reset' });
            }}
            title="Reset Camera"
            aria-label="Reset Camera"
            className="pointer-events-auto grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-amber-50/80 hover:border-amber-100/40 hover:text-amber-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <div className="pointer-events-auto flex rounded-lg border border-white/10 bg-black/20 p-0.5" role="group" aria-label="Forest lighting mode">
            {LIGHTING_OPTIONS.map(([mode, Icon, label]) => (
              <button
                type="button"
                key={mode}
                aria-label={`${label} lighting`}
                aria-pressed={lightingMode === mode}
                title={`${label} lighting`}
                onClick={() => onLightingModeChange(mode)}
                className={`grid h-7 w-7 place-items-center rounded-md transition ${
                  lightingMode === mode ? 'bg-amber-200/20 text-amber-100' : 'text-amber-50/65 hover:text-amber-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
