-- What Apple refunded or revoked, kept apart from the workspace.
--
-- Deleting an account deletes its workspace and every row linked to it. This
-- table has no link on purpose, so a refunded purchase cannot be used again by
-- deleting the account and signing up. It holds Apple's ids and dates only.
--
-- SAFETY: additive. One new table; nothing that exists is read or changed, and
-- the code running before this deploy does not know it.
--
-- ROW LEVEL SECURITY is on, with no policy, so no API role can read the table or
-- delete a refund whatever its grants. The backend connects as the table owner,
-- which row level security does not restrict.

-- CreateTable
CREATE TABLE "AppStoreRefund" (
    "environment" "BillingEnvironment" NOT NULL,
    "transactionId" TEXT NOT NULL,
    "originalTransactionId" TEXT NOT NULL,
    "periodEnd" TIMESTAMP(3),
    "refundedAt" TIMESTAMP(3),
    "reversedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppStoreRefund_pkey" PRIMARY KEY ("environment","transactionId")
);

-- CreateIndex
CREATE INDEX "AppStoreRefund_originalTransactionId_idx" ON "AppStoreRefund"("originalTransactionId");

ALTER TABLE "AppStoreRefund" ENABLE ROW LEVEL SECURITY;
