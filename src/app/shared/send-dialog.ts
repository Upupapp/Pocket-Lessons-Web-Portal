import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { DataService, LessonOrUnit } from '../core/data.service';
import { dayToOffer } from '../core/day-length';
import { noClass } from '../core/models';
import { Processing } from '../core/processing';
import { ClassPicker } from './class-picker';
import { ClassRequestDialog } from './class-request';
import { DayField } from './day-field';
import { FormDialog } from './form-dialog';

/**
 * "Send to another class" (AHA, 17 December 2026): the classes that get a lesson, or a whole story unit, from now on.
 * A published lesson keeps its version: children of a class ticked here get it at their phone's next check-in, those of
 * a class left out lose it, and what they finished stays. A draft only keeps the classes for when it is published.
 */
@Component({
  selector: 'pl-send-dialog',
  imports: [FormDialog, ClassPicker, ClassRequestDialog, DayField],
  template: `
    <pl-form-dialog #fd [title]="live() ? 'Send to another class' : 'Choose its classes'" [eyebrow]="name()" [lead]="lead()" (closed)="closed.emit()">
      <pl-class-picker [picked]="picked()" (pickedChange)="picked.set($event)" (ask)="asking.set(true)" />
      @if (live() && !picked().length && before().length) {
        <p class="note">Keep at least one class: a published lesson always goes to one.</p>
      } @else if (live() && lost().length) {
        <p class="note">Children in {{ names(lost()) }} no longer have it after their next check-in. What they finished stays.</p>
      }
      @if (asSent(); as l) {
        @if (picked().length) {
          <pl-day-field class="day" act="send" [lesson]="l" [day]="day()" (dayChange)="day.set($event)" />
        }
      }
      @if (error()) { <p class="dlg-error" role="alert">{{ error() }}</p> }
      <div class="dlg-actions">
        <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
        <button type="button" class="btn btn-primary" [disabled]="busy() || !changed() || (live() && !picked().length)" (click)="send(fd, $event)">{{ live() && added().length ? 'Send' : 'Save' }}</button>
      </div>
    </pl-form-dialog>
    @if (asking()) {
      <pl-class-request (closed)="asking.set(false)" />
    }
  `,
  styles: `
    .note { margin: 8px 0 0; font-size: 13.5px; line-height: 1.45; color: var(--ink-2); }
    .day { margin: 12px 0 4px; }
  `,
})
export class SendDialog {
  private readonly data = inject(DataService);
  private readonly processing = inject(Processing);
  readonly what = input.required<LessonOrUnit>();
  readonly closed = output<void>();
  /** It was sent, or its classes were saved. */
  readonly sent = output<void>();
  readonly busy = signal(false);
  readonly error = signal('');
  readonly asking = signal(false);

  readonly lessons = computed(() => this.data.lessonsOf(this.what()));
  /** The lesson, when it is one and not a whole unit. */
  private readonly one = computed(() => (this.what().kind === 'lesson' ? this.lessons()[0] : undefined));
  readonly name = computed(() => (this.one() ? this.one()!.title || 'Untitled lesson' : (this.data.unit(this.what().id)?.title ?? '')));
  /** Something in it is on the family phones, or would be if it had a class. */
  readonly live = computed(() => this.lessons().some((l) => l.status === 'published'));

  readonly before = computed(() => [...new Set(this.lessons().flatMap((l) => l.classIds ?? []))]);
  readonly picked = linkedSignal(() => this.before());
  /** A lesson has its day; a whole unit has none here (each part keeps its own). */
  private readonly offered = computed(() => (this.one() ? dayToOffer(this.one()!) : ''));
  readonly day = linkedSignal(() => this.offered());
  readonly added = computed(() => this.picked().filter((id) => !this.before().includes(id)));
  readonly lost = computed(() => this.before().filter((id) => !this.picked().includes(id)));
  readonly changed = computed(() => {
    const same = (ids: string[] = []) => ids.length === this.picked().length && ids.every((id) => this.picked().includes(id));
    return this.lessons().some((l) => !same(l.classIds)) || (!!this.picked().length && this.day() !== this.offered());
  });
  /** The lesson as it will be, for the minutes of its day in each class. */
  readonly asSent = computed(() => {
    const l = this.one();
    return l && { ...l, classIds: this.picked() };
  });

  readonly lead = computed(() => {
    const l = this.one();
    const all = this.lessons();
    if (all.some(noClass)) return 'The class it was sent to was removed, so no family phone has it now. Choose another class: its children get it at their phone’s next check-in.';
    if (!l) {
      if (!this.live()) return 'Every lesson in this story unit goes to these classes when you publish it.';
      const drafts = all.some((x) => x.status !== 'published');
      return `Every lesson in this story unit goes to the classes you tick. Published ones keep their version and reach the phones at their next check-in${drafts ? '; drafts go when you publish them' : ''}.`;
    }
    if (l.status === 'published') return `It stays at version ${l.version}. Children in the classes you tick get it at their phone’s next check-in.`;
    if (l.publishedAt) return `You changed it after publishing, so it goes to these classes when you publish version ${l.version + 1}.`;
    return 'It is still a draft, so it goes to these classes when you publish it.';
  });

  names(ids: string[]): string {
    const list = this.data.classes().filter((c) => ids.includes(c.id)).map((c) => c.name);
    return list.length < 3 ? list.join(' and ') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
  }

  async send(fd: FormDialog, event?: Event): Promise<void> {
    this.error.set('');
    const [picked, added, lost] = [this.picked(), this.names(this.added()), this.names(this.lost())];
    const live = this.live();
    const day = this.one() && picked.length && this.day() !== this.one()!.day ? this.day() : undefined;
    this.busy.set(true);
    const r = await this.processing.run({
      title: live && added ? `Sending to ${added}` : 'Saving its classes',
      detail: this.name(),
      from: event,
      run: () => this.data.sendToClasses(this.what(), picked, day),
      done:
        live && added
          ? { title: `Sent to ${added}`, detail: 'Its children get it at their phone’s next check-in.' }
          : { title: 'Classes saved', detail: live && lost ? `${lost}: off their phones at the next check-in.` : this.names(picked) || 'No class chosen yet' },
    });
    this.busy.set(false);
    if (!r.ok) return this.error.set(r.error);
    this.sent.emit();
    fd.close();
  }
}
