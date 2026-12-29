/**
 * Production build (Netlify). An empty apiUrl keeps the pilot preview: data stays in this browser.
 * Set it to the staging or production API address once that server is live.
 */
export const environment = {
  apiUrl: '',
  /** "staging" on the live site: turns on "Get the app" (app-promo.ts). Never shown to people. Empty everywhere else. */
  stage: '',
};
