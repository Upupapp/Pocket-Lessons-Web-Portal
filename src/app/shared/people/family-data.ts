import { computed, signal } from '@angular/core';
import type { AdminClass, AdminFamily, AdminStudent, Enrollment, FamilyOn } from '../../core/admin-models';
import { levelWord, levelsOf } from '../../core/literacy';
import { OldClass, STUDENT_OFF, fmtDay, fullName, joinNames, offLabel, own, phDay } from '../../core/people';
import type { FamilyBack, KidBack } from './family-on';
import type { Place } from './on-window';
import { PeopleData } from './people-data';

/** The classes a child is in now (older data: their one class). */
export function classesNow(s: AdminStudent): Enrollment[] {
  if (s.enrollments) return s.enrollments.filter((e) => e.status === 'active');
  return s.classId
    ? [{ id: s.classId, classId: s.classId, className: s.className ?? '', program: '', schoolYear: null, status: 'active', startedOn: '', endedOn: null, reason: '' }]
    : [];
}
/** "Grade 3 · Pagbasa, Titik" */
const about = (s: AdminStudent): string => [s.grade ? `Grade ${s.grade}` : 'Grade not set', ...levelsOf(s).map((p) => `${p.program}, ${levelWord(p.program, p.level)}`)].join(' · ');

/** What Students and Parents and families share: the children with their families, and activating them again. */
export abstract class FamilyData extends PeopleData {
  /** The active classes of every center. */
  readonly classes = signal<AdminClass[]>([]);
  readonly students = signal<AdminStudent[]>([]);
  readonly families = signal<AdminFamily[]>([]);
  protected readonly classOf = computed(() => new Map(this.classes().map((c) => [c.id, c])));
  protected readonly childOf = computed(() => new Map(this.students().map((s) => [s.id, s])));
  protected readonly familyOf = computed(() => new Map(this.families().map((f) => [f.id, f])));

  protected async fetch(): Promise<void> {
    const [centers, classes, students, families] = await Promise.all([this.admin.centers(), this.admin.classes(), this.admin.students({ includeLeft: true }), this.admin.families(undefined, true)]);
    this.centers.set(centers);
    this.classes.set(classes);
    this.students.set(students);
    this.families.set(families);
  }

  /** Brothers and sisters: the other children of the family. */
  protected siblings(s: AdminStudent): AdminStudent[] {
    return s.familyId ? this.students().filter((x) => x.familyId === s.familyId && x.id !== s.id) : [];
  }

  // ---------------------------------------------------------------- active again
  readonly back = signal<FamilyBack | null>(null);
  readonly place = signal<Place>('old');
  readonly to = signal('');

  private kid(s: AdminStudent, as: KidBack['as'], old: OldClass[]): KidBack {
    const off = s.inactive;
    return {
      id: s.id, name: fullName(s), first: s.name, grade: s.grade, about: about(s), as, active: !s.left, old, now: classesNow(s).map((e) => e.className),
      since: `${offLabel(STUDENT_OFF, off?.reason ?? '')}${off?.since ? ` since ${fmtDay(off.since)}` : ''}`,
    };
  }

  private show(b: Pick<FamilyBack, 'id' | 'child' | 'name' | 'centerId' | 'center' | 'kids' | 'surname'>, f: AdminFamily | undefined, off: { reason: string; since: string | null } | null | undefined, centerId: string): void {
    const moving = centerId ? centerId !== b.centerId : off?.reason === 'moving';
    this.formError.set('');
    this.place.set(moving ? 'new' : 'old');
    this.to.set(moving ? centerId : '');
    this.back.set({
      ...b, since: off?.since ?? null, parent: f?.parentName ?? null, off: !!f?.inactive, linkedOn: f?.activatedAt ? phDay(f.activatedAt) : null, noPhone: !!f?.noPhone, pin: !!f?.pinSet, consentOn: f?.consentSignedOn ?? null,
    });
  }

  /** One child, with the family when it moves to a new center. "centerId": where it was asked for. */
  openChild(s: AdminStudent, centerId = ''): void {
    const f = s.familyId ? this.familyOf().get(s.familyId) : undefined;
    const together = new Set((f?.inactive?.children ?? []).map((c) => c.id));
    const kids = [
      this.kid(s, 'back', s.inactive?.classes ?? []),
      ...this.siblings(s).map((k) => this.kid(k, !k.left || k.inactive?.reason === 'moving' || together.has(k.id) ? 'along' : 'ask', k.inactive?.classes ?? [])),
    ];
    this.show({ id: s.id, child: true, name: fullName(s), centerId: s.centerId, center: s.center, kids, surname: s.surname ?? '' }, f, s.inactive, centerId);
  }

  /** The parent and the children made inactive together; those who had left before only when ticked. */
  openFamily(f: AdminFamily, centerId = ''): void {
    const had = new Map((f.inactive?.children ?? []).map((c) => [c.id, c.classes]));
    const kids = f.children
      .map((k) => this.childOf().get(k.id))
      .filter((s): s is AdminStudent => !!s)
      .map((s) => this.kid(s, had.has(s.id) ? 'back' : 'ask', had.get(s.id) ?? s.inactive?.classes ?? []));
    this.show({ id: f.id, child: false, name: f.parentName, centerId: f.centerId, center: f.center, kids, surname: '' }, f, f.inactive, centerId);
  }

  async activate(b: FamilyBack, on: FamilyOn, event?: Event): Promise<void> {
    const at = this.centerName(on.centerId);
    const moved = on.centerId !== b.centerId;
    const who = b.child && !(moved && b.parent) ? b.name : `${own(b.parent ?? b.name)} family`;
    const names = [...new Set(on.children.flatMap((c) => c.classIds))].map((id) => this.classOf().get(id)?.name ?? '');
    const ok = await this.change(
      { title: `Activating ${who}`, detail: at, from: event, done: { title: moved ? `${who} moved to ${at}` : `${who} is active again`, detail: joinNames(names) || 'No class yet' } },
      () => (b.child ? this.admin.studentOn(b.id, on) : this.admin.familyOn(b.id, on)),
    );
    if (ok) this.back.set(null);
  }
}
