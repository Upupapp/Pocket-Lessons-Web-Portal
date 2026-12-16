import { Routes } from '@angular/router';
import { LOCAL_ONLY_ROUTES } from './local-only.routes';
import { adminGuard, anyStaffGuard, reportsGuard, signedInGuard, signedOutGuard, startRedirect } from './core/guards';
import { AdminShell } from './layout/admin-shell';
import { Shell } from './layout/shell';
import { StudioShell } from './layout/studio-shell';

const T = (title: string) => `${title} · Pocket Lessons`;

export const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [startRedirect], children: [] },
  {
    path: 'welcome/:step',
    canActivate: [signedOutGuard],
    title: T('Welcome'),
    loadComponent: () => import('./pages/welcome/welcome').then((m) => m.Welcome),
  },
  {
    path: 'sign-in',
    canActivate: [signedOutGuard],
    title: T('Sign in'),
    loadComponent: () => import('./pages/sign-in/sign-in').then((m) => m.SignIn),
  },
  {
    path: 'app',
    component: Shell,
    canActivate: [signedInGuard],
    children: [
      { path: '', title: T('Dashboard'), loadComponent: () => import('./pages/overview/overview').then((m) => m.Overview) },
      { path: 'lessons', title: T('Lessons'), loadComponent: () => import('./pages/lessons/lessons').then((m) => m.Lessons) },
      {
        path: 'lessons/import',
        title: T('Import a lesson file'),
        loadComponent: () => import('./pages/lesson-import/lesson-import').then((m) => m.LessonImport),
      },
      // The editor has its own full-width page now (/edit/:id); older links still arrive there.
      { path: 'lessons/:id', redirectTo: '/edit/:id' },
      { path: 'learners', title: T('Learners'), loadComponent: () => import('./pages/learners/learners').then((m) => m.Learners) },
      {
        path: 'learners/:id',
        title: T('Learner'),
        loadComponent: () => import('./pages/learner-detail/learner-detail').then((m) => m.LearnerDetail),
      },
      { path: 'results', title: T('Class results'), loadComponent: () => import('./pages/results/results').then((m) => m.Results) },
      // Assessments have their own page now (/assessment), like the trackers.
      { path: 'assess', redirectTo: '/assessment' },
      { path: 'center-trackers', title: T('Trackers'), loadComponent: () => import('./pages/trackers/tracker-list').then((m) => m.TrackerList) },
      { path: 'time', title: T('My time log'), loadComponent: () => import('./pages/time/my-time-log').then((m) => m.MyTimeLog) },
      { path: 'time-logs', title: T('Time logs'), loadComponent: () => import('./pages/time/time-review').then((m) => m.TimeReview) },
      { path: 'super-parents', title: T('Super Parents'), loadComponent: () => import('./pages/time/super-parents').then((m) => m.SuperParents) },
      { path: 'reports', title: T('Reports'), canActivate: [reportsGuard], loadComponent: () => import('./pages/reports/reports').then((m) => m.Reports) },
      // Trackers have their own page now (/trackers), like the lesson editor.
      { path: 'trackers', redirectTo: '/trackers' },
    ],
  },
  {
    // The lesson editor on its own page: no side menu, the whole width for the lesson and the child's phone.
    path: 'edit',
    component: StudioShell,
    canActivate: [signedInGuard],
    children: [
      {
        path: ':id',
        title: T('Lesson editor'),
        loadComponent: () => import('./pages/lesson-editor/lesson-editor').then((m) => m.LessonEditor),
      },
      { path: '', pathMatch: 'full', redirectTo: '/app/lessons' },
    ],
  },
  {
    // Assessments on their own page: no side menu, the assessment in the middle of the page and a top bar back to the
    // dashboard. Leaving with marks not saved asks first.
    path: 'assessment',
    component: StudioShell,
    canActivate: [signedInGuard],
    children: [
      {
        path: '',
        title: T('Assessments'),
        canDeactivate: [(c: import('./pages/assess/assess').Assess) => c.canLeave()],
        loadComponent: () => import('./pages/assess/assess').then((m) => m.Assess),
      },
    ],
  },
  {
    // Attendance & assessment trackers on their own page, like the lesson editor: no side menu, the whole width for
    // the sheet, and a top bar back to the Trackers page (set out like AHA's folders, Plan 13) and the dashboard.
    path: 'trackers',
    component: StudioShell,
    canActivate: [anyStaffGuard],
    children: [
      {
        path: '',
        title: T('Trackers'),
        data: { studio: true },
        loadComponent: () => import('./pages/trackers/tracker-list').then((m) => m.TrackerList),
      },
      { path: ':id', title: T('Attendance & assessment trackers'), loadComponent: () => import('./pages/trackers/trackers').then((m) => m.Trackers) },
    ],
  },
  {
    path: 'setup/:token',
    title: T('Set up your account'),
    loadComponent: () => import('./pages/setup/setup').then((m) => m.Setup),
  },
  {
    path: 'admin',
    component: AdminShell,
    canActivate: [adminGuard],
    children: [
      { path: '', title: T('Administrator'), loadComponent: () => import('./pages/admin/overview').then((m) => m.AdminOverviewPage) },
      { path: 'centers', title: T('Centers'), loadComponent: () => import('./pages/admin/centers').then((m) => m.AdminCentersPage) },
      { path: 'staff', title: T('Teachers and staff'), loadComponent: () => import('./pages/admin/staff').then((m) => m.AdminStaffPage) },
      { path: 'classes', title: T('Classes'), loadComponent: () => import('./pages/admin/classes').then((m) => m.AdminClassesPage) },
      { path: 'families', title: T('Parents and families'), loadComponent: () => import('./pages/admin/families').then((m) => m.AdminFamiliesPage) },
      { path: 'students', title: T('Students'), loadComponent: () => import('./pages/admin/students').then((m) => m.AdminStudentsPage) },
      { path: 'programs', title: T('Programs and school years'), loadComponent: () => import('./pages/admin/programs').then((m) => m.AdminProgramsPage) },
      { path: 'import', title: T('Import learners'), loadComponent: () => import('./pages/admin/import').then((m) => m.AdminImportPage) },
      { path: 'trackers', title: T('Trackers'), loadComponent: () => import('./pages/trackers/tracker-list').then((m) => m.TrackerList) },
      { path: 'time-logs', title: T('Time logs'), loadComponent: () => import('./pages/time/time-review').then((m) => m.TimeReview) },
      { path: 'super-parents', title: T('Super Parents'), loadComponent: () => import('./pages/time/super-parents').then((m) => m.SuperParents) },
      { path: 'reports', title: T('Reports'), loadComponent: () => import('./pages/reports/reports').then((m) => m.Reports) },
      { path: 'audit', title: T('Audit log'), loadComponent: () => import('./pages/admin/audit').then((m) => m.AdminAuditPage) },
    ],
  },
  // Local server only (ng serve), such as /get-the-app. Empty in the Netlify build.
  ...LOCAL_ONLY_ROUTES,
  { path: '**', redirectTo: '' },
];
