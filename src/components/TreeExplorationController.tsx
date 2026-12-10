import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  constrainExplorationPosition,
  sampleBranchTraversal,
  type BranchNavigationTarget,
  type ExplorationBounds,
  type ExplorationMode,
  type TreeTrunkCollider,
} from '@/lib/treeExploration';

export type MovementKey = 'forward' | 'back' | 'left' | 'right' | 'up' | 'down';

interface TreeExplorationControllerProps {
  mode: ExplorationMode;
  targets: BranchNavigationTarget[];
  activeTargetId: string;
  bounds: ExplorationBounds;
  colliders: TreeTrunkCollider[];
  touchMovement?: MovementKey | null;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  isModalOpen: boolean;
  groundElevation?: (x: number, z: number) => number;
}

const KEY_MOVEMENT: Record<string, MovementKey> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'up',
  PageUp: 'up',
  ShiftLeft: 'down',
  ShiftRight: 'down',
  PageDown: 'down',
};

export function TreeExplorationController({
  mode,
  targets,
  activeTargetId,
  bounds,
  colliders,
  touchMovement = null,
  controlsRef,
  isModalOpen,
  groundElevation,
}: TreeExplorationControllerProps) {
  const { camera, gl } = useThree();
  const keys = useRef(new Set<MovementKey>());
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const yaw = useRef(0);
  const pitch = useRef(0);
  const progress = useRef(0);
  const previousMode = useRef<ExplorationMode>('orbit');
  const direction = useRef(new THREE.Vector3());
  const right = useRef(new THREE.Vector3());
  const candidate = useRef(new THREE.Vector3());
  const target = targets.find((branch) => branch.id === activeTargetId);

  useEffect(() => {
    const controls = controlsRef.current;
    if (controls) controls.enabled = mode === 'orbit' && !isModalOpen;
    if (mode === 'orbit' || isModalOpen) {
      pointer.current = null;
      keys.current.clear();
    }

    if (previousMode.current !== mode && mode !== 'orbit') {
      const currentDirection = camera.getWorldDirection(new THREE.Vector3());
      yaw.current = Math.atan2(currentDirection.x, -currentDirection.z);
      pitch.current = Math.asin(THREE.MathUtils.clamp(currentDirection.y, -1, 1));
      if (mode === 'walk') {
        const focus = controls?.target || new THREE.Vector3();
        const ground = groundElevation?.(focus.x, focus.z) || 0;
        camera.position.set(focus.x, ground + 1.65, focus.z + 7);
        yaw.current = 0;
        pitch.current = 0;
        controls?.target.set(focus.x, ground + 1.65, focus.z);
      } else if (controls) {
        controls.target.copy(camera.position).addScaledVector(currentDirection, 5);
      }
    }
    previousMode.current = mode;
  }, [camera, controlsRef, groundElevation, isModalOpen, mode]);

  useEffect(() => {
    const element = gl.domElement;
    if (mode === 'orbit' || isModalOpen) return undefined;
    const pressedKeys = keys.current;

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      element.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      const previous = pointer.current;
      if (!previous || previous.id !== event.pointerId) return;
      const movementX = event.clientX - previous.x;
      const movementY = event.clientY - previous.y;
      pointer.current = { ...previous, x: event.clientX, y: event.clientY };
      yaw.current -= movementX * 0.003;
      pitch.current = THREE.MathUtils.clamp(pitch.current - movementY * 0.003, -1.35, 1.35);
    };
    const onPointerEnd = (event: PointerEvent) => {
      if (pointer.current?.id === event.pointerId) pointer.current = null;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && (
        event.target.isContentEditable
        || ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(event.target.tagName)
      )) return;
      const movement = KEY_MOVEMENT[event.code];
      if (!movement) return;
      pressedKeys.add(movement);
      event.preventDefault();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const movement = KEY_MOVEMENT[event.code];
      if (movement) pressedKeys.delete(movement);
    };
    const clearKeys = () => pressedKeys.clear();

    element.addEventListener('pointerdown', onPointerDown);
    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerup', onPointerEnd);
    element.addEventListener('pointercancel', onPointerEnd);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    return () => {
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', onPointerEnd);
      element.removeEventListener('pointercancel', onPointerEnd);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      pressedKeys.clear();
    };
  }, [gl, isModalOpen, mode]);

  useEffect(() => {
    progress.current = 0;
  }, [activeTargetId, mode]);

  useFrame((_, delta) => {
    if (isModalOpen || mode === 'orbit') return;
    const controls = controlsRef.current;
    const currentTarget = mode === 'branch' ? target : undefined;
    const activeKeys = new Set(keys.current);
    if (touchMovement) activeKeys.add(touchMovement);
    if (currentTarget) {
      const directionStep = activeKeys.has('forward') ? 1 : activeKeys.has('back') ? -1 : 0;
      progress.current = THREE.MathUtils.clamp(
        progress.current + (directionStep ? directionStep * delta * 0.3 : delta * 0.11),
        0,
        1,
      );
      const sampled = sampleBranchTraversal(currentTarget, progress.current);
      const desiredPosition = sampled.position.clone()
        .add(new THREE.Vector3(0, 0.42, 0))
        .addScaledVector(sampled.tangent, -0.55);
      camera.position.lerp(desiredPosition, 1 - Math.exp(-delta * 5));
      const lookAt = sampled.position.clone().addScaledVector(sampled.tangent, 1.8);
      camera.lookAt(lookAt);
      if (controls) {
        controls.target.copy(lookAt);
        controls.update();
      }
      return;
    }

    camera.rotation.order = 'YXZ';
    camera.rotation.y = yaw.current;
    camera.rotation.x = pitch.current;
    if (activeKeys.size === 0) {
      if (controls) {
        camera.getWorldDirection(direction.current);
        controls.target.copy(camera.position).addScaledVector(direction.current, 5);
        controls.update();
      }
      return;
    }

    camera.getWorldDirection(direction.current);
    right.current.crossVectors(direction.current, camera.up).normalize();
    const move = new THREE.Vector3();
    if (activeKeys.has('forward')) move.add(direction.current);
    if (activeKeys.has('back')) move.sub(direction.current);
    if (activeKeys.has('right')) move.add(right.current);
    if (activeKeys.has('left')) move.sub(right.current);
    if (mode === 'walk') move.y = 0;
    if (mode === 'fly' && activeKeys.has('up')) move.y += 1;
    if (mode === 'fly' && activeKeys.has('down')) move.y -= 1;
    if (move.lengthSq() === 0) return;
    move.normalize().multiplyScalar((mode === 'walk' ? 4.2 : 7.5) * Math.min(delta, 0.05));
    candidate.current.copy(camera.position).add(move);
    if (mode === 'walk' && groundElevation) {
      candidate.current.y = groundElevation(candidate.current.x, candidate.current.z) + 1.65;
    }
    const nextPosition = constrainExplorationPosition(
      camera.position,
      candidate.current,
      bounds,
      colliders,
    );
    camera.position.copy(nextPosition);
    camera.getWorldDirection(direction.current);
    const lookAt = camera.position.clone().addScaledVector(direction.current, 5);
    if (controls) {
      controls.target.copy(lookAt);
      controls.update();
    } else {
      camera.lookAt(lookAt);
    }
  });

  return null;
}
