/* The three account emails (PRD-accounts US-09; the two about the PIN went with it, PRD 1.7.0 decision 154). Plain text, English, no
   link that signs anyone in, each ending with the owner's footer. */

const LINE = 'You receive this because of activity on your Stack\'d account.';

const when = (at) => new Date(at).toUTCString().replace(' GMT', ' UTC');

export const TEMPLATES = {
  /* "verification code" and the code alone on its line: what phones look for
     to offer it above the keyboard (PRD 1.7.0 decision 153). The subject
     carries it too, so it can be read in the notification. */
  code: ({ code }) => ({
    subject: `Your Stack'd verification code: ${code}`,
    text: `Your verification code is:\n${code}\n\nIt is valid for 10 minutes. If you did not ask for this, ignore this message.`,
  }),
  new_signin: ({ label, at }) => ({
    subject: 'New sign-in to your Stack\'d account',
    text: `Your Stack'd account was signed in on a new device: ${label}, ${when(at)}.\n\nIf this was not you, someone can read your email: secure your mailbox first. Then open Stack'd and choose Settings › Account › Sign out everywhere.`,
  }),
  deleted: ({ at }) => ({
    subject: 'Your Stack\'d account was deleted',
    text: `Your Stack'd account and everything synced to it were deleted on ${when(at)}.\n\nA subscription bought in the App Store continues until you cancel it there.`,
  }),
};

export function render(template, vars, env) {
  const t = TEMPLATES[template];
  if (!t) throw new Error(`unknown mail template ${template}`);
  const { subject, text } = t(vars);
  const footer = String(env.OWNER_FOOTER || '').trim();
  return { subject, text: `${text}\n\n--\n${footer ? `${footer}\n` : ''}${LINE}\n` };
}
