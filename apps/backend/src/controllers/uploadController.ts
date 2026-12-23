import { Request, Response, NextFunction } from 'express';
import { prisma } from '../prismaClient';
import { formatErrorForLog } from '../redaction';
import { IngestionService } from '../services/ingestion/ingestionService';
import { uploadToSupabase } from '../services/storage/supabaseStorage';
import { effectivePlan } from '../services/entitlement/clientPlatform';
import { LAPSE_SUBSCRIPTIONS_SELECT, settleLapsedPlan } from '../services/entitlement/settleLapsedPlan';

const ingestionService = new IngestionService(prisma);

export class UploadController {
  public static async uploadDocument(req: Request, res: Response, next: NextFunction) {
    try {
      const file = req.file;
      const userId = req.user?.id;
      const organizationId = req.user?.organizationId;

      // Emergency Organization Block (Phase-1)
      const blockedIds = (process.env.BLOCKED_ORGANIZATION_IDS || '').split(',').map(id => id.trim());
      if (organizationId && blockedIds.includes(organizationId)) {
        console.warn(`[UploadController] Blocked access for Organization: ${organizationId}`);
        return res.status(403).json({
          error: "ACCOUNT_RESTRICTED",
          message: "Your account access has been temporarily restricted. Please contact support."
        });
      }

      console.log(`[UploadController] Received upload request for user: ${userId} (Org: ${organizationId})`);

      // Early guard for FREE plan limits. The plan is the one this request is
      // served under: the iOS app is held to FREE whatever is stored
      // (services/entitlement/clientPlatform.ts), and that clamp is never
      // written. What IS written is the end of an App Store period: the scan
      // charge below reads the stored plan, so a lapsed one is corrected here
      // before the scan starts (services/entitlement/settleLapsedPlan.ts).
      const organization = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { plan: true, scanCount: true, planOverride: true, subscriptions: LAPSE_SUBSCRIPTIONS_SELECT }
      });
      const plan = organization
        ? effectivePlan(await settleLapsedPlan(organizationId!, organization), req)
        : undefined;

      // The message is neutral: no client renders it (the frontend maps the
      // code, lib/uploadErrors.ts), and it names no plan to buy.
      if (organization && plan === 'FREE' && organization.scanCount >= 10) {
        console.warn(`[UploadController] Limit reached for Org: ${organizationId}`);
        return res.status(403).json({
          error: 'LIMIT_REACHED',
          message: 'Scan limit reached (10 scans).'
        });
      }

      // Rolling 24h Daily Safety Cap (Phase-1)
      const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const dailyCount = await prisma.document.count({
        where: {
          organizationId: organizationId,
          uploadedAt: { gte: twentyFourHoursAgo }
        }
      });

      const PRO_DAILY_LIMIT = 200;
      if (plan === 'PRO' && dailyCount >= PRO_DAILY_LIMIT) {
        console.warn(`[UploadController] PRO Daily Limit reached for Org: ${organizationId}`);
        return res.status(429).json({
          error: 'DAILY_LIMIT_REACHED',
          message: `You have reached your daily upload limit (${PRO_DAILY_LIMIT} scans). Processing will resume in 24 hours.`
        });
      }

      if (!file) {
        console.warn('[UploadController] No file provided in request');
        return res.status(400).json({ error: 'No image file uploaded' });
      }

      // Neither the user-chosen FILENAME nor the storage PATH is logged.
      //
      // Filenames routinely carry exactly what this PR is removing from stdout —
      // "Facture_Carrefour_Jan.pdf", "CV John Smith.pdf". And the path is not a
      // safe substitute: supabaseStorage.ts builds it as
      // `uploads/<timestamp>-<sanitized filename>`, and the sanitiser only
      // lowercases and strips punctuation, so "CV John Smith.pdf" survives as
      // "cv-john-smith.pdf" inside the path.
      //
      // Nothing is lost: the full path is persisted on the Document row
      // (fileUrl, written just below) and the documentId IS logged on the next
      // line — so log -> DB -> path is lossless for anyone debugging, without a
      // name in stdout.
      console.log(`[UploadController] Uploading ${file.mimetype} (${file.size} bytes) to Supabase storage...`);
      const filePath = await uploadToSupabase(file);
      console.log('[UploadController] File uploaded to storage.');

      // Create a stub record immediately so we can return fast
      const stubDoc = await prisma.document.create({
        data: {
          organizationId: organizationId!,
          userId: userId!,
          fileUrl: filePath,
          originalFileName: file.originalname,
          documentType: 'UNKNOWN',
          detectedLanguage: 'en',
          rawText: '',
          normalizedText: '',
          overallConfidence: 0,
          status: 'PROCESSING',
        }
      });

      console.log(`[UploadController] Stub document created: ${stubDoc.id}. Returning 202.`);
      res.status(202).json({ documentId: stubDoc.id, status: 'PROCESSING' });

      // Fire extraction in background — after response is sent
      const fileBuffer = file.buffer;
      const mimeType = file.mimetype;
      const originalFileName = file.originalname;
      const documentId = stubDoc.id;

      setImmediate(() => {
        ingestionService
          .processUploadAsync(documentId, userId!, organizationId!, fileBuffer, mimeType, originalFileName, filePath)
          .catch(async (err: any) => {
            // ERROR-OBJECT POLICY (redaction.ts:72-89). This read
            // `err.message || err`, which handed the WHOLE error object to
            // console.error whenever `message` was absent — the shape Rule 1
            // forbids outright, because console.error serialises every
            // enumerable field (a vendor error can carry a storage key or a
            // payload echo nobody chose to log).
            //
            // The COMPARISON two lines below is deliberately NOT redacted.
            // formatErrorForLog returns a bounded projection
            // (`name=Error message=LIMIT_REACHED`), not the bare message, so
            // routing that line through it would silently flip the limit
            // branch to FAILED under a green suite. Redact the LOG, leave the
            // COMPARISON reading `err.message`.
            console.error(`[Background] Extraction failed for ${documentId}:`, formatErrorForLog(err));

            const isLimitReached = err.message === 'LIMIT_REACHED';
            const finalStatus = isLimitReached ? 'LIMIT_REACHED' : 'FAILED';

            try {
              await prisma.document.update({
                where: { id: documentId },
                data: { status: finalStatus, processedAt: new Date() }
              });
            } catch (updateErr: any) {
              console.error(`[Background] Could not set ${finalStatus} status for ${documentId}:`, formatErrorForLog(updateErr));
            }
          });
      });

    } catch (error: any) {
      console.error('[UploadController] Error during upload flow:', formatErrorForLog(error));
      next(error);
    }
  }
}