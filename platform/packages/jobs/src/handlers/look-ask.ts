import { AiError, type AiProvider } from '@robes/ai';
import {
  type Answer,
  type AskContext,
  buildSystem,
  buildUser,
  FEATURE,
  MAX_OUTPUT_TOKENS,
  normaliseAnswer,
  Output,
  REASONS,
  TEMPERATURE,
} from '@robes/ai/prompts/look-ask';
import { LookAskJobInput, type LookAskResult } from '@robes/contracts';
import type { SystemRepositories } from '@robes/db';
import { JobError, type JobHandler } from '../runtime';
import type { Found, ShopFinder } from '../shop/find';

// A wish's price as a proposal's price point ("€120"); none when it has no price.
function priceOf(price: number | null, currency: string | null): string {
  if (price === null || !(price > 0)) return '';
  const sign = currency === 'GBP' ? '£' : currency === 'USD' ? '$' : '€';
  return `${sign}${Number.isInteger(price) ? price : price.toFixed(2)}`;
}

export interface LookAskDeps {
  ai: AiProvider;
  styling: Pick<SystemRepositories['styling'], 'context'>;
  suggested: Pick<SystemRepositories['suggested'], 'look'>;
  // Her brief and memory belong to the style memory; the prompt only notices and remembers.
  lookPrompt: Pick<SystemRepositories['lookPrompt'], 'notice' | 'remember'>;
  ledger: Pick<SystemRepositories['ledger'], 'record'>;
  // The Shop's catalogue (absent, or its flag off: a new piece stays as Robes wrote it).
  shop?: ShopFinder;
}

