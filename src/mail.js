'use strict';
// Sends password reset codes by email. Fill in SMTP_* in .env (see README-UPDATE.md).
// While developing without SMTP settings, the code is printed in the server terminal instead.
require('dotenv').config();

let transport;
function getTransport() {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transport = require('nodemailer').createTransport({
      host: process.env.SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transport;
}

async function sendResetCode(to, code, { minutes, username }) {
  if (!process.env.SMTP_HOST) {
    if (process.env.NODE_ENV === 'production') throw new Error('SMTP_HOST is not set, so no email can be sent.');
    console.log(`\n[no email set up] Password reset code for ${to}: ${code}  (valid ${minutes} minutes)\n`);
    return;
  }
  const who = username ? `Your admin username is: ${username}\n` : '';
  await getTransport().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER, to,
    subject: 'Your AgriKnow password reset code',
    text: `Your AgriKnow password reset code is: ${code}\n${who}\nIt expires in ${minutes} minutes. If you did not ask for this, you can ignore this email.`,
  });
}

module.exports = { sendResetCode };
