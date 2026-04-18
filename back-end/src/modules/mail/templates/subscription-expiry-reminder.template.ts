import { baseTemplate } from './base.template';

export function subscriptionExpiryReminderTemplate(
  name: string,
  tenantName: string,
  plan: string,
  expiryDate: string,
  renewUrl: string,
): string {
  return baseTemplate(`
    <h2>Rappel : votre abonnement expire dans 3 jours</h2>
    <p>Bonjour ${name},</p>
    <p>
      L'abonnement <strong>${plan}</strong> de <strong>${tenantName}</strong>
      expire le <strong>${expiryDate}</strong>.
    </p>
    <p>
      Pour continuer à utiliser DataViz AI Studio sans interruption,
      veuillez renouveler votre abonnement avant cette date.
    </p>
    <p style="margin: 24px 0;">
      <a
        href="${renewUrl}"
        style="
          background: #00c6ff;
          color: #fff;
          padding: 12px 24px;
          border-radius: 6px;
          text-decoration: none;
          font-weight: 600;
        "
      >
        Renouveler mon abonnement
      </a>
    </p>
    <p>
      Si vous avez déjà effectué un paiement, ignorez ce message.
      En cas de question, contactez notre support.
    </p>
  `);
}
