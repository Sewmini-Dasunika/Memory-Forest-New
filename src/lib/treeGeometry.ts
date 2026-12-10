import * as THREE from 'three';
import {
  getMemoryLeafRotation,
  getMemoryLeafWorldSize,
  MEMORY_LEAF_PRESENTATION,
} from '@/lib/memoryLeafSizing';
import type { MemoryLeafPlan, TreeBranchPlan, TreePlan, TreePoint } from '@/lib/treeModel';
import { MEMORY_EMOTION_PALETTE, TREE_BARK_BASE } from '@/lib/treeColors';

const BARK_COLORS: Record<TreeBranchPlan['kind'], string> = {
  scaffold: '#79583e',
  year: '#876346',
  season: '#986f4d',
  month: '#a27a55',
  event: '#aa8059',
  memory: '#84684a',
  root: '#674831',
};

function appendTube(
  curve: THREE.Curve<THREE.Vector3>,
  radius: number,
  baseColor: THREE.Color,
  positions: number[],
  uvs: number[],
  colors: number[],
  indices: number[],
  segments: number,
  radialSegments: number,
  seed: number,
  taperFloor = 0.08,
  taperPower = 1.18,
): void {
  const frames = curve.computeFrenetFrames(segments, false);
  const ringWidth = radialSegments + 1;
  const vertexOffset = positions.length / 3;
  const curveLength = curve.getLength();
  const horizontalTextureScale = Math.max(radius * 1.57, 0.025);

  for (let ring = 0; ring <= segments; ring += 1) {
    const t = ring / segments;
    const point = curve.getPointAt(t);
    const taper = taperFloor + (1 - taperFloor) * Math.pow(1 - t, taperPower);
    const ringRadius = Math.max(radius * taper, radius * taperFloor);

    for (let side = 0; side <= radialSegments; side += 1) {
      const angle = (side / radialSegments) * Math.PI * 2;
      const radial = frames.normals[ring].clone().multiplyScalar(Math.cos(angle))
        .add(frames.binormals[ring].clone().multiplyScalar(Math.sin(angle)));
      const surfaceGrain = Math.sin(angle * 5 + seed * 0.7 + t * 7) * 0.026
        + Math.sin(angle * 11 + t * 21 + seed) * 0.012;
      const vertex = point.clone().addScaledVector(radial, ringRadius * (1 + surfaceGrain));
      positions.push(vertex.x, vertex.y, vertex.z);
      uvs.push(side / radialSegments * horizontalTextureScale, t * Math.max(curveLength * 0.72, 0.5));

      const groove = Math.sin(angle * 8 + seed * 0.7) * 0.045
        + Math.sin(angle * 17 + t * 3 + seed) * 0.025;
      const barkGrain = Math.sin(t * 58 + angle * 0.4 + seed) * 0.025
        + Math.sin(t * 21 - angle * 2.4 + seed * 0.3) * 0.035;
      const lighting = 0.9 + groove + barkGrain;
      colors.push(
        THREE.MathUtils.clamp(baseColor.r * lighting, 0, 1),
        THREE.MathUtils.clamp(baseColor.g * lighting, 0, 1),
        THREE.MathUtils.clamp(baseColor.b * lighting, 0, 1),
      );

      if (ring < segments && side < radialSegments) {
        const current = vertexOffset + ring * ringWidth + side;
        const next = current + ringWidth;
        indices.push(current, next, current + 1, current + 1, next, next + 1);
      }
    }
  }
}

function makeGeometry(positions: number[], uvs: number[], colors: number[], indices: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createTreeTrunkGeometry(height: number, seed = 0): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const sway = Math.sin(seed * 0.0017);
  const twist = Math.cos(seed * 0.0023);
  const points = [
    new THREE.Vector3(0.015, 0.02, 0),
    new THREE.Vector3(-0.1 + sway * 0.04, height * 0.17, 0.035),
    new THREE.Vector3(0.075 + twist * 0.04, height * 0.35, -0.055),
    new THREE.Vector3(-0.065 - sway * 0.035, height * 0.53, 0.04),
    new THREE.Vector3(0.085 + sway * 0.04, height * 0.71, -0.035),
    new THREE.Vector3(-0.035 + twist * 0.035, height * 0.87, 0.02),
    new THREE.Vector3(0.01, height, 0),
  ];
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  appendTube(curve, 0.73, new THREE.Color(TREE_BARK_BASE), positions, uvs, colors, indices, 72, 28, seed, 0.012, 1.08);
  return makeGeometry(positions, uvs, colors, indices);
}

