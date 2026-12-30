/* The way in for the App Store and Microsoft Store reviewers (PRD 1.7.0
   decision 167). They cannot receive an emailed code, so one address takes a
   fixed one. Both are Worker secrets, never in this repository:

   - REVIEW_EMAIL: an address at our own domain with no mailbox behind it;
     no email is ever sent to it.
   - REVIEW_CODE: six digits. Without it nobody can sign in with that
     address, and its open sessions stop working: removing this one secret
     after a review switches the account off.

   Everything else is the ordinary sign-in: the same rate limits, five tries
   and ten minutes. The account gets the tester allowance when it is made. */

const fixed = (env) => { const c = String(env.REVIEW_CODE || '').trim(); return /^\d{6}$/.test(c) ? c : null; };

export const isReview = (env, email) => {
  const review = String(env.REVIEW_EMAIL || '').trim().toLowerCase();
  return !!review && email === review;
};
/** The fixed code for this address, or null for everybody else and while it is off. */
export const reviewCode = (env, email) => (isReview(env, email) ? fixed(env) : null);
export const reviewOff = (env, email) => isReview(env, email) && !fixed(env);
