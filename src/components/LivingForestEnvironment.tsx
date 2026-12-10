import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getPersonalForestTerrainElevation } from '@/lib/treeGeometry';
import {
  createLivingForestPlan,
  FOREST_GRASS_HEIGHT_SCALE,
  getLivingForestPalette,
  getSeasonalLivingForestInstanceCount,
  resolveEnvironmentSeason,
  type EnvironmentQuality,
  type EnvironmentSeasonSelection,
  type ForestPlacementConstraints,
  type ForestVisualTheme,
  type LivingForestPlacement,
  type LivingForestPropKind,
} from '@/lib/livingForest';

interface LivingForestEnvironmentProps {
  seed: string;
  seasonSelection: EnvironmentSeasonSelection;
  quality: EnvironmentQuality;
  groundElevation?: (x: number, z: number) => number;
  constraints?: ForestPlacementConstraints;
  visualTheme?: ForestVisualTheme;
}

type GeometryKey = 'sphere' | 'cylinder' | 'leaf' | 'rock' | 'bush' | 'fern' | 'grass' | 'flower' | 'mushroom-cap';
type AuxiliaryProp = 'flower-stem' | 'flower-leaf' | 'flower-center' | 'mushroom-stem';

const NO_RAYCAST = () => {};
const DEFAULT_CONSTRAINTS: ForestPlacementConstraints = {};

