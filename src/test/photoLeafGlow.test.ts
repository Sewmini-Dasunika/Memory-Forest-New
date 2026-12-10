import { describe, expect, it } from 'vitest';
import { getPhotoLeafGlowColor } from '@/lib/photoLeafGlow';

describe('photo leaf glow colors', () => {
  it('uses soft tints for photo categories and a natural fallback', () => {
    expect(getPhotoLeafGlowColor({
      eventName: 'Anniversary',
      description: 'A portrait together',
    })).toBe('#D995A8');
    expect(getPhotoLeafGlowColor({
      eventName: 'Family reunion',
      description: 'Summer gathering',
    })).toBe('#D2AD69');
    expect(getPhotoLeafGlowColor({
      eventName: 'Birthday party',
      description: 'Friends celebrating',
    })).toBe('#D99664');
    expect(getPhotoLeafGlowColor({
      eventName: 'Beach trip',
      description: 'A sunny day by the ocean',
    })).toBe('#7FB7C7');
    expect(getPhotoLeafGlowColor({
      eventName: 'Hiking',
      description: 'Outdoor adventure with friends',
    })).toBe('#86B995');
    expect(getPhotoLeafGlowColor({
      eventName: undefined,
      description: 'A quiet afternoon',
    })).toBe('#A8B77A');
  });
});
