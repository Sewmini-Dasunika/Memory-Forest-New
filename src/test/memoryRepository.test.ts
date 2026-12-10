import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  update: vi.fn(),
  from: vi.fn(),
  storageRemove: vi.fn(),
  uploadMemoryMedia: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: mocks.from,
  },
}));

vi.mock('@/lib/memoryMedia', () => ({
  uploadMemoryMedia: mocks.uploadMemoryMedia,
  removeMemoryMedia: mocks.storageRemove,
}));

import {
  createMemoryWithMedia,
  deleteMemoryForOwner,
  updateMemoryWithMedia,
} from '@/lib/memoryRepository';

const ownerId = 'owner-id';
const memoryId = 'memory-id';
const oldPath = `${ownerId}/${memoryId}/old.png`;
const currentPath = `${ownerId}/${memoryId}/current.png`;
const savedMemory = {
  id: memoryId,
  user_id: ownerId,
  image_url: currentPath,
  image_urls: [currentPath],
  is_collection: false,
  description: 'Updated memory',
  emotion: 'Happy',
  memory_date: '2026-01-01',
  event_name: 'Graduation',
  connections: [],
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const noProgress = vi.fn();

describe('memory CRUD persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.storageRemove.mockResolvedValue(undefined);
    mocks.from.mockImplementation(() => ({
      insert: mocks.insert,
      update: mocks.update,
    }));
  });

  it('uploads persistent paths before insert and removes them if memory insert fails', async () => {
    mocks.uploadMemoryMedia.mockResolvedValue(currentPath);
    mocks.insert.mockReturnValue({
      select: () => ({
        single: async () => ({ data: null, error: { message: 'insert denied' } }),
      }),
    });

    await expect(createMemoryWithMedia(ownerId, memoryId, {
      mediaFiles: [new File(['content'], 'memory.png', { type: 'image/png' })],
      isCollection: false,
      description: 'Memory',
      emotion: 'Happy',
      memoryDate: '2026-01-01',
      eventName: '',
    }, noProgress)).rejects.toThrow('insert denied');

    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      image_url: currentPath,
      image_urls: [currentPath],
      event_name: null,
    }));
    expect(mocks.storageRemove).toHaveBeenCalledWith([currentPath]);
  });

  it('updates only the owner-scoped row and removes old media after a successful update', async () => {
    const eqOwner = vi.fn(() => ({
      select: () => ({ single: async () => ({ data: savedMemory, error: null }) }),
    }));
    const eqId = vi.fn(() => ({ eq: eqOwner }));
    mocks.update.mockReturnValue({ eq: eqId });

    const result = await updateMemoryWithMedia(ownerId, memoryId, [oldPath], {
      mediaFiles: [],
      mediaPaths: [currentPath],
      isCollection: false,
      description: 'Updated memory',
      emotion: 'Happy',
      memoryDate: '2026-01-01',
      eventName: 'Graduation',
    }, noProgress);

    expect(eqId).toHaveBeenCalledWith('id', memoryId);
    expect(eqOwner).toHaveBeenCalledWith('user_id', ownerId);
    expect(mocks.storageRemove).toHaveBeenCalledWith([oldPath]);
    expect(result.memory).toEqual(savedMemory);
  });

  it('does not remove old media when the database update fails', async () => {
    const eqOwner = vi.fn(() => ({
      select: () => ({ single: async () => ({ data: null, error: { message: 'RLS denied' } }) }),
    }));
    mocks.update.mockReturnValue({ eq: vi.fn(() => ({ eq: eqOwner })) });
    mocks.uploadMemoryMedia.mockResolvedValue(currentPath);

    await expect(updateMemoryWithMedia(ownerId, memoryId, [oldPath], {
      mediaFiles: [new File(['content'], 'new.png', { type: 'image/png' })],
      mediaPaths: [oldPath],
      isCollection: true,
      description: 'Updated memory',
      emotion: 'Happy',
      memoryDate: '2026-01-01',
      eventName: '',
    }, noProgress)).rejects.toThrow('RLS denied');
    expect(mocks.storageRemove).toHaveBeenCalledWith([currentPath]);
  });

  it('deletes only an owner-scoped memory and preserves storage when deletion fails', async () => {
    const deleteQuery = {
      eq: vi.fn().mockReturnThis(),
      select: vi.fn(() => ({ maybeSingle: async () => ({ data: null, error: null }) })),
    };
    mocks.from.mockReturnValueOnce({ delete: () => deleteQuery });

    await expect(deleteMemoryForOwner(ownerId, memoryId, [oldPath])).rejects.toThrow('do not own');
    expect(deleteQuery.eq).toHaveBeenNthCalledWith(1, 'id', memoryId);
    expect(deleteQuery.eq).toHaveBeenNthCalledWith(2, 'user_id', ownerId);
    expect(mocks.storageRemove).not.toHaveBeenCalled();
  });
});
