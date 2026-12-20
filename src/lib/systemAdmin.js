// Client mirror of the System Administrator rule. It only decides whether the
// menu entry and the page are shown — every read is served by a backend function
// that re-checks the caller's email, so hiding this cannot grant access and
// showing it cannot leak anything.
export const SYSTEM_ADMIN_EMAIL = 'gcarva@outlook.com';

export function isSystemAdminUser(user) {
  const email = String(user?.email || '').trim().toLowerCase();
  return !!email && email === SYSTEM_ADMIN_EMAIL;
}