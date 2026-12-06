'use strict';
// Sends password reset codes by email (src/mail.js). Works with Brevo, Gmail or any SMTP service.
// While developing without SMTP settings, the code is printed in the server terminal instead.
require('dotenv').config();

/* read a setting, trimming spaces, line breaks and stray quotes that sneak into .env or Vercel values */
const env = k => (process.env[k] || '').trim().replace(/^["']|["']$/g, '');

let transport;
function getTransport() {
  if (!transport) {
    const port = Number(env('SMTP_PORT')) || 587;
    transport = require('nodemailer').createTransport({
      host: env('SMTP_HOST'), port, secure: port === 465, requireTLS: port !== 465,
      auth: { user: env('SMTP_USER'), pass: env('SMTP_PASS') },
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,   // fail fast instead of hanging
    });
  }
  return transport;
}

async function sendResetCode(to, code, { minutes, username }) {
  if (!env('SMTP_HOST')) {
    if (process.env.NODE_ENV === 'production') throw new Error('SMTP_HOST is not set, so no email can be sent.');
    console.log(`\n[no email set up] Password reset code for ${to}: ${code}  (valid ${minutes} minutes)\n`);
    return;
  }
  if (!env('SMTP_USER') || !env('SMTP_PASS')) throw new Error('SMTP_USER or SMTP_PASS is empty.');
  // SMTP_USER is a login name (e.g. xxxx@smtp-brevo.com), not a valid sender, so MAIL_FROM is required.
  const from = env('MAIL_FROM');
  if (!from) throw new Error('MAIL_FROM is empty. Use a sender you verified in Brevo, e.g. AgriKnow <you@example.com>.');

  const who = username ? `Your admin username is: ${username}\n` : '';
  const info = await getTransport().sendMail({
    from, to,
    subject: 'Your AgriKnow password reset code',
    text: `Your AgriKnow password reset code is: ${code}\n${who}\nIt expires in ${minutes} minutes. If you did not ask for this, you can ignore this email.`,
  });
  if (info.rejected && info.rejected.length) throw new Error('The mail server rejected: ' + info.rejected.join(', '));
  console.log(`Reset code email accepted by ${env('SMTP_HOST')} for ${to} (${info.response || 'ok'})`);
}

module.exports = { sendResetCode };
