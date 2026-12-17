import { BlockType } from './models';
import { SubjectKey } from './subjects';

/**
 * The lesson tools each subject needs (AHA, 16 Dec 2026: "Can each subject have its own ribbon banner options? For
 * example, when creating an Alphabasa lesson, the Math activities could be hidden to keep the interface less
 * cluttered"). The reading subjects hide the Math tools, Math hides the reading activities, every other subject shows
 * everything. The teacher can always bring the hidden ones back ("+ Math tools"). The activities of AHA's lesson format
 * (17 Dec 2026) are for every subject.
 */
export type Guide = 'format' | 'numeracy' | 'literacy' | 'other';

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
/** AHA's TaRL Literacy activities are for learning to read Filipino: these lessons open on them. */
const TARL: SubjectKey[] = ['alpabasa', 'pagbasa'];

export function subjectTools(subject: SubjectKey | undefined, all = false): SubjectTools {
  const math = subject === 'math';
  const hidden = math ? 'Reading' : subject && READING.includes(subject) ? 'Math' : '';
  const first = math ? 'numeracy' : subject && TARL.includes(subject) ? 'literacy' : 'format';
  const out: SubjectTools = { guides: ['format', 'numeracy', 'literacy', 'other'], first, numbers: true, hiddenBlocks: [], hidden };
  if (all || !hidden) return out;
  if (math) return { ...out, guides: ['format', 'numeracy', 'other'] };
  return { ...out, guides: ['format', 'literacy', 'other'], numbers: false, hiddenBlocks: ['numbers', 'examples'] };
}
