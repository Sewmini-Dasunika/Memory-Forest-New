import { useMemo, useRef, useState, useEffect, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SHARED_FOREST_VISUAL_THEME } from '@/lib/livingForest';

export type LightingMode = 'day' | 'night' | 'auto';

interface LightingPreset {
  label: string;
  ambientColor: string;
  ambientIntensity: number;
  hemisphereColor: string;
  hemisphereGround: string;
  hemisphereIntensity: number;
  directionalColor: string;
  directionalIntensity: number;
  fillColor: string;
  fillIntensity: number;
  skyColor: string;
  fogColor: string;
  isNight: boolean;
}

function getLightingPreset(mode: LightingMode, hour: number): LightingPreset {
  const night = mode === 'night' || (mode === 'auto' && (hour < 6 || hour >= 19));
  const lighting = night
    ? SHARED_FOREST_VISUAL_THEME.lighting.night
    : SHARED_FOREST_VISUAL_THEME.lighting.day;
  return {
    ...lighting,
    label: mode === 'auto' ? `Auto · ${night ? 'Night' : 'Day'}` : night ? 'Night' : 'Day',
    skyColor: night ? SHARED_FOREST_VISUAL_THEME.sky.nightTop : SHARED_FOREST_VISUAL_THEME.sky.dayTop,
    fogColor: night ? SHARED_FOREST_VISUAL_THEME.fog.night : SHARED_FOREST_VISUAL_THEME.fog.day,
    isNight: night,
  };
}

export function WindEffect({ children }: { children: ReactNode }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupRef.current) return;
    const time = state.clock.elapsedTime;
    groupRef.current.rotation.z = Math.sin(time * 0.36) * 0.009 + Math.sin(time * 0.9) * 0.004;
    groupRef.current.rotation.x = Math.cos(time * 0.29) * 0.006;
  });

  return <group ref={groupRef}>{children}</group>;
}

export function FallingLeaves({
  count = 18,
  bounds = 4,
  season = 'Spring',
  seed = 0,
}: {
  count?: number;
  bounds?: number;
  season?: string;
  seed?: number;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const particles = useMemo(() => {
    const random = randomFromSeed(seed);
    return Array.from({ length: count }, () => ({
      x: (random() - 0.5) * bounds * 2,
      y: random() * 5 + 1,
      z: (random() - 0.5) * bounds * 2,
      speed: 0.18 + random() * 0.25,
      phase: random() * Math.PI * 2,
      rotation: random() * Math.PI * 2,
      size: 0.035 + random() * 0.03,
    }));
  }, [bounds, count, seed]);
  const color = season === 'Autumn' ? '#d89a4c' : season === 'Winter' ? '#c1d3d5' : '#73ae72';

  useFrame((state) => {
    if (!meshRef.current) return;
    const time = state.clock.elapsedTime;
    particles.forEach((particle, index) => {
      const fall = (time * particle.speed) % 7;
      dummy.position.set(
        particle.x + Math.sin(time * 0.55 + particle.phase) * 0.3,
        5 - fall,
        particle.z + Math.cos(time * 0.4 + particle.phase) * 0.22,
      );
      dummy.rotation.set(0.35, particle.rotation + time * 0.2, Math.sin(time + index) * 0.55);
      dummy.scale.setScalar(particle.size);
      dummy.updateMatrix();
      meshRef.current?.setMatrixAt(index, dummy.matrix);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <planeGeometry args={[1, 1.45]} />
      <meshStandardMaterial color={color} side={THREE.DoubleSide} roughness={0.85} transparent opacity={0.82} />
    </instancedMesh>
  );
}

export function useDayNightCycle(mode: LightingMode = 'auto'): LightingPreset {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const timer = setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return useMemo(() => getLightingPreset(mode, hour), [mode, hour]);
}

function randomFromSeed(seed: number): () => number {
  let state = (seed ^ 0x9e3779b9) | 0;
  return () => {
    state = Math.imul(state ^ (state >>> 16), 0x21f0aaad);
    state = Math.imul(state ^ (state >>> 15), 0x735a2d97);
    state ^= state >>> 15;
    return (state >>> 0) / 4294967296;
  };
}
