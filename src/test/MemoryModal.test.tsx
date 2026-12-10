import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Memory } from '@/types/memory';

const draftMocks = vi.hoisted(() => ({
  clearFiles: vi.fn(),
  addFiles: vi.fn(),
  removeFile: vi.fn(),
}));

vi.mock('@/hooks/useMediaDraft', () => ({
  useMediaDraft: () => ({
    files: [],
    error: '',
    clearFiles: draftMocks.clearFiles,
    addFiles: draftMocks.addFiles,
    removeFile: draftMocks.removeFile,
  }),
}));

vi.mock('@/components/MemoryMedia', () => ({
  MemoryMedia: ({ path }: { path: string }) => <div data-testid="memory-media" data-path={path} />,
}));

import { MemoryModal } from '@/components/MemoryModal';

const memory = (overrides: Partial<Memory> = {}): Memory => ({
  id: 'memory-1',
  imageUrl: 'owner-id/memory-1/file.png',
  imageUrls: ['owner-id/memory-1/file.png', 'owner-id/memory-1/second.png'],
  isCollection: true,
  description: 'A special day',
  emotion: 'Happy',
  timestamp: new Date('2026-01-01T00:00:00Z'),
  memoryDate: '2026-01-01',
  isOwner: true,
  isTagged: false,
  ...overrides,
});

describe('MemoryModal ownership and editing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not offer edit or delete actions for a shared memory', () => {
    render(<MemoryModal
      memory={memory({ isOwner: false, isTagged: true })}
      onClose={vi.fn()}
      onUpdate={vi.fn()}
      onDelete={vi.fn()}
    />);

    expect(screen.queryByRole('button', { name: 'Edit memory' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete memory' })).not.toBeInTheDocument();
  });

  it('lets an approved recipient explicitly add a shared memory to their tree', async () => {
    const onPlacementChange = vi.fn().mockResolvedValue(true);
    const sharedMemory = memory({ isOwner: false, isTagged: true, ownerName: 'Alex' });
    const { rerender } = render(
      <MemoryModal
        memory={sharedMemory}
        onClose={vi.fn()}
        isPlaced={false}
        onPlacementChange={onPlacementChange}
      />,
    );

    expect(screen.getByText('Shared by Alex')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add to My Tree' }));
    await waitFor(() => expect(onPlacementChange).toHaveBeenCalledWith('memory-1', true));

    rerender(
      <MemoryModal
        memory={sharedMemory}
        onClose={vi.fn()}
        isPlaced
        onPlacementChange={onPlacementChange}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove from My Tree' }));
    await waitFor(() => expect(onPlacementChange).toHaveBeenLastCalledWith('memory-1', false));
  });

  it('resets the carousel index when the selected memory changes', async () => {
    const { rerender } = render(<MemoryModal memory={memory()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next media' }));
    expect(screen.getByText('2 / 2')).toBeInTheDocument();

    rerender(<MemoryModal memory={memory({ id: 'memory-2' })} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('1 / 2')).toBeInTheDocument());
  });

  it('keeps every uploaded collection photo available in the gallery beyond the five tree leaves', async () => {
    const imageUrls = Array.from({ length: 71 }, (_, index) => `owner-id/memory-1/photo-${index}.png`);
    render(<MemoryModal memory={memory({ imageUrl: imageUrls[0], imageUrls })} onClose={vi.fn()} />);

    expect(screen.getByText('1 / 71')).toBeInTheDocument();
    expect(screen.getByTestId('memory-media')).toHaveAttribute('data-path', imageUrls[0]);
    for (let index = 1; index < imageUrls.length; index += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Next media' }));
    }

    expect(screen.getByText('71 / 71')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('memory-media'))
      .toHaveAttribute('data-path', imageUrls[imageUrls.length - 1]));
  });

  it('submits metadata edits without closing the modal', async () => {
    const onUpdate = vi.fn().mockResolvedValue(true);
    const onClose = vi.fn();
    render(<MemoryModal memory={memory()} onClose={onClose} onUpdate={onUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit memory' }));
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Edited memory' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(
      'memory-1',
      expect.objectContaining({ description: 'Edited memory' }),
      expect.any(Function),
    ));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('requires confirmation before requesting owner deletion', async () => {
    const onDelete = vi.fn().mockResolvedValue(true);
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<MemoryModal memory={memory()} onClose={vi.fn()} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete memory' }));

    expect(window.confirm).toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('renders above the scene in a dialog portal and closes with Escape', async () => {
    const onClose = vi.fn();
    render(<MemoryModal memory={memory()} onClose={onClose} />);

    const dialog = screen.getByRole('dialog', { name: 'Memory details' });
    expect(dialog.parentElement?.parentElement).toBe(document.body);
    expect(dialog.className).toContain('z-[80]');

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