// The look prompt (legacy /api/look/ask): her words read against the rack she sent, an edit back,
// keyed by her own row keys. Nothing on the look is written here — the edit lands where she is
// (a draft is saved by its surface; a saved look's edit waits for Update). A rule waits as a
// Robes-noticed line. Her rack's pieces are named from her wardrobe, never from the request.
export function createLookAskHandler(deps: LookAskDeps): JobHandler {
  return {
    budgetMs: 45_000,
    async run(ctx) {
      const parsed = LookAskJobInput.safeParse(ctx.input);
      if (!parsed.success) throw new JobError('invalid_input');
      const input = parsed.data;
      const found = await deps.suggested.look(ctx.userId, input.lookId);
      if (!found) throw new JobError('not_found');
      const her = await deps.styling.context(ctx.userId);
      const byId = new Map(her.closet.map((c) => [c.id, c]));
      // The wish a draft was started from is held like the anchor (Style a piece on a wish).
      const heldKeys = new Set(
        (Array.isArray(found.look.proposals) ? (found.look.proposals as unknown[]) : []).flatMap(
          (p) => {
            const row = p as { key?: unknown; anchor?: unknown } | null;
            return row && row.anchor === true && typeof row.key === 'string' ? [row.key] : [];
          },
        ),
      );
      // A piece she sent that isn't in her wardrobe drops off the rack the model sees.
      type Row = { key: string; pieceId: string | null; row: AskContext['rack'][number] };
      const rows = input.rack.flatMap((r): Row[] => {
        if (r.pieceId) {
          const piece = byId.get(r.pieceId) ?? found.pieces.find((p) => p.id === r.pieceId);
          if (!piece) return [];
          return [
            {
              key: r.key,
              pieceId: r.pieceId,
              row: {
                name: piece.label,
                category: piece.category ?? '',
                owned: true,
                // The look's anchor is held whatever the request says (Style a piece, 24 Nov).
                keep: r.keep || r.pieceId === found.look.anchorPieceId,
                was: r.was,
                styled: r.styled,
              },
            },
          ];
        }
        if (!r.proposal) return [];
        return [
          {
            key: r.key,
            pieceId: null,
            row: {
              name: r.proposal.name,
              category: r.proposal.category,
              owned: false,
              keep: r.keep || heldKeys.has(r.key),
              was: r.was,
              styled: r.styled,
            },
          },
        ];
      });
      if (rows.length === 0) throw new JobError('empty_look');
      // The pool follows the prompt's sources (look prompt PRD S5): her wardrobe minus the rack,
      // unless Shop is the one source (`new`), when nothing she owns is offered. With Shop on
      // (`mix`, `new`) the pieces on her wishlist follow, each marked; with Shop off (`owned`) no
      // new piece may be proposed. A wish already on the rack stays off the pool.
      type PoolEntry =
        | { kind: 'piece'; piece: (typeof her.closet)[number] }
        | { kind: 'wish'; wish: NonNullable<typeof her.wishes>[number] };
      const onRack = new Set(input.rack.flatMap((r) => (r.pieceId ? [r.pieceId] : [])));
      const wishedOnRack = new Set(
        input.rack.flatMap((r) => (r.proposal ? [r.proposal.name.trim().toLowerCase()] : [])),
      );
      const shopOn = input.balance === 'mix' || input.balance === 'new';
      const pool: PoolEntry[] = [
        ...(input.balance === 'new'
          ? []
          : her.closet
              .filter((c) => !onRack.has(c.id))
              .map((piece): PoolEntry => ({ kind: 'piece', piece }))),
        ...(shopOn
          ? (her.wishes ?? [])
              .filter((w) => !wishedOnRack.has(w.label.trim().toLowerCase()))
              .map((wish): PoolEntry => ({ kind: 'wish', wish }))
          : []),
      ];
      const askCtx: AskContext = {
        gender: her.gender,
        styleDna: her.styleDna,
        styleIcons: her.styleIcons,
        pool: {
          kind: input.balance === 'owned' ? 'owned' : 'wardrobe',
          items: pool.map((entry) =>
            entry.kind === 'piece'
              ? {
                  label: entry.piece.label,
                  category: entry.piece.category,
                  color: entry.piece.color,
                  brand: entry.piece.brand,
                }
              : {
                  label: entry.wish.label,
                  category: entry.wish.category,
                  color: entry.wish.color,
                  brand: entry.wish.brand,
                  wish: true,
                },
          ),
        },
        rack: rows.map((r) => r.row),
        context: input.context ?? null,
        thread: input.thread,
        // What she tapped after a thumbs down (look prompt PRD F11): the aspects to change.
        ...(input.reasons?.length ? { reasons: input.reasons } : {}),
      };
      const system = buildSystem(askCtx);
      const user = buildUser({
        name: found.look.name,
        surface: input.surface,
        text: input.text,
        thread: input.thread,
      });
      // What Robes asked and its answer are kept 30 days (SEC-82), so a change can be replayed.
      const prompt = `${system}\n\n${user}`;
      // Every call is a ledger row, the failed ones too, so a retry shows as two.
      const attempt = async (): Promise<Output> => {
        try {
          const res = await deps.ai.generateJson({
            feature: FEATURE,
            capability: 'text.fast',
            system,
            user,
            schema: Output,
            maxOutputTokens: MAX_OUTPUT_TOKENS,
            temperature: TEMPERATURE,
            signal: ctx.signal,
          });
          await deps.ledger.record({
            ...res.usage,
            jobId: ctx.jobId,
            userId: ctx.userId,
            feature: FEATURE,
            status: 'ok',
            prompt,
            response: res.data,
          });
          return res.data;
        } catch (err) {
          if (err instanceof AiError && err.usage) {
            await deps.ledger.record({
              ...err.usage,
              jobId: ctx.jobId,
              userId: ctx.userId,
              feature: FEATURE,
              status: err.code === 'timeout' ? 'timeout' : 'error',
              prompt,
            });
          }
          throw err;
        }
      };
      let out: Output;
      try {
        try {
          out = await attempt();
        } catch (err) {
          // An answer cut off mid-JSON (or one that doesn't read) is asked once more, so she
          // isn't sent back to retype her words (production, 28 Nov: 3 of ~38 asks). Any other
          // failure — cancelled, timed out, blocked — is final.
          if (!(err instanceof AiError) || err.code !== 'invalid_output') throw err;
          out = await attempt();
        }
      } catch (err) {
        if (err instanceof AiError) {
          if (err.code === 'cancelled') throw err;
          throw new JobError(`ai_${err.code}`);
        }
        throw err;
      }
      const answer = normaliseAnswer(out, askCtx);
      const keyAt = (i: number) => rows[i]?.key;
      // With Shop on, each new piece Robes proposes is looked for in the Shop's catalogue (look
      // prompt PRD S5): found, the row carries the real piece and its shop page; else it stays a
      // piece to find. A piece of hers or a wish is never looked for.
      type NewPiece = Extract<Answer['adds'][number], { proposal: unknown }>['proposal'];
      const fresh: NewPiece[] = [...answer.swaps.map((s) => s.to), ...answer.adds].flatMap((to) =>
        'poolIndex' in to ? [] : [to.proposal],
      );
      const hits =
        shopOn && deps.shop && fresh.length
          ? await deps.shop({ ...her.shop, gender: her.gender, brands: her.styleDna.brands }, fresh)
          : [];
      const real = new Map<NewPiece, Found>();
      fresh.forEach((p, n) => {
        const hit = hits[n];
        if (hit) real.set(p, hit);
      });
      // What a swap or an add lands as: a piece she owns, a wish (which keeps its identity), or a
      // new piece Robes proposes.
      const target = (
        to: Answer['swaps'][number]['to'],
      ): LookAskResult['swaps'][number]['to'] | null => {
        if (!('poolIndex' in to))
          return { proposal: { ...to.proposal, color: '', ...real.get(to.proposal) } };
        const entry = pool[to.poolIndex];
        if (!entry) return null;
        if (entry.kind === 'wish') {
          const w = entry.wish;
          return {
            proposal: {
              name: w.label,
              category: w.category,
              color: w.color ?? '',
              brand: w.brand ?? '',
              retailerHint: w.sourceLabel ?? '',
              pricePoint: priceOf(w.price, w.currency),
              wishlisted: true,
              wishlistItemId: w.id,
            },
          };
        }
        const piece = entry.piece;
        return {
          pieceId: piece.id,
          name: piece.label,
          category: piece.category ?? '',
          categoryL2: piece.categoryL2 ?? null,
          brand: piece.brand,
        };
      };
      const result: LookAskResult = {
        intent: answer.intent,
        reply: answer.reply,
        swaps: answer.swaps.flatMap((s): LookAskResult['swaps'] => {
          const key = keyAt(s.i);
          const to = key ? target(s.to) : null;
          return key && to ? [{ key, to }] : [];
        }),
        adds: answer.adds.flatMap((a) => target(a) ?? []),
        back: answer.back.flatMap((i) => keyAt(i) ?? []),
        backAll: answer.intent === 'back' && answer.back.length === 0,
        styled: answer.styled.flatMap((s) => {
          const key = keyAt(s.i);
          return key ? [{ key, note: s.note }] : [];
        }),
        draft: answer.draft,
        rule: answer.rule,
        noticed: false,
        ...(answer.followUp ? { followUp: answer.followUp } : {}),
        ...(answer.picture ? { picture: answer.picture } : {}),
      };
      // Every line she sends is a verdict on the look: it lands in her memory (legacy k:'ask').
      await deps.lookPrompt.remember(ctx.userId, {
        kind: 'ask',
        surface: input.surface,
        subject: found.look.name.slice(0, 120),
        // What she tapped rides in front of her words, in plain words.
        body: [...(input.reasons ?? []).map((r) => REASONS[r]), input.text]
          .filter(Boolean)
          .join(' · ')
          .slice(0, 240),
        lookId: input.lookId,
      });
      // Her rule waits under Robes noticed; it is a rule only once she keeps it (legacy 2026-10-13).
      if (answer.intent === 'rule' && answer.rule) {
        result.noticed = await deps.lookPrompt.notice(ctx.userId, {
          list: 'rules',
          text: answer.rule,
          because: `You said it on “${found.look.name.slice(0, 120)}”`,
          origin: 'prompt',
        });
      }
      await ctx.writeStage('text', { ask: result });
      return { status: 'succeeded' };
    },
  };
}
