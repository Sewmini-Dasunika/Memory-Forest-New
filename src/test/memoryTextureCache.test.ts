import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { acquireMemoryTexture, releaseMemoryTexture } from '@/lib/memoryTextureCache';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('authorized memory texture cache', () => {
  it('shares an image texture between leaves and disposes it after the last release', async () => {
    const texture = new THREE.Texture();
    const loadTexture = vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockResolvedValue(texture);
    const disposeTexture = vi.spyOn(texture, 'dispose');
    const signedUrl = `https://private.example/${crypto.randomUUID()}`;

    const first = await acquireMemoryTexture(signedUrl);
    const second = await acquireMemoryTexture(signedUrl);

    expect(first).toBe(texture);
    expect(second).toBe(texture);
    expect(loadTexture).toHaveBeenCalledTimes(1);
    expect(texture.colorSpace).toBe(THREE.SRGBColorSpace);

    releaseMemoryTexture(signedUrl);
    expect(disposeTexture).not.toHaveBeenCalled();
    releaseMemoryTexture(signedUrl);
    expect(disposeTexture).toHaveBeenCalledTimes(1);
  });
});
