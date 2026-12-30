import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, input, model, output, signal } from '@angular/core';
import type { AdminCenter, AdminClass, FamilyOn as FamilyOnInput } from '../../core/admin-models';
import { plural } from '../../core/models';
import { OldClass, fmtDay, joinNames } from '../../core/people';
import { Ic } from './ic';
import type { Effect } from './off-window';
import { OnWindow, Place } from './on-window';

/** One child of the family, in the window. */
export interface KidBack {
  id: string;
  /** "Ella Robles", "Ella", and "Grade 3 · Pagbasa, Titik" */
  name: string;
  first: string;
  grade: number;
  about: string;
  /**
   * back: active again. along: goes with the family to a new center only (a brother or sister who is active, or was made
   * inactive to move). ask: was inactive before the others, so comes back only when ticked.
   */
  as: 'back' | 'along' | 'ask';
  active: boolean;
  /** "Dropped since 3 Nov 2026" */
  since: string;
  /** The classes from before, and the ones they are in now. */
  old: OldClass[];
  now: string[];
}
/** A family, or one child of it, about to be active again. */
export interface FamilyBack {
  id: string;
  /** Opened for one child, on the Students page. */
  child: boolean;
  name: string;
  centerId: string;
  center: string;
  since: string | null;
  kids: KidBack[];
  /** The parent; none: a child without a family in Pocket Lessons. */
  parent: string | null;
  surname: string;
  /** The family itself is inactive. */
  off: boolean;
  /** The day its phone was linked, and AHA's consent form signed. */
  linkedOn: string | null;
  noPhone: boolean;
  pin: boolean;
  consentOn: string | null;
}

/**
 * Activate a child or a whole family again. At the old center with the old classes; at a new one the whole family together,
 * as its phone follows one center, with a class for each child when it is known already.
 */
