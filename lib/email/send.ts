// Envoi d'un email (Gmail SMTP si GMAIL_APP_PASSWORD, sinon Resend si RESEND_API_KEY).
export async function sendEmail({ to, subject, html }: { to: string; subject: string; html: string }) {
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD
  if (gmailAppPassword) {
    try {
      const nodemailer = require('nodemailer')
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: 'kalendodz@gmail.com', pass: gmailAppPassword.replace(/\s+/g, '') },
      })
      await transporter.sendMail({ from: '"Kalendo" <kalendodz@gmail.com>', to, subject, html })
      return { success: true as const }
    } catch (err) {
      console.error('Email Gmail en échec, essai via Resend :', err)
    }
  }

  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return { success: false as const, error: 'Aucun service email configuré' }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL || 'Kalendo <onboarding@resend.dev>', to: [to], reply_to: 'kalendodz@gmail.com', subject, html }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    return { success: false as const, error: body.message || 'Erreur Resend' }
  }
  return { success: true as const }
}

/** Gabarit simple et sobre pour les emails Kalendo */
export function emailLayout(title: string, bodyHtml: string, cta?: { label: string; url: string }) {
  return `<!doctype html><html><body style="margin:0;background:#f7f4f1;font-family:Arial,Helvetica,sans-serif;color:#2b2b2b">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
  <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;padding:32px">
  <tr><td>
    <p style="font-size:20px;font-weight:bold;margin:0 0 16px;color:#6b4a35">Kalendo</p>
    <h1 style="font-size:20px;margin:0 0 16px">${title}</h1>
    <div style="font-size:15px;line-height:1.6">${bodyHtml}</div>
    ${cta ? `<p style="margin:24px 0"><a href="${cta.url}" style="background:#7a5640;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:bold;display:inline-block">${cta.label}</a></p>
    <p style="font-size:12px;color:#888">Si le bouton ne marche pas, copiez ce lien : <br>${cta.url}</p>` : ''}
  </td></tr></table>
  <p style="font-size:12px;color:#999;margin-top:16px">kalendo.space · Réservation beauté en Algérie</p>
  </td></tr></table></body></html>`
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}
