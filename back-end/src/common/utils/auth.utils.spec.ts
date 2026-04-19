import { isAdmin } from './auth.utils';

describe('isAdmin', () => {
  it('returns true for "admin" role', () => {
    expect(isAdmin(['admin'])).toBe(true);
  });

  it('returns true for "super_admin" role', () => {
    expect(isAdmin(['super_admin'])).toBe(true);
  });

  it('returns true when roles include admin among others', () => {
    expect(isAdmin(['user', 'admin'])).toBe(true);
  });

  it('returns true for super_admin mixed with user roles', () => {
    expect(isAdmin(['user', 'super_admin', 'editor'])).toBe(true);
  });

  it('returns false for "user" role only', () => {
    expect(isAdmin(['user'])).toBe(false);
  });

  it('returns false for empty roles array', () => {
    expect(isAdmin([])).toBe(false);
  });

  it('returns false for unrelated roles', () => {
    expect(isAdmin(['editor', 'viewer', 'moderator'])).toBe(false);
  });

  it('is case-sensitive — "Admin" is not an admin role', () => {
    expect(isAdmin(['Admin'])).toBe(false);
    expect(isAdmin(['SUPER_ADMIN'])).toBe(false);
  });
});
