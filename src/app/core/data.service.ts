import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { formalName } from './admin-models';
import { ApiError, api, apiMode } from './api';
import { AuthService } from './auth.service';
import { LITERACY, Literacy, Move, MoveInput, MoveOptions, MoveRemoved, MoveSaved, Mover, lastLevel, levelIn, programOfCheck, withLevel } from './literacy';
import {
  Assessment,
  ClassInfo,
  Learner,
  Lesson,
  LessonResult,
  LessonPage,
  Level,
  MAX_CHOICES,
  MIN_CHOICES,
  NumeracyLevel,
  PACK_LIMIT_BYTES,
  SentWork,
  TRASH_DAYS,
  Unit,
  daysSince,
  onPhones,
  uid,
  upgradeLevel,
} from './models';
import { UnitPlan } from './lesson-import';
import { AhaLesson, ahaPartNotes } from './aha-format';
import type { MathLesson } from './math-import';
import { ProcessError } from './processing';
import { baselineDay, baselineLevel, neverChecked, sampleHistory, sampleProgram } from './sample-history';
import type { SubjectKey } from './subjects';
import { CheckKey, PackCheck, packChecks as checkLesson } from './lesson-checks';
import { withPaperCheck } from './paper';
import { dayMinutes } from './day-length';
import type { Recording } from '../shared/voice-recorder';

/** A lesson on its own, or a whole story unit with its lessons. */
export interface LessonOrUnit {
  kind: 'lesson' | 'unit';
  id: string;
}

/** One thing in the Archive or the Trash: a lesson on its own, or a whole unit with its lessons. */
export interface ShelfItem extends LessonOrUnit {
  title: string;
  /** The unit's lessons, or the lesson itself. */
  lessons: Lesson[];
  /** A lesson that belongs to a unit kept somewhere else: the unit's title. */
  unitTitle?: string;
  /** When it was put there. */
  since: string;
}

export interface TrashItem extends ShelfItem {
  trashedAt: string;
  /** Whole days left before it is deleted for good (0: today). */
  daysLeft: number;
}

/** Days left in the Trash for something moved there at `trashedAt` (0 once its time is up). */
export function trashDaysLeft(trashedAt: string, now = Date.now()): number {
  const days = (now - new Date(trashedAt).getTime()) / 86_400_000;
  return Math.max(0, Math.ceil(TRASH_DAYS - days));
}

/**
 * The Archive or the Trash as the teacher sees it: a unit there is one item with its lessons; a lesson put there on its
 * own is an item of its own (with its unit's title when the unit is kept somewhere else). Newest first.
 */
export function shelfItems(units: Unit[], lessons: Lesson[], when: 'archivedAt' | 'trashedAt', unitTitle: (id: string) => string | undefined): ShelfItem[] {
  const inUnit = new Set(units.map((u) => u.id));
  const items: ShelfItem[] = units.map((u) => ({
    kind: 'unit',
    id: u.id,
    title: u.title,
    lessons: lessons.filter((l) => l.unitId === u.id).sort((a, b) => (a.unitIndex ?? 0) - (b.unitIndex ?? 0)),
    since: u[when]!,
  }));
  for (const l of lessons) {
    if (l.unitId && inUnit.has(l.unitId)) continue;
    items.push({
      kind: 'lesson',
      id: l.id,
      title: l.title || 'Untitled lesson',
      lessons: [l],
      unitTitle: l.unitId ? unitTitle(l.unitId) : undefined,
      since: l[when]!,
    });
  }
  return items.sort((a, b) => b.since.localeCompare(a.since));
}

/** The Trash, with the days each thing has left. */
export function trashItems(units: Unit[], lessons: Lesson[], unitTitle: (id: string) => string | undefined, now = Date.now()): TrashItem[] {
  return shelfItems(units, lessons, 'trashedAt', unitTitle).map((x) => ({ ...x, trashedAt: x.since, daysLeft: trashDaysLeft(x.since, now) }));
}

/** "Copy of Si Mimi", and "Copy of Si Mimi (2)" while an earlier copy still has that name (as the server does). */
export function copyTitle(title: string, taken: string[]): string {
  if (!title) return title;
  const name = `Copy of ${/^Copy of (.+?)(?: \(\d+\))?$/.exec(title)?.[1] ?? title}`.slice(0, 190);
  let n = 1;
  const numbered = () => (n === 1 ? name : `${name} (${n})`);
  while (taken.includes(numbered())) n++;
  return numbered();
}

/** Every picture and recording a lesson uses (core/lesson-files.ts). */
export const lessonMediaIds = (lesson: Lesson): string[] => lessonFiles(lesson).map((f) => f.id);

/** What the lesson editor needs to know about the signed-in teacher and her center. */
export interface TeacherSettings {
  /** The administrator allows the labelled computer voice at this center, and a speech service is set up. */
  computerVoice: boolean;
  /** When the teacher asked the administrator for a class ("Ask your administrator"). */
  classRequestedAt?: string;
  /** What they asked for: the class's name, program, reading level, days and time. */
  classRequest?: ClassRequest;
}
import { local, media } from './storage';
import { lessonFiles } from './lesson-files';
import { VoiceKey } from './voices';
import { ClassRequest } from './class-request';
import { copiedLesson, copyFiles } from './page-clipboard';

/** Pack overhead for the lesson manifest and app metadata. */
const PACK_OVERHEAD = 8 * 1024;

export type { PackCheck } from './lesson-checks';

const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();

function seedLearners(): Learner[] {
  const rows: [string, 1 | 2 | 3 | 4, Level, string][] = [
    ['Aya Santos', 2, 'Word', 'Lorna Santos (mother)'],
    ['Miguel Cruz', 3, 'Letter', 'Jun Cruz (father)'],
    ['Jasmine dela Rosa', 1, 'Beginner', 'Mila dela Rosa (grandmother)'],
    ['Paolo Ramos', 4, 'Paragraph', 'Grace Ramos (mother)'],
    ['Liza Mendoza', 2, 'Letter', 'Rey Mendoza (uncle)'],
    ['Carlo Bautista', 3, 'Word', 'Tess Bautista (mother)'],
    ['Rica Villanueva', 4, 'Short Story', 'Ana Villanueva (sister, 16)'],
    ['Joshua Garcia', 1, 'Beginner', 'Rosa Garcia (mother)'],
    ['Nica Flores', 2, 'Word', 'Ben Flores (father)'],
    ['Andrei Torres', 3, 'Paragraph', 'Luz Torres (mother)'],
    ['Bea Navarro', 1, 'Letter', 'Cora Navarro (grandmother)'],
    ['Kian Aquino', 4, 'Word', 'Ellen Aquino (mother)'],
  ];
  return rows.map(([name, grade, level, caregiver], i) => ({
    id: `lrn_seed_${i + 1}`,
    name,
    grade,
    level,
    caregiver,
    createdAt: iso(45),
  }));
}

