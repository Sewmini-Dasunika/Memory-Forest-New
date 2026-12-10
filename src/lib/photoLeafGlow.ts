import type { Memory } from '@/types/memory';

const PHOTO_GLOW_COLORS = {
  romantic: '#D995A8',
  family: '#D2AD69',
  friends: '#86B995',
  travel: '#7FB7C7',
  celebration: '#D99664',
  natural: '#A8B77A',
} as const;

export function getPhotoLeafGlowColor(memory: Pick<Memory, 'description' | 'eventName'>): string {
  const photoContext = `${memory.eventName ?? ''} ${memory.description}`.toLowerCase();

  if (/\b(romantic|couple|love|wedding|anniversary|date night|portrait)\b/.test(photoContext)) {
    return PHOTO_GLOW_COLORS.romantic;
  }
  if (/\b(family|parent|grandparent|sibling|reunion)\b/.test(photoContext)) {
    return PHOTO_GLOW_COLORS.family;
  }
  if (/\b(celebrat\w*|birthday|festival|festive|party|graduation)\b/.test(photoContext)) {
    return PHOTO_GLOW_COLORS.celebration;
  }
  if (/\b(travel|trip|beach|ocean|sea|sky|vacation|holiday)\b/.test(photoContext)) {
    return PHOTO_GLOW_COLORS.travel;
  }
  if (/\b(friend|friends|outdoor|hiking|camping|picnic|park)\b/.test(photoContext)) {
    return PHOTO_GLOW_COLORS.friends;
  }

  return PHOTO_GLOW_COLORS.natural;
}
