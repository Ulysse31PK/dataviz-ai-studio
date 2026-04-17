export class EmailReRegistrationAttemptedEvent {
  constructor(
    public readonly email: string,
    public readonly name: string,
  ) {}
}
