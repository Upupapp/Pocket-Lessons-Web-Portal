import { describe, expect, it } from 'vitest';
import { pictureFactor, pictureRatio, withLook } from './picture-look';

describe("a photo's size and shape", () => {
  it('keeps only what differs from the normal look', () => {
    expect(withLook(undefined, { size: 'large' })).toEqual({ size: 'large' });
    expect(withLook({ size: 'large' }, { shape: 'tall' })).toEqual({ size: 'large', shape: 'tall' });
    expect(withLook({ size: 'large' }, { size: '' })).toBeUndefined();
  });
  it('gives the phone its height and its frame', () => {
    expect([undefined, { size: 'small' as const }, { size: 'large' as const }].map(pictureFactor)).toEqual([1, 0.65, 1.55]);
    expect(pictureRatio(undefined)).toBeNull();
    expect(pictureRatio({ shape: 'tall' })).toBe(0.75);
  });
});