/** Twelve weeks of made-up reading checks for the sample learners, so the dashboard charts have shape. */
function historyFor(learners: Learner[]): Assessment[] {
  return sampleHistory(learners.filter((l) => /^lrn_seed_\d+$/.test(l.id))).map(({ daysAgo, ...h }) => ({
    ...h,
    level: h.level as Level,
    previousLevel: h.previousLevel as Level,
    date: iso(daysAgo),
    by: 'Ana Reyes',
  }));
}

function seedAssessments(learners: Learner[]): Assessment[] {
  const out: Assessment[] = [];
  learners.forEach((l, i) => {
    // Baseline placement for most learners; two still need their first check.
    if (neverChecked(i)) return;
    out.push({
      id: `asm_seed_p${i}`,
      learnerId: l.id,
      type: 'placement',
      date: iso(baselineDay(i)),
      level: baselineLevel(i, l.level) as Level,
      note: 'Baseline placement (sample).',
      by: 'Ana Reyes',
    });
  });
  out.push(...historyFor(learners));
  out.push({
    id: 'asm_seed_f1',
    learnerId: 'lrn_seed_1',
    type: 'fluency',
    date: iso(6),
    level: 'Word',
    previousLevel: 'Word',
    passage: 'Si Mimi ay pusa. Si Mimi ay puti.',
    wordsTotal: 8,
    missedIndexes: [7],
    seconds: 18,
    accuracy: 88,
    wcpm: 23,
    note: 'Paused on "puti". Close to Paragraph level.',
    by: 'Ana Reyes',
  });
  return out;
}

