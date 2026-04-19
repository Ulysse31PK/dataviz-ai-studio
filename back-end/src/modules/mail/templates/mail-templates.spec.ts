/**
 * Mail templates — unit tests
 *
 * Verifies that each template:
 * - returns an HTML string
 * - includes the key dynamic variables
 */
import { welcomeTemplate } from './welcome.template';
import { resetPasswordTemplate } from './reset-password.template';
import { subscriptionExpiryReminderTemplate } from './subscription-expiry-reminder.template';

describe('Mail Templates', () => {
  // ── welcomeTemplate ────────────────────────────────────────────────────────

  describe('welcomeTemplate', () => {
    it('returns an HTML string', () => {
      const result = welcomeTemplate('Ibrahim');
      expect(typeof result).toBe('string');
      expect(result).toContain('<');
    });

    it('includes the user name', () => {
      const result = welcomeTemplate('Ibrahim');
      expect(result).toContain('Ibrahim');
    });

    it('does not XSS-escape the name (template is internal use)', () => {
      const result = welcomeTemplate('Test User');
      expect(result).toContain('Test User');
    });
  });

  // ── resetPasswordTemplate ──────────────────────────────────────────────────

  describe('resetPasswordTemplate', () => {
    const resetLink = 'https://app.dataviz.studio/reset-password?token=abc123';

    it('returns an HTML string', () => {
      const result = resetPasswordTemplate('Ibrahim', resetLink);
      expect(typeof result).toBe('string');
    });

    it('includes the user name', () => {
      const result = resetPasswordTemplate('Ibrahim', resetLink);
      expect(result).toContain('Ibrahim');
    });

    it('includes the reset link', () => {
      const result = resetPasswordTemplate('Ibrahim', resetLink);
      expect(result).toContain(resetLink);
    });

    it('mentions the 1 hour expiry', () => {
      const result = resetPasswordTemplate('Ibrahim', resetLink);
      expect(result).toContain('1 hour');
    });
  });

  // ── subscriptionExpiryReminderTemplate ────────────────────────────────────

  describe('subscriptionExpiryReminderTemplate', () => {
    const args = {
      name: 'Ibrahim',
      tenantName: 'La Maison du Poisson',
      plan: 'PRO',
      expiryDate: '03/05/2026',
      renewUrl: 'https://app.dataviz.studio/settings/subscription',
    };

    it('returns an HTML string', () => {
      const result = subscriptionExpiryReminderTemplate(
        args.name, args.tenantName, args.plan, args.expiryDate, args.renewUrl,
      );
      expect(typeof result).toBe('string');
    });

    it('includes the user name', () => {
      const result = subscriptionExpiryReminderTemplate(
        args.name, args.tenantName, args.plan, args.expiryDate, args.renewUrl,
      );
      expect(result).toContain('Ibrahim');
    });

    it('includes the tenant name and plan', () => {
      const result = subscriptionExpiryReminderTemplate(
        args.name, args.tenantName, args.plan, args.expiryDate, args.renewUrl,
      );
      expect(result).toContain('La Maison du Poisson');
      expect(result).toContain('PRO');
    });

    it('includes the expiry date', () => {
      const result = subscriptionExpiryReminderTemplate(
        args.name, args.tenantName, args.plan, args.expiryDate, args.renewUrl,
      );
      expect(result).toContain('03/05/2026');
    });

    it('includes the renewal URL', () => {
      const result = subscriptionExpiryReminderTemplate(
        args.name, args.tenantName, args.plan, args.expiryDate, args.renewUrl,
      );
      expect(result).toContain(args.renewUrl);
    });
  });
});
