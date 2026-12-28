/* The first module app.js imports. It marks that the ES module graph started
   evaluating, so index.html's file:// fallback never loads app.bundle.js on
   top of it, even if a later module throws before the first render. */
import { initDesktop } from './desktop.js';   // no side effects of its own

document.documentElement.dataset.stackdBoot = 'started';

/* the Windows and Mac apps: outside links open in the browser (PRD 1.7.0 part G) */
initDesktop();
