// M-01 : le token brut n'est plus transmis dans le job BullMQ/Redis.
// On passe uniquement le lien déjà construit (token inclus dans l'URL)
// afin d'éviter qu'un champ "resetToken" lisible en clair apparaisse dans Redis.
export class PasswordResetRequestedEvent {
  constructor(
    public readonly userId: string,
    public readonly email: string,
    public readonly name: string,
    public readonly resetLink: string,
  ) {}
}