export interface TreeBarkMaterialBundle {
  material: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export const ORNAMENTAL_TREE_BARK_COLORS = [
  '#333533',
  '#6E7271',
  '#A5A9A0',
  '#DFD8C9',
  '#F2EFE9',
  '#3D1E16',
  '#7A3524',
  '#A5633C',
  '#C88A55',
  '#DFC3A5',
  '#2E2822',
  '#4A5D3F',
  '#7D8C6D',
  '#A3B178',
  '#8F7E56',
  '#588B4E',
  '#4B797E',
  '#6D4C5D',
  '#B85A3A',
  '#6E4B32',
] as const;

export function getOrnamentalTreeBarkColor(seed: string): typeof ORNAMENTAL_TREE_BARK_COLORS[number] {
  return ORNAMENTAL_TREE_BARK_COLORS[hashSeed(seed) % ORNAMENTAL_TREE_BARK_COLORS.length];
}

export function createTreeBarkMaterial(seed: number): TreeBarkMaterialBundle {
  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.9,
    metalness: 0,
    vertexColors: true,
    side: THREE.DoubleSide,
    transparent: false,
    opacity: 1,
  });
  if (typeof document === 'undefined') return { material, dispose: () => material.dispose() };

  const width = 512;
  const height = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const colorContext = colorCanvas.getContext('2d');
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = width;
  heightCanvas.height = height;
  const heightContext = heightCanvas.getContext('2d');
  const roughnessCanvas = document.createElement('canvas');
  roughnessCanvas.width = width;
  roughnessCanvas.height = height;
  const roughnessContext = roughnessCanvas.getContext('2d');
  if (!colorContext || !heightContext || !roughnessContext) {
    return { material, dispose: () => material.dispose() };
  }

  const random = seedRandom(String(seed));
  const baseGradient = colorContext.createLinearGradient(0, 0, width, 0);
  baseGradient.addColorStop(0, '#c9b394');
  baseGradient.addColorStop(0.25, '#e0cfb0');
  baseGradient.addColorStop(0.54, '#c5ad8b');
  baseGradient.addColorStop(0.78, '#ddc5a1');
  baseGradient.addColorStop(1, '#c2aa88');
  colorContext.fillStyle = baseGradient;
  colorContext.fillRect(0, 0, width, height);

  heightContext.fillStyle = '#808080';
  heightContext.fillRect(0, 0, width, height);
  roughnessContext.fillStyle = '#e5e1d6';
  roughnessContext.fillRect(0, 0, width, height);

  for (let index = 0; index < 150; index += 1) {
    const x = random() * width;
    const drift = 2 + random() * 11;
    const thickness = 1 + random() * 5;
    const dark = random() > 0.45;
    colorContext.beginPath();
    heightContext.beginPath();
    roughnessContext.beginPath();
    colorContext.moveTo(x, 0);
    heightContext.moveTo(x, 0);
    roughnessContext.moveTo(x, 0);
    for (let step = 1; step <= 12; step += 1) {
      const y = (height / 12) * step;
      const offsetX = x + Math.sin(step * 0.55 + x * 0.03) * drift + (random() - 0.5) * 3;
      colorContext.lineTo(offsetX, y);
      heightContext.lineTo(offsetX, y);
      roughnessContext.lineTo(offsetX, y);
    }
    colorContext.strokeStyle = dark ? `rgba(35, 22, 14, ${0.12 + random() * 0.24})` : `rgba(227, 194, 146, ${0.08 + random() * 0.16})`;
    colorContext.lineWidth = thickness;
    colorContext.stroke();
    heightContext.strokeStyle = dark ? `rgba(20, 20, 20, ${0.25 + random() * 0.35})` : `rgba(245, 245, 245, ${0.18 + random() * 0.25})`;
    heightContext.lineWidth = thickness + 1;
    heightContext.stroke();
    roughnessContext.strokeStyle = `rgba(35, 35, 35, ${0.06 + random() * 0.15})`;
    roughnessContext.lineWidth = thickness;
    roughnessContext.stroke();
  }

  for (let index = 0; index < 52; index += 1) {
    const x = random() * width;
    const y = random() * height;
    const crackWidth = 12 + random() * 90;
    const direction = random() > 0.5 ? 1 : -1;
    const startX = x - crackWidth * 0.5;
    const endX = x + crackWidth * 0.5;
    heightContext.beginPath();
    heightContext.moveTo(startX, y);
    heightContext.lineTo(x - crackWidth * 0.1, y + direction * (2 + random() * 7));
    heightContext.lineTo(endX, y + direction * (random() * 3));
    heightContext.strokeStyle = `rgba(25, 25, 25, ${0.35 + random() * 0.3})`;
    heightContext.lineWidth = 1 + random() * 2;
    heightContext.stroke();
    colorContext.beginPath();
    colorContext.moveTo(startX, y);
    colorContext.lineTo(x - crackWidth * 0.1, y + direction * 5);
    colorContext.lineTo(endX, y);
    colorContext.strokeStyle = 'rgba(40, 28, 19, 0.34)';
    colorContext.lineWidth = 1.2;
    colorContext.stroke();
  }

  for (let index = 0; index < 16; index += 1) {
    const x = random() * width;
    const y = random() * height;
    colorContext.save();
    heightContext.save();
    colorContext.translate(x, y);
    heightContext.translate(x, y);
    colorContext.rotate((random() - 0.5) * 0.2);
    heightContext.rotate((random() - 0.5) * 0.2);
    for (let ring = 0; ring < 4; ring += 1) {
      const radius = 3 + ring * (2 + random() * 2);
      colorContext.beginPath();
      colorContext.ellipse(0, 0, radius * 0.75, radius * 1.6, 0, 0, Math.PI * 2);
      colorContext.strokeStyle = `rgba(37, 24, 16, ${0.22 - ring * 0.035})`;
      colorContext.lineWidth = 1;
      colorContext.stroke();
      heightContext.beginPath();
      heightContext.ellipse(0, 0, radius * 0.75, radius * 1.6, 0, 0, Math.PI * 2);
      heightContext.strokeStyle = ring % 2 ? '#707070' : '#a0a0a0';
      heightContext.lineWidth = 1;
      heightContext.stroke();
    }
    colorContext.restore();
    heightContext.restore();
  }

  const heightPixels = heightContext.getImageData(0, 0, width, height);
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = width;
  normalCanvas.height = height;
  const normalContext = normalCanvas.getContext('2d');
  if (!normalContext) return { material, dispose: () => material.dispose() };
  const normalPixels = normalContext.createImageData(width, height);
  const heightAt = (x: number, y: number) => (
    heightPixels.data[(THREE.MathUtils.clamp(y, 0, height - 1) * width + THREE.MathUtils.clamp(x, 0, width - 1)) * 4]
  );
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const dx = (heightAt(x + 1, y) - heightAt(x - 1, y)) / 255 * 2.8;
      const dy = (heightAt(x, y + 1) - heightAt(x, y - 1)) / 255 * 2.8;
      const normalX = -dx;
      const normalY = -dy;
      const normalZ = 1;
      const inverseLength = 1 / Math.sqrt(normalX * normalX + normalY * normalY + normalZ * normalZ);
      normalPixels.data[index] = (normalX * inverseLength * 0.5 + 0.5) * 255;
      normalPixels.data[index + 1] = (normalY * inverseLength * 0.5 + 0.5) * 255;
      normalPixels.data[index + 2] = (normalZ * inverseLength * 0.5 + 0.5) * 255;
      normalPixels.data[index + 3] = 255;
    }
  }
  normalContext.putImageData(normalPixels, 0, 0);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(normalCanvas);
  const bumpMap = new THREE.CanvasTexture(heightCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughnessCanvas);
  [map, normalMap, bumpMap, roughnessMap].forEach((texture) => {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
  });
  material.map = map;
  material.normalMap = normalMap;
  material.normalScale.set(0.55, 0.8);
  material.bumpMap = bumpMap;
  material.bumpScale = 0.018;
  material.roughnessMap = roughnessMap;
  material.roughness = 0.93;
  material.needsUpdate = true;
  return {
    material,
    dispose: () => {
      material.dispose();
      map.dispose();
      normalMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createBranchNetworkGeometry(branches: TreeBranchPlan[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  branches.forEach((branch, branchIndex) => {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(...branch.start),
      new THREE.Vector3(...branch.control),
      new THREE.Vector3(...branch.end),
    );
    const baseColor = new THREE.Color(BARK_COLORS[branch.kind]);
    if (branch.emotion) {
      baseColor.lerp(new THREE.Color(MEMORY_EMOTION_PALETTE[branch.emotion].branch), 0.6);
    }
    appendTube(
      curve,
      branch.radius,
      baseColor,
      positions,
      uvs,
      colors,
      indices,
      branch.kind === 'root' ? 10 : 14,
      branch.kind === 'root' ? 10 : 12,
      branchIndex,
      branch.kind === 'root' ? 0.18 : 0.07,
      branch.kind === 'root' ? 0.82 : 1.12,
    );
  });

  return makeGeometry(positions, uvs, colors, indices);
}

export function createFoliageInstanceMatrices(
  points: TreePoint[],
  seed: string | number,
  sizeMultiplier = 1,
): THREE.Matrix4[] {
  if (!Number.isFinite(sizeMultiplier) || sizeMultiplier <= 0) {
    throw new RangeError('Foliage size multiplier must be a positive finite number.');
  }
  const random = seedRandom(String(seed));
  const dummy = new THREE.Object3D();
  return points.map((point) => {
    dummy.position.set(...point);
    dummy.rotation.set((random() - 0.5) * 1.4, random() * Math.PI * 2, (random() - 0.5) * 1.6);
    const leafSize = (0.095 + random() * 0.075) * sizeMultiplier;
    dummy.scale.set(leafSize * 0.78, leafSize, 0.45);
    dummy.updateMatrix();
    return dummy.matrix.clone();
  });
}

export function createOrnamentalFoliageInstanceMatrices(plan: TreePlan, seed: string): THREE.Matrix4[] {
  const points = [...plan.foliage];
  const random = seedRandom(`${seed}:canopy-fill`);
  plan.branches
    .filter((branch) => branch.kind === 'scaffold')
    .forEach((branch) => {
      const leafCount = branch.id.startsWith('scaffold-main-')
        ? 56
        : branch.id.includes('crown') ? 32 : 22;
      const spread = branch.id.startsWith('scaffold-main-')
        ? 0.46
        : branch.id.includes('crown') ? 0.37 : 0.29;
      for (let index = 0; index < leafCount; index += 1) {
        const t = 0.12 + random() * 0.82;
        const inverse = 1 - t;
        const point: TreePoint = [
          inverse * inverse * branch.start[0] + 2 * inverse * t * branch.control[0] + t * t * branch.end[0],
          inverse * inverse * branch.start[1] + 2 * inverse * t * branch.control[1] + t * t * branch.end[1],
          inverse * inverse * branch.start[2] + 2 * inverse * t * branch.control[2] + t * t * branch.end[2],
        ];
        const angle = random() * Math.PI * 2;
        const radius = Math.sqrt(random()) * spread;
        points.push([
          point[0] + Math.cos(angle) * radius,
          point[1] + (random() - 0.5) * spread,
          point[2] + Math.sin(angle) * radius,
        ]);
      }
    });
  const canopyLayers = 7;
  const leavesPerLayer = 96;
  const canopyRadius = plan.height * 0.38;
  for (let layer = 0; layer < canopyLayers; layer += 1) {
    const progress = 0.34 + layer * 0.085;
    const verticalOffset = (progress - 0.6) / 0.42;
    const layerRadius = canopyRadius * Math.sqrt(Math.max(0.2, 1 - verticalOffset ** 2));
    for (let index = 0; index < leavesPerLayer; index += 1) {
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random()) * layerRadius;
      points.push([
        Math.cos(angle) * radius,
        plan.height * progress + (random() - 0.5) * plan.height * 0.035,
        Math.sin(angle) * radius,
      ]);
    }
  }
  return createFoliageInstanceMatrices(points, `${seed}:ornamental-leaves`, 1.2);
}

export function getOrnamentalTreeTargetHeight(
  functionalTreeHeight: number,
  variation: number,
): number {
  if (!Number.isFinite(functionalTreeHeight) || functionalTreeHeight <= 0
    || !Number.isFinite(variation)) {
    throw new RangeError('Tree height and variation must be finite, and height must be positive.');
  }
  const heightRatio = 0.6 + THREE.MathUtils.clamp(variation, 0, 1) * 0.1;
  return functionalTreeHeight * heightRatio;
}

export function getOrnamentalFoliageLeafBudget(distance: number): number {
  if (!Number.isFinite(distance) || distance < 0) {
    throw new RangeError('Ornamental foliage distance must be a non-negative finite number.');
  }
  if (distance < 120) return 1300;
  if (distance < 260) return 900;
  return 560;
}

export function createTreeVisualBounds(
  plan: TreePlan,
  trunkSeed = 0,
  foliageMatrices = createFoliageInstanceMatrices(plan.foliage, trunkSeed),
): THREE.Box3 {
  const bounds = new THREE.Box3();
  const treeGeometries = [
    createTreeTrunkGeometry(plan.height, trunkSeed),
    createBranchNetworkGeometry(plan.branches),
  ];

  treeGeometries.forEach((geometry) => {
    geometry.computeBoundingBox();
    if (geometry.boundingBox) bounds.union(geometry.boundingBox);
    geometry.dispose();
  });

  const leafGeometry = createLeafShapeGeometry();
  leafGeometry.computeBoundingBox();
  const leafBounds = leafGeometry.boundingBox;
  if (leafBounds) {
    const instanceBounds = new THREE.Box3();
    foliageMatrices.forEach((matrix) => {
      instanceBounds.copy(leafBounds).applyMatrix4(matrix);
      bounds.union(instanceBounds);
    });

    const stemGeometry = createLeafStemGeometry();
    stemGeometry.computeBoundingBox();
    const completeLeafBounds = leafBounds.clone();
    if (stemGeometry.boundingBox) completeLeafBounds.union(stemGeometry.boundingBox);
    const photoBounds = new THREE.Box3();
    const leafMatrix = new THREE.Matrix4();
    const leafPosition = new THREE.Vector3();
    const leafScale = new THREE.Vector3();
    const leafRotation = new THREE.Euler();
    const leafQuaternion = new THREE.Quaternion();
    const addPhotoLeafBounds = (
      node: MemoryLeafPlan,
      position: TreePoint,
      collectionIndex: number,
    ) => {
      const [width, height] = getMemoryLeafWorldSize(collectionIndex > 0);
      leafPosition.set(...position);
      leafRotation.set(...getMemoryLeafRotation(position, node.memory.id, collectionIndex));
      leafQuaternion.setFromEuler(leafRotation);
      leafScale.set(width, height, MEMORY_LEAF_PRESENTATION.primary.depth);
      leafMatrix.compose(leafPosition, leafQuaternion, leafScale);
      photoBounds.copy(completeLeafBounds).applyMatrix4(leafMatrix);
      bounds.union(photoBounds);
    };

    plan.memories.forEach((node) => {
      addPhotoLeafBounds(node, node.position, 0);
      node.collectionLeaves.forEach((position, index) => {
        addPhotoLeafBounds(node, position, index + 1);
      });
    });
    stemGeometry.dispose();
  }
  leafGeometry.dispose();

  return bounds.expandByScalar(0.08);
}

export function createLeafShapeGeometry(lengthSegments = 24, widthSegments = 12): THREE.BufferGeometry {
  if (!Number.isInteger(lengthSegments) || lengthSegments < 1
    || !Number.isInteger(widthSegments) || widthSegments < 1) {
    throw new RangeError('Leaf geometry segment counts must be positive integers.');
  }
  const rowLength = widthSegments + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const faceVertexCount = (lengthSegments + 1) * rowLength;
  const faceIndexCount = lengthSegments * widthSegments * 6;
  const thickness = 0.005;

  for (let face = 0; face < 2; face += 1) {
    const depthOffset = face === 0 ? thickness / 2 : -thickness / 2;
    for (let row = 0; row <= lengthSegments; row += 1) {
      const v = row / lengthSegments;
      const taper = Math.pow(Math.sin(Math.PI * v), 0.82);
      const lobe = 0.86 + 0.14 * Math.sin(Math.PI * v * 2);
      for (let column = 0; column <= widthSegments; column += 1) {
        const u = column / widthSegments;
        const across = u * 2 - 1;
        const halfWidth = 0.48 * taper * lobe;
        const ridge = 0.035 * Math.sin(Math.PI * v) * (1 - 0.72 * Math.abs(across));
        const cupping = -0.012 * across * across * Math.sin(Math.PI * v);
        positions.push(across * halfWidth, v, ridge + cupping + depthOffset);
        uvs.push(face === 0 ? u : 1 - u, v);
      }
    }

    const faceOffset = face * faceVertexCount;
    for (let row = 0; row < lengthSegments; row += 1) {
      for (let column = 0; column < widthSegments; column += 1) {
        const first = faceOffset + row * rowLength + column;
        const right = first + 1;
        const nextRow = first + rowLength;
        const diagonal = nextRow + 1;
        if (face === 0) indices.push(first, right, nextRow, right, diagonal, nextRow);
        else indices.push(first, nextRow, right, right, nextRow, diagonal);
      }
    }
  }

  for (const column of [0, widthSegments]) {
    for (let row = 0; row < lengthSegments; row += 1) {
      const frontA = row * rowLength + column;
      const frontB = (row + 1) * rowLength + column;
      const backA = faceVertexCount + frontA;
      const backB = faceVertexCount + frontB;
      indices.push(frontA, frontB, backB, frontA, backB, backA);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.addGroup(0, faceIndexCount, 0);
  geometry.addGroup(faceIndexCount, faceIndexCount, 1);
  geometry.addGroup(faceIndexCount * 2, indices.length - faceIndexCount * 2, 2);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createLeafVeinGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const appendRibbon = (points: THREE.Vector3[], width: number) => {
    const offset = positions.length / 3;
    points.forEach((point, index) => {
      const previous = points[Math.max(0, index - 1)];
      const next = points[Math.min(points.length - 1, index + 1)];
      const tangent = next.clone().sub(previous).normalize();
      const perpendicular = new THREE.Vector3(-tangent.y, tangent.x, 0).multiplyScalar(width / 2);
      positions.push(
        point.x + perpendicular.x, point.y + perpendicular.y, point.z,
        point.x - perpendicular.x, point.y - perpendicular.y, point.z,
      );
      if (index < points.length - 1) {
        const current = offset + index * 2;
        indices.push(current, current + 1, current + 2, current + 1, current + 3, current + 2);
      }
    });
  };
  const leafSurfaceZ = (v: number, across: number) => (
    0.035 * Math.sin(Math.PI * v) * (1 - 0.72 * Math.abs(across))
      - 0.012 * across * across * Math.sin(Math.PI * v) + 0.006
  );
  const centerLine = Array.from({ length: 19 }, (_, index) => {
    const v = 0.035 + (index / 18) * 0.93;
    return new THREE.Vector3(0, v, leafSurfaceZ(v, 0));
  });
  appendRibbon(centerLine, 0.014);

  for (let vein = 0; vein < 5; vein += 1) {
    const v = 0.22 + vein * 0.12;
    const endV = Math.min(v + 0.1, 0.91);
    const taper = Math.sin(Math.PI * endV);
    const edgeX = 0.43 * taper;
    for (const side of [-1, 1]) {
      const points = [0, 0.5, 1].map((progress) => {
        const currentV = v + (endV - v) * progress;
        const across = side * progress * 0.9;
        return new THREE.Vector3(
          side * edgeX * progress,
          currentV,
          leafSurfaceZ(currentV, across) + 0.002,
        );
      });
      appendRibbon(points, 0.005);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createLeafStemGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(0.008, 0.015, 0.2, 6, 1, false);
  geometry.translate(0, -0.1, 0);
  return geometry;
}

export function createPlaySymbolGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.4, -0.55);
  shape.lineTo(0.55, 0);
  shape.lineTo(-0.4, 0.55);
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

export function createForestTerrainGeometry(seed: string, size = 120, segments = 96): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  const phase = terrainPhase(seed);
  const deep = new THREE.Color('#34483a');
  const moss = new THREE.Color('#586d49');
  const light = new THREE.Color('#788451');
  const color = new THREE.Color();

  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const z = -positions.getY(index);
    const y = terrainElevation(x, z, phase);
    positions.setZ(index, y);

    const variation = THREE.MathUtils.clamp(
      0.48 + Math.sin(x * 0.13 + phase) * Math.cos(z * 0.11 - phase) * 0.2
        + Math.sin((x + z) * 0.31 + phase) * 0.08,
      0,
      1,
    );
    color.copy(deep).lerp(moss, variation);
    const centerFade = THREE.MathUtils.clamp(1 - Math.sqrt(x * x + z * z) / 5, 0, 0.22);
    color.lerp(light, centerFade);
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export const LOW_POLY_TERRAIN_PALETTE = [
  '#416C35',
  '#51843C',
  '#69963F',
  '#7DAA47',
  '#94B84F',
  '#B4C65A',
] as const;
const LOW_POLY_TERRAIN_COLORS = LOW_POLY_TERRAIN_PALETTE.map((color) => new THREE.Color(color));

export function terrainElevation(x: number, z: number, phase = 0): number {
  return rollingTerrainHeight(x, z, phase, 70, 126, 0.94);
}

export function getForestTerrainElevation(seed: string, x: number, z: number): number {
  return terrainElevation(x, z, terrainPhase(seed));
}

export function personalTerrainElevation(x: number, z: number, phase = 0): number {
  return rollingTerrainHeight(x, z, phase, 20, 52, 0.94);
}

function rollingTerrainHeight(
  x: number,
  z: number,
  phase: number,
  clearingStart: number,
  clearingEnd: number,
  amplitude: number,
): number {
  const radius = Math.hypot(x, z);
  const clearance = smoothTerrainRamp((radius - clearingStart) / (clearingEnd - clearingStart));
  const broadHills = Math.sin(x * 0.022 + phase) * Math.cos(z * 0.019 - phase) * 2.65
    + Math.sin((x + z) * 0.013 + phase * 1.35) * 1.85
    + Math.cos((x - z) * 0.018 - phase * 0.8) * 0.9;
  const seededHills = (terrainValueNoise2D(x, z, 0.008, phase) - 0.5) * 3.2
    + (terrainValueNoise2D(x, z, 0.021, phase + 2.7) - 0.5) * 0.9;
  return (broadHills + seededHills) * clearance * amplitude;
}

export function getPersonalForestTerrainElevation(seed: string, x: number, z: number): number {
  return personalTerrainElevation(x, z, terrainPhase(seed));
}

export function createPersonalForestTerrainGeometry(
  seed: string,
  size = 600,
  segments = 256,
  groundElevation: (x: number, z: number) => number = (x, z) => personalTerrainElevation(x, z, terrainPhase(seed)),
  treeShadeZones: readonly { x: number; z: number; radius: number }[] = [],
): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const cells = Math.max(1, Math.floor(segments));
  const side = cells + 1;
  const vertexCount = side * side;
  const step = size / cells;
  const positions = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const indices: number[] = [];
  const phase = terrainPhase(seed);
  const color = new THREE.Color();
  const probeDistance = Math.max(3, step * 0.8);

  for (let row = 0; row <= cells; row += 1) {
    for (let column = 0; column <= cells; column += 1) {
      const index = row * side + column;
      const edgeDistance = Math.min(row, column, cells - row, cells - column);
      const jitterEnvelope = smoothTerrainRamp(edgeDistance / 2);
      const x = (column / cells - 0.5) * size
        + (terrainGridRandom(column, row, phase + 1.1) - 0.5) * step * 0.44 * jitterEnvelope;
      const z = (row / cells - 0.5) * size
        + (terrainGridRandom(column, row, phase + 3.8) - 0.5) * step * 0.44 * jitterEnvelope;
      const height = groundElevation(x, z);
      const positionOffset = index * 3;
      positions[positionOffset] = x;
      positions[positionOffset + 1] = height;
      positions[positionOffset + 2] = z;

      const slopeX = (
        groundElevation(x + probeDistance, z) - groundElevation(x - probeDistance, z)
      ) / (probeDistance * 2);
      const slopeZ = (
        groundElevation(x, z + probeDistance) - groundElevation(x, z - probeDistance)
      ) / (probeDistance * 2);
      const slope = Math.hypot(slopeX, slopeZ);
      const broadNoise = terrainValueNoise2D(x, z, 0.009, phase + 5.2);
      const patchNoise = terrainValueNoise2D(x, z, 0.026, phase + 7.4);
      const elevationTone = THREE.MathUtils.clamp((height + 7) / 15, 0, 1);
      const sunFacing = THREE.MathUtils.clamp(0.52 - slopeX * 0.7 + slopeZ * 0.4, 0, 1);
      const treeShade = treeShadeZones.reduce((strongest, zone) => {
        const distance = Math.hypot(x - zone.x, z - zone.z);
        const shade = 1 - THREE.MathUtils.smoothstep(
          distance,
          zone.radius * 0.55,
          zone.radius * 1.45,
        );
        return Math.max(strongest, shade);
      }, 0);
      const tone = THREE.MathUtils.clamp(
        0.5
          + (broadNoise - 0.5) * 0.78
          + (patchNoise - 0.5) * 0.22
          + (elevationTone - 0.5) * 0.14
          + (sunFacing - 0.5) * 0.12
          - Math.min(slope * 0.2, 0.1)
          - treeShade * 0.24,
        0,
        1,
      );
      const palettePosition = tone * (LOW_POLY_TERRAIN_COLORS.length - 1);
      const lower = Math.floor(palettePosition);
      color.copy(LOW_POLY_TERRAIN_COLORS[lower]).lerp(
        LOW_POLY_TERRAIN_COLORS[Math.min(lower + 1, LOW_POLY_TERRAIN_COLORS.length - 1)],
        palettePosition - lower,
      );
      colors[positionOffset] = color.r;
      colors[positionOffset + 1] = color.g;
      colors[positionOffset + 2] = color.b;
    }
  }

  for (let row = 0; row < cells; row += 1) {
    for (let column = 0; column < cells; column += 1) {
      const topLeft = row * side + column;
      const topRight = topLeft + 1;
      const bottomLeft = topLeft + side;
      const bottomRight = bottomLeft + 1;
      if (terrainGridRandom(column, row, phase + 11.6) > 0.5) {
        indices.push(topLeft, bottomLeft, bottomRight, topLeft, bottomRight, topRight);
      } else {
        indices.push(topLeft, bottomLeft, topRight, topRight, bottomLeft, bottomRight);
      }
    }
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function terrainValueNoise2D(x: number, z: number, frequency: number, phase: number): number {
  const gridX = x * frequency;
  const gridZ = z * frequency;
  const x0 = Math.floor(gridX);
  const z0 = Math.floor(gridZ);
  const xBlend = smoothTerrainRamp(gridX - x0);
  const zBlend = smoothTerrainRamp(gridZ - z0);
  const top = THREE.MathUtils.lerp(
    terrainGridRandom(x0, z0, phase),
    terrainGridRandom(x0 + 1, z0, phase),
    xBlend,
  );
  const bottom = THREE.MathUtils.lerp(
    terrainGridRandom(x0, z0 + 1, phase),
    terrainGridRandom(x0 + 1, z0 + 1, phase),
    xBlend,
  );
  return THREE.MathUtils.lerp(top, bottom, zBlend);
}

function terrainGridRandom(x: number, z: number, phase: number): number {
  const seed = Math.floor(phase * 1_000_000) >>> 0;
  let hash = Math.imul((x | 0) ^ seed, 0x45d9f3b);
  hash = Math.imul(hash ^ ((z | 0) + 0x9e3779b9), 0x45d9f3b);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 0xffffffff;
}

function smoothTerrainRamp(value: number): number {
  const amount = THREE.MathUtils.clamp(value, 0, 1);
  return amount * amount * (3 - 2 * amount);
}

export interface DistantForestTree {
  trunkPosition: TreePoint;
  trunkScale: TreePoint;
  crowns: { position: TreePoint; scale: TreePoint }[];
}

export function createDistantForest(seed: string, count = 24): DistantForestTree[] {
  const random = seedRandom(`${seed}:distant-forest`);
  const phase = terrainPhase(seed);
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 + (random() - 0.5) * 0.16;
    const radius = 23 + random() * 9;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const height = 3.8 + random() * 3.6;
    const crowns = Array.from({ length: 3 }, (_, crownIndex) => ({
      position: [
        x + (random() - 0.5) * 1.5,
        terrainElevation(x, z, phase) + height * (0.66 + crownIndex * 0.12) + (random() - 0.5) * 0.7,
        z + (random() - 0.5) * 1.5,
      ] as TreePoint,
      scale: [
        1.1 + random() * 0.9,
        1.4 + random() * 1.2,
        1.05 + random() * 0.85,
      ] as TreePoint,
    }));
    return {
      trunkPosition: [x, terrainElevation(x, z, phase) + height * 0.34, z],
      trunkScale: [0.16 + random() * 0.12, height * 0.72, 0.16 + random() * 0.12],
      crowns,
    };
  });
}

export function createGroundDetails(seed: string, count = 260): {
  grass: { position: TreePoint; rotation: number; scale: number }[];
  stones: { position: TreePoint; rotation: TreePoint; scale: TreePoint }[];
  flowers: { position: TreePoint; scale: number; color: string }[];
  moss: { position: TreePoint; scale: TreePoint; rotation: number }[];
} {
  const random = seedRandom(seed);
  const grass: { position: TreePoint; rotation: number; scale: number }[] = [];
  const stones: { position: TreePoint; rotation: TreePoint; scale: TreePoint }[] = [];
  const flowers: { position: TreePoint; scale: number; color: string }[] = [];
  const moss: { position: TreePoint; scale: TreePoint; rotation: number }[] = [];
  const phase = terrainPhase(seed);

  for (let index = 0; index < count; index += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 1.6 + Math.sqrt(random()) * 10.5;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    grass.push({
      position: [x, terrainElevation(x, z, phase), z],
      rotation: random() * Math.PI,
      scale: 0.55 + random() * 0.8,
    });
  }
  for (let index = 0; index < 9; index += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 2.2 + random() * 8;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    stones.push({
      position: [x, terrainElevation(x, z, phase), z],
      rotation: [random() * 0.7, random() * Math.PI, random() * 0.5],
      scale: [0.09 + random() * 0.13, 0.06 + random() * 0.08, 0.08 + random() * 0.14],
    });
  }
  for (let index = 0; index < 34; index += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 2 + Math.sqrt(random()) * 8;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    flowers.push({
      position: [x, terrainElevation(x, z, phase), z],
      scale: 0.55 + random() * 0.8,
      color: ['#eac879', '#d98c72', '#d8d6a0'][index % 3],
    });
  }
  for (let index = 0; index < 12; index += 1) {
    const angle = (index / 12) * Math.PI * 2 + random() * 0.25;
    const radius = 0.45 + random() * 1.2;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    moss.push({
      position: [x, terrainElevation(x, z, phase) + 0.025, z],
      scale: [0.42 + random() * 0.42, 0.035 + random() * 0.02, 0.28 + random() * 0.28],
      rotation: angle,
    });
  }
  return { grass, stones, flowers, moss };
}

function seedRandom(seed: string): () => number {
  let state = hashSeed(seed) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(seed: string): number {
  let state = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    state = Math.imul(state ^ seed.charCodeAt(index), 0x01000193);
  }
  return state >>> 0;
}

function terrainPhase(seed: string): number {
  return (hashSeed(seed) % 6283185) / 1_000_000;
}
