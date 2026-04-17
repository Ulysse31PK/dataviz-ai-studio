/**
 * Variables d'environnement pour les tests e2e.
 * Chargées via `setupFiles` (Jest) AVANT l'initialisation du module NestJS.
 *
 * Isolation : NestJS ConfigModule lit le fichier `.env` local mais ne peut pas
 * écraser les valeurs déjà présentes dans process.env (override: false par défaut).
 * Toutes les valeurs sensibles (JWT, DB, Redis) sont donc surchargées ici avec
 * des secrets dédiés aux tests, distincts de tout secret de production.
 */
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/app_test?schema=public';
process.env.REDIS_HOST = 'localhost';
process.env.REDIS_PORT = '6379';
process.env.REDIS_PASSWORD = '';
process.env.JWT_ACCESS_SECRET =
  'e2e-access-secret-placeholder-at-least-64-chars-long-for-e2e-tests-only';
process.env.JWT_ACCESS_EXPIRATION = '15m';
process.env.JWT_REFRESH_SECRET =
  'e2e-refresh-secret-placeholder-at-least-64-chars-long-for-e2e-tests-only';
process.env.JWT_REFRESH_EXPIRATION = '7d';
process.env.JWT_TWO_FA_SECRET =
  'e2e-two-fa-secret-placeholder-at-least-64-chars-long-for-e2e-tests-only';
process.env.MINIO_ENDPOINT = 'localhost';
process.env.MINIO_ACCESS_KEY = 'minioadmin';
process.env.MINIO_SECRET_KEY = 'minioadminpassword';
process.env.MINIO_BUCKET = 'uploads';
process.env.ALLOWED_ORIGINS = 'http://localhost:3000';
process.env.FRONTEND_URL = 'http://localhost:3000';
