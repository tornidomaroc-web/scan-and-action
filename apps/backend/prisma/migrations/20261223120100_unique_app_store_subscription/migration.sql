-- App Store billing, part 2 of 2: one workspace per Apple subscription.
--
-- PARTIAL ON PURPOSE. Only APP_STORE rows are covered. Two workspaces sharing
-- one Paddle id is a state the Paddle code already handles
-- (resolveBillingOrgByExternalId.ts); an index over every source could make a
-- Paddle event fail to write.
--
-- Prisma cannot declare a partial index in schema.prisma, so this file is its
-- only definition. No APP_STORE row can exist before part 1, so the build scans
-- a small table and cannot meet a duplicate.

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_app_store_externalId_key" ON "Subscription"("externalId") WHERE "source" = 'APP_STORE';
