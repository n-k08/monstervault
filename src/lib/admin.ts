export const MONSTER_VAULT_ADMIN_EMAIL = 'nithishnithishsnk08@gmail.com';

export function isMonsterVaultAdminEmail(email: string | null | undefined): boolean {
  return email?.trim().toLowerCase() === MONSTER_VAULT_ADMIN_EMAIL;
}
