import { AiError, type AiProvider } from '@robes/ai';
import {
  SYSTEM as ANALYSE_SYSTEM,
  Output as AnalyseOutput,
} from '@robes/ai/prompts/wardrobe-analyse';
import {
  alsoMatchesOf,
  buildDetailUser,
  buildFindUser,
  DETAIL_FEATURE,
  FIND_FEATURE,
  FindOutput,
  type PhotoPiece,
  SYSTEM,
  stitch,
  toPieces,
} from '@robes/ai/prompts/wardrobe-pieces';
import type { SystemRepositories } from '@robes/db';
import { mediaKeys } from '@robes/media';
import type { MediaStorage } from '@robes/media/storage';
import { z } from 'zod';
import { JobError, type JobHandler } from '../runtime';
import { waitForMaster } from '../wait';

export interface WardrobePiecesDeps {
  ai: AiProvider;
  storage: Pick<MediaStorage, 'getObject' | 'copyObject' | 'head'>;
  reads: SystemRepositories['photoReads'];
  ledger: Pick<SystemRepositories['ledger'], 'record'>;
  // Dev stand-in for the S3 event → RenditionFn on each crop's original.
  onGenerated?: (key: string) => Promise<void>;
  assetWaitMs?: number;
  pollMs?: number;
}

// `lifted`: her phone sent what it lifted out of the photo with it (the API checks the file is
// there; this worker cannot read uploads/).
const Input = z.object({ assetId: z.uuid(), lifted: z.boolean().optional() });

// What the job writes on its row: the read, each piece with the crop asset cut for it. The
// filing routes read it back server-side (itemDna and printed values included).
export type StoredReadPiece = PhotoPiece & { cropAssetId: string; alsoMatches: string[] };

// Several pieces from one photograph (legacy /api/wardrobe/pieces, now a job): every piece with
// its box, a crop of its own and a match against her wardrobe.
export function createWardrobePiecesHandler(deps: WardrobePiecesDeps): JobHandler {
  const assetWaitMs = deps.assetWaitMs ?? 30_000;
  const pollMs = deps.pollMs ?? 500;

  return {
    budgetMs: 90_000,
    async run(ctx) {
      const input = Input.safeParse(ctx.input);
      if (!input.success) throw new JobError('invalid_input');
      const { assetId, lifted } = input.data;

      const masterKey = mediaKeys.master(ctx.userId, assetId);
      const { row: source, readable } = await waitForMaster(
        () => deps.reads.source(ctx.userId, assetId),
        (a) => a.status,
        async () => (await deps.storage.head(masterKey)) !== null,
        { timeoutMs: assetWaitMs, pollMs, signal: ctx.signal },
      );
      if (!source) throw new JobError('not_found');
      if (!readable) {
        throw new JobError(source.status === 'failed' ? 'unreadable_photo' : 'asset_not_ready');
      }
      const image = await deps.storage.getObject(masterKey);
      if (!image) throw new JobError('asset_missing');

      const closet = await deps.reads.closet(ctx.userId);
      // Every call's usage reaches the ledger, a failed one's too (status error or timeout).
      const call = async <T>(
        feature: string,
        req: { system: string; user: string; schema: z.ZodType<T>; maxOutputTokens: number },
      ): Promise<T> => {
        try {
          const result = await deps.ai.generateJson({
            feature,
            capability: 'vision.analyse',
            ...req,
            images: [{ mimeType: 'image/jpeg', data: image }],
            temperature: 0,
            signal: ctx.signal,
          });
          await deps.ledger.record({
            ...result.usage,
            jobId: ctx.jobId,
            userId: ctx.userId,
            feature,
            status: 'ok',
            response: result.data,
          });
          return result.data;
        } catch (err) {
          if (err instanceof AiError && err.usage) {
            await deps.ledger.record({
              ...err.usage,
              jobId: ctx.jobId,
              userId: ctx.userId,
              feature,
              status: err.code === 'timeout' ? 'timeout' : 'error',
            });
          }
          throw err;
        }
      };
      // wardrobe-pieces v5: the read in two steps (Annie, 1 Dec: one call writing every field of
      // every piece took 30 s for five pieces and 63 s for eight). First the pieces — names,
      // boxes, worn, the match — then each piece's fields at once, one call each. A piece whose
      // fields fail keeps what the first step found; only the first step failing fails the read.
      let found: FindOutput;
      try {
        found = await call(FIND_FEATURE, {
          system: SYSTEM,
          user: buildFindUser(closet),
          schema: FindOutput,
          maxOutputTokens: 2400,
        });
      } catch (err) {
        if (err instanceof AiError) {
          if (err.code === 'cancelled') throw err;
          throw new JobError(`ai_${err.code}`);
        }
        throw err;
      }
      // Her rack names its loading rows as soon as the pieces are found (Edit look redesign 02).
      if (!found.no_item_detected && found.pieces.length) {
        await ctx.writeStage('text', {
          assetId,
          foundPieces: found.pieces.slice(0, 20).map((p) => ({
            label: p.label.slice(0, 80),
            category: p.category,
          })),
        });
      }
      const details = await Promise.all(
        found.pieces.map((piece) =>
          call(DETAIL_FEATURE, {
            system: ANALYSE_SYSTEM,
            user: buildDetailUser(piece),
            schema: AnalyseOutput,
            maxOutputTokens: 2400,
          }).catch((err: unknown) => {
            if (err instanceof AiError && err.code === 'cancelled') throw err;
            return null;
          }),
        ),
      );
      const result = { data: stitch(found, details) };

      const read = toPieces(result.data, closet);
      // Her next likeliest pieces after the match (Looks like your…), from the first step.
      const also = alsoMatchesOf(found, read, closet);
      const pieces = read.map((p, i) => ({ ...p, alsoMatches: also[i] ?? [] }));
      // Her phone lifted the photo's pieces before it sent it (cutout brief): every piece not
      // worn on a person is cut out as its crop renders, the boxes deciding which lifted item
      // is which. No lift (the web, an older phone) or a worn piece: the rectangle, as before.
      const cuttable = lifted ? pieces.filter((p) => !p.worn) : [];
      const boxes = cuttable.map((p) => p.box);
      // Each crop is its own upload of the master; RenditionFn cuts and renders it.
      const readPieces: StoredReadPiece[] = [];
      for (const piece of pieces) {
        const index = cuttable.indexOf(piece);
        const cropAssetId =
          index < 0
            ? await deps.reads.createCrop(ctx.userId, assetId, piece.box)
            : await deps.reads.createCrop(ctx.userId, assetId, piece.box, {
                route: 'on-device',
                index,
                boxes,
                jobId: ctx.jobId,
              });
        const key = mediaKeys.original(ctx.userId, cropAssetId);
        await deps.storage.copyObject(masterKey, key);
        await deps.onGenerated?.(key);
        readPieces.push({ ...piece, cropAssetId });
      }
      await ctx.writeStage('text', {
        assetId,
        noItemDetected: readPieces.length === 0,
        readPieces,
      });
      return { status: readPieces.length === 0 ? 'partial' : 'succeeded' };
    },
  };
}
