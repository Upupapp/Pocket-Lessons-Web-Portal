import { describe, expect, it } from 'vitest';
import { describeAudit, programChoices } from './admin-models';

describe('class form program choices', () => {
  const listed = ['TaRL Pagbasa', 'TaRL Reading', 'TaRL Numeracy'];

  it('puts a class’s older program name (not on the list) first, so the class can be saved unchanged', () => {
    expect(programChoices(listed, 'TaRL English')).toEqual(['TaRL English', ...listed]);
  });

  it('shows only the list for a new class, or a class already on a listed program', () => {
    expect(programChoices(listed, '')).toEqual(listed);
    expect(programChoices(listed, 'TaRL Reading')).toEqual(listed);
  });
});

describe('activity log words (live QA run of 23 Dec 2026, P-13)', () => {
  // Every action + record pair the server writes to the activity log (checked against the API code on 23 Dec 2026).
  const written: [string, string][] = [
    ['activate', 'family'], ['alpabasa-export', 'center'], ['archive', 'lesson'], ['attendance-phone', 'class'],
    ['class-request', 'user'], ['class-request-back', 'user'], ['computer-voice', 'media'], ['computer-voice-off', 'center'],
    ['computer-voice-on', 'center'], ['consent', 'family'], ['copy', 'lesson'], ['create', 'alpabasa-test'],
    ['create', 'assessment'], ['create', 'center'], ['create', 'class'], ['create', 'family'], ['create', 'learner'],
    ['create', 'media'], ['create', 'numeracy-check'], ['create', 'program'], ['create', 'school-year'], ['create', 'unit'],
    ['database-load', 'center'], ['deactivate', 'user'], ['delete', 'class'], ['delete', 'learner'], ['delete', 'lesson'],
    ['delete', 'media'], ['delete', 'sent-work'], ['delete', 'unit'], ['dropped', 'enrollment'], ['enrol', 'learner'],
    ['hub-pack', 'user'], ['hub-results', 'family'], ['hub-work', 'family'], ['import', 'class'], ['import', 'family'],
    ['import', 'learner'], ['inactive', 'enrollment'], ['invitation-off', 'center'], ['invitation-on', 'center'],
    ['invite', 'user'], ['left', 'learner'], ['move-center', 'family'], ['move-center', 'learner'], ['move-level', 'learner'],
    ['move-program', 'tracker'], ['move-remove', 'learner'], ['move-remove', 'tracker'], ['new-activation-code', 'family'],
    ['new-invitation-code', 'center'], ['new-setup-link', 'user'], ['paper-check', 'result'], ['phone-request', 'tracker'],
    ['phone-request-back', 'tracker'], ['phone-request-done', 'tracker'], ['publish', 'lesson'], ['publish-anyway', 'lesson'],
    ['reactivate', 'user'], ['report-export', 'report'], ['report-partners', 'center'], ['report-targets', 'center'],
    ['reset-pin', 'family'], ['restore', 'lesson'], ['restore', 'unit'], ['round-months', 'school-year'], ['send', 'lesson'],
    ['session-add', 'session'], ['session-change', 'session'], ['session-phone', 'user'], ['session-remove', 'session'],
    ['set-current', 'school-year'], ['super-parent-edit', 'family'], ['time-approve', 'user'], ['time-reopen', 'user'],
    ['time-submit', 'user'], ['tool-edit', 'assessment-tool'], ['tool-original', 'assessment-tool'],
    ['tracker-create', 'tracker'], ['tracker-delete', 'tracker'], ['tracker-export', 'tracker'],
    ['tracker-finisher-enrol', 'learner'], ['tracker-link', 'tracker'], ['tracker-restore', 'tracker'],
    ['tracker-trash', 'tracker'], ['trash', 'lesson'], ['trash', 'unit'], ['trash-expired', 'lesson'], ['unarchive', 'unit'],
    ['unpublish', 'lesson'], ['update', 'alpabasa-test'], ['update', 'assessment'], ['update', 'class'],
    ['update', 'enrollment'], ['update', 'family'], ['update', 'learner'], ['update', 'media'], ['update', 'numeracy-check'],
    ['update', 'program'], ['update', 'routine-times'], ['update', 'school-year'], ['update', 'teacher-classes'],
    ['update', 'unit'], ['update', 'user'], ['visit-add', 'family'], ['visit-fix', 'family'], ['volunteers-export', 'center'],
  ];

  it('gives every entry a plain sentence, never the raw action or record name', () => {
    for (const [action, entity] of written) {
      const words = describeAudit({ action, entity });
      expect(words, `${action} ${entity}`).toMatch(/^[A-Z]/);
      if (action.includes('-')) expect(words, `${action} ${entity}`).not.toContain(action);
      if (entity.includes('-')) expect(words, `${action} ${entity}`).not.toContain(entity);
    }
  });

  it('reads the way the report asked for', () => {
    expect(describeAudit({ action: 'tracker-export', entity: 'tracker' })).toBe("Exported a tracker as AHA's file");
    expect(describeAudit({ action: 'create', entity: 'alpabasa-test' })).toBe('Added an Alpabasa test');
    expect(describeAudit({ action: 'delete', entity: 'sent-work' })).toBe("Removed a parent's photo or recording");
    expect(describeAudit({ action: 'time-approve', entity: 'user' })).toBe("Approved a teacher's month");
  });
});
