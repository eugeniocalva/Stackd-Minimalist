/* Plans (PRD-meetings US-12): the Plan section in Settings (current plan,
   the two allowance bars, the plan cards with Subscribe, Restore and
   Manage), the two sheets the AI buttons open when a plan is missing or a
   pool is used up (AC-12.6), and the locked-button state with its cost
   hint (AC-12.5). Prices come from the store when the plugin answers,
   else from the PRD table. */

import { S, PLAN_POOLS, PLAN_PRICES, planName, commit, rerender } from '../store.js';
import { fmtDate } from '../dates.js';
import { esc } from '../util.js';
import { icon } from './icons.js';
import { toast, pinToViewport } from './primitives.js';
import { allowance, errorFor, isOnline, ALLOWANCE_TTL_MS } from '../ai.js';
import { available, offerings, buy, restore, manageUrl, PAID_TIERS, platform } from '../purchases.js';
import { TERMS_URL, PRIVACY_URL } from '../legal.js';
import * as agesignal from '../agesignal.js';
import * as account from '../account.js';
import { isDesktop, machine } from '../desktop.js';

/* the store says the user is under 18 (docs/prd-age-signals.md §04, 3) */
const MINOR_LINE = 'Plans need a parent’s approval, given in your store account.';

const BLURB = {
  plus: 'A 30-minute call most working days',
  pro: 'Two 30-minute calls every working day',
  max: 'About an hour of meetings every working day',
};
const poolLine = (tier) => `${PLAN_POOLS[tier].hours} h of audio · ${PLAN_POOLS[tier].summaries} summaries a month`;

/** Audio in hours and minutes: "7 h 50 min", "8 h", "45 min" (1.7.0, BUG-76). */
export function fmtHours(seconds) {
  const mins = Math.floor(Math.max(0, seconds || 0) / 60), h = Math.floor(mins / 60), m = mins % 60;
  return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
}

/** Do plans and the AI buttons show here (PRD 1.7.0 decision 162)? On the
    iPhone always: that is where plans are bought. On the web and in the
    Windows app only to somebody who has one, or once the server says plans
    are on sale: before that there is nothing to buy anywhere. */
export const plansShown = () => !!globalThis.Capacitor?.isNativePlatform?.() || S.plan.tier !== 'free' || S.plan.onSale === true;

/* ── Locked buttons and hints (AC-12.5) ──────────────────────────────── */

const stale = () => Date.now() - (S.plan.checkedAt || 0) >= ALLOWANCE_TTL_MS;
/* 1.7.0 (BUG-46): a Free answer older than ALLOWANCE_TTL_MS is asked again
   when a locked button is drawn from it; a changed plan redraws by itself
   (setPlanCache commits). At most one try a minute, so a failing server is
   not asked at every render. */
let refreshing = false, triedAt = 0;
function refreshIfStale() {
  if (refreshing || !isOnline() || !stale() || Date.now() - triedAt < 60_000) return;
  refreshing = true; triedAt = Date.now();
  allowance().catch(() => {}).finally(() => { refreshing = false; });
}

/** For an AI button: locked (Free) with the price, or a "left" hint;
    usedUp when the pool for this step is empty. */
export function aiButtonState(step) {
  const p = S.plan;
  if (p.tier === 'free' && p.checkedAt) { refreshIfStale(); return { locked: true, hint: `from ${PLAN_PRICES.plus} / month` }; }
  if (!p.checkedAt) return { locked: false, hint: '' };
  /* 1.7.0 (BUG-76): at 0 a "used up" state, not "1 of 0 summaries left" */
  if (step === 'summarise') {
    return p.summariesLeft > 0 ? { locked: false, hint: `1 of ${p.summariesLeft} summar${p.summariesLeft === 1 ? 'y' : 'ies'} left` } : { locked: false, usedUp: true, hint: 'No summaries left' };
  }
  return p.audioSecondsLeft > 0 ? { locked: false, hint: `${fmtHours(p.audioSecondsLeft)} of audio left` } : { locked: false, usedUp: true, hint: 'No audio left' };
}

/** Before an AI step sends anything: on a device whose plan was never
    checked, ask the server first (testing report BUG-05; AC-12.6 says a Free
    user sends nothing). True when the step must not go on: the plan sheet
    is open, or the plan could not be checked and a message says so. */
export async function stopForPlan(step) {
  if (!S.plan.checkedAt) {
    try { await allowance({ force: true }); }
    catch (e) { toast(errorFor(e).message); return true; }
  } else if (S.plan.tier === 'free' && stale()) {
    await allowance({ force: true }).catch(() => {});   // 1.7.0 (BUG-46): an old Free answer is checked before the plan sheet; offline, the old answer stands
  }
  if (S.plan.tier === 'free' && S.plan.checkedAt) { rerender(); openPlanRequired({ step }); return true; }
  return false;
}

/* ── Plan cards ──────────────────────────────────────────────────────── */

let prices = {};   // tier → store price string, once offerings answered

/* PRD-accounts AC-11.5: the renewal terms sit directly above each button,
   not only in the paragraph under the cards. */
const storeName = () => 'App Store';   // iPhone-only (PRD 1.7.0, decision 95)
export const renewalLine = (price) => `${price} per month, renews automatically every month. Cancel any time in ${storeName()} settings.`;

function cardHTML(tier, current) {
  const price = prices[tier] || PLAN_PRICES[tier];
  const isCurrent = current === tier;
  const action = isCurrent ? '<span class="tag tag-done">Current plan</span>'
    : !available() ? ''
    : agesignal.isMinor() ? `<span class="hint">${esc(MINOR_LINE)}</span>`
    : `<button type="button" class="btn ${current === 'free' || current === 'tester' ? 'btn-primary' : 'btn-secondary'} btn-sm" data-buy="${tier}">${current === 'free' || current === 'tester' ? 'Subscribe' : PAID_TIERS.indexOf(tier) > PAID_TIERS.indexOf(current) ? 'Upgrade' : 'Switch'}</button>`;
  return `
  <div class="plan-card ${isCurrent ? 'is-current' : ''}">
    <div class="plan-head">
      <span class="plan-name">${planName(tier)}</span>
      <span class="plan-price num">${esc(price)}<span class="hint"> / month</span></span>
    </div>
    <span class="plan-pool">${esc(poolLine(tier))}</span>
    <span class="hint">${esc(BLURB[tier])}</span>
    <span class="plan-renew">${esc(renewalLine(price))}</span>
    ${action}
  </div>`;
}

const bar = (label, left, total, text) => `
  <div class="plan-bar" role="group" aria-label="${esc(label)}">
    <div class="plan-bar-line"><span>${esc(label)}</span><span class="num">${esc(text)}</span></div>
    <div class="plan-track"><div class="plan-fill" style="width:${total ? Math.round(100 * Math.max(0, Math.min(1, left / total))) : 0}%"></div></div>
  </div>`;

/** Settings › Plan (AC-12.2, AC-12.8, AC-12.9). */
export function planSectionHTML() {
  if (!plansShown()) return '';
  const p = S.plan;
  const current = p.tier;
  const paid = PAID_TIERS.includes(current);
  const status = !p.checkedAt ? 'Not checked yet'
    : current === 'free' ? 'Free · the AI steps need a plan'
    : current === 'tester' ? 'Tester · allowance resets daily'
    : `Renews ${p.renewsAt ? fmtDate(p.renewsAt, S.dateFormat) : 'monthly'}`;
  const bars = p.checkedAt && current !== 'free' ? `
    ${bar('Audio', p.audioSecondsLeft, p.audioSecondsTotal, `${fmtHours(p.audioSecondsLeft)} of ${fmtHours(p.audioSecondsTotal)}`)}
    ${bar('Summaries', p.summariesLeft, p.summariesTotal, `${p.summariesLeft} of ${p.summariesTotal}`)}` : '';
  return `
  <span class="section-title list-label" id="settings-plan">Plan</span>
  <div class="card plan-current">
    <div class="plan-head">
      <span class="plan-name">${planName(current)}</span>
      <span class="hint">${esc(status)}</span>
    </div>
    ${bars}
    <div class="plan-actions">
      <button type="button" class="btn btn-sm btn-secondary" data-plan-check>${icon('undo', 16)}Refresh</button>
      ${available() ? '<button type="button" class="btn btn-sm btn-secondary" data-plan-restore>Restore purchases</button>' : ''}
      ${available() && paid ? '<button type="button" class="btn btn-sm btn-ghost" data-plan-manage>Manage subscription</button>' : ''}
    </div>
  </div>
  <div class="plan-cards">
    ${PAID_TIERS.map((t) => cardHTML(t, current)).join('')}
  </div>
  <p class="hint set-hint">${available()
    ? 'Monthly subscriptions renew automatically until cancelled in your store account. The allowance resets on the renewal date; unused minutes and summaries do not carry over.'
    : `Plans are bought in the iPhone app. ${account.signedIn()
      ? `They belong to your account, so they work ${isDesktop() ? `on this ${machine()}` : 'here'} too.`
      : `Sign in with the same account on both and they work ${isDesktop() ? `on this ${machine()}` : 'here'} too.`} Monthly subscriptions renew until cancelled.`}
    <a href="${TERMS_URL}" target="_blank" rel="noopener">Terms</a> · <a href="${PRIVACY_URL}" target="_blank" rel="noopener">Privacy</a></p>`;
}

