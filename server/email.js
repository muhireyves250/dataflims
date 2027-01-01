import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Without a Resend key (local development) emails go to data/email_log.txt instead.
// Never under uploads/: that folder is public, and these emails hold password reset links.
function logEmail(to, subject, text) {
  const entry = `[${new Date().toISOString().replace('T', ' ').slice(0, 19)}] To: ${to}\nSubject: ${subject}\n${text}\n\n`;
  const folder = path.dirname(config.dbPath);
  fs.mkdirSync(folder, { recursive: true });
  fs.appendFileSync(path.join(folder, 'email_log.txt'), entry);
}

// Sends through Resend's HTTP API. Returns true when the email was accepted.
export async function sendEmail({ to, subject, html, text }) {
  if (!config.email.resendApiKey) {
    if (config.production) {
      console.error('RESEND_API_KEY is missing, so an email could not be sent.');
      return false;
    }
    logEmail(to, subject, text);
    return true;
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.email.resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: config.email.from, to: [to], subject, html, text }),
    });
    if (!res.ok) {
      console.error(`Resend rejected the email to ${to}: ${res.status} ${await res.text()}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`Could not reach Resend: ${err.message}`);
    return false;
  }
}

// One look for every email: logo, a card with a red accent, a clear button, and a short footer.
// Email apps ignore most modern CSS, so this is plain tables with inline styles.
function emailLayout({ preheader, heading, intro, button, details = '', note = '', logoUrl }) {
  const site = config.appUrl || '';
  const logo = logoUrl ?? (site ? `${site}/email-logo.png` : '');
  const brand = `Agasobanuye ${escapeHtml(config.appName)}`;
  const font = "'Plus Jakarta Sans',Segoe UI,Helvetica,Arial,sans-serif";
  const year = new Date().getFullYear();
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background:#09090b;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#09090b">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#09090b">
  <tr><td align="center" style="padding:32px 14px 40px">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px">

      <tr><td align="center" style="padding:0 0 22px">
        ${logo
          ? `<a href="${escapeHtml(site || '#')}" style="text-decoration:none"><img src="${escapeHtml(logo)}" width="96" height="84" alt="${brand}" style="display:block;width:96px;height:84px;border:0;outline:none;color:#ef4444;font:800 20px ${font}"></a>`
          : `<span style="font:800 22px ${font};color:#ffffff">${brand}</span>`}
      </td></tr>

      <tr><td style="background:#141417;border:1px solid #27272a;border-radius:22px;overflow:hidden">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          <tr><td style="height:4px;line-height:4px;font-size:0;background:#dc2626;background-image:linear-gradient(90deg,#7f1d1d,#ef4444,#7f1d1d)">&nbsp;</td></tr>
          <tr><td style="padding:34px 32px 8px;font-family:${font}">
            <h1 style="margin:0;font-size:25px;line-height:1.25;font-weight:800;color:#ffffff;letter-spacing:-0.3px">${escapeHtml(heading)}</h1>
            <div style="width:48px;height:3px;margin-top:12px;border-radius:3px;background:#dc2626;font-size:0;line-height:3px">&nbsp;</div>
            <div style="padding-top:20px;font-size:15.5px;line-height:1.65;color:#d4d4d8">${intro}</div>
          </td></tr>
          ${button ? `<tr><td align="center" style="padding:26px 32px 6px">
            <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:340px">
              <tr><td align="center" bgcolor="#b91c1c" style="border-radius:14px;background:#b91c1c;border:1px solid #7f1d1d">
                <a href="${escapeHtml(button.href)}" style="display:block;padding:15px 22px;font:700 16px ${font};color:#ffffff;text-decoration:none;border-radius:14px">${escapeHtml(button.label)}</a>
              </td></tr>
            </table>
          </td></tr>` : ''}
          ${details ? `<tr><td style="padding:22px 32px 0;font-family:${font}">${details}</td></tr>` : ''}
          ${note ? `<tr><td style="padding:22px 32px 32px;font-family:${font}">
            <div style="padding:14px 16px;border-radius:14px;background:#0c0c0e;border:1px solid #232327;font-size:13px;line-height:1.6;color:#a1a1aa">${note}</div>
          </td></tr>` : '<tr><td style="height:30px;font-size:0;line-height:30px">&nbsp;</td></tr>'}
        </table>
      </td></tr>

      <tr><td align="center" style="padding:26px 12px 0;font-family:${font};font-size:12.5px;line-height:1.7;color:#71717a">
        <div style="color:#a1a1aa;font-weight:700">${brand}</div>
        Translated movies from your favourite VJs.<br>
        Need help? WhatsApp <a href="https://wa.me/${escapeHtml(config.whatsappNumber)}" style="color:#f87171;text-decoration:none">${escapeHtml(config.whatsappDisplay)}</a>${site ? ` · <a href="${escapeHtml(site)}" style="color:#f87171;text-decoration:none">${escapeHtml(site.replace(/^https?:\/\//, ''))}</a>` : ''}<br>
        © ${year} ${brand}
      </td></tr>

    </table>
  </td></tr>
</table>
</body>
</html>`;
}

export function passwordResetEmail({ username, resetLink, logoUrl }) {
  const app = config.appName;
  const link = escapeHtml(resetLink);
  const subject = `Reset your ${app} password`;
  const text = `Hello ${username},\n\nSomeone asked to reset the password for your ${app} account. Use this link to choose a new one (it works for 1 hour):\n${resetLink}\n\nIf it wasn't you, you can ignore this email; your password stays the same.\n\nNeed help? WhatsApp ${config.whatsappDisplay}\n`;
  const html = emailLayout({
    logoUrl,
    preheader: 'Choose a new password. The link works for 1 hour.',
    heading: 'Reset your password',
    intro: `Hello <strong style="color:#ffffff">${escapeHtml(username)}</strong>,<br><br>Someone asked to reset the password for your ${escapeHtml(app)} account. Tap the button below to choose a new one.`,
    button: { href: resetLink, label: 'Choose a new password' },
    details: `<p style="margin:0;text-align:center;font-size:13px;color:#a1a1aa">⏱ This link works for <strong style="color:#ffffff">1 hour</strong> and only once.</p>
      <p style="margin:18px 0 0;font-size:12.5px;line-height:1.6;color:#71717a">Button not working? Copy this link into your browser:<br><a href="${link}" style="color:#f87171;word-break:break-all">${link}</a></p>`,
    note: `<strong style="color:#e4e4e7">Didn't ask for this?</strong> You can ignore this email. Your password stays the same, and nobody can change it without this link.`,
  });
  return { subject, html, text };
}