function seedLessons(): Lesson[] {
  const now = iso(2);
  const page = (id: string, text: string): LessonPage => ({ id, text });
  return [
    {
      id: 'lsn_seed_mimi',
      title: 'Si Mimi',
      level: 'Word',
      language: 'Tagalog',
      subject: 'pagbasa',
      objective: 'Read and match simple words about a cat.',
      minutes: 8,
      pages: [
        page('pg_seed_1', 'Si Mimi ay pusa.'),
        page('pg_seed_2', 'Si Mimi ay puti.'),
        page('pg_seed_3', 'Gusto ni Mimi ang isda.'),
      ],
      activities: [{ id: 'act_seed_1', prompt: 'Alin ang pusa?', choices: ['pusa', 'isda', 'bola'], answer: 0 }],
      status: 'draft',
      version: 1,
      assignedLevels: ['Word'],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

interface CenterData {
  learners: Learner[];
  lessons: Lesson[];
  units: Unit[];
  assessments: Assessment[];
  moves?: Move[];
  classes?: ClassInfo[];
  results?: LessonResult[];
  sentWork?: SentWork[];
  settings?: TeacherSettings;
}

/** What an action on a lesson or a story unit changed. */
interface Changed {
  unit?: Unit;
  lessons: Lesson[];
}

type Kept = { trashedAt?: string; archivedAt?: string };
const inUse = (x: Kept): boolean => !x.trashedAt && !x.archivedAt;
const archived = (x: Kept): boolean => !!x.archivedAt && !x.trashedAt;
/** A lesson taken off the family phones: a draft again (one that is not on them stays as it is). */
const offPhones = (l: Lesson): Lesson => (onPhones(l) ? { ...l, status: 'draft', unpublishedAt: new Date().toISOString() } : l);
/** The list with the changed ones in place, and new ones first. */
function merged<T extends { id: string }>(all: T[], changed: T[]): T[] {
  const by = new Map(changed.map((x) => [x.id, x]));
  const known = new Set(all.map((x) => x.id));
  return [...changed.filter((x) => !known.has(x.id)), ...all.map((x) => by.get(x.id) ?? x)];
}

/** The pilot preview's classes at Better World Tondo (the same groups the server's sample data has). */
function previewClasses(learners: Learner[]): ClassInfo[] {
  const group = (lv: Level[]) => {
    const learnerIds = learners.filter((l) => lv.includes(l.level)).map((l) => l.id);
    return { children: learnerIds.length, learnerIds };
  };
  return [
    { id: 'cls_seed_a', name: 'Group A', program: 'TaRL English', level: 'Letter', schedule: 'Mon to Fri · 1:00 PM', teacherName: 'Ana Reyes', ...group(['Beginner', 'Letter']), mine: true, canSend: true },
    { id: 'cls_seed_b', name: 'Group B', program: 'TaRL Filipino', level: 'Word', schedule: 'Mon to Fri · 3:00 PM', teacherName: 'Ana Reyes', ...group(['Word']), mine: true, canSend: true },
    { id: 'cls_seed_c', name: 'Group C', program: 'Pagbasa', level: 'Paragraph', schedule: 'Mon to Fri · 4:30 PM', ...group(['Paragraph', 'Short Story', 'Short Story w/ Comprehension']), mine: false, canSend: false },
  ];
}

/** The classes once a child is in these ones and out of the others. */
const inClasses = (classes: ClassInfo[], learnerId: string, isIn: (c: ClassInfo) => boolean): ClassInfo[] =>
  classes.map((c) => {
    const had = c.learnerIds ?? [];
    if (had.includes(learnerId) === isIn(c)) return c;
    const learnerIds = isIn(c) ? [...had, learnerId] : had.filter((id) => id !== learnerId);
    return { ...c, learnerIds, children: learnerIds.length };
  });
/** The same after a move to another program: out of the first class, into the new one. */
const afterMove = (classes: ClassInfo[], m: Move): ClassInfo[] =>
  m.kind === 'program' && m.learnerId ? inClasses(classes, m.learnerId, (c) => c.id === m.toClassId || (c.id !== m.fromClassId && !!c.learnerIds?.includes(m.learnerId!))) : classes;

/**
 * All teaching data: learners, lessons, story units and reading assessments.
 * - With the API: loaded from the server after sign-in. Pages update at once; each change is then sent
 *   to the server in order (a unit before its lessons, a child before their checks).
 * - Pilot preview: saved in this browser, with sample data on first run.
 */
@Injectable({ providedIn: 'root' })
export class DataService {
  readonly learners = signal<Learner[]>([]);
  /** Every lesson and story unit, wherever it is: in use, in the Archive or in the Trash. */
  readonly everyLesson = signal<Lesson[]>([]);
  readonly everyUnit = signal<Unit[]>([]);
  /** The ones in use: what the pages show. */
  readonly lessons = computed(() => this.everyLesson().filter(inUse));
  readonly units = computed(() => this.everyUnit().filter(inUse));
  /** Put away by the teacher, for as long as they want (moved to the Trash from there, it is in the Trash). */
  readonly archivedLessons = computed(() => this.everyLesson().filter(archived));
  readonly archivedUnits = computed(() => this.everyUnit().filter(archived));
  readonly trashedLessons = computed(() => this.everyLesson().filter((l) => !!l.trashedAt));
  readonly trashedUnits = computed(() => this.everyUnit().filter((u) => !!u.trashedAt));
  /** In use or in the Archive: what children's results can name. */
  readonly keptLessons = computed(() => this.everyLesson().filter((l) => !l.trashedAt));
  readonly assessments = signal<Assessment[]>([]);
  /** Recorded moves, up a level or to another program, newest first. */
  readonly moves = signal<Move[]>([]);
  /** The center's classes (lessons are sent to classes) and what children finished on the family phones. */
  readonly classes = signal<ClassInfo[]>([]);
  readonly results = signal<LessonResult[]>([]);
  /** Photos of written work and reading recordings the parents sent, newest first. */
  readonly sentWork = signal<SentWork[]>([]);
  readonly settings = signal<TeacherSettings>({ computerVoice: false });

  /** False while the signed-in center's records are loading from the server. */
  readonly ready = signal(!apiMode);
  readonly loadError = signal('');
  /** Set when a change could not be saved on the server. */
  readonly syncError = signal('');
  private readonly pending = signal(0);
  /** True while changes are still on their way to the server. */
  readonly syncing = computed(() => this.pending() > 0);
  /** Counts changes the server did not accept, so flush() can tell whether its own changes got through. */
  private failures = 0;
  /** Server paths whose last write failed: sent again (from the current copy here) the next time flush() runs. */
  private readonly unsaved = new Map<string, 'put' | 'delete'>();

  private queue: Promise<unknown> = Promise.resolve();
  /** Latest body per PUT path that has not been sent yet, so quick edits go out as one request. */
  private readonly unsent = new Map<string, { body: unknown }>();
  private loadedFor: string | null = null;

  constructor() {
    if (apiMode) {
      const auth = inject(AuthService);
      effect(() => {
        const userId = auth.user()?.id ?? null;
        untracked(() => this.onUserChanged(userId));
      });
      // Closing the tab while changes are still on their way would lose them.
      window.addEventListener('beforeunload', (e) => {
        if (this.syncing()) e.preventDefault();
      });
      return;
    }
    if (!local.get<boolean>('seeded', false)) {
      const learners = seedLearners();
      local.set('learners', learners);
      local.set('lessons', seedLessons());
      local.set('assessments', seedAssessments(learners));
      local.set('seeded', true);
      local.set('sampleHistory', true);
    } else if (!local.get<boolean>('sampleHistory', false)) {
      // Browsers that opened the preview before the charts existed get the sample history once.
      const learners = local.get<Learner[]>('learners', []);
      const level = new Map(learners.map((l) => [l.id, l.level]));
      const existing = local.get<Assessment[]>('assessments', []).map((a) => {
        // A sample learner who moved a level later was first placed at the earlier level.
        const m = /^asm_seed_p(\d+)$/.exec(a.id);
        const now = level.get(a.learnerId);
        return m && now ? { ...a, level: baselineLevel(Number(m[1]), now) as Level } : a;
      });
      const known = new Set(existing.map((a) => a.id));
      local.set('assessments', [...existing, ...historyFor(learners).filter((a) => !known.has(a.id))]);
      local.set('sampleHistory', true);
    }
    // The old fifth level "Story" is AHA's "Short Story" now: records this browser saved before 14 December 2026.
    if (!local.get<boolean>('levels6', false)) {
      local.set('learners', local.get<Learner[]>('learners', []).map((l) => ({ ...l, level: upgradeLevel(l.level) })));
      local.set('lessons', local.get<Lesson[]>('lessons', []).map((l) => ({ ...l, level: upgradeLevel(l.level), assignedLevels: (l.assignedLevels ?? []).map(upgradeLevel) })));
      local.set('units', local.get<Unit[]>('units', []).map((u) => ({ ...u, level: upgradeLevel(u.level) })));
      local.set('assessments', local.get<Assessment[]>('assessments', []).map((a) => ({ ...a, level: upgradeLevel(a.level), ...(a.previousLevel ? { previousLevel: upgradeLevel(a.previousLevel) } : {}) })));
      local.set('levels6', true);
    }
    // Each child keeps a Pagbasa level and a Reading level since 16 December 2026; one level alone is put in its program.
    if (!local.get<boolean>('programs', false)) {
      const learners = local.get<Learner[]>('learners', []);
      const checks = local.get<Assessment[]>('assessments', []);
      const sample = new Map(learners.filter((l) => l.id.startsWith('lrn_seed_')).map((l) => [l.id, sampleProgram(l.level)]));
      const read = checks.map((a) => (a.language || !/^asm_(seed|hist)_/.test(a.id) ? a : { ...a, language: sample.get(a.learnerId) === 'Reading' ? ('en' as const) : ('fil' as const) }));
      local.set('assessments', read);
      local.set(
        'learners',
        learners.map((l) => {
          const last = read.filter((a) => a.learnerId === l.id).sort((a, b) => b.date.localeCompare(a.date))[0];
          // "Beginner" without a check was only the form's starting choice.
          return !last && l.level === 'Beginner' ? l : withLevel(l, sample.get(l.id) ?? (last ? programOfCheck(last) : 'Pagbasa'), l.level);
        }),
      );
      local.set('programs', true);
    }
    // The sample lesson made before subjects existed gets its subject (a teacher's own choice is kept).
    const saved = local.get<Lesson[]>('lessons', []);
    if (saved.some((l) => l.id === 'lsn_seed_mimi' && !l.subject)) {
      local.set('lessons', saved.map((l) => (l.id === 'lsn_seed_mimi' && !l.subject ? { ...l, subject: 'pagbasa' as const } : l)));
    }
    this.learners.set(local.get<Learner[]>('learners', []));
    this.everyLesson.set(local.get<Lesson[]>('lessons', []));
    this.everyUnit.set(local.get<Unit[]>('units', []));
    this.assessments.set(local.get<Assessment[]>('assessments', []));
    this.moves.set(local.get<Move[]>('moves', []));
    this.classes.set([...this.moves()].reverse().reduce(afterMove, previewClasses(this.learners())));
    // In the browser-only preview, this browser empties the Trash of anything older than 30 days.
    void this.deleteExpiredTrash();
  }

  // ---------- Server (API mode) ----------

  private onUserChanged(userId: string | null): void {
    if (userId === this.loadedFor) return;
    this.loadedFor = userId;
    this.learners.set([]);
    this.everyLesson.set([]);
    this.everyUnit.set([]);
    this.assessments.set([]);
    this.moves.set([]);
    this.classes.set([]);
    this.results.set([]);
    this.sentWork.set([]);
    this.syncError.set('');
    this.ready.set(false);
    if (userId) void this.load();
  }

  /** Loads the signed-in teacher's center records. */
  async load(): Promise<void> {
    const userId = this.loadedFor;
    this.loadError.set('');
    this.ready.set(false);
    try {
      const d = await api.get<CenterData>('/data');
      if (userId !== this.loadedFor) return;
      this.learners.set(d.learners);
      this.everyLesson.set(d.lessons);
      this.everyUnit.set(d.units);
      this.assessments.set(d.assessments);
      this.moves.set(d.moves ?? []);
      this.classes.set(d.classes ?? []);
      this.results.set(d.results ?? []);
      this.sentWork.set(d.sentWork ?? []);
      this.settings.set(d.settings ?? { computerVoice: false });
      this.ready.set(true);
    } catch (err) {
      if (userId !== this.loadedFor || (err instanceof ApiError && err.status === 401)) return;
      this.loadError.set(err instanceof ApiError ? err.message : 'Your records could not be loaded. Try again.');
    }
  }

  private enqueue(run: () => Promise<unknown>, path: string, kind: 'put' | 'delete'): void {
    this.pending.update((n) => n + 1);
    this.queue = this.queue
      .then(run)
      .then(() => this.unsaved.delete(path))
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) return;
        this.failures++;
        this.unsaved.set(path, kind);
        const reason = err instanceof ApiError ? err.message : 'The server did not accept it.';
        this.syncError.set(`Your last change was not saved. ${reason}`);
      })
      .finally(() => this.pending.update((n) => n - 1));
  }

  /**
   * Resolves once every change made so far has reached the server (at once in the browser-only preview).
   * Changes the server refused earlier are sent again first, from this browser's current copy, so "Try again"
   * really retries. Throws a message for the teacher when something is still not accepted.
   */
  async flush(): Promise<void> {
    if (!apiMode) return;
    for (const [path, kind] of [...this.unsaved]) {
      this.unsaved.delete(path);
      if (kind === 'delete') this.remoteDelete(path);
      else {
        const copy = this.localCopy(path);
        if (copy) this.remotePut(path, copy);
      }
    }
    const before = this.failures;
    await this.queue;
    if (this.failures > before) throw new ProcessError(this.syncError() || 'Your change was not saved on the server.');
    this.syncError.set('');
  }

  /** The record a server path stands for, as it is now in this browser (undefined once deleted). */
  private localCopy(path: string): unknown {
    const [, kind, id, part] = path.split('/');
    const kept = kind === 'units' ? this.everyUnit().find((u) => u.id === id) : this.everyLesson().find((l) => l.id === id);
    // In or out of the Trash: whichever it is now.
    if (part === 'trash') return kept && { trashedAt: kept.trashedAt ?? null };
    switch (kind) {
      case 'units':
      case 'lessons':
        return kept;
      case 'learners':
        return this.learner(id);
      case 'assessments':
        return this.assessments().find((a) => a.id === id);
      default:
        return undefined;
    }
  }

  /** Resolves when the signed-in teacher's records have loaded (at once in the browser-only preview). */
  async whenReady(timeoutMs = 20000): Promise<void> {
    const until = Date.now() + timeoutMs;
    while (!this.ready()) {
      if (this.loadError()) throw new ProcessError(this.loadError());
      if (Date.now() > until) throw new ProcessError('Your records are taking long to load. Check your internet and try again.');
      await new Promise((r) => setTimeout(r, 60));
    }
  }

  private remotePut(path: string, body: unknown): void {
    if (!apiMode) return;
    const waiting = this.unsent.get(path);
    if (waiting) {
      waiting.body = body;
      return;
    }
    const entry = { body };
    this.unsent.set(path, entry);
    this.enqueue(
      async () => {
        // Skipped when the record was deleted (or deleted and made again) before this request went out.
        if (this.unsent.get(path) !== entry) return;
        // A new recording plays while it is still being sent: the lesson follows once it has arrived.
        try {
          await media.arrived(entry.body);
        } catch (err) {
          if (this.unsent.get(path) === entry) this.unsent.delete(path);
          throw err;
        }
        if (this.unsent.get(path) !== entry) return;
        this.unsent.delete(path);
        await api.put(path, entry.body);
      },
      path,
      'put',
    );
  }

  private remoteDelete(path: string): void {
    if (!apiMode) return;
    this.unsent.delete(path);
    this.unsaved.delete(path);
    // Already gone on the server (e.g. a retry after the answer was lost) counts as deleted.
    this.enqueue(() => api.delete(path).catch((err) => (err instanceof ApiError && err.status === 404 ? undefined : Promise.reject(err))), path, 'delete');
  }

  // ---------- Derived views ----------

  readonly lastCheck = computed(() => {
    const map = new Map<string, Assessment>();
    for (const a of this.assessments()) {
      const prev = map.get(a.learnerId);
      if (!prev || a.date > prev.date) map.set(a.learnerId, a);
    }
    return map;
  });

  /** Learners with no check in 30 days, oldest first. */
  readonly needsCheck = computed(() =>
    this.learners()
      .map((l) => ({ learner: l, last: this.lastCheck().get(l.id) }))
      .filter((r) => !r.last || daysSince(r.last.date) > 30)
      .sort((a, b) => (a.last?.date ?? '').localeCompare(b.last?.date ?? '')),
  );

  learner(id: string): Learner | undefined {
    return this.learners().find((l) => l.id === id);
  }

  lesson(id: string): Lesson | undefined {
    return this.lessons().find((l) => l.id === id);
  }

  assessmentsFor(learnerId: string): Assessment[] {
    return this.assessments()
      .filter((a) => a.learnerId === learnerId)
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  // ---------- Learners ----------

  addLearner(input: Omit<Learner, 'id' | 'createdAt' | 'level'>): Learner {
    const learner: Learner = { ...input, level: input.pagbasaLevel ?? input.readingLevel ?? 'Beginner', id: uid('lrn'), createdAt: new Date().toISOString() };
    this.saveLearners([...this.learners(), learner]);
    this.remotePut(`/learners/${learner.id}`, learner);
    return learner;
  }

  updateLearner(learner: Learner): void {
    this.saveLearners(this.learners().map((l) => (l.id === learner.id ? learner : l)));
    // Without the levels: they change with checks and moves, and may have changed on another computer meanwhile.
    const { level: _level, pagbasaLevel: _pagbasa, readingLevel: _reading, ...details } = learner;
    const path = `/learners/${learner.id}`;
    this.remotePut(path, { ...(this.unsent.get(path)?.body as object | undefined), ...details });
  }

  /** Removes the child with their reading checks and moves (the server removes them with the child). */
  removeLearner(id: string): void {
    this.saveLearners(this.learners().filter((l) => l.id !== id));
    this.saveAssessments(this.assessments().filter((a) => a.learnerId !== id));
    this.saveMoves(this.moves().filter((m) => m.learnerId !== id));
    this.remoteDelete(`/learners/${id}`);
  }

  // ---------- Assessments ----------

  addAssessment(input: Omit<Assessment, 'id'>): Assessment {
    const assessment: Assessment = { ...input, id: uid('asm') };
    this.saveAssessments([...this.assessments(), assessment]);
    this.remotePut(`/assessments/${assessment.id}`, assessment);
    // The child's level in the check's own program follows it (the server sets it with the check).
    const l = this.learner(input.learnerId);
    if (l) this.takeLevels({ ...withLevel(l, programOfCheck(assessment, l), assessment.level), level: assessment.level });
    return assessment;
  }

  /**
   * A check the server has saved already (assessed from a tracker's list, 14 Dec): kept with the child's checks, and
   * their levels as the server has them now. A check of a row not in Students yet stays on its tracker.
   */
  keepAssessment(a: Assessment, learner?: Learner | null): void {
    if (!a.learnerId) return;
    this.saveAssessments([...this.assessments().filter((x) => x.id !== a.id), a]);
    if (learner) this.takeLevels(learner);
  }

  /** The child's levels, as a check or a move left them. */
  private takeLevels({ id, level, pagbasaLevel, readingLevel }: Learner): void {
    this.saveLearners(this.learners().map((l) => (l.id === id ? { ...l, level, pagbasaLevel, readingLevel } : l)));
  }

  // ---------- Moves: up a level, or to another program (Plan 14, step 8) ----------

  movesOf(learnerId: string): Move[] {
    return this.moves().filter((m) => m.learnerId === learnerId);
  }

  /** What "Record a move" offers for a child or a tracker row. */
  async moveOptions(who: Mover): Promise<MoveOptions> {
    if (apiMode) {
      await this.flush();
      return api.post<MoveOptions>('/moves/options', who);
    }
    const l = 'learnerId' in who ? this.learner(who.learnerId) : undefined;
    if (!l) throw new ProcessError('Trackers are kept on the Pocket Lessons server.');
    const classes = this.classes();
    return {
      learnerId: l.id,
      name: formalName(l),
      programs: [...LITERACY],
      levels: { Pagbasa: levelIn(l, 'Pagbasa'), Reading: levelIn(l, 'Reading') },
      places: classes.filter((c) => c.mine && c.learnerIds?.includes(l.id)).map((c) => ({ ...c, from: l.createdAt.slice(0, 10) })),
      classes,
      program: null,
      toPrograms: [],
      moves: this.movesOf(l.id),
    };
  }

  /** Records a move; the child's levels and classes here follow it. */
  async recordMove(input: MoveInput): Promise<MoveSaved> {
    const saved = apiMode ? await api.post<MoveSaved>('/moves', input) : this.moveHere(input);
    if (saved.move.learnerId) {
      this.saveMoves([saved.move, ...this.moves().filter((m) => m.id !== saved.move.id)].sort((a, b) => b.date.localeCompare(a.date)));
      this.classes.update((all) => afterMove(all, saved.move));
    }
    if (saved.learner) this.takeLevels(saved.learner);
    return saved;
  }

  /** Takes back a move recorded by mistake: the level, or the place in the class, is as it was before it. */
  async removeMove(id: string): Promise<MoveRemoved> {
    const r = apiMode ? await api.delete<MoveRemoved>(`/moves/${encodeURIComponent(id)}`) : this.moveBackHere(id);
    this.saveMoves(this.moves().filter((m) => m.id !== id));
    if (r.learner) {
      const who = r.learner.id;
      this.takeLevels(r.learner);
      this.classes.update((all) => inClasses(all, who, (c) => r.classIds.includes(c.id)));
    }
    return r;
  }

  /** The browser-only preview keeps moves itself, as the server does (src/teaching/moves.ts there). */
  private moveHere(b: MoveInput): MoveSaved {
    const l = 'learnerId' in b ? this.learner(b.learnerId) : undefined;
    const [from, to] = [b.fromClassId, b.toClassId].map((id) => this.classes().find((c) => c.id === id));
    if (!l || (b.kind === 'level' ? !b.from || !b.to : !from || !to)) throw new ProcessError('Choose where the child moves.');
    const move: Move = {
      id: b.id,
      learnerId: l.id,
      date: b.date,
      kind: b.kind,
      fromProgram: b.from?.program ?? from!.program,
      fromLevel: b.from?.level ?? null,
      fromClassId: from?.id ?? null,
      fromClass: from?.name ?? '',
      toProgram: b.to?.program ?? to!.program,
      toLevel: b.to?.level ?? null,
      toClassId: to?.id ?? null,
      toClass: to?.name ?? '',
      note: b.note,
      by: 'You',
      canRemove: true,
    };
    if (b.kind === 'program') return { move, learner: l, row: null };
    const { program } = b.to!;
    const known = program !== b.from!.program && !l.pagbasaLevel ? withLevel(l, 'Pagbasa', b.from!.level) : l;
    const level = lastLevel(known, program, this.assessments(), [move, ...this.moves()]) ?? b.to!.level;
    return { move, learner: { ...withLevel(known, program, level), level }, row: null };
  }

  private moveBackHere(id: string): MoveRemoved {
    const m = this.moves().find((x) => x.id === id);
    const l = m?.learnerId ? this.learner(m.learnerId) : undefined;
    if (!m || !l) throw new ProcessError('That move is no longer there.');
    const now = this.classes().filter((c) => c.learnerIds?.includes(l.id)).map((c) => c.id);
    if (m.kind === 'program') return { id, back: true, learner: l, classIds: [...now.filter((c) => c !== m.toClassId), m.fromClassId!] };
    const program = m.toProgram as Literacy;
    const left = this.moves().filter((x) => x.id !== id);
    const level = lastLevel(l, program, this.assessments(), left) ?? (m.fromProgram === m.toProgram ? (m.fromLevel as Level) : null);
    return { id, back: false, learner: { ...withLevel(l, program, level), level: level ?? levelIn(l, program === 'Reading' ? 'Pagbasa' : 'Reading') ?? l.level }, classIds: now };
  }

  // ---------- Lessons ----------

  newLesson(level: Level = 'Word'): Lesson {
    const now = new Date().toISOString();
    return {
      id: uid('lsn'),
      title: '',
      level,
      language: 'Tagalog',
      objective: '',
      minutes: 8,
      pages: [{ id: uid('pg'), text: '' }],
      activities: [],
      status: 'draft',
      version: 1,
      assignedLevels: [level],
      classIds: this.defaultClassIds(),
      createdAt: now,
      updatedAt: now,
    };
  }

  saveLesson(lesson: Lesson): void {
    const had = this.everyLesson().find((l) => l.id === lesson.id);
    const updated: Lesson = {
      ...lesson,
      // Saving changes what a lesson says, never where it is: only Restore takes it out of the Trash, only Bring back
      // out of the Archive, and only publishing puts an unpublished one back on the phones. As on the server.
      trashedAt: had?.trashedAt,
      archivedAt: had?.archivedAt,
      unpublishedAt: lesson.status === 'published' ? undefined : had?.unpublishedAt,
      updatedAt: new Date().toISOString(),
    };
    this.setLessons(had ? this.everyLesson().map((l) => (l === had ? updated : l)) : [updated, ...this.everyLesson()]);
    this.remotePut(`/lessons/${lesson.id}`, updated);
  }

  /** Every recording and picture a lesson uses (with the recordings on activity questions), so they can be removed with it. */
  async deleteMedia(lesson: Lesson): Promise<void> {
    for (const id of lessonMediaIds(lesson)) await media.delete(id).catch(() => undefined);
  }

  /** Every picture and recording any of the teacher's lessons uses (in the Archive and the Trash too: they can come back). */
  mediaInUse(): Set<string> {
    return new Set(this.everyLesson().flatMap(lessonMediaIds));
  }

  // ---------- What a teacher does with a finished lesson or story unit, besides editing it (AHA, 17 December 2026) ----------

  /** The lesson, or the unit's lessons in path order. */
  lessonsOf(what: LessonOrUnit): Lesson[] {
    if (what.kind === 'unit') return this.unitLessons(what.id);
    const l = this.lesson(what.id);
    return l ? [l] : [];
  }

  /** "Group A and Group B", in the order of the classes. */
  classNames(ids: string[]): string {
    const names = this.classes().filter((c) => ids.includes(c.id)).map((c) => c.name);
    return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  }

  /**
   * "Send to another class": the classes that get it from now on, without a new version. A draft only keeps them: it
   * goes there when it is published.
   */
  async sendToClasses(what: LessonOrUnit, classIds: string[], day?: string): Promise<void> {
    const place = { classIds, ...(day ? { day } : {}) };
    await this.act('put', what, 'classes', place, () => ({ lessons: this.lessonsOf(what).map((l) => ({ ...l, ...place })) }));
  }

  /** Off the family phones at their next check-in, and a draft again. Published again, it is the next version. */
  async unpublish(what: LessonOrUnit): Promise<void> {
    await this.act('put', what, 'unpublish', {}, () => ({ lessons: this.lessonsOf(what).map(offPhones) }));
  }

  /** Into the Archive, off the phones and out of the list for as long as the teacher wants; or back out, as a draft. */
  async archive(what: LessonOrUnit, put: boolean): Promise<void> {
    await this.act('put', what, 'archive', { archived: put }, () => {
      const archivedAt = put ? new Date().toISOString() : undefined;
      const lessons = put ? this.lessonsOf(what) : this.archivedLessons().filter((l) => (what.kind === 'unit' ? l.unitId : l.id) === what.id);
      const unit = what.kind === 'unit' ? this.everyUnit().find((u) => u.id === what.id) : undefined;
      return { ...(unit ? { unit: { ...unit, archivedAt } } : {}), lessons: lessons.map((l) => ({ ...(put ? offPhones(l) : l), archivedAt })) };
    });
  }

  /** "Make a copy": a new draft with its own pictures and recordings. Returns the copy, with its name. */
  async copy(what: LessonOrUnit): Promise<LessonOrUnit & { title: string }> {
    const classIds = this.defaultClassIds();
    const made = await this.act('post', what, 'copy', { classIds }, () => this.copyHere(what, classIds));
    const x = made.unit ?? made.lessons[0];
    return { kind: what.kind, id: x.id, title: x.title || 'Untitled lesson' };
  }

  /** The browser-only preview's copy (the server's: src/teaching/lesson-actions.ts). */
  private async copyHere(what: LessonOrUnit, classIds: string[]): Promise<Changed> {
    const from = this.lessonsOf(what);
    const files = await copyFiles(from.flatMap(lessonMediaIds));
    const now = new Date().toISOString();
    const taken = (what.kind === 'unit' ? this.everyUnit() : this.everyLesson()).filter((x) => !x.trashedAt).map((x) => x.title);
    const old = what.kind === 'unit' ? this.unit(what.id) : undefined;
    const unit: Unit | undefined = old && { ...old, id: uid('unt'), title: copyTitle(old.title, taken), createdAt: now };
    const lessons = from.map((l): Lesson => {
      const own: Lesson = { ...copiedLesson(l, files), status: 'draft', version: 1, classIds, createdAt: now, updatedAt: now };
      for (const k of ['publishedAt', 'unpublishedAt', 'day', 'skippedChecks'] as const) delete own[k];
      if (unit) own.unitId = unit.id;
      else {
        own.title = copyTitle(l.title, taken);
        for (const k of ['unitId', 'unitIndex', 'kind'] as const) delete own[k];
      }
      return own;
    });
    return { ...(unit ? { unit } : {}), lessons };
  }

  /** One of these actions: done on the server, then shown here as the server has it (the browser-only preview does it here). */
  private async act(method: 'put' | 'post', what: LessonOrUnit, action: string, body: object, here: () => Changed | Promise<Changed>): Promise<Changed> {
    let after: Changed;
    if (apiMode) {
      // What was typed just before goes first.
      await this.flush();
      after = await api[method]<Changed>(`/${what.kind}s/${what.id}/${action}`, body);
    } else after = await here();
    this.setLessons(merged(this.everyLesson(), after.lessons));
    if (after.unit) this.setUnits(merged(this.everyUnit(), [after.unit]));
    return after;
  }

  /** What the Archive holds: whole units (with their lessons) and single lessons, newest first. */
  readonly archiveItems = computed<ShelfItem[]>(() => shelfItems(this.archivedUnits(), this.archivedLessons(), 'archivedAt', this.unitTitle));

  // ---------- The Trash: lessons wait here for 30 days before they are deleted for good ----------

  /** What the Trash holds: whole units (with their lessons) and single lessons, newest first. */
  readonly trash = computed<TrashItem[]>(() => trashItems(this.trashedUnits(), this.trashedLessons(), this.unitTitle));

  /** A lesson in the Trash (the editor offers to restore it). */
  trashedLesson(id: string): Lesson | undefined {
    return this.trashedLessons().find((l) => l.id === id);
  }

  /** Into the Trash: hidden everywhere, and off the family phones at their next check-in. */
  trashLesson(id: string): void {
    this.setTrashed({ kind: 'lesson', id }, new Date().toISOString());
  }

  /** Back exactly as it was: a published lesson goes back to its classes at their next check-in. */
  restoreLesson(id: string): void {
    this.setTrashed({ kind: 'lesson', id }, undefined);
  }

  /** A whole unit goes into the Trash with every lesson in it. */
  trashUnit(id: string): void {
    this.setTrashed({ kind: 'unit', id }, new Date().toISOString());
  }

  /** The unit and all its lessons come back together. */
  restoreUnit(id: string): void {
    this.setTrashed({ kind: 'unit', id }, undefined);
  }

  restore(item: LessonOrUnit): void {
    this.setTrashed(item, undefined);
  }

  /** In or out of the Trash. Where it was before, in use or in the Archive, does not change. */
  private setTrashed({ kind, id }: LessonOrUnit, trashedAt: string | undefined): void {
    const all: { id: string; trashedAt?: string }[] = kind === 'unit' ? this.everyUnit() : this.everyLesson();
    if (!all.some((x) => x.id === id && !x.trashedAt === !!trashedAt)) return;
    const lessons = this.everyLesson().filter((l) => (kind === 'unit' ? l.unitId : l.id) === id);
    this.setLessons(merged(this.everyLesson(), lessons.map((l) => ({ ...l, trashedAt }))));
    if (kind === 'unit') this.setUnits(this.everyUnit().map((u) => (u.id === id ? { ...u, trashedAt } : u)));
    this.remotePut(`/${kind}s/${id}/trash`, { trashedAt: trashedAt ?? null });
  }

  /** Deleted for good: the lesson (or the unit with its lessons), with their pictures and recordings. */
  async deleteForever(item: TrashItem): Promise<void> {
    if (item.kind === 'unit') {
      // The server removes a unit's lessons with it.
      const lessons = this.everyLesson().filter((l) => l.unitId === item.id);
      this.setUnits(this.everyUnit().filter((u) => u.id !== item.id));
      this.setLessons(this.everyLesson().filter((l) => l.unitId !== item.id));
      for (const l of lessons) this.unsent.delete(`/lessons/${l.id}`);
      this.remoteDelete(`/units/${item.id}`);
      for (const l of lessons) await this.deleteMedia(l);
      return;
    }
    const lesson = this.trashedLesson(item.id);
    this.setLessons(this.everyLesson().filter((l) => l.id !== item.id));
    this.remoteDelete(`/lessons/${item.id}`);
    if (lesson) await this.deleteMedia(lesson);
  }

  /** Empty trash: everything in it is deleted for good. */
  async emptyTrash(): Promise<void> {
    for (const item of this.trash()) await this.deleteForever(item);
  }

  /** Anything in the Trash for 30 days is deleted for good (the server does this itself; here for the preview). */
  private async deleteExpiredTrash(): Promise<void> {
    for (const item of this.trash()) if (item.daysLeft <= 0) await this.deleteForever(item);
  }

  packBytes(lesson: Lesson): number {
    const text = new TextEncoder().encode(
      JSON.stringify({ t: lesson.title, p: lesson.pages.map((p) => [p.text, p.blocks ?? []]), a: lesson.activities, r: lesson.reviewWords }),
    ).length;
    // Each recording or picture once: one used on two pages is downloaded (and counted) once, as the server does.
    const files = new Map(lessonFiles(lesson).map((f) => [f.id, f.bytes]));
    let media = 0;
    for (const b of files.values()) media += b;
    return text + media + PACK_OVERHEAD;
  }

  // ---------- Units: a story split into short lessons plus a checkpoint ----------

  unit(id: string): Unit | undefined {
    return this.units().find((u) => u.id === id);
  }

  private readonly unitTitle = (id: string): string | undefined => this.everyUnit().find((u) => u.id === id)?.title;

  /** The unit's lessons in path order; the checkpoint comes last. */
  unitLessons(unitId: string): Lesson[] {
    return this.lessons()
      .filter((l) => l.unitId === unitId)
      .sort((a, b) => (a.unitIndex ?? 0) - (b.unitIndex ?? 0));
  }

  /** Creates the unit and its draft lessons from an import plan. Returns the new unit. */
  createUnit(
    info: Omit<Unit, 'id' | 'createdAt'>,
    plan: UnitPlan,
    /** From a Word file or slide deck: the saved picture for each of the file's pictures (by index). */
    pictures?: Map<number, { id: string; bytes: number }>,
    /** "Original", or the book's title and author (needed before publishing a story). */
    storySource?: string,
  ): Unit {
    const now = new Date().toISOString();
    const unit: Unit = { ...info, id: uid('unt'), createdAt: now };
    const base = {
      level: info.level,
      language: info.language,
      subject: info.subject,
      status: 'draft' as const,
      version: 1,
      assignedLevels: [info.level],
      classIds: this.defaultClassIds(),
      createdAt: now,
      updatedAt: now,
      unitId: unit.id,
      ...(storySource ? { storySource } : {}),
    };
    const lessons: Lesson[] = plan.lessons.map((p, i) => ({
      ...base,
      id: uid('lsn'),
      title: p.title,
      objective: `Reads part ${i + 1} of "${info.title}"${p.reviewWords.length ? ` and practises: ${p.reviewWords.join(', ')}` : ''}.`,
      minutes: p.minutes,
      pages: p.paragraphs.map((text, j) => {
        const pic = pictures?.get(p.pictures?.[j] ?? -1);
        return { id: uid('pg'), text, ...(pic ? { pictureId: pic.id, pictureBytes: pic.bytes } : {}) };
      }),
      activities: p.practice.map((a) => ({ id: uid('act'), ...a, auto: true })),
      unitIndex: i,
      kind: 'lesson',
      reviewWords: p.reviewWords,
    }));
    const n = plan.checkpoint.questions.length;
    lessons.push({
      ...base,
      id: uid('lsn'),
      title: plan.checkpoint.title,
      objective: `Answers ${n} question${n === 1 ? '' : 's'} about the whole story. Passing flags the child for an in-person assessment.`,
      minutes: Math.max(5, Math.min(10, 3 + n)),
      pages: [{ id: uid('pg'), text: plan.checkpoint.intro }],
      activities: plan.checkpoint.questions.map((q) => ({ id: uid('act'), prompt: q.prompt, choices: q.choices, answer: q.answer })),
      unitIndex: plan.lessons.length,
      kind: 'checkpoint',
      reviewWords: [],
    });
    this.setUnits([unit, ...this.everyUnit()]);
    this.setLessons([...lessons, ...this.everyLesson()]);
    this.remotePut(`/units/${unit.id}`, unit);
    for (const l of lessons) this.remotePut(`/lessons/${l.id}`, l);
    return unit;
  }

  /**
   * Creates a unit from AHA's Math lesson file: one short phone lesson per part of the lesson routine
   * (Magic Word and Bata Break, Kwentalakayan, #OOTD, Pabaong Ensayo), with every numbered activity and its key.
   */
  createMathUnit(info: Omit<Unit, 'id' | 'createdAt'>, math: MathLesson, numeracyLevel?: NumeracyLevel): Unit {
    const now = new Date().toISOString();
    const unit: Unit = { ...info, id: uid('unt'), createdAt: now };
    const lessons: Lesson[] = math.parts.map((p, i) => ({
      level: info.level,
      language: info.language,
      subject: info.subject,
      ...(numeracyLevel ? { numeracyLevel } : {}),
      status: 'draft' as const,
      version: 1,
      assignedLevels: [info.level],
      classIds: this.defaultClassIds(),
      createdAt: now,
      updatedAt: now,
      unitId: unit.id,
      id: uid('lsn'),
      title: p.title,
      objective: `${p.name}, from "${info.title}"${p.questions ? `: ${p.questions} questions the phone checks against your key` : ''}.`,
      minutes: Math.max(5, Math.min(15, Math.ceil(p.pages.length / 2) + Math.ceil(p.questions / 3))),
      pages: p.pages.map((pg) => ({ ...structuredClone(pg), id: uid('pg') })),
      // The worksheet's timer lines ("02 minuto para sagutan ito") become part timers: time to answer.
      ...(p.timers && Object.keys(p.timers).length
        ? { partTimers: Object.fromEntries(Object.entries(p.timers).map(([s, seconds]) => [s, { seconds: seconds!, kind: 'answer' as const }])) }
        : {}),
      activities: [],
      unitIndex: i,
      kind: 'lesson' as const,
      reviewWords: [],
    }));
    this.setUnits([unit, ...this.everyUnit()]);
    this.setLessons([...lessons, ...this.everyLesson()]);
    this.remotePut(`/units/${unit.id}`, unit);
    for (const l of lessons) this.remotePut(`/lessons/${l.id}`, l);
    return unit;
  }

  /**
   * Creates the lessons of AHA's lesson format (core/aha-format.ts): one draft lesson for each lesson table of the file,
   * with its nine parts, its pages and its activities. `pictures` are the file's pictures already saved, by their number.
   */
  createAhaLessons(
    chosen: { lesson: AhaLesson; title: string; subject: SubjectKey; level: Level; language: string; storySource: string; numeracyLevel?: NumeracyLevel }[],
    fileName: string,
    pictures: Map<number, { id: string; bytes: number }> = new Map(),
  ): Lesson[] {
    const now = new Date().toISOString();
    const lessons: Lesson[] = chosen.map(({ lesson, title, subject, level, language, storySource, numeracyLevel }) => {
      const picture = (key: string) => {
        const saved = pictures.get(lesson.pictureOf[key] ?? -1);
        return saved ? { pictureId: saved.id, pictureBytes: saved.bytes } : {};
      };
      const pages = lesson.parts.flatMap((p) =>
        p.pages.map((page): LessonPage => ({
          ...structuredClone(page),
          section: p.section,
          ...picture(page.id),
          ...(page.blocks
            ? { blocks: page.blocks.map((b) => (b.type === 'set' ? { ...b, items: b.items.map((it) => (it.q ? { ...it, q: { ...it.q, ...picture(it.q.id) } } : it)) } : b)) }
            : {}),
        })),
      );
      const notes = ahaPartNotes(lesson.language === 'English');
      const open = [...new Set(lesson.todo.filter((t) => /picture/i.test(t.text)).map((t) => t.page + 1))];
      return {
        id: uid('lsn'),
        title,
        level,
        language,
        subject,
        ...(numeracyLevel ? { numeracyLevel } : {}),
        objective: [`From ${fileName || 'a lesson file'}${lesson.label ? ` (${lesson.label})` : ''}.`, open.length ? `Pictures to add: ${open.length === 1 ? 'page' : 'pages'} ${open.join(', ')}.` : '']
          .filter(Boolean)
          .join(' ')
          .slice(0, 1000),
        minutes: lesson.minutes,
        pages,
        activities: [],
        status: 'draft',
        version: 1,
        assignedLevels: [level],
        classIds: this.defaultClassIds(),
        createdAt: now,
        updatedAt: now,
        partNotes: Object.fromEntries(lesson.parts.filter((p) => notes[p.section]).map((p) => [p.section, notes[p.section]])),
        ...(storySource ? { storySource } : {}),
        kind: 'lesson',
        reviewWords: [],
      };
    });
    this.setLessons([...lessons, ...this.everyLesson()]);
    for (const l of lessons) this.remotePut(`/lessons/${l.id}`, l);
    return lessons;
  }

  /** Puts a whole unit, and every lesson in it, in another subject world. */
  setUnitSubject(unitId: string, subject: SubjectKey): void {
    const unit = this.unit(unitId);
    if (!unit) return;
    const updated = { ...unit, subject };
    this.setUnits(this.everyUnit().map((u) => (u.id === unitId ? updated : u)));
    this.remotePut(`/units/${unitId}`, updated);
    for (const l of this.unitLessons(unitId)) this.saveLesson({ ...l, subject });
  }

  packChecks(lesson: Lesson): PackCheck[] {
    return checkLesson(lesson, this.packBytes(lesson), this.dayMinutes(lesson));
  }

  /** The minutes of the lesson's day for the busiest class it goes to, with the other lessons of that day. */
  dayMinutes(lesson: Lesson, day: string | undefined = lesson.day): number {
    return dayMinutes(lesson, this.lessons(), day);
  }

  /**
   * After checking a child's notebook or activity sheet: how many questions of that paper activity were right (null
   * clears it). Saved at once on the server (core/paper.ts).
   */
  async checkPaper(resultId: string, page: string, checked: number | null): Promise<void> {
    const before = this.results();
    this.results.update((all) => all.map((r) => (r.id === resultId ? withPaperCheck(r, page, checked) : r)));
    if (!apiMode) return;
    try {
      await api.put(`/results/${resultId}/paper`, { page, checked });
    } catch (err) {
      this.results.set(before);
      throw err;
    }
  }

  /** Removes a photo or recording a parent sent (a photo that shows the child: only the written work is photographed). */
  async removeSentWork(id: string): Promise<void> {
    if (apiMode) await api.delete(`/sent-work/${encodeURIComponent(id)}`);
    this.sentWork.update((all) => all.filter((w) => w.id !== id));
  }

  /**
   * "Ask your administrator": a teacher asks for a class, or for one more, with its name, program, reading level, days
   * and time (it shows on the administrator's dashboard). Asking again changes the details; the first date stays.
   */
  async requestClass(request: ClassRequest): Promise<void> {
    const { name, program, level, schedule } = request;
    const body = { name: name ?? undefined, program: program ?? undefined, level, schedule: schedule ?? undefined };
    const at = apiMode
      ? (await api.post<{ classRequestedAt: string }>('/classes/request', body)).classRequestedAt
      : (this.settings().classRequestedAt ?? new Date().toISOString());
    this.settings.update((s) => ({ ...s, classRequestedAt: at, classRequest: { ...request } }));
  }

  /** They no longer need the class they asked for: it leaves the administrator's dashboard. */
  async takeBackRequest(): Promise<void> {
    if (apiMode) await api.delete('/classes/request');
    this.settings.update(({ classRequestedAt: _at, classRequest: _request, ...s }) => s);
  }

  /** The labelled computer voice for one page's text (only where the administrator allows it). */
  async computerVoice(text: string, narrator: VoiceKey): Promise<Recording & { voice: 'computer'; narrator: VoiceKey }> {
    const id = uid('aud');
    const r = await api.post<Recording & { voice: 'computer' }>(`/speech/${id}`, { text, voice: narrator });
    return { audioId: r.audioId, audioBytes: r.audioBytes, audioSeconds: r.audioSeconds, voice: 'computer', narrator };
  }

  /** A teacher with one class sends there by default; with several, they choose before publishing. */
  defaultClassIds(): string[] {
    const mine = this.classes().filter((c) => c.canSend);
    return mine.length === 1 ? [mine[0].id] : [];
  }

  /** Publishing locks a version. Editing a published lesson returns it to draft; publishing again makes the next version. */
  publish(lesson: Lesson, skipped: CheckKey[] = []): Lesson {
    const published: Lesson = {
      ...lesson,
      skippedChecks: skipped,
      status: 'published',
      version: lesson.publishedAt ? lesson.version + 1 : lesson.version,
      publishedAt: new Date().toISOString(),
      unpublishedAt: undefined,
    };
    this.saveLesson(published);
    return published;
  }

  /** Clears this browser's copies. With the API, the server's records are untouched. */
  resetAll(): void {
    local.clearAll();
    media.clearCache().catch(() => undefined);
  }

  // ---------- Persistence (with the API, records are kept on the server, not in this browser) ----------

  private saveLearners(v: Learner[]): void {
    this.learners.set(v);
    if (!apiMode) local.set('learners', v);
  }
  private setLessons(v: Lesson[]): void {
    this.everyLesson.set(v);
    if (!apiMode) local.set('lessons', v);
  }
  private setUnits(v: Unit[]): void {
    this.everyUnit.set(v);
    if (!apiMode) local.set('units', v);
  }
  private saveAssessments(v: Assessment[]): void {
    this.assessments.set(v);
    if (!apiMode) local.set('assessments', v);
  }
  private saveMoves(v: Move[]): void {
    this.moves.set(v);
    if (!apiMode) local.set('moves', v);
  }
}
