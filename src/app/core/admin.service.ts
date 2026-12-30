import { Injectable } from '@angular/core';
import { AdminDemoError, AdminDemoState, AdminDemoStore, DEMO_PROGRAMS, DEMO_SCHOOL_YEARS, sampleState, upgradeState } from './admin-demo';
import {
  ActivationCodeInfo,
  AdminCenter,
  AdminClass,
  AdminFamily,
  AdminOverview,
  AdminStaff,
  AdminStudent,
  AuditEntry,
  ClassInput,
  ClassOn,
  Enrollment,
  EnrollStatus,
  DatabaseState,
  ImportPreviewRow,
  ImportResult,
  ImportRow,
  Program,
  SchoolYear,
  SchoolYearInput,
  FamilyInput,
  FamilyOn,
  FamilyPatch,
  OffInput,
  SetupLinkInfo,
  StaffInput,
  StaffOn,
  StaffPatch,
  StaffRoleKey,
  StudentPatch,
} from './admin-models';
import { ApiError, OFFLINE_MESSAGE, api, apiMode } from './api';
import { CodeSlip, PhoneCodeItem, PhoneCodesResult, PhoneRequestDetail } from './phone-codes';
import { DEMO_ROUTINE_TIMES, RoutineTime } from './part-timers';
import { local } from './storage';

/** The browser-only administrator store, shared with sign-in (setup links, invitation codes) in the preview. */
let demoStore: AdminDemoStore | null = null;
export function adminDemo(): AdminDemoStore {
  if (!demoStore) {
    const saved = local.get<AdminDemoState | null>('admin', null);
    const origin = typeof location !== 'undefined' ? location.origin : 'http://localhost:4200';
    demoStore = new AdminDemoStore(saved?.version === 1 ? upgradeState(saved) : sampleState(), (s) => local.set('admin', s), origin);
  }
  return demoStore;
}

/** Turns API and preview errors into a message the administrator can read. */
export function adminError(err: unknown): string {
  if (err instanceof ApiError || err instanceof AdminDemoError) return err.message;
  return OFFLINE_MESSAGE;
}

/** The browser-only preview keeps the lists to read; changing them needs the server. */
const needsServer = (): never => {
  throw new AdminDemoError('This works with the Pocket Lessons server (not in the browser-only preview).');
};

const qs = (params: Record<string, string | boolean | undefined>) => {
  const p = Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== false);
  return p.length ? '?' + p.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&') : '';
};

/**
 * The AHA-wide administrator's data.
 * - With the API: `/api/v1/admin/*` (ADMIN role only).
 * - Pilot preview: the same records and rules, kept in this browser.
 */
@Injectable({ providedIn: 'root' })
export class AdminService {
  private run<T>(apiCall: () => Promise<T>, demoCall: (d: AdminDemoStore) => T): Promise<T> {
    if (apiMode) return apiCall();
    try {
      return Promise.resolve(demoCall(adminDemo()));
    } catch (err) {
      return Promise.reject(err);
    }
  }

  overview(): Promise<AdminOverview> {
    return this.run(() => api.get<AdminOverview>('/admin/overview'), (d) => d.overview());
  }

  centers(): Promise<AdminCenter[]> {
    return this.run(() => api.get<AdminCenter[]>('/admin/centers'), (d) => d.centers());
  }

  createCenter(name: string): Promise<AdminCenter> {
    return this.run(() => api.post<AdminCenter>('/admin/centers', { name }), (d) => d.createCenter(name));
  }

  /** Allow (or stop) the labelled computer voice at one center. */
  setComputerVoice(centerId: string, on: boolean): Promise<AdminCenter> {
    return this.run(() => api.patch<AdminCenter>(`/admin/centers/${centerId}`, { computerVoice: on }), (d) => d.setComputerVoice(centerId, on));
  }

  setInvitation(centerId: string, action: 'new' | 'on' | 'off'): Promise<AdminCenter> {
    return this.run(() => api.post<AdminCenter>(`/admin/centers/${centerId}/invitation`, { action }), (d) => d.setInvitation(centerId, action));
  }

  staff(centerId?: string): Promise<AdminStaff[]> {
    return this.run(() => api.get<AdminStaff[]>(`/admin/staff${qs({ centerId })}`), (d) => d.staff(centerId));
  }

  createStaff(input: StaffInput): Promise<{ staff: AdminStaff; setupLink: SetupLinkInfo }> {
    return this.run(() => api.post<{ staff: AdminStaff; setupLink: SetupLinkInfo }>('/admin/staff', input), (d) => d.createStaff(input));
  }

  newSetupLink(staffId: string): Promise<{ setupLink: SetupLinkInfo }> {
    return this.run(() => api.post<{ setupLink: SetupLinkInfo }>(`/admin/staff/${staffId}/setup-link`, {}), (d) => d.newSetupLink(staffId));
  }

  updateStaff(staffId: string, patch: StaffPatch): Promise<AdminStaff> {
    return this.run(() => api.patch<AdminStaff>(`/admin/staff/${staffId}`, patch), (d) => d.updateStaff(staffId, patch));
  }

