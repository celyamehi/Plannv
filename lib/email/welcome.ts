/**
 * Module d'envoi d'e-mails de bienvenue Kalendo via Gmail SMTP ou Resend
 */

export interface SendWelcomeEmailParams {
  to: string
  fullName?: string
  userType: 'client' | 'professional' | 'professional_completed'
  establishmentName?: string
}

/**
 * Template pour un professionnel dont l'inscription et le salon sont TERMINÉS
 */
function getProfessionalCompletedEmailHtml(fullName: string, establishmentName?: string): string {
  const name = fullName ? fullName.split(' ')[0] : 'Cher partenaire'
  const appUrl = 'https://www.kalendo.space'
  const salonText = establishmentName ? `« ${establishmentName} »` : 'Votre salon'

  return `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Votre salon est en ligne sur Kalendo Pro</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f7f5f2; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #2d2a26; -webkit-font-smoothing: antialiased;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f7f5f2; padding: 40px 15px;">
    <tr>
      <td align="center">
        <!-- Conteneur principal -->
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.04); border: 1px solid #ebe5df;">
          
          <!-- En-tête avec Logo -->
          <tr>
            <td style="padding: 35px 40px 25px 40px; border-bottom: 1px solid #f0eae4;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left">
                    <span style="font-size: 26px; font-weight: 800; letter-spacing: -0.5px; color: #1a1816;">
                      Kalendo <span style="display: inline-block; font-size: 11px; font-weight: 700; background: #9d7854; color: #ffffff; padding: 3px 8px; border-radius: 6px; vertical-align: middle; margin-left: 6px; letter-spacing: 0.5px;">PRO</span>
                    </span>
                  </td>
                  <td align="right">
                    <a href="${appUrl}" style="color: #9d7854; font-size: 13px; text-decoration: none; font-weight: 600;">kalendo.space</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Titre principal -->
          <tr>
            <td style="padding: 40px 40px 20px 40px;">
              <div style="display: inline-block; background: #ecfdf5; border: 1px solid #a7f3d0; color: #047857; font-size: 12px; font-weight: 700; padding: 4px 12px; border-radius: 20px; margin-bottom: 14px;">
                ✓ Établissement créé avec succès
              </div>
              <h1 style="margin: 0 0 14px 0; font-size: 30px; font-weight: 800; color: #1a1816; line-height: 1.25; letter-spacing: -0.6px;">
                Félicitations ${name} !
              </h1>
              <p style="margin: 0; font-size: 17px; line-height: 1.5; color: #9d7854; font-weight: 700;">
                ${salonText} est prêt à recevoir vos clients
              </p>
            </td>
          </tr>

          <!-- Encadré d'information / Essai gratuit -->
          <tr>
            <td style="padding: 0 40px 30px 40px;">
              <div style="background-color: #fbf8f5; border-left: 4px solid #9d7854; border-radius: 0 12px 12px 0; padding: 18px 20px;">
                <p style="margin: 0 0 6px 0; font-size: 15px; font-weight: 700; color: #1a1816;">
                  🎉 30 jours d'essai gratuit activés !
                </p>
                <p style="margin: 0; font-size: 13px; line-height: 1.5; color: #5a544e;">
                  Votre compte professionnel est actif. Vous bénéficiez de 30 jours d'accès complet sans engagement pour gérer votre planning, vos rendez-vous et vos clients en ligne.
                </p>
              </div>
            </td>
          </tr>

          <!-- Ce que vous pouvez faire dès maintenant -->
          <tr>
            <td style="padding: 0 40px 30px 40px;">
              <h3 style="margin: 0 0 18px 0; font-size: 14px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #8a8279;">
                Gérez votre salon depuis votre tableau de bord :
              </h3>

              <!-- Prestations -->
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 14px; background: #faf8f6; border-radius: 12px; padding: 14px 16px;">
                <tr>
                  <td width="36" valign="top">
                    <div style="width: 28px; height: 28px; border-radius: 50%; background: #9d7854; color: #fff; font-size: 14px; line-height: 28px; text-align: center;">✂️</div>
                  </td>
                  <td>
                    <p style="margin: 0 0 2px 0; font-size: 14px; font-weight: 700; color: #1a1816;">Services & Tarifs en Dinar (DZD)</p>
                    <p style="margin: 0; font-size: 12px; color: #6e6760; line-height: 1.4;">Ajustez vos prestations (coupe, coiffure, barbe, soins...) avec leurs prix et durées.</p>
                  </td>
                </tr>
              </table>

              <!-- Horaires -->
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 14px; background: #faf8f6; border-radius: 12px; padding: 14px 16px;">
                <tr>
                  <td width="36" valign="top">
                    <div style="width: 28px; height: 28px; border-radius: 50%; background: #9d7854; color: #fff; font-size: 14px; line-height: 28px; text-align: center;">⏰</div>
                  </td>
                  <td>
                    <p style="margin: 0 0 2px 0; font-size: 14px; font-weight: 700; color: #1a1816;">Horaires d'ouverture & Créneaux</p>
                    <p style="margin: 0; font-size: 12px; color: #6e6760; line-height: 1.4;">Configurez vos jours travaillés et vos heures d'ouverture pour ouvrir les réservations.</p>
                  </td>
                </tr>
              </table>

              <!-- Équipe -->
              <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background: #faf8f6; border-radius: 12px; padding: 14px 16px;">
                <tr>
                  <td width="36" valign="top">
                    <div style="width: 28px; height: 28px; border-radius: 50%; background: #9d7854; color: #fff; font-size: 14px; line-height: 28px; text-align: center;">👥</div>
                  </td>
                  <td>
                    <p style="margin: 0 0 2px 0; font-size: 14px; font-weight: 700; color: #1a1816;">Collaborateurs & Équipe</p>
                    <p style="margin: 0; font-size: 12px; color: #6e6760; line-height: 1.4;">Ajoutez vos coiffeurs et esthéticiennes pour organiser leurs plannings respectifs.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Bouton CTA vers Dashboard -->
          <tr>
            <td align="center" style="padding: 10px 40px 40px 40px;">
              <a href="${appUrl}/professional/pro-dashboard" style="display: inline-block; background: linear-gradient(135deg, #9d7854 0%, #b68d63 100%); color: #ffffff; text-decoration: none; padding: 16px 36px; border-radius: 12px; font-weight: 700; font-size: 15px; letter-spacing: 0.2px; box-shadow: 0 6px 18px rgba(157, 120, 84, 0.28);">
                Accéder à mon tableau de bord Pro →
              </a>
            </td>
          </tr>

          <!-- Pied de page du mail -->
          <tr>
            <td style="background-color: #fcfbfa; padding: 25px 40px; border-top: 1px solid #f0eae4; text-align: center;">
              <p style="margin: 0 0 8px 0; font-size: 12px; color: #8a8279;">
                Besoin d'aide ? Contactez notre support : 
                <a href="https://wa.me/213776393135" style="color: #9d7854; text-decoration: none; font-weight: 700;">WhatsApp +213 776 39 31 35</a> ou <a href="mailto:kalendodz@gmail.com" style="color: #9d7854; text-decoration: none; font-weight: 600;">kalendodz@gmail.com</a>
              </p>
              <p style="margin: 0; font-size: 11px; color: #a9a29a;">
                © ${new Date().getFullYear()} Kalendo. La plateforme de réservation beauté & bien-être en Algérie 🇩🇿
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

/**
 * Template pour un professionnel dont l'inscription est encore INCOMPLÈTE (étape 1 sans étape 2)
 */
function getProfessionalIncompleteEmailHtml(fullName: string): string {
  const name = fullName ? fullName.split(' ')[0] : 'Cher partenaire'
  const appUrl = 'https://www.kalendo.space'

  return `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Finalisez votre inscription Kalendo Pro</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f7f5f2; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #2d2a26; -webkit-font-smoothing: antialiased;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f7f5f2; padding: 40px 15px;">
    <tr>
      <td align="center">
        <!-- Conteneur principal -->
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.04); border: 1px solid #ebe5df;">
          
          <!-- En-tête avec Logo -->
          <tr>
            <td style="padding: 35px 40px 25px 40px; border-bottom: 1px solid #f0eae4;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left">
                    <span style="font-size: 26px; font-weight: 800; letter-spacing: -0.5px; color: #1a1816;">
                      Kalendo <span style="display: inline-block; font-size: 11px; font-weight: 700; background: #9d7854; color: #ffffff; padding: 3px 8px; border-radius: 6px; vertical-align: middle; margin-left: 6px; letter-spacing: 0.5px;">PRO</span>
                    </span>
                  </td>
                  <td align="right">
                    <a href="${appUrl}" style="color: #9d7854; font-size: 13px; text-decoration: none; font-weight: 600;">kalendo.space</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Titre principal -->
          <tr>
            <td style="padding: 40px 40px 20px 40px;">
              <h1 style="margin: 0 0 16px 0; font-size: 32px; font-weight: 800; color: #1a1816; line-height: 1.2; letter-spacing: -0.8px;">
                Bienvenue sur Kalendo !
              </h1>
              <p style="margin: 0; font-size: 18px; line-height: 1.5; color: #9d7854; font-weight: 700;">
                Bonjour ${name},<br>
                Finalisez l'ajout de votre établissement
              </p>
            </td>
          </tr>

          <!-- Encadré d'information -->
          <tr>
            <td style="padding: 0 40px 30px 40px;">
              <div style="background-color: #fbf8f5; border-left: 4px solid #9d7854; border-radius: 0 12px 12px 0; padding: 18px 20px;">
                <p style="margin: 0 0 6px 0; font-size: 14px; font-weight: 700; color: #1a1816;">
                  🎉 Accès Kalendo Pro (30 jours d'essai gratuit offerts) :
                </p>
                <p style="margin: 0; font-size: 13px; line-height: 1.5; color: #5a544e;">
                  Votre compte est créé. Il ne vous reste plus qu'à renseigner les détails de votre salon pour commencer à recevoir des réservations en ligne.
                </p>
              </div>
            </td>
          </tr>

          <!-- Bouton CTA -->
          <tr>
            <td align="center" style="padding: 10px 40px 40px 40px;">
              <a href="${appUrl}/professionals/signup" style="display: inline-block; background: linear-gradient(135deg, #9d7854 0%, #b68d63 100%); color: #ffffff; text-decoration: none; padding: 16px 36px; border-radius: 12px; font-weight: 700; font-size: 15px; letter-spacing: 0.2px; box-shadow: 0 6px 18px rgba(157, 120, 84, 0.28);">
                Ajouter mon salon maintenant →
              </a>
            </td>
          </tr>

          <!-- Pied de page du mail -->
          <tr>
            <td style="background-color: #fcfbfa; padding: 25px 40px; border-top: 1px solid #f0eae4; text-align: center;">
              <p style="margin: 0 0 8px 0; font-size: 12px; color: #8a8279;">
                Besoin d'aide ? Contactez notre support : 
                <a href="https://wa.me/213776393135" style="color: #9d7854; text-decoration: none; font-weight: 700;">WhatsApp +213 776 39 31 35</a> ou <a href="mailto:kalendodz@gmail.com" style="color: #9d7854; text-decoration: none; font-weight: 600;">kalendodz@gmail.com</a>
              </p>
              <p style="margin: 0; font-size: 11px; color: #a9a29a;">
                © ${new Date().getFullYear()} Kalendo. La plateforme de réservation beauté & bien-être en Algérie 🇩🇿
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

/**
 * Génère le template HTML pour un client
 */
function getClientEmailHtml(fullName: string): string {
  const name = fullName ? fullName.split(' ')[0] : 'Cher(e) client(e)'
  const appUrl = 'https://www.kalendo.space'

  return `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Bienvenue sur Kalendo</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f7f5f2; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #2d2a26; -webkit-font-smoothing: antialiased;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f7f5f2; padding: 40px 15px;">
    <tr>
      <td align="center">
        <!-- Conteneur principal -->
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.04); border: 1px solid #ebe5df;">
          
          <!-- En-tête avec Logo -->
          <tr>
            <td style="padding: 35px 40px 25px 40px; border-bottom: 1px solid #f0eae4;">
              <table width="100%" border="0" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left">
                    <span style="font-size: 26px; font-weight: 800; letter-spacing: -0.5px; color: #1a1816;">
                      Kalendo
                    </span>
                  </td>
                  <td align="right">
                    <a href="${appUrl}" style="color: #9d7854; font-size: 13px; text-decoration: none; font-weight: 600;">kalendo.space</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Titre principal -->
          <tr>
            <td style="padding: 40px 40px 20px 40px;">
              <h1 style="margin: 0 0 16px 0; font-size: 32px; font-weight: 800; color: #1a1816; line-height: 1.2; letter-spacing: -0.8px;">
                Bienvenue sur Kalendo !
              </h1>
              <p style="margin: 0; font-size: 18px; line-height: 1.5; color: #9d7854; font-weight: 700;">
                Bonjour ${name},<br>
                Vos rendez-vous beauté en quelques clics
              </p>
            </td>
          </tr>

          <!-- Message de bienvenue -->
          <tr>
            <td style="padding: 0 40px 30px 40px;">
              <p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.6; color: #5a544e;">
                Nous sommes ravis de vous compter parmi nous ! Sur Kalendo, trouvez les meilleurs coiffeurs, instituts de beauté, barbiers et spas en Algérie, et réservez 24h/24 sans avoir besoin d'appeler.
              </p>

              <div style="background-color: #fbf8f5; border-radius: 14px; padding: 20px; border: 1px solid #efe8e1;">
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 12px;">
                  <tr>
                    <td width="30" style="font-size: 18px;">✨</td>
                    <td style="font-size: 13px; color: #2d2a26; font-weight: 600;">Réservation 100% gratuite et instantanée</td>
                  </tr>
                </table>
                <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 12px;">
                  <tr>
                    <td width="30" style="font-size: 18px;">⭐</td>
                    <td style="font-size: 13px; color: #2d2a26; font-weight: 600;">Salons recommandés et avis clients vérifiés</td>
                  </tr>
                </table>
                <table width="100%" border="0" cellspacing="0" cellpadding="0">
                  <tr>
                    <td width="30" style="font-size: 18px;">📱</td>
                    <td style="font-size: 13px; color: #2d2a26; font-weight: 600;">Gestion simple de vos rendez-vous et rappels</td>
                  </tr>
                </table>
              </div>
            </td>
          </tr>

          <!-- Bouton CTA -->
          <tr>
            <td align="center" style="padding: 10px 40px 40px 40px;">
              <a href="${appUrl}/search" style="display: inline-block; background: linear-gradient(135deg, #9d7854 0%, #b68d63 100%); color: #ffffff; text-decoration: none; padding: 16px 36px; border-radius: 12px; font-weight: 700; font-size: 15px; letter-spacing: 0.2px; box-shadow: 0 6px 18px rgba(157, 120, 84, 0.28);">
                Trouver un salon près de chez moi →
              </a>
            </td>
          </tr>

          <!-- Pied de page du mail -->
          <tr>
            <td style="background-color: #fcfbfa; padding: 25px 40px; border-top: 1px solid #f0eae4; text-align: center;">
              <p style="margin: 0 0 8px 0; font-size: 12px; color: #8a8279;">
                Une question ? Écrivez-nous à <a href="mailto:kalendodz@gmail.com" style="color: #9d7854; text-decoration: none; font-weight: 600;">kalendodz@gmail.com</a>
              </p>
              <p style="margin: 0; font-size: 11px; color: #a9a29a;">
                © ${new Date().getFullYear()} Kalendo. La plateforme de réservation beauté & bien-être en Algérie 🇩🇿
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

/**
 * Envoie un email de bienvenue soit via Gmail (kalendodz@gmail.com), soit via Resend
 */
export async function sendWelcomeEmail({ 
  to, 
  fullName = '', 
  userType,
  establishmentName 
}: SendWelcomeEmailParams): Promise<{ success: boolean; error?: string }> {
  try {
    let subject = ''
    let html = ''

    if (userType === 'professional_completed') {
      subject = '🎉 Félicitations ! Votre salon est en ligne sur Kalendo Pro'
      html = getProfessionalCompletedEmailHtml(fullName, establishmentName)
    } else if (userType === 'professional') {
      subject = 'Bienvenue sur Kalendo - Finalisez l\'ajout de votre salon'
      html = getProfessionalIncompleteEmailHtml(fullName)
    } else {
      subject = 'Bienvenue sur Kalendo ! Vos rendez-vous beauté en quelques clics'
      html = getClientEmailHtml(fullName)
    }

    // Option 1 : Envoi direct depuis votre adresse Gmail kalendodz@gmail.com
    const gmailAppPassword = process.env.GMAIL_APP_PASSWORD
    if (gmailAppPassword) {
      try {
        const nodemailer = require('nodemailer')
        const transporter = nodemailer.createTransport({
          service: 'gmail',
          auth: {
            user: 'kalendodz@gmail.com',
            pass: gmailAppPassword.replace(/\s+/g, '') // supprime les espaces
          }
        })

        const info = await transporter.sendMail({
          from: '"Kalendo" <kalendodz@gmail.com>',
          to: to,
          subject: subject,
          html: html
        })

        console.log(`✅ [GMAIL] E-mail envoyé avec succès depuis kalendodz@gmail.com à ${to} (MessageId: ${info.messageId})`)
        return { success: true }
      } catch (gmailErr: any) {
        console.error('❌ [GMAIL] Erreur envoi via Gmail SMTP:', gmailErr)
        // Continuer vers Resend en fallback si disponible
      }
    }

    // Option 2 : Envoi via Resend
    const apiKey = process.env.RESEND_API_KEY
    if (!apiKey) {
      console.warn('⚠️ Aucun service d\'email configuré (ni GMAIL_APP_PASSWORD, ni RESEND_API_KEY).')
      return { success: false, error: 'Aucun service email configuré' }
    }

    const fromAddress = process.env.RESEND_FROM_EMAIL || 'Kalendo <onboarding@resend.dev>'

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: fromAddress,
        reply_to: 'kalendodz@gmail.com',
        to: [to],
        subject: subject,
        html: html
      })
    })

    const data = await response.json()

    if (!response.ok) {
      console.error('❌ [RESEND] Erreur lors de l\'envoi de l\'e-mail:', data)
      return { success: false, error: data.message || 'Erreur Resend' }
    }

    console.log(`✅ [RESEND] E-mail de bienvenue envoyé avec succès à ${to} (ID: ${data.id})`)
    return { success: true }
  } catch (err: any) {
    console.error('❌ Exception lors de l\'envoi de l\'e-mail:', err)
    return { success: false, error: err.message }
  }
}
