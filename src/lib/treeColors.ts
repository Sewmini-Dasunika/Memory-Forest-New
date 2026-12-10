import type { Emotion } from '@/types/memory';

export const MEMORY_EMOTION_PALETTE: Record<Emotion, { leaf: string; branch: string }> = {
  Normal: { leaf: '#56854B', branch: '#827053' },
  Happy: { leaf: '#E5B83B', branch: '#AD8B42' },
  Sad: { leaf: '#568FC7', branch: '#536D86' },
  Special: { leaf: '#B28AD9', branch: '#9172A6' },
};

export const TREE_BARK_BASE = '#765238';