  // ---------------------------------------------------------------- inactive and active again (30 Dec 2026)
  staffOff(id: string, input: OffInput): Promise<unknown> {
    return this.run(() => api.post(`/admin/staff/${id}/inactive`, input), needsServer);
  }

  staffOn(id: string, input: StaffOn): Promise<unknown> {
    return this.run(() => api.post(`/admin/staff/${id}/activate`, input), needsServer);
  }

  /** Only an account added by mistake, with no records. */
  deleteStaff(id: string): Promise<void> {
    return this.run(() => api.delete(`/admin/staff/${id}`), needsServer);
  }

  studentOff(id: string, input: OffInput): Promise<unknown> {
    return this.run(() => api.post(`/admin/students/${id}/inactive`, input), needsServer);
  }

  studentOn(id: string, input: FamilyOn): Promise<unknown> {
    return this.run(() => api.post(`/admin/students/${id}/activate`, input), needsServer);
  }

  /** Added by mistake; or "parent": the parent asked AHA to erase the child's details. */
  deleteStudent(id: string, why?: 'parent'): Promise<void> {
    return this.run(() => api.delete(`/admin/students/${id}${qs({ why })}`), needsServer);
  }

  /** "word": how AHA's monthly report counts the children of a family that left the program. */
  familyOff(id: string, input: OffInput & { word?: string }): Promise<unknown> {
    return this.run(() => api.post(`/admin/families/${id}/inactive`, input), needsServer);
  }

  familyOn(id: string, input: FamilyOn): Promise<unknown> {
    return this.run(() => api.post(`/admin/families/${id}/activate`, input), needsServer);
  }

  deleteFamily(id: string, why?: 'parent'): Promise<void> {
    return this.run(() => api.delete(`/admin/families/${id}${qs({ why })}`), needsServer);
  }

  /** "joinClassId": the class its children go on in. */
  classOff(id: string, input: OffInput & { joinClassId?: string }): Promise<unknown> {
    return this.run(() => api.post(`/admin/classes/${id}/inactive`, input), needsServer);
  }

  classOn(id: string, input: ClassOn): Promise<unknown> {
    return this.run(() => api.post(`/admin/classes/${id}/activate`, input), needsServer);
  }

  /** The active classes; with "includeInactive" the others too. */
  classes(centerId?: string, includeInactive = false): Promise<AdminClass[]> {
    return this.run(() => api.get<AdminClass[]>(`/admin/classes${qs({ centerId, includeInactive })}`), (d) => d.classes(centerId));
  }

  saveClass(classId: string, input: ClassInput): Promise<AdminClass> {
    return this.run(() => api.put<AdminClass>(`/admin/classes/${classId}`, input), (d) => d.saveClass(classId, input));
  }

  /** "Give a class": the classes this teacher teaches. The other teachers of those classes stay. */
  setTeacherClasses(staffId: string, classIds: string[]): Promise<AdminStaff> {
    return this.run(() => api.put<AdminStaff>(`/admin/staff/${staffId}/classes`, { classIds }), (d) => d.setTeacherClasses(staffId, classIds));
  }

  /** Only a class added by mistake, with no records. */
  deleteClass(classId: string): Promise<void> {
    return this.run(() => api.delete(`/admin/classes/${classId}`), (d) => d.deleteClass(classId));
  }

  /** The active families; with "includeInactive" the others too. */
  families(centerId?: string, includeInactive = false): Promise<AdminFamily[]> {
    return this.run(() => api.get<AdminFamily[]>(`/admin/families${qs({ centerId, includeInactive })}`), (d) => d.families(centerId));
  }

  createFamily(input: FamilyInput): Promise<{ family: AdminFamily; code: ActivationCodeInfo }> {
    return this.run(() => api.post<{ family: AdminFamily; code: ActivationCodeInfo }>('/admin/families', input), (d) => d.createFamily(input));
  }

  updateFamily(familyId: string, patch: FamilyPatch): Promise<AdminFamily> {
    return this.run(() => api.patch<AdminFamily>(`/admin/families/${familyId}`, patch), (d) => d.updateFamily(familyId, patch));
  }

  /** A teacher's request from a tracker for the phone app's codes, each child's state with it (18 Dec). */
  phoneRequest(id: string): Promise<PhoneRequestDetail> {
    return this.run(() => api.get<PhoneRequestDetail>(`/admin/phone-requests/${id}`), needsServer);
  }

  /** Adds the chosen children where needed and makes one code per family; the codes come back once, for the slips. */
  makePhoneCodes(id: string, items: PhoneCodeItem[]): Promise<PhoneCodesResult> {
    return this.run(() => api.post<PhoneCodesResult>(`/admin/phone-requests/${id}/codes`, { items }), needsServer);
  }

  closePhoneRequest(id: string): Promise<void> {
    return this.run(() => api.post<void>(`/admin/phone-requests/${id}/done`, {}), needsServer);
  }

