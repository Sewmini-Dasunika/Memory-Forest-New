import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMediaDraft } from '@/hooks/useMediaDraft';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useMediaDraft', () => {
  it('accepts more than eight media files for a collection', async () => {
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:preview'),
      revokeObjectURL: vi.fn(),
    });
    const files = Array.from({ length: 9 }, (_, index) => new File([
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]),
    ], `memory-${index}.png`, { type: 'image/png' }));
    const { result } = renderHook(() => useMediaDraft());

    await act(async () => {
      await expect(result.current.addFiles(files)).resolves.toBe(true);
    });

    expect(result.current.files).toHaveLength(9);
    expect(result.current.error).toBe('');
  });
});