@Component({
  selector: 'pl-family-on',
  imports: [Ic, NgTemplateOutlet, OnWindow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: contents' },
  template: `
    @let f = family();
    <pl-on-window
      [title]="'Activate ' + f.name + ' again'" [lead]="lead()" [centers]="centers()" [oldId]="f.centerId" [oldCenter]="f.center" [newText]="newText()" [since]="f.since" [effects]="effects()"
      [action]="f.child && f.parent && place() === 'new' ? 'Activate the family' : 'Activate'" [(place)]="place" [(to)]="to" [busy]="busy()" [error]="error()" (toChange)="there.set({})" (send)="go($event)" (closed)="closed.emit()"
    >
      <div old>
        @for (k of f.kids; track k.id) {
          @if (k.as === 'back') {
            <p class="sub">Old classes @if (!f.child) { of {{ k.first }} <i>({{ k.grade ? 'Grade ' + k.grade : 'grade not set' }})</i> }</p>
            <ng-container [ngTemplateOutlet]="ticks" [ngTemplateOutletContext]="{ $implicit: k }" />
          } @else if (k.as === 'ask' && !f.child) {
            <p class="sub">{{ k.first }} <i>({{ k.grade ? 'Grade ' + k.grade : 'grade not set' }})</i></p>
            <label class="tick"><input type="checkbox" name="also" [checked]="also().has(k.id)" (change)="flipAlso(k)" /><span>Bring {{ k.first }} back too<small>{{ k.since }}, before the family</small></span></label>
            @if (also().has(k.id)) { <ng-container [ngTemplateOutlet]="ticks" [ngTemplateOutletContext]="{ $implicit: k }" /> }
          }
        } @empty { <p class="note">No children in this family.</p> }
      </div>
      <div new>
        @if (!to()) {
          <p class="sub">Classes there</p>
          <p class="note">After the center, a class can be chosen for {{ f.kids.length === 1 ? f.kids[0].first : 'each child' }}.</p>
        } @else {
          <p class="sub">{{ f.parent ? 'The family' : 'The child' }} <i>(classes can be chosen later)</i></p>
          @for (k of f.kids; track k.id) {
            <div class="kid">
              @if (k.as === 'ask') {
                <label class="tick"><input type="checkbox" name="also" [checked]="also().has(k.id)" (change)="flipAlso(k)" /><span><b>{{ k.name }}</b><small>{{ k.since }}. Tick to bring {{ k.first }} back too.</small></span></label>
              } @else { <span><b>{{ k.name }}</b><small>{{ k.about }}</small></span> }
              @if (k.as !== 'ask' || also().has(k.id)) {
                <select class="select" name="class" [attr.aria-label]="'Class for ' + k.name" (change)="choose(k, $any($event.target).value)">
                  <option value="" [selected]="!there()[k.id]">No class yet</option>
                  @for (c of classesThere(); track c.id) { <option [value]="c.id" [selected]="there()[k.id] === c.id">{{ c.name }} · {{ c.program }}</option> }
                </select>
              }
            </div>
          }
          @if (f.parent) {
            <div class="kid">
              <span><b>{{ f.parent }}</b><small>Parent</small></span>
              <span class="keeps"><pl-ic n="phone" [s]="19" />{{ f.linkedOn ? (f.pin ? 'The same phone and PIN' : 'The same phone') : f.noPhone ? 'No phone · Hub Mode' : 'No phone linked yet' }}</span>
            </div>
          }
        }
      </div>
    </pl-on-window>

    <ng-template #ticks let-k>
      @for (c of k.old; track c.id) {
        @let open = here(c.id);
        <label class="tick" [class.off]="!open">
          <input type="checkbox" name="old" [checked]="open && !not().has(k.id + c.id)" [disabled]="!open" (change)="flipOld(k, c)" />
          <span>{{ c.name }} · {{ c.program }}<small>{{ open ? about(open) : gone(c.id) }}</small></span>
        </label>
      } @empty { <p class="note">None. Classes can be chosen later, on the Students page.</p> }
    </ng-template>
  `,
  styleUrl: './windows.scss',
})
export class FamilyOn {
  readonly family = input.required<FamilyBack>();
  readonly centers = input.required<AdminCenter[]>();
  /** The active classes of every center. */
  readonly classes = input.required<AdminClass[]>();
  readonly busy = input(false);
  readonly error = input('');
  readonly place = model<Place>('old');
  readonly to = model('');
  readonly send = output<{ on: FamilyOnInput; event: Event }>();
  readonly closed = output<void>();

  /** Old classes that were unticked (child and class), children ticked to come back too, and the class of each at the new center. */
  readonly not = signal<ReadonlySet<string>>(new Set());
  readonly also = signal<ReadonlySet<string>>(new Set());
  readonly there = signal<Record<string, string>>({});
  private readonly byId = computed(() => new Map(this.classes().map((c) => [c.id, c])));
  readonly classesThere = computed(() => this.classes().filter((c) => c.centerId === this.to()));

  readonly lead = computed(() => {
    const f = this.family();
    if (!f.child) return 'The parent and the children come back together, and every record is still there.';
    return f.parent ? 'A family’s phone follows one center, so a child changes center together with the whole family.' : 'Every assessment and lesson result is still there.';
  });
  readonly newText = computed(() => {
    const f = this.family();
    if (!f.child) return 'The whole family moves together.';
    return f.parent ? `The whole ${f.surname ? f.surname + ' ' : ''}family moves together.` : 'With every assessment and result.';
  });

  /** An old class that is open at the old center: only those can be ticked. */
  here(id: string): AdminClass | undefined {
    const c = this.byId().get(id);
    return c?.centerId === this.family().centerId ? c : undefined;
  }
  gone(id: string): string {
    const c = this.byId().get(id);
    return c ? `A class of ${c.center}.` : 'This class is inactive. Activate it first, on the Classes page.';
  }
  about(c: AdminClass): string {
    return `${plural(c.children, 'child', 'children')} · ${c.teachers.length ? joinNames(c.teachers) : 'no teacher now'}`;
  }

  flipOld(k: KidBack, c: OldClass): void {
    this.not.set(flipped(this.not(), k.id + c.id));
  }
  flipAlso(k: KidBack): void {
    this.also.set(flipped(this.also(), k.id));
  }
  choose(k: KidBack, classId: string): void {
    this.there.update((t) => ({ ...t, [k.id]: classId }));
  }

  /** Who is active after this, at the place chosen. */
  private readonly coming = computed(() => {
    const f = this.family();
    const old = this.place() === 'old';
    return f.kids.filter((k) => k.as === 'back' || (k.as === 'along' && !old) || (k.as === 'ask' && this.also().has(k.id) && !(old && f.child)));
  });

  readonly effects = computed<Effect[]>(() => {
    const f = this.family();
    const old = this.place() === 'old';
    const to = this.centers().find((c) => c.id === this.to())?.name ?? 'the new center';
    const out: Effect[] = [];
    if (f.child && old) {
      const first = f.kids[0].first;
      const stay = f.kids.filter((k) => k !== f.kids[0] && !k.active).map((k) => k.first);
      if (f.off) out.push({ icon: 'family', text: `The family of ${f.parent} is active again too.` });
      if (stay.length) out.push({ icon: 'pause', text: `${joinNames(stay)} ${stay.length === 1 ? 'stays' : 'stay'} inactive.${f.off ? ' To bring everyone back at once, use **Parents and families**.' : ''}` });
      if (f.linkedOn) out.push({ icon: 'phone', text: `The family’s phone shows ${first}’s lessons again.` });
      return [...out, { icon: 'shield', text: 'Assessments, lesson results and attendance go on from where they stopped.' }];
    }
    if (f.linkedOn)
      out.push({
        icon: 'phone',
        text: old ? `The phone linked on ${fmtDay(f.linkedOn)} works again${f.pin ? ' with the same PIN' : ''}. No new code is needed.` : `The family’s phone stays linked, and from now on it shows the lessons of ${to}.`,
      });
    else if (f.parent) out.push({ icon: 'phone', text: f.noPhone ? 'The family has no phone. The children use Hub Mode at the center.' : 'No phone is linked yet. Make a **New phone code** afterwards, in Parents and families.' });
    if (!old) {
      for (const k of f.kids.filter((x) => x.active && x.now.length)) out.push({ icon: 'board', text: `${k.first} is active at ${f.center} now, and leaves ${joinNames(k.now)} there.` });
      out.push({ icon: 'shield', text: `Assessments and lesson results go with the ${f.kids.length === 1 ? 'child' : 'children'}. Attendance stays with the old classes.` });
    } else if (f.consentOn) out.push({ icon: 'form', text: `The consent form signed on ${fmtDay(f.consentOn)} is still on file.` });
    return out;
  });

  go(e: { centerId: string; day: string; event: Event }): void {
    const old = this.place() === 'old';
    const children = this.coming().map((k) => ({
      id: k.id,
      classIds: old ? k.old.filter((c) => this.here(c.id) && !this.not().has(k.id + c.id)).map((c) => c.id) : [this.there()[k.id]].filter(Boolean),
    }));
    this.send.emit({ on: { centerId: e.centerId, day: e.day, children }, event: e.event });
  }
}

function flipped(set: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}