export function LivingForestEnvironment({
  seed,
  seasonSelection,
  quality,
  groundElevation: providedGroundElevation,
  constraints = DEFAULT_CONSTRAINTS,
  visualTheme = 'personal',
}: LivingForestEnvironmentProps) {
  const season = resolveEnvironmentSeason(seasonSelection);
  const palette = getLivingForestPalette(season, visualTheme);
  const groundElevation = useMemo(
    () => providedGroundElevation ?? ((x: number, z: number) => getPersonalForestTerrainElevation(seed, x, z)),
    [providedGroundElevation, seed],
  );
  const plan = useMemo(
    () => createLivingForestPlan(seed, quality, groundElevation, constraints, { visualTheme, season }),
    [constraints, groundElevation, quality, season, seed, visualTheme],
  );
  const meshes = useRef(new Map<string, THREE.InstancedMesh>());
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const geometries = useMemo<Record<GeometryKey, THREE.BufferGeometry>>(() => ({
    sphere: new THREE.SphereGeometry(1, 12, 9),
    cylinder: new THREE.CylinderGeometry(0.8, 1, 1, 6),
    leaf: createLeafBladeGeometry(),
    rock: new THREE.DodecahedronGeometry(1, 0),
    bush: visualTheme === 'shared' ? createLeafyBushGeometry() : new THREE.DodecahedronGeometry(1, 0),
    fern: visualTheme === 'shared' ? createFernClusterGeometry() : createLeafBladeGeometry(),
    grass: createGrassClumpGeometry(visualTheme === 'shared' ? 8 : 5),
    flower: createFlowerHeadGeometry(),
    'mushroom-cap': new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  }), [visualTheme]);
  const plantMaterial = useMemo(() => createWindMaterial(), []);
  const groundMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.92,
    side: THREE.DoubleSide,
  }), []);

  useEffect(() => () => {
    Object.values(geometries).forEach((geometry) => geometry.dispose());
    plantMaterial.dispose();
    groundMaterial.dispose();
  }, [geometries, groundMaterial, plantMaterial]);

  useLayoutEffect(() => {
    const allProps = Object.entries(plan.props) as Array<[LivingForestPropKind, LivingForestPlacement[]]>;
    allProps.forEach(([kind, placements]) => {
      const mesh = meshes.current.get(kind);
      if (!mesh) return;
      mesh.count = getSeasonalLivingForestInstanceCount(kind, placements.length, season);
      mesh.visible = mesh.count > 0;
      placements.forEach((placement, index) => {
        setPropTransform(dummy, kind, placement, 0, false, visualTheme);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
        mesh.setColorAt(index, new THREE.Color(propColor(kind, placement, palette)));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    });

    const auxiliaryProps: AuxiliaryProp[] = [
      'flower-stem',
      'flower-leaf',
      'flower-center',
      'mushroom-stem',
    ];
    auxiliaryProps.forEach((key) => {
      const kind = key === 'mushroom-stem' ? 'mushroom' : 'flower';
      const placements = plan.props[kind];
      const mesh = meshes.current.get(key);
      if (!mesh) return;
      mesh.count = getSeasonalLivingForestInstanceCount(kind, placements.length, season);
      mesh.visible = mesh.count > 0;
      placements.forEach((placement, index) => {
        if (key === 'flower-center') {
          const centerHeight = visualTheme === 'shared' ? 0.47 * placement.scale : 0.335;
          const centerSize = visualTheme === 'shared' ? 0.04 * placement.scale : 0.034 * placement.scale;
          dummy.position.set(placement.x, placement.y + centerHeight, placement.z);
          dummy.rotation.set(0, placement.rotation, 0);
          dummy.scale.setScalar(centerSize);
        } else if (key === 'flower-leaf') {
          const leafHeight = visualTheme === 'shared' ? 0.2 * placement.scale : 0.14;
          dummy.position.set(placement.x, placement.y + leafHeight, placement.z);
          dummy.rotation.set(-0.2, placement.rotation, 0.7);
          dummy.scale.set(
            (visualTheme === 'shared' ? 0.14 * placement.scale : 0.085 * placement.scale),
            (visualTheme === 'shared' ? 0.17 * placement.scale : 0.12 * placement.scale),
            (visualTheme === 'shared' ? 0.035 * placement.scale : 0.025 * placement.scale),
          );
        } else {
          setPropTransform(dummy, kind, placement, 0, true, visualTheme);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
        if (key === 'flower-center') {
          mesh.setColorAt(index, new THREE.Color(visualTheme === 'shared' ? '#FFD43B' : '#e6c45f'));
        } else if (key === 'flower-leaf') {
          mesh.setColorAt(index, new THREE.Color(palette.plant));
        } else {
          mesh.setColorAt(index, new THREE.Color(kind === 'flower' ? palette.plant : palette.mushroomStem));
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }, [dummy, palette, plan, season, visualTheme]);

  useFrame((state) => {
    const shader = plantMaterial.userData.windShader as {
      uniforms: { uForestWind: { value: number } };
    } | undefined;
    if (shader) shader.uniforms.uForestWind.value = state.clock.elapsedTime;
  });

  const registerMesh = (key: string) => (mesh: THREE.InstancedMesh | null) => {
    if (mesh) meshes.current.set(key, mesh);
    else meshes.current.delete(key);
  };
  const renderProp = (
    key: string,
    kind: LivingForestPropKind | AuxiliaryProp,
    geometry: GeometryKey,
  ) => {
    const placementKind: LivingForestPropKind = kind === 'mushroom-stem'
      ? 'mushroom'
      : kind === 'flower-stem' || kind === 'flower-leaf' || kind === 'flower-center'
        ? 'flower'
        : kind;
    const usesWind = ['grass', 'flower', 'flower-stem', 'flower-leaf', 'flower-center', 'fern'].includes(key);
    return (
      <instancedMesh
        key={key}
        ref={registerMesh(key)}
        args={[
          geometries[geometry],
          usesWind ? plantMaterial : groundMaterial,
          plan.props[placementKind].length,
        ]}
        raycast={NO_RAYCAST}
      />
    );
  };

  return (
    <group>
      {renderProp('grass', 'grass', 'grass')}
      {renderProp('flower', 'flower', 'flower')}
      {renderProp('flower-stem', 'flower-stem', 'cylinder')}
      {renderProp('flower-leaf', 'flower-leaf', 'leaf')}
      {renderProp('flower-center', 'flower-center', 'sphere')}
      {renderProp('fern', 'fern', 'fern')}
      {renderProp('mushroom', 'mushroom', 'mushroom-cap')}
      {renderProp('mushroom-stem', 'mushroom-stem', 'cylinder')}
      {renderProp('bush', 'bush', 'bush')}
      {renderProp('fallen-leaf', 'fallen-leaf', 'leaf')}
      {renderProp('rock', 'rock', 'rock')}
      {renderProp('moss', 'moss', 'leaf')}
    </group>
  );
}

function setPropTransform(
  dummy: THREE.Object3D,
  kind: LivingForestPropKind,
  placement: LivingForestPlacement,
  time: number,
  stem = false,
  visualTheme: ForestVisualTheme = 'personal',
) {
  const sway = Math.sin(time * 1.3 + placement.phase) * 0.11;
  const scale = placement.scale;
  const shared = visualTheme === 'shared';
  switch (kind) {
    case 'grass':
      dummy.position.set(placement.x, placement.y, placement.z);
      dummy.rotation.set(0, placement.rotation, 0);
      dummy.scale.set(
        (shared ? 1.05 : 0.5) * scale,
        (shared ? FOREST_GRASS_HEIGHT_SCALE : 0.55) * scale,
        (shared ? 1.05 : 0.5) * scale,
      );
      break;
    case 'flower':
      dummy.position.set(
        placement.x,
        placement.y + (shared ? (stem ? 0.22 : 0.47) * scale : (stem ? 0.16 : 0.32)),
        placement.z,
      );
      dummy.rotation.set(0, placement.rotation, stem ? 0 : sway * 0.7);
      dummy.scale.set(
        stem ? (shared ? 0.026 : 0.018) * scale : (shared ? 0.78 : 0.14) * scale,
        stem ? (shared ? 0.44 : 0.34) * scale : (shared ? 0.62 : 0.11) * scale,
        stem ? (shared ? 0.026 : 0.018) * scale : (shared ? 0.78 : 0.14) * scale,
      );
      break;
    case 'fern':
      dummy.position.set(placement.x, placement.y, placement.z);
      dummy.rotation.set(-0.15, placement.rotation, -0.55 + sway);
      dummy.scale.set(
        (shared ? 0.75 : 0.16) * scale,
        (shared ? 0.8 : 0.27) * scale,
        (shared ? 0.75 : 0.035) * scale,
      );
      break;
    case 'mushroom':
      dummy.position.set(placement.x, placement.y + (stem ? 0.075 : 0.13), placement.z);
      dummy.rotation.set(0, placement.rotation, 0);
      dummy.scale.set(
        stem ? 0.05 * scale : 0.13 * scale,
        stem ? 0.11 * scale : 0.09 * scale,
        stem ? 0.05 * scale : 0.13 * scale,
      );
      break;
    case 'bush':
      dummy.position.set(placement.x, placement.y + (shared ? 0 : 0.23 * scale), placement.z);
      dummy.rotation.set(0, placement.rotation, 0);
      dummy.scale.set(
        (shared ? 1 : 0.34) * scale,
        (shared ? 0.9 : 0.25) * scale,
        (shared ? 1 : 0.35) * scale,
      );
      break;
    case 'fallen-leaf':
      dummy.position.set(placement.x, placement.y + 0.015, placement.z);
      dummy.rotation.set(-Math.PI / 2, placement.rotation, 0);
      dummy.scale.set(0.14 * scale, 0.22 * scale, 0.025 * scale);
      break;
    case 'rock':
      dummy.position.set(placement.x, placement.y + 0.1 * scale, placement.z);
      dummy.rotation.set(placement.rotation * 0.18, placement.rotation, placement.rotation * 0.12);
      dummy.scale.set(0.2 * scale, 0.13 * scale, 0.18 * scale);
      break;
    case 'moss':
      dummy.position.set(placement.x, placement.y + 0.04, placement.z);
      dummy.rotation.set(-0.2, placement.rotation, 0.45);
      dummy.scale.set(0.12 * scale, 0.19 * scale, 0.035 * scale);
      break;
  }
}

function propColor(
  kind: LivingForestPropKind,
  placement: LivingForestPlacement,
  palette: ReturnType<typeof getLivingForestPalette>,
): string {
  const accentColors = palette.groundPlantColors;
  if (accentColors?.length && ['fern', 'moss', 'bush'].includes(kind)) {
    const locationSeed = Math.abs(
      Math.floor(placement.x * 19 + placement.z * 37 + placement.phase * 11 + placement.colorIndex * 13),
    );
    if (locationSeed % 5 === 0) return accentColors[(locationSeed / 5) % accentColors.length];
  }
  switch (kind) {
    case 'grass': return palette.grass;
    case 'flower': return palette.flowerColors[placement.colorIndex % palette.flowerColors.length];
    case 'fern': return palette.plant;
    case 'mushroom': return palette.mushroom;
    case 'bush': return palette.bush;
    case 'fallen-leaf': return palette.leafColors[placement.colorIndex % palette.leafColors.length];
    case 'rock': return palette.rock;
    case 'moss': return palette.moss;
  }
}

function createLeafBladeGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(-0.65, 0.28, 0, 1);
  shape.quadraticCurveTo(0.65, 0.28, 0, 0);
  const geometry = new THREE.ShapeGeometry(shape, 5);
  geometry.computeVertexNormals();
  return geometry;
}

function createLeafClusterGeometry(count: number, spread: number): THREE.BufferGeometry {
  const leaf = createLeafBladeGeometry();
  const sourcePositions = leaf.getAttribute('position');
  const sourceIndices = leaf.getIndex();
  const positions: number[] = [];
  const indices: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const angle = index / count * Math.PI * 2;
    const rotation = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(Math.cos(angle) * 0.55, 1, Math.sin(angle) * 0.55).normalize(),
    );
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(angle) * spread * 0.4, index % 2 * spread * 0.12, Math.sin(angle) * spread * 0.4),
      rotation,
      new THREE.Vector3(spread * 0.45, spread, spread * 0.45),
    );
    const offset = positions.length / 3;
    for (let vertex = 0; vertex < sourcePositions.count; vertex += 1) {
      const point = new THREE.Vector3().fromBufferAttribute(sourcePositions, vertex).applyMatrix4(matrix);
      positions.push(point.x, point.y, point.z);
    }
    const indexCount = sourceIndices?.count ?? sourcePositions.count;
    for (let vertex = 0; vertex < indexCount; vertex += 1) {
      indices.push(offset + (sourceIndices ? sourceIndices.getX(vertex) : vertex));
    }
  }
  leaf.dispose();

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createLeafyBushGeometry(): THREE.BufferGeometry {
  return createLeafClusterGeometry(14, 0.8);
}

function createFernClusterGeometry(): THREE.BufferGeometry {
  return createLeafClusterGeometry(7, 1);
}

function createGrassClumpGeometry(blades: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const segments = 3;
  for (let blade = 0; blade < blades; blade += 1) {
    const angle = blade / blades * Math.PI * 2;
    const start = positions.length / 3;
    for (let segment = 0; segment <= segments; segment += 1) {
      const t = segment / segments;
      const lean = 0.12 + (blade % 2) * 0.06;
      const centerX = Math.cos(angle) * lean * t * t;
      const centerZ = Math.sin(angle) * lean * t * t;
      const halfWidth = 0.07 * (1 - t);
      const sideX = -Math.sin(angle) * halfWidth;
      const sideZ = Math.cos(angle) * halfWidth;
      positions.push(centerX - sideX, t, centerZ - sideZ, centerX + sideX, t, centerZ + sideZ);
      if (segment < segments) {
        const current = start + segment * 2;
        indices.push(current, current + 1, current + 2, current + 1, current + 3, current + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createFlowerHeadGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const petals = 7;
  const sides = 6;
  for (let petal = 0; petal < petals; petal += 1) {
    const angle = petal / petals * Math.PI * 2;
    const centerX = Math.cos(angle) * 0.055;
    const centerZ = Math.sin(angle) * 0.055;
    const sideX = -Math.sin(angle) * 0.023;
    const sideZ = Math.cos(angle) * 0.023;
    const start = positions.length / 3;
    positions.push(centerX - sideX, 0, centerZ - sideZ);
    for (let side = 0; side <= sides; side += 1) {
      const progress = side / sides;
      positions.push(
        centerX + Math.cos(angle) * progress * 0.07 + Math.sin((progress - 0.5) * Math.PI) * sideX,
        Math.sin(progress * Math.PI) * 0.009,
        centerZ + Math.sin(angle) * progress * 0.07 + Math.sin((progress - 0.5) * Math.PI) * sideZ,
      );
    }
    for (let side = 0; side < sides; side += 1) indices.push(start, start + side + 1, start + side + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createWindMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uForestWind = { value: 0 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uForestWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           float leafWind = sin(uForestWind * 1.15 + instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.13 + position.y * 3.2);
           transformed.x += leafWind * (0.012 + max(position.y, 0.0) * 0.095);
           transformed.z += cos(uForestWind * 0.82 + instanceMatrix[3].x * 0.11) * (0.008 + max(position.y, 0.0) * 0.035);
         #endif`,
      );
    material.userData.windShader = shader;
  };
  material.customProgramCacheKey = () => 'personal-forest-wind-v1';
  return material;
}
