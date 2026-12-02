import * as THREE from 'three';

interface CachedTexture {
  references: number;
  texture: THREE.Texture | null;
  promise: Promise<THREE.Texture>;
}

const textureCache = new Map<string, CachedTexture>();
const MAX_TREE_TEXTURE_DIMENSION = 512;

async function downsampleTexture(texture: THREE.Texture): Promise<void> {
  const image = texture.image as { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number } | null;
  const width = image?.naturalWidth || image?.width || 0;
  const height = image?.naturalHeight || image?.height || 0;
  if (
    !image
    || !width
    || !height
    || Math.max(width, height) <= MAX_TREE_TEXTURE_DIMENSION
    || typeof createImageBitmap !== 'function'
  ) return;

  const scale = MAX_TREE_TEXTURE_DIMENSION / Math.max(width, height);
  texture.image = await createImageBitmap(texture.image as ImageBitmapSource, {
    resizeWidth: Math.max(1, Math.round(width * scale)),
    resizeHeight: Math.max(1, Math.round(height * scale)),
    resizeQuality: 'high',
  });
  texture.needsUpdate = true;
}

function disposeTexture(texture: THREE.Texture): void {
  texture.dispose();
  const image = texture.image as { close?: () => void } | null;
  image?.close?.();
}

export async function acquireMemoryTexture(url: string): Promise<THREE.Texture> {
  let cached = textureCache.get(url);
  if (!cached) {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    cached = {
      references: 0,
      texture: null,
      promise: Promise.resolve().then(async () => {
        const texture = await loader.loadAsync(url);
        await downsampleTexture(texture);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.anisotropy = 4;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;
        const entry = textureCache.get(url);
        if (entry) {
          entry.texture = texture;
          if (entry.references === 0) {
            disposeTexture(texture);
            textureCache.delete(url);
          }
        } else {
          disposeTexture(texture);
        }
        return texture;
      }).catch((error: unknown) => {
        textureCache.delete(url);
        throw error;
      }),
    };
    textureCache.set(url, cached);
  }

  cached.references += 1;
  try {
    return await cached.promise;
  } catch (error) {
    releaseMemoryTexture(url);
    throw error;
  }
}

export function releaseMemoryTexture(url: string): void {
  const cached = textureCache.get(url);
  if (!cached) return;
  cached.references = Math.max(0, cached.references - 1);
  if (cached.references === 0 && cached.texture) {
    disposeTexture(cached.texture);
    textureCache.delete(url);
  }
}