async function refresh(btn) {
  if (btn) btn.disabled = true;
  try { await allowance({ force: true }); rerender(); }
  catch (e) { if (btn) btn.disabled = false; toast(errorFor(e).message); }
}

export function bindPlanSection(root) {
  root.querySelector('[data-plan-check]')?.addEventListener('click', (e) => refresh(e.currentTarget));
  root.querySelector('[data-plan-restore]')?.addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const r = await restore();
      await allowance({ force: true }).catch(() => {});
      toast(r.tier === 'free' ? 'No purchases to restore' : `Restored: ${planName(r.tier)}`);
      rerender();
    } catch (err) { b.disabled = false; toast(err?.message || 'Restore failed'); }
  });
  root.querySelector('[data-plan-manage]')?.addEventListener('click', async () => {
    const url = await manageUrl();
    if (url) window.open(url, '_blank'); else toast('Open your store account to manage the subscription');
  });
  root.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => purchase(b.dataset.buy, b)));
  /* store prices, once; a re-render shows them */
  if (available() && !Object.keys(prices).length) {
    offerings().then((o) => {
      const next = Object.fromEntries(Object.entries(o).map(([t, v]) => [t, v.price]).filter(([, v]) => v));
      if (Object.keys(next).length) { prices = next; rerender(); }
    });
  }
}

/** The native purchase (AC-12.3), then the proxy's view wins (AC-09.2). */
async function purchase(tier, btn) {
  if (btn) btn.disabled = true;
  /* the store may not have answered yet: ask now (it may prompt once) */
  if ((await agesignal.ask())?.age === 'minor') { toast(MINOR_LINE, { ms: 6000 }); rerender(); return; }
  try {
    const r = await buy(tier);
    if (r.cancelled) { if (btn) btn.disabled = false; return; }
    await allowance({ force: true }).catch(() => {});
    toast(`${planName(r.tier)} is active`);
    commit();
  } catch (e) {
    if (btn) btn.disabled = false;
    toast(e?.message || 'The purchase did not go through.');
  }
}

/* ── The sheets the AI buttons open (AC-12.6) ────────────────────────── */

function sheet(html) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = html;
  document.body.appendChild(ov);
  const unpin = pinToViewport(ov);
  const close = () => { unpin(); ov.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  ov.querySelector('[data-close]')?.addEventListener('click', close);
  return { ov, close };
}

const STEP_TEXT = {
  summarise: 'Summarise turns a transcript into minutes, decisions, open questions and action cards you can send to a board.',
  transcribe: 'Transcribe turns a recording into text with speaker labels.',
};

/** A Free user pressed an AI button. */
export function openPlanRequired({ step }) {
  const { ov, close } = sheet(`
  <div class="sheet" role="dialog" aria-label="Choose a plan">
    <div class="sheet-handle"></div>
    <div class="sheet-head">
      <span class="section-title">This needs a plan</span>
      <button class="icon-btn" data-close aria-label="Close">${icon('x')}</button>
    </div>
    <p class="plan-intro">${esc(STEP_TEXT[step] || '')}</p>
    <div class="plan-cards">${PAID_TIERS.map((t) => cardHTML(t, S.plan.tier)).join('')}</div>
    ${available() ? '' : '<p class="hint">Subscribe in the Minimalist app on iPhone.</p>'}
    <p class="hint">Renews monthly until cancelled · <a href="${TERMS_URL}" target="_blank" rel="noopener">Terms</a> · <a href="${PRIVACY_URL}" target="_blank" rel="noopener">Privacy</a></p>
  </div>`);
  ov.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', async () => { await purchase(b.dataset.buy, b); if (S.plan.tier !== 'free') close(); }));
}

/** A subscriber used this period's pool. */
export function openAllowanceUsed({ step, resetsAt }) {
  const tier = S.plan.tier;
  const next = PAID_TIERS[PAID_TIERS.indexOf(tier) + 1] || null;
  const what = step === 'summarise' ? 'summaries' : 'audio minutes';
  const when = resetsAt || S.plan.renewsAt;
  const { ov, close } = sheet(`
  <div class="sheet" role="dialog" aria-label="Allowance used">
    <div class="sheet-handle"></div>
    <div class="sheet-head">
      <span class="section-title">Allowance used</span>
      <button class="icon-btn" data-close aria-label="Close">${icon('x')}</button>
    </div>
    <p class="plan-intro">You've used this ${tier === 'tester' ? "day's" : "month's"} ${what}.${when ? ` Resets ${esc(fmtDate(when, S.dateFormat))}.` : ''}</p>
    ${next && available() ? `<div class="plan-cards">${cardHTML(next, tier)}</div>` : ''}
    <button type="button" class="btn btn-secondary btn-block" data-close>OK</button>
  </div>`);
  ov.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', async () => { await purchase(b.dataset.buy, b); close(); }));
}
