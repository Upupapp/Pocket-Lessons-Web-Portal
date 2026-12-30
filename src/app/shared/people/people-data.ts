import { inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { AdminCenter } from '../../core/admin-models';
import { AdminService, adminError } from '../../core/admin.service';
import { Confirm } from '../../core/confirm';
import { Processing, ProcessOptions } from '../../core/processing';

/** What the four people pages share: their records, read together, and changes behind the loader. */
export abstract class PeopleData {
  protected readonly admin = inject(AdminService);
  protected readonly processing = inject(Processing);
  protected readonly confirm = inject(Confirm);
  protected readonly router = inject(Router);
  readonly centers = signal<AdminCenter[]>([]);
  readonly loaded = signal(false);
  /** At the top of the page; the window that is open has its own. */
  readonly error = signal('');
  readonly formError = signal('');
  readonly busy = signal(false);

  /** Reads everything the page shows. */
  protected abstract fetch(): Promise<void>;

  async load(): Promise<void> {
    try {
      await this.fetch();
      this.error.set('');
    } catch (e) {
      this.error.set(adminError(e));
    } finally {
      this.loaded.set(true);
    }
  }

  /** One change, and the lists read again before the loader says it is done. True when it went through. */
  protected async change(o: ProcessOptions, work: () => Promise<unknown>): Promise<boolean> {
    this.formError.set('');
    this.busy.set(true);
    const r = await this.processing.run({
      errorText: adminError,
      ...o,
      run: async () => {
        await work();
        // The change is made, also when the lists cannot be read again now.
        await this.load();
      },
    });
    this.busy.set(false);
    if (!r.ok) this.formError.set(r.error);
    return r.ok;
  }

  /** A link has done its job (?add=1): a reload or Back does not open its window again. */
  protected used(...params: string[]): void {
    void this.router.navigate([], { queryParams: Object.fromEntries(params.map((p) => [p, null])), queryParamsHandling: 'merge', replaceUrl: true });
  }

  centerName(id: string | null | undefined): string {
    return this.centers().find((c) => c.id === id)?.name ?? '';
  }
}
