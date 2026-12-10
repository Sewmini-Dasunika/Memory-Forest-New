import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen, waitFor } from '@testing-library/react';

const storage = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  createSignedUrl: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: {
      from: () => storage,
    },
  },
}));

import {
  getSignedMemoryMediaUrl,
  isPersistentMediaPath,
  MAX_IMAGE_SIZE_BYTES,
  uploadMemoryMedia,
  validateMediaContent,
  validateMediaFile,
} from '@/lib/memoryMedia';
import { MemoryMedia } from '@/components/MemoryMedia';

const validPng = () => new File([
  new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]),
], 'memory.png', { type: 'image/png' });

describe('memory media validation and storage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storage.upload.mockResolvedValue({ error: null });
    storage.createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed.example/media' }, error: null });
  });

  it('accepts supported formats and rejects mismatched or oversized files', () => {
    expect(validateMediaFile(validPng()).valid).toBe(true);
    expect(validateMediaFile(new File(['x'], 'image.jpg', { type: 'image/png' })).valid).toBe(false);
    expect(validateMediaFile(new File([
      new Uint8Array(MAX_IMAGE_SIZE_BYTES + 1),
    ], 'large.png', { type: 'image/png' })).valid).toBe(false);
  });

  it('checks file signatures before upload and stores persistent owner-scoped paths', async () => {
    const invalid = new File(['not a png'], 'spoofed.png', { type: 'image/png' });
    await expect(validateMediaContent(invalid)).resolves.toMatchObject({ valid: false });
    await expect(uploadMemoryMedia('owner-id', 'memory-id', invalid)).rejects.toThrow('valid image/png data');
    expect(storage.upload).not.toHaveBeenCalled();

    const path = await uploadMemoryMedia('owner-id', 'memory-id', validPng());
    expect(path).toMatch(/^owner-id\/memory-id\/[0-9a-f-]+\.png$/i);
    expect(storage.upload).toHaveBeenCalledWith(path, expect.any(File), expect.objectContaining({
      contentType: 'image/png',
      upsert: false,
    }));
    expect(isPersistentMediaPath(path)).toBe(true);
    expect(isPersistentMediaPath('blob:http://localhost/old')).toBe(false);
  });

  it('generates and reuses a signed URL for persistent private media', async () => {
    const path = `owner-id/memory-id/${crypto.randomUUID()}.png`;
    await expect(getSignedMemoryMediaUrl(path)).resolves.toBe('https://signed.example/media');
    await expect(getSignedMemoryMediaUrl(path)).resolves.toBe('https://signed.example/media');
    expect(storage.createSignedUrl).toHaveBeenCalledTimes(1);
  });

  it('shows a recovery-safe placeholder for expired legacy blob URLs', async () => {
    render(<MemoryMedia path="blob:http://localhost/expired" alt="Old memory" />);
    await waitFor(() => expect(screen.getByText('Memory media unavailable')).toBeInTheDocument());
    expect(screen.getByText('The original file cannot be recovered')).toBeInTheDocument();
    expect(storage.createSignedUrl).not.toHaveBeenCalled();
  });

  it('restricts private bucket reads to owners or approved tagged recipients', () => {
    const migration = fs.readFileSync(
      path.resolve(__dirname, '../../supabase/migrations/20261201000002_private_memory_media_storage.sql'),
      'utf8',
    );
    expect(migration).toContain('ON storage.objects AS RESTRICTIVE FOR SELECT');
    expect(migration).toContain("mt.status = 'approved'");
    expect(migration).toContain("mt.user_id <> m.user_id");
    expect(migration).not.toMatch(/mt\.status\s*=\s*'(pending|rejected)'/);
  });
});
