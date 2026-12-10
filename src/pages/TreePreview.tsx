import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { MemoryTree3D } from '@/components/MemoryTree3D';
import { SocialForest3D, type ForestCameraRequest, type ForestTreeData } from '@/components/SocialForest3D';
import type { Emotion, Memory } from '@/types/memory';
import {
  createCategorizedForestLayout,
  mapRelationshipPreferences,
  type RelationshipCategory,
} from '@/lib/relationshipCategories';
import type { LightingMode } from '@/components/TreeEffects';

const sampleColors: Record<Emotion, { sky: string; ground: string; sun: string }> = {
  Normal: { sky: '#b8d5d0', ground: '#486f52', sun: '#f5e1a0' },
  Happy: { sky: '#f3bb75', ground: '#6b8050', sun: '#fff2aa' },
  Sad: { sky: '#718ba7', ground: '#566d78', sun: '#d8e6ee' },
  Special: { sky: '#b7a3d3', ground: '#5d667f', sun: '#f7d8f4' },
};

function createSampleTexture(emotion: Emotion): string {
  const colors = sampleColors[emotion];
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="384" height="512" viewBox="0 0 384 512">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stop-color="${colors.sky}"/>
          <stop offset="1" stop-color="#f0d7b1"/>
        </linearGradient>
        <linearGradient id="hill" x2="0" y2="1">
          <stop stop-color="${colors.ground}"/>
          <stop offset="1" stop-color="#293f36"/>
        </linearGradient>
      </defs>
      <rect width="384" height="512" fill="url(#sky)"/>
      <circle cx="277" cy="142" r="52" fill="${colors.sun}" opacity=".9"/>
      <path d="M0 315 91 217l62 65 77-100 154 143v187H0Z" fill="#627f78" opacity=".8"/>
      <path d="m0 358 98-74 85 61 74-93 127 95v165H0Z" fill="url(#hill)"/>
      <path d="M0 420q88-48 176 0t208-3v95H0Z" fill="#344b3b"/>
      <path d="M55 386q37-116 56-153 25 48 32 153m111 8q28-94 44-130 21 41 29 130" fill="none" stroke="#293d32" stroke-width="15" stroke-linecap="round"/>
      <path d="M43 300q68-71 133 1-65 61-133-1Zm159-28q60-70 119 2-59 61-119-2Z" fill="${colors.ground}" opacity=".9"/>
      <g fill="#fff" opacity=".32">
        <circle cx="56" cy="100" r="2"/><circle cx="101" cy="150" r="3"/>
        <circle cx="202" cy="78" r="2"/><circle cx="338" cy="205" r="2"/>
      </g>
    </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const previewMemories: Memory[] = ([
  ['preview-normal', 'Normal', 'A quiet walk beneath the old trees', '2022-04-17', 'Spring walk'],
  ['preview-happy', 'Happy', 'A golden afternoon with everyone together', '2023-07-08', 'Summer gathering'],
  ['preview-sad', 'Sad', 'A gentle goodbye and a grateful heart', '2024-10-12', 'A farewell'],
  ['preview-special', 'Special', 'The night the whole sky seemed to shine', '2025-02-22', 'A special night'],
] as const).map(([id, emotion, description, memoryDate, eventName]) => {
  const imageUrl = createSampleTexture(emotion);
  return {
    id,
    ownerId: 'preview-owner',
    imageUrl,
    imageUrls: [imageUrl],
    isCollection: false,
    description,
    emotion,
    timestamp: new Date(`${memoryDate}T12:00:00`),
    memoryDate,
    eventName,
  };
});

const syntheticFriends = mapRelationshipPreferences([
  { id: 'preview-family-friend', name: 'Riley (synthetic)' },
  { id: 'preview-school-friend', name: 'Jordan (synthetic)' },
  { id: 'preview-colleague', name: 'Casey (synthetic)' },
], [
  { user_id: 'preview-owner', friend_id: 'preview-family-friend', category: 'family_member', nickname: 'Riley' },
  { user_id: 'preview-owner', friend_id: 'preview-school-friend', category: 'school_friend', nickname: null },
  { user_id: 'preview-owner', friend_id: 'preview-colleague', category: 'colleague', nickname: null },
]);

const syntheticSharedMemory: Memory = {
  ...previewMemories[1],
  id: 'preview-shared-memory',
  ownerId: 'preview-family-friend',
  description: 'A synthetic memory shared with Riley',
};

const syntheticForestLayout = createCategorizedForestLayout('preview-owner', syntheticFriends);
const syntheticForestTrees: ForestTreeData[] = syntheticForestLayout.positions.map((position) => {
  const friend = syntheticFriends.find((item) => item.id === position.id);
  const memories = position.isSelf
    ? previewMemories
    : position.id === 'preview-family-friend' ? [syntheticSharedMemory] : [];
  return {
    ...position,
    name: position.isSelf ? 'Your synthetic tree' : friend?.nickname || friend?.name || 'Forest friend',
    memories,
    sharedCount: position.id === 'preview-family-friend' ? 1 : 0,
    pendingCount: 0,
    category: position.category as RelationshipCategory | null,
    emotionCounts: { Happy: memories.filter((memory) => memory.emotion === 'Happy').length, Sad: 0, Normal: 0, Special: 0 },
  };
});

export default function TreePreview() {
  const [selectedMemory, setSelectedMemory] = useState<Memory | null>(null);
  const [previewView, setPreviewView] = useState<'personal' | 'social'>('personal');
  const [lightingMode, setLightingMode] = useState<LightingMode>('day');
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<RelationshipCategory | null>(null);
  const [cameraRequest, setCameraRequest] = useState<ForestCameraRequest>({ type: 'fit', version: 0 });

  const requestCamera = useCallback((request: Omit<ForestCameraRequest, 'version'>) => {
    setCameraRequest((previous) => ({ ...request, version: previous.version + 1 }));
  }, []);

  const selectTree = useCallback((treeId: string) => {
    if (!treeId) {
      setSelectedFriendId(null);
      setSelectedCategory(null);
      requestCamera({ type: 'fit' });
    } else if (treeId === 'preview-owner') {
      setSelectedFriendId(null);
      setSelectedCategory(null);
      requestCamera({ type: 'focus', treeId });
    } else {
      const friend = syntheticFriends.find((item) => item.id === treeId);
      setSelectedFriendId(treeId);
      setSelectedCategory(friend?.category || null);
      requestCamera({ type: 'focus', treeId });
    }
  }, [requestCamera]);

  const selectGrove = useCallback((category: RelationshipCategory | null) => {
    setSelectedFriendId(null);
    setSelectedCategory(category);
    requestCamera(category ? { type: 'focus-grove', category } : { type: 'fit' });
  }, [requestCamera]);

  useEffect(() => {
    if (!selectedMemory) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedMemory(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedMemory]);

  return (
    <main className="relative h-[100dvh] min-h-[560px] overflow-hidden bg-[#17283a]">
      {previewView === 'personal' ? (
        <MemoryTree3D
          memories={previewMemories}
          seed="local-tree-preview"
          recentMemoryId="preview-special"
          localPreviewTextures
          isModalOpen={Boolean(selectedMemory)}
          onLeafClick={setSelectedMemory}
        />
      ) : (
        <SocialForest3D
          trees={syntheticForestTrees}
          friends={syntheticFriends.map((friend) => ({ id: friend.id, name: friend.nickname || friend.name }))}
          groves={syntheticForestLayout.groves}
          selectedFriendId={selectedFriendId}
          selectedCategory={selectedCategory}
          cameraRequest={cameraRequest}
          onTreeSelect={selectTree}
          onGroveSelect={selectGrove}
          onCameraRequest={requestCamera}
          onMemoryClick={setSelectedMemory}
          userId="preview-owner"
          seed="local-social-forest-preview"
          recentMemoryId="preview-special"
          isModalOpen={Boolean(selectedMemory)}
          lightingMode={lightingMode}
          onLightingModeChange={setLightingMode}
          visualSeason="Natural"
          userAge={20}
          localPreviewTextures
        />
      )}

      <div className="absolute left-3 top-3 z-30 flex rounded-xl border border-white/15 bg-slate-950/75 p-1 text-amber-50 shadow-lg backdrop-blur-md">
        <button
          type="button"
          aria-pressed={previewView === 'personal'}
          onClick={() => setPreviewView('personal')}
          className={`rounded-lg px-3 py-1.5 text-xs ${previewView === 'personal' ? 'bg-emerald-100/20 text-emerald-100' : 'text-amber-50/70'}`}
        >
          Personal Tree
        </button>
        <button
          type="button"
          aria-pressed={previewView === 'social'}
          onClick={() => setPreviewView('social')}
          className={`rounded-lg px-3 py-1.5 text-xs ${previewView === 'social' ? 'bg-emerald-100/20 text-emerald-100' : 'text-amber-50/70'}`}
        >
          Synthetic Social Forest
        </button>
      </div>

      <div className="pointer-events-none absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full border border-white/15 bg-slate-950/65 px-4 py-2 text-center text-xs text-amber-50 shadow-lg backdrop-blur-md">
        Development-only preview · synthetic trees, categories and memories · no database records
      </div>

      {selectedMemory && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="preview-memory-title"
            className="relative z-[80] grid max-h-[90vh] w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-slate-950 text-amber-50 shadow-2xl md:grid-cols-[1.1fr_0.9fr]"
          >
            <img
              src={selectedMemory.imageUrl}
              alt="Local synthetic landscape sample"
              className="h-full min-h-64 max-h-[45vh] w-full object-cover md:max-h-[70vh]"
            />
            <div className="flex flex-col justify-center gap-3 p-6">
              <button
                type="button"
                aria-label="Close preview memory"
                onClick={() => setSelectedMemory(null)}
                className="absolute right-3 top-3 rounded-full border border-white/20 bg-black/60 p-2 text-white hover:bg-black/80"
              >
                <X className="h-4 w-4" />
              </button>
              <p className="text-xs uppercase tracking-[0.2em] text-amber-200/75">{selectedMemory.emotion} · {selectedMemory.eventName}</p>
              <h1 id="preview-memory-title" className="font-display text-2xl">{selectedMemory.description}</h1>
              <p className="text-sm text-white/65">{selectedMemory.memoryDate} · Local preview texture</p>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
