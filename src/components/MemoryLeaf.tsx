import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import type { Emotion } from '@/types/memory';
import type { MemoryLeafPlan } from '@/lib/treeModel';
import { getSignedMemoryMediaUrl, isPersistentMediaPath, isVideoMediaPath } from '@/lib/memoryMedia';
import { acquireMemoryTexture, releaseMemoryTexture } from '@/lib/memoryTextureCache';
import {
  getMemoryLeafRotation,
  getMemoryLeafWorldSize,
  getMemoryGrowthScale,
  isMemoryLeafClick,
  MEMORY_LEAF_PRESENTATION,
} from '@/lib/memoryLeafSizing';
import { MEMORY_EMOTION_PALETTE } from '@/lib/treeColors';
import { getPhotoLeafGlowColor } from '@/lib/photoLeafGlow';

const STEM_MATERIALS: Record<Emotion, THREE.MeshStandardMaterial> = {
  Normal: new THREE.MeshStandardMaterial({ color: MEMORY_EMOTION_PALETTE.Normal.branch, roughness: 0.95 }),
  Happy: new THREE.MeshStandardMaterial({ color: MEMORY_EMOTION_PALETTE.Happy.branch, roughness: 0.95 }),
  Sad: new THREE.MeshStandardMaterial({ color: MEMORY_EMOTION_PALETTE.Sad.branch, roughness: 0.95 }),
  Special: new THREE.MeshStandardMaterial({ color: MEMORY_EMOTION_PALETTE.Special.branch, roughness: 0.95 }),
};
const PLAY_MATERIAL = new THREE.MeshBasicMaterial({
  color: '#fff2c2',
  side: THREE.DoubleSide,
  transparent: true,
  opacity: 0.9,
});

interface MemoryLeafProps {
  node: MemoryLeafPlan;
  geometry: THREE.BufferGeometry;
  stemGeometry: THREE.BufferGeometry;
  playGeometry: THREE.BufferGeometry;
  localPreviewTextures?: boolean;
  onClick?: (memoryId: string) => void;
  recent?: boolean;
}

interface TextureState {
  texture: THREE.Texture | null;
  unavailable: boolean;
}

function useAuthorizedTexture(
  path: string | undefined,
  video: boolean,
  allowLocalPreviewTextures: boolean,
): TextureState {
  const [state, setState] = useState<TextureState>({ texture: null, unavailable: false });

  useEffect(() => {
    let active = true;
    let acquiredUrl: string | null = null;
    setState({ texture: null, unavailable: false });

    const localPreviewTexture = Boolean(
      import.meta.env.DEV
      && allowLocalPreviewTextures
      && path?.startsWith('data:image/'),
    );
    if (video || !path || (!localPreviewTexture && !isPersistentMediaPath(path))) {
      setState({ texture: null, unavailable: true });
      return () => {
        active = false;
      };
    }

    const acquire = async (refresh: boolean): Promise<THREE.Texture | null> => {
      const signedUrl = localPreviewTexture ? path : await getSignedMemoryMediaUrl(path, refresh);
      if (!active) return null;
      try {
        const texture = await acquireMemoryTexture(signedUrl);
        if (!active) {
          releaseMemoryTexture(signedUrl);
          return null;
        }
        acquiredUrl = signedUrl;
        return texture;
      } catch (error) {
        if (refresh || localPreviewTexture) throw error;
        return acquire(true);
      }
    };

    void acquire(false)
      .then((texture) => {
        if (active && texture) setState({ texture, unavailable: false });
      })
      .catch(() => {
        if (active) setState({ texture: null, unavailable: true });
      });

    return () => {
      active = false;
      if (acquiredUrl) releaseMemoryTexture(acquiredUrl);
    };
  }, [allowLocalPreviewTextures, path, video]);

  return state;
}

function PhotoLeafSurface({
  node,
  position,
  path,
  collectionIndex = 0,
  geometry,
  stemGeometry,
  playGeometry,
  outlineGeometry,
  localPreviewTextures = false,
  recent = false,
  onClick,
}: {
  node: MemoryLeafPlan;
  position: [number, number, number];
  path?: string;
  collectionIndex?: number;
  geometry: THREE.BufferGeometry;
  stemGeometry: THREE.BufferGeometry;
  playGeometry: THREE.BufferGeometry;
  outlineGeometry: THREE.EdgesGeometry;
  localPreviewTextures?: boolean;
  recent?: boolean;
  onClick?: () => void;
}) {
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const [hovered, setHovered] = useState(false);
  const recentStarted = useRef<number | null>(null);
  const video = path ? isVideoMediaPath(path) : false;
  const { texture, unavailable } = useAuthorizedTexture(path, video, localPreviewTextures);
  const emotion: Emotion = node.memory.emotion in MEMORY_EMOTION_PALETTE
    ? node.memory.emotion
    : 'Normal';
  const isCollectionMemory = node.memory.isCollection && (node.memory.imageUrls?.length ?? 0) > 1;
  const size = getMemoryLeafWorldSize(collectionIndex > 0 || isCollectionMemory);
  const photoGlow = getPhotoLeafGlowColor(node.memory);

  const materials = useMemo<THREE.MeshStandardMaterial[]>(() => {
    const leafColor = MEMORY_EMOTION_PALETTE[emotion].leaf;
    const front = new THREE.MeshStandardMaterial({
      color: texture ? '#ffffff' : video ? leafColor : unavailable ? '#858576' : leafColor,
      map: texture,
      roughness: texture ? 0.78 : 0.9,
      metalness: 0,
      transparent: Boolean(texture),
      alphaTest: texture ? 0.025 : 0,
      side: THREE.FrontSide,
    });
    const back = new THREE.MeshStandardMaterial({
      color: texture ? '#ffffff' : leafColor,
      map: texture,
      roughness: 0.88,
      side: THREE.FrontSide,
      transparent: Boolean(texture),
      alphaTest: texture ? 0.025 : 0,
    });
    const edge = new THREE.MeshStandardMaterial({
      color: photoGlow,
      roughness: 0.84,
      side: THREE.DoubleSide,
      emissive: photoGlow,
      emissiveIntensity: 0.22,
    });
    return [front, back, edge];
  }, [emotion, photoGlow, texture, unavailable, video]);
  const haloMaterial = useMemo(() => new THREE.LineBasicMaterial({
    color: photoGlow,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    toneMapped: false,
  }), [photoGlow]);
  const rimMaterial = useMemo(() => new THREE.LineBasicMaterial({
    color: photoGlow,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    toneMapped: false,
  }), [photoGlow]);
  const hitMaterial = useMemo(() => new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    colorWrite: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  }), []);
  const scaleFactor = hovered ? MEMORY_LEAF_PRESENTATION.hoverScale : 1;

  useEffect(() => () => {
    materials.forEach((material) => material.dispose());
    hitMaterial.dispose();
    haloMaterial.dispose();
    rimMaterial.dispose();
  }, [haloMaterial, hitMaterial, materials, rimMaterial]);
  useEffect(() => {
    recentStarted.current = null;
    materials[2].emissiveIntensity = 0.22;
  }, [materials, recent]);
  useFrame((state) => {
    if (!recent) return;
    if (recentStarted.current === null) recentStarted.current = state.clock.elapsedTime;
    const elapsed = state.clock.elapsedTime - recentStarted.current;
    const highlight = 0.32 * (1 - THREE.MathUtils.clamp(elapsed / 2.8, 0, 1));
    materials[2].emissiveIntensity = 0.22 + highlight * 0.55;
  });

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    event.stopPropagation();
    if (event.nativeEvent.detail !== 0 && !isMemoryLeafClick(start, {
      x: event.nativeEvent.clientX,
      y: event.nativeEvent.clientY,
    })) return;
    onClick?.();
  };

  return (
    <group
      position={position}
      rotation={getMemoryLeafRotation(position, node.memory.id, collectionIndex)}
      scale={[size[0] * scaleFactor, size[1] * scaleFactor, MEMORY_LEAF_PRESENTATION.primary.depth]}
    >
      <mesh geometry={stemGeometry} material={STEM_MATERIALS[emotion]} position={[0, -0.01, 0]} castShadow />
      <mesh
        geometry={geometry}
        material={materials}
        castShadow
        receiveShadow
        raycast={() => null}
      />
      <lineSegments
        geometry={outlineGeometry}
        material={haloMaterial}
        scale={[1.12, 1.12, 1]}
        raycast={() => null}
      />
      <lineSegments
        geometry={outlineGeometry}
        material={rimMaterial}
        scale={[1.025, 1.025, 1]}
        raycast={() => null}
      />
      <mesh
        geometry={geometry}
        position={[0, 0, 0.012]}
        scale={[1.8, 1.8, 1]}
        material={hitMaterial}
        onPointerDown={(event) => {
          pointerStart.current = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY };
        }}
        onClick={handleClick}
        onPointerOver={(event) => {
          event.stopPropagation();
          setHovered(true);
          materials[2].emissiveIntensity = 0.36;
        }}
        onPointerOut={() => {
          setHovered(false);
          materials[2].emissiveIntensity = 0.22;
        }}
      />
      {video && (
        <mesh
          geometry={playGeometry}
          material={PLAY_MATERIAL}
          position={[0, 0.52, 0.045]}
          rotation={[0, 0, Math.PI / 2]}
          scale={[0.24, 0.18, 1]}
          raycast={() => null}
        />
      )}
    </group>
  );
}