  /** New codes for the chosen families, as slips. */
  familyCodes(familyIds: string[]): Promise<{ slips: CodeSlip[] }> {
    return this.run(() => api.post<{ slips: CodeSlip[] }>('/admin/families/codes', { familyIds }), needsServer);
  }

  newCode(familyId: string): Promise<{ code: ActivationCodeInfo }> {
    return this.run(() => api.post<{ code: ActivationCodeInfo }>(`/admin/families/${familyId}/code`, {}), (d) => d.newCode(familyId));
  }

  resetPin(familyId: string): Promise<AdminFamily> {
    return this.run(() => api.post<AdminFamily>(`/admin/families/${familyId}/reset-pin`, {}), (d) => d.resetPin(familyId));
  }

  students(q: { centerId?: string; classId?: string; includeLeft?: boolean } = {}): Promise<AdminStudent[]> {
    return this.run(() => api.get<AdminStudent[]>(`/admin/students${qs(q)}`), (d) => d.students(q));
  }

  updateStudent(studentId: string, patch: StudentPatch): Promise<AdminStudent> {
    return this.run(() => api.patch<AdminStudent>(`/admin/students/${studentId}`, patch), (d) => d.updateStudent(studentId, patch));
  }


  // ---------------------------------------------------------------- programs, school years, enrollments, import (Plan 02)
  /** The program list: the active ones for the class form, or every one (with class counts) for the Programs page. */
  programs(all = false): Promise<Program[]> {
    return this.run(
      () => api.get<Program[]>(all ? '/admin/programs' : '/programs'),
      () => DEMO_PROGRAMS.map((name, i) => ({ id: `prg_demo_${i}`, name, active: true, sortOrder: i + 1, classes: 0 })),
    );
  }

  addProgram(name: string): Promise<Program> {
    return this.run(() => api.post<Program>('/admin/programs', { name }), needsServer);
  }

  updateProgram(id: string, patch: { name?: string; active?: boolean; sortOrder?: number }): Promise<Program> {
    return this.run(() => api.patch<Program>(`/admin/programs/${id}`, patch), needsServer);
  }

  /** AHA's suggested times for the parts of the AHA Lesson Routine (Plan 07, step 3): every teacher reads them. */
  routineTimes(): Promise<RoutineTime[]> {
    return this.run(() => api.get<RoutineTime[]>('/routine-times'), () => DEMO_ROUTINE_TIMES);
  }

  /** The administrator saves the whole list: parts left out have no suggested time. */
  saveRoutineTimes(times: Pick<RoutineTime, 'part' | 'seconds' | 'kind' | 'timeUp'>[]): Promise<RoutineTime[]> {
    return this.run(() => api.put<RoutineTime[]>('/admin/routine-times', { times }), needsServer);
  }

  schoolYears(): Promise<SchoolYear[]> {
    return this.run(() => api.get<SchoolYear[]>('/admin/school-years'), () => DEMO_SCHOOL_YEARS);
  }

  addSchoolYear(input: SchoolYearInput): Promise<SchoolYear> {
    return this.run(() => api.post<SchoolYear>('/admin/school-years', input), needsServer);
  }

  /** Changes the year's dates, makes it current, or sets its programs' round months (Plan 13, step 16). */
  updateSchoolYear(id: string, patch: Partial<SchoolYearInput> & { current?: true; rounds?: SchoolYear['rounds'] }): Promise<SchoolYear> {
    return this.run(() => api.patch<SchoolYear>(`/admin/school-years/${id}`, patch), needsServer);
  }

  /** Enrols a child in one more class (or back in an ended one). Returns all of the child's classes. */
  enrol(studentId: string, classId: string, startedOn?: string): Promise<Enrollment[]> {
    return this.run(() => api.post<Enrollment[]>(`/admin/students/${studentId}/enrollments`, { classId, startedOn }), needsServer);
  }

  updateEnrollment(id: string, patch: { status?: EnrollStatus; startedOn?: string; endedOn?: string | null; reason?: string }): Promise<Enrollment[]> {
    return this.run(() => api.patch<Enrollment[]>(`/admin/enrollments/${id}`, patch), needsServer);
  }

  /** AHA's four Centralized Databases and the state of each (Plan 14, step 14). */
  databaseState(): Promise<DatabaseState> {
    return this.run(() => api.get<DatabaseState>('/admin/database'), () => ({ lists: [], others: [] }));
  }

  importPreview(rows: ImportRow[], centerId?: string): Promise<ImportPreviewRow[]> {
    return this.run(() => api.post<ImportPreviewRow[]>('/admin/import/preview', { rows, centerId }), needsServer);
  }

  importCommit(rows: ImportRow[], centerId?: string): Promise<ImportResult> {
    return this.run(() => api.post<ImportResult>('/admin/import/commit', { rows, centerId }), needsServer);
  }

  audit(centerId?: string, limit = 100): Promise<AuditEntry[]> {
    return this.run(() => api.get<AuditEntry[]>(`/admin/audit${qs({ centerId, limit: String(limit) })}`), (d) => d.audit(centerId, limit));
  }
}
