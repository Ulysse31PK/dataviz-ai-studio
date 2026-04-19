# Runbook — DataViz AI Studio

## Infrastructure

| Service | URL Prod | URL Staging |
|---------|----------|-------------|
| API NestJS | https://api.dataviz.studio | https://api.staging.dataviz.studio |
| Frontend Next.js | https://app.dataviz.studio | https://staging.dataviz.studio |
| Dokploy | https://deploy.dataviz.studio | — |
| MinIO Console | https://minio.dataviz.studio | — |

## Healthchecks

```bash
# API
curl https://api.dataviz.studio/api/v1/health

# Frontend
curl https://app.dataviz.studio
```

---

## Incidents courants

### 🔴 API ne répond plus

1. Vérifier les logs Dokploy → service `dataviz-api`
2. Vérifier que PostgreSQL répond : `docker exec app-postgres pg_isready`
3. Vérifier que Redis répond : `docker exec app-redis redis-cli ping`
4. Redémarrer le service : `docker restart app-api`
5. Si le problème persiste, rollback vers l'image précédente dans Dokploy

### 🟡 BullMQ jobs bloqués

1. Accéder à Bull Board (si activé) : `GET /api/v1/queue/dashboard`
2. Identifier la queue bloquée : `mail`, `reports`, `sheets-sync`
3. Inspecter les jobs failed dans Redis :
   ```bash
   redis-cli LRANGE bull:<queue-name>:failed 0 10
   ```
4. Retenter les jobs : via Bull Board ou redémarrer le worker
5. Si mémoire Redis saturée : `redis-cli FLUSHDB` (⚠️ perd les jobs en attente)

### 🟡 Erreur 402 — Abonnement suspendu

Le `SubscriptionGuard` bloque les requêtes si le tenant est `SUSPENDED` ou `PAST_DUE`.

Pour débloquer manuellement en prod :
```sql
UPDATE "Subscription"
SET status = 'ACTIVE', "currentPeriodEnd" = NOW() + INTERVAL '30 days'
WHERE "tenantId" = '<tenant_id>';
```
Ou via l'API super_admin :
```bash
curl -X PATCH https://api.dataviz.studio/api/v1/subscriptions/<tenantId> \
  -H "Authorization: Bearer <super_admin_token>" \
  -H "Content-Type: application/json" \
  -d '{"status": "ACTIVE"}'
```

### 🟡 Token JWT invalide / expiration

1. Vérifier que `JWT_ACCESS_SECRET` et `JWT_REFRESH_SECRET` n'ont pas changé
2. Les tokens sont invalidés après changement de mot de passe (normal)
3. JTI blacklist dans Redis : `KEYS jti:revoked:*`

### 🔴 Base de données corrompue / restauration backup

```bash
# Lister les backups disponibles
mc ls myminio/backups/

# Télécharger un backup
mc cp myminio/backups/backup_20260417_020000.sql.gz /tmp/

# Restaurer
gunzip -c /tmp/backup_20260417_020000.sql.gz | \
  PGPASSWORD=<password> psql -h localhost -U postgres -d app

# Vérification post-restore
psql -h localhost -U postgres -d app -c "SELECT COUNT(*) FROM \"Tenant\";"
```

### 🟡 Quota API Claude dépassé

1. Vérifier `ANTHROPIC_API_KEY` dans les variables d'env
2. Vérifier la consommation sur https://console.anthropic.com
3. `UsageRecord` par tenant ce mois : `GET /api/v1/subscriptions/usage/all`
4. Le `UsageLimitGuard` bloque automatiquement les tenants au-delà du quota de leur plan

---

## Maintenance planifiée

### Setup crontab backup (VPS)

Sur le serveur de production, configurer le cron pour les backups quotidiens à 2h UTC :

```bash
# Sur le VPS, en tant que root ou l'utilisateur docker
crontab -e

# Ajouter cette ligne :
0 2 * * * /root/scripts/backup-db.sh >> /var/log/dataviz-backup.log 2>&1
```

Vérifier que le script est exécutable :
```bash
chmod +x /root/scripts/backup-db.sh
```

Variables d'env requises par le script (à définir dans `/etc/environment` ou via Dokploy) :
- `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`
- `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`

Vérifier les logs backup :
```bash
tail -50 /var/log/dataviz-backup.log
mc ls myminio/backups/ | sort -k1 -r | head -5
```

### Mise à jour des dépendances

```bash
cd back-end && pnpm update
cd front-end && pnpm update
```

### Migration base de données

```bash
cd back-end
pnpm db:migrate        # En dev
npx prisma migrate deploy  # En prod (sans interactivité)
```

⚠️ Toujours tester la migration en staging avant la prod.

### Rotation des secrets JWT

1. Générer de nouveaux secrets (`openssl rand -base64 64`)
2. Mettre à jour les variables d'env dans Dokploy
3. **Tous les utilisateurs seront déconnectés** (tokens invalidés)
4. Redémarrer les services API

---

## Contacts

| Rôle | Contact |
|------|---------|
| Tech Lead | Ibrahim (ZI Tech) |
| Infra | Dokploy dashboard |
| Alertes | Canal Discord #incidents |