export function MemoryLeaf({
  node,
  geometry,
  stemGeometry,
  playGeometry,
  localPreviewTextures = false,
  onClick,
  recent = false,
}: MemoryLeafProps) {
  const rootRef = useRef<THREE.Group>(null);
  const growthStart = useRef<number | null>(null);
  const paths = node.memory.imageUrls?.length ? node.memory.imageUrls : [node.memory.imageUrl];
  const outlineGeometry = useMemo(() => new THREE.EdgesGeometry(geometry, 18), [geometry]);
  const collectionVines = useMemo(() => node.collectionLeaves.map((position, index) => {
    const start = new THREE.Vector3(node.position[0], node.position[1] - 0.04, node.position[2]);
    const end = new THREE.Vector3(position[0], position[1] - 0.04, position[2]);
    const control = start.clone().lerp(end, 0.5);
    control.y += index % 2 === 0 ? 0.06 : -0.06;
    const curve = new THREE.QuadraticBezierCurve3(start, control, end);
    return new THREE.TubeGeometry(curve, 8, 0.007, 5, false);
  }), [node.collectionLeaves, node.position]);

  useLayoutEffect(() => {
    if (!rootRef.current) return;
    rootRef.current.scale.setScalar(recent ? 0.06 : 1);
    growthStart.current = null;
  }, [recent]);

  useEffect(() => () => {
    collectionVines.forEach((vine) => vine.dispose());
    outlineGeometry.dispose();
  }, [collectionVines, outlineGeometry]);

  useFrame((state) => {
    if (!recent || !rootRef.current) return;
    if (growthStart.current === null) growthStart.current = state.clock.elapsedTime;
    const progress = Math.min((state.clock.elapsedTime - growthStart.current) / 0.55, 1);
    rootRef.current.scale.setScalar(getMemoryGrowthScale(progress));
  });

  return (
    <group ref={rootRef}>
      {collectionVines.map((vine, index) => (
        <mesh key={`${node.memory.id}-vine-${index}`} geometry={vine} material={STEM_MATERIALS[node.memory.emotion]} castShadow />
      ))}
      <PhotoLeafSurface
        node={node}
        position={node.position}
        path={paths[0]}
        geometry={geometry}
        stemGeometry={stemGeometry}
        playGeometry={playGeometry}
        outlineGeometry={outlineGeometry}
        localPreviewTextures={localPreviewTextures}
        recent={recent}
        onClick={() => onClick?.(node.memory.id)}
      />
      {node.memory.isPendingShare && (
        <mesh position={[node.position[0], node.position[1] + 0.62, node.position[2] + 0.04]} raycast={() => null}>
          <sphereGeometry args={[0.075, 8, 6]} />
          <meshBasicMaterial color="#f4c96b" />
        </mesh>
      )}
      {node.collectionLeaves.map((position, index) => (
        <PhotoLeafSurface
          key={`${node.memory.id}-collection-${index}`}
          node={node}
          position={position}
          path={paths[index + 1]}
          collectionIndex={index + 1}
          geometry={geometry}
          stemGeometry={stemGeometry}
          playGeometry={playGeometry}
          outlineGeometry={outlineGeometry}
          localPreviewTextures={localPreviewTextures}
          recent={recent}
          onClick={() => onClick?.(node.memory.id)}
        />
      ))}
    </group>
  );
}
