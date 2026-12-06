'use strict';
// Sends password reset codes by email (src/mail.js) using Brevo's HTTPS API (no nodemailer, no SMTP).
// HTTPS (port 443) works on Vercel, Render, Railway etc., where SMTP ports are often blocked or time out.
// While developing without BREVO_API_KEY, the code is printed in the server terminal instead.
// Requires Node 18+ (built-in fetch).
require('dotenv').config();

/* read a setting, trimming spaces, line breaks and stray quotes that sneak into .env or Vercel values */
const env = k => (process.env[k] || '').trim().replace(/^["']|["']$/g, '');

/* turn  AgriKnow <you@example.com>  or  you@example.com  into { name, email } */
function parseSender(from) {
  const m = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim() || undefined, email: m[2].trim() };
  return { email: from.trim() };
}

async function sendResetCode(to, code, { minutes, username }) {
  const apiKey = env('BREVO_API_KEY');
  if (!apiKey) {
    if (process.env.NODE_ENV === 'production') throw new Error('BREVO_API_KEY is not set, so no email can be sent.');
    console.log(`\n[no email set up] Password reset code for ${to}: ${code}  (valid ${minutes} minutes)\n`);
    return;
  }
  // MAIL_FROM must be a sender you verified in Brevo, e.g. AgriKnow <you@example.com>.
  const from = env('MAIL_FROM');
  if (!from) throw new Error('MAIL_FROM is empty. Use a sender you verified in Brevo, e.g. AgriKnow <you@example.com>.');

  const who = username ? `Your admin username is: ${username}\n` : '';
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: parseSender(from),
      to: [{ email: to }],
      subject: 'Your AgriKnow password reset code',
      textContent: `Your AgriKnow password reset code is: ${code}\n${who}\nIt expires in ${minutes} minutes. If you did not ask for this, you can ignore this email.`,
    }),
    signal: AbortSignal.timeout(15000),   // fail fast instead of hanging
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Brevo rejected the email (${res.status}): ${data.message || res.statusText}`);
  console.log(`Reset code email accepted by Brevo for ${to} (${data.messageId || 'ok'})`);
}

module.exports = { sendResetCode };
