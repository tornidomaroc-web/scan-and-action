-- App Store billing, part 1 of 2: the source value and the environment column.
--
-- TWO MIGRATIONS, NOT ONE. PostgreSQL refuses to USE an enum value in the
-- transaction that adds it ("unsafe use of new value"), and Prisma runs each
-- migration file as one transaction. The index that names 'APP_STORE' is
-- therefore in the next file.
--
-- SAFETY: additive and catalog-only. ADD VALUE touches no table; the new column
-- is nullable with no default, so no row is rewritten. The code running before
-- this deploy neither reads nor writes any of it.

-- AlterEnum
ALTER TYPE "BillingSource" ADD VALUE 'APP_STORE';

-- CreateEnum
CREATE TYPE "BillingEnvironment" AS ENUM ('SANDBOX', 'PRODUCTION');

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "environment" "BillingEnvironment";
