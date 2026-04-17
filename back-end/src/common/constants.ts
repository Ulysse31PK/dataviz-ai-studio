/**
 * Nombre de rounds bcrypt utilisé pour le hachage des mots de passe et tokens sensibles.
 * Valeur 12 : bon équilibre sécurité/performance (~250ms sur matériel moderne).
 */
export const BCRYPT_SALT_ROUNDS = 12;
