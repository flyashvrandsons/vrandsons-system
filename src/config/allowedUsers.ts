// Fixed authorized login emails (lowercase)
export const AUTHORIZED_LOGIN_EMAILS: string[] = [
  'hetp82259@gmail.com',
  'ankurprajapati8544@gmail.com',
];

export function isAuthorizedLoginEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return AUTHORIZED_LOGIN_EMAILS.some((allowed) => allowed.toLowerCase() === normalized);
}
