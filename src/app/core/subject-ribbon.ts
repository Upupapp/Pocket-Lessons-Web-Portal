import { BlockType } from './models';
import { SubjectKey } from './subjects';

/**
 * The lesson tools each subject needs (AHA, 16 Dec 2026: "Can each subject have its own ribbon banner options? For
 * example, when creating an Alphabasa lesson, the Math activities could be hidden to keep the interface less
 * cluttered"). The reading subjects hide the Math tools, Math hides the reading activities, every other subject shows
 * everything. The teacher can always bring the hidden ones back ("+ Math tools").
 */
export type Guide = 'numeracy' | 'literacy' | 'other';

export interface SubjectTools {
  /** The activity guides on the Activities tab. */
  guides: Guide[];
  /** The one that opens first. */
  first: Guide;
  /** The number activities under Other Practice. */
  numbers: boolean;
  /** Content of the Insert tab left out. */
  hiddenBlocks: BlockType[];
  /** What this subject leaves out, by name; empty when nothing. */
  hidden: '' | 'Math' | 'Reading';
}

const READING: SubjectKey[] = ['alpabasa', 'pagbasa', 'english'];

export function subjectTools(subject: SubjectKey | undefined, all = false): SubjectTools {
  const math = subject === 'math';
  const hidden = math ? 'Reading' : subject && READING.includes(subject) ? 'Math' : '';
  const out: SubjectTools = { guides: ['numeracy', 'literacy', 'other'], first: math ? 'numeracy' : 'literacy', numbers: true, hiddenBlocks: [], hidden };
  if (all || !hidden) return out;
  if (math) return { ...out, guides: ['numeracy', 'other'] };
  return { ...out, guides: ['literacy', 'other'], numbers: false, hiddenBlocks: ['numbers', 'examples'] };
}
