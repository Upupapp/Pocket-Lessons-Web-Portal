import { PictureLook } from './models';

/**
 * A page's photo on the child's phone (AHA, 16 Dec 2026: "Add more options for photo size and orientation"): how big it
 * is, and the shape it is cut to. Not set: the normal size with the whole photo showing. The same numbers as the phone
 * (lib/data/play_lesson.dart).
 */
export const PICTURE_SIZES: { key: NonNullable<PictureLook['size']> | ''; label: string }[] = [
  { key: 'small', label: 'Small' },
  { key: '', label: 'Normal' },
  { key: 'large', label: 'Large' },
];

export const PICTURE_SHAPES: { key: NonNullable<PictureLook['shape']> | ''; label: string }[] = [
  { key: '', label: 'Whole photo' },
  { key: 'wide', label: 'Landscape' },
  { key: 'square', label: 'Square' },
  { key: 'tall', label: 'Portrait' },
];

/** How many times the normal height. */
export function pictureFactor(look: PictureLook | undefined): number {
  return look?.size === 'small' ? 0.65 : look?.size === 'large' ? 1.55 : 1;
}

/** Width to height of the shape the photo is cut to; null when the whole photo shows. */
export function pictureRatio(look: PictureLook | undefined): number | null {
  return look?.shape === 'wide' ? 1.5 : look?.shape === 'square' ? 1 : look?.shape === 'tall' ? 0.75 : null;
}

/** The look after one change; undefined when it is the normal size with the whole photo. */
export function withLook(look: PictureLook | undefined, change: { size?: string; shape?: string }): PictureLook | undefined {
  const size = (change.size ?? look?.size ?? '') as PictureLook['size'] | '';
  const shape = (change.shape ?? look?.shape ?? '') as PictureLook['shape'] | '';
  return size || shape ? { ...(size ? { size } : {}), ...(shape ? { shape } : {}) } : undefined;
}
