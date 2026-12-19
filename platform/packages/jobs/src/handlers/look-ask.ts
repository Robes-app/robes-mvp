import { AiError, type AiProvider } from '@robes/ai';
import {
  type Answer,
  type AskContext,
  buildSystem,
  buildUser,
  FEATURE,
  lengthsOf,
  MAX_OUTPUT_TOKENS,
  normaliseAnswer,
  Output,
  REASONS,
  TEMPERATURE,
} from '@robes/ai/prompts/look-ask';
import { LookAskJobInput, type LookAskResult } from '@robes/contracts';
import { type RackItem, sameItem, slotOf } from '@robes/core/looks';
import { formatPrice, isPieceLength, lengthChoicesOf, renameFor } from '@robes/core/wardrobe';
import type { SystemRepositories } from '@robes/db';
import { JobError, type JobHandler } from '../runtime';
import type { Found, ShopFinder } from '../shop/find';

// A wish's price as a proposal's price point ("€120", "$89"); none when it has no price.
const priceOf = (price: number | null, currency: string | null): string =>
  formatPrice(price, currency) ?? '';

type AskChange = Pick<LookAskResult, 'swaps' | 'adds'>;
type AskTo = LookAskResult['adds'][number];
const itemOf = (to: AskTo): RackItem =>
  'pieceId' in to
    ? { pieceId: to.pieceId, name: to.name, category: to.category, brand: to.brand }
    : {
        pieceId: null,
        name: to.proposal.name,
        category: to.proposal.category,
        brand: to.proposal.brand,
        url: to.proposal.url ?? null,
        wishlistItemId: to.proposal.wishlistItemId ?? null,
      };

// The answer as it lands on her rack, one of each (`oneOfEach`'s rule; tester, 1 Dec: two of the
// same bag): a swap or an add that repeats a piece already there is dropped, and so is a swap that
// would wear a second bag, pair of shoes, bottom or dress. An add for a slot the look already
// wears replaces the row there, as the prompt asks ("only when the look already has a row doing
// that same job swap that row instead"), unless that row is held or already changed.
export function oneOfEachAnswer(
  rack: readonly { key: string; item: RackItem; held: boolean }[],
  change: AskChange,
): AskChange {
  const now = new Map(rack.map((r) => [r.key, r.item]));
  const held = new Set(rack.filter((r) => r.held).map((r) => r.key));
  const changed = new Set<string>();
  const swaps: AskChange['swaps'] = [];
  const adds: AskChange['adds'] = [];
  for (const s of change.swaps) {
    const was = now.get(s.key);
    if (!was || changed.has(s.key)) continue;
    const to = itemOf(s.to);
    const slot = slotOf(to);
    const others = [...now].filter(([k]) => k !== s.key).map(([, it]) => it);
    if (others.some((it) => sameItem(it, to))) continue;
    if (slot && slot !== slotOf(was) && others.some((it) => slotOf(it) === slot)) continue;
    now.set(s.key, to);
    changed.add(s.key);
    swaps.push(s);
  }
  change.adds.forEach((a, n) => {
    const to = itemOf(a);
    if ([...now.values()].some((it) => sameItem(it, to))) return;
    const slot = slotOf(to);
    const there = slot ? [...now].find(([, it]) => slotOf(it) === slot) : undefined;
    if (!there) {
      now.set(`add:${n}`, to);
      adds.push(a);
      return;
    }
    const [key] = there;
    if (key.startsWith('add:') || held.has(key) || changed.has(key)) return;
    now.set(key, to);
    changed.add(key);
    swaps.push({ key, to: a });
  });
  return { swaps, adds };
}

// How a piece is worn, as look-ask's styled notes say it (v1's HOW IT'S WORN words): a note
// with none of these, on a piece whose length was kept, was only the length.
const HOW_WORN =
  /\b(tuck\w*|untuck\w*|sock\w*|roll\w*|sleeves?|cuff\w*|under|over|open|belt\w*|knot\w*|button\w*|zip\w*|half|layer\w*)\b/i;

// Words that only say how long a piece is: once its length is kept on the piece, a note keeps
// whatever else it said (Annie, 18 Dec 2026: "shorter, darker green" lost "darker green" with the
// length).
const LENGTH_WORDS =
  /\b(much |a bit |slightly |a little )?(shorter|longer|short|long|cropped|crop|length|hem|mini|midi|maxi|ankle[- ]length|knee[- ]length|full[- ]length|floor[- ]length)\b/gi;

// What a styled note still says once the length is taken out of it; '' when it said only that.
export function noteWithoutLength(note: string): string {
  const rest = note
    .replace(LENGTH_WORDS, ' ')
    .replace(/\s*(,|;|\band\b)\s*(?=(,|;|\band\b|$))/gi, ' ')
    .replace(/^\s*(,|;|\band\b)\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return /[a-z]/i.test(rest) ? rest : '';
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
  // Her length for her own piece, said in the prompt (look-ask v8): kept on the piece, and a name
  // that says another length renamed to say this one.
  pieces: Pick<SystemRepositories['pieces'], 'setLength' | 'rename'>;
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
                // The lengths she may give it (plan 2026-12-08-piece-length).
                lengths: lengthChoicesOf(piece),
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
      // A length she gave one of her own pieces is kept on the piece, as its Length row would
      // keep it (look-ask v8): every later look draws it so. It is never a note on the look's row
      // (Annie, 9 Dec: "cropped" under the name broke the piece card); only a name that says
      // another length changes, to say this one ("Full length jeans" → "Cropped jeans").
      const lengthKept = new Set<number>();
      for (const { i, length } of lengthsOf(out, askCtx)) {
        const row = rows[i];
        if (!row?.pieceId || !isPieceLength(length)) continue;
        if (!(await deps.pieces.setLength(ctx.userId, row.pieceId, length))) continue;
        lengthKept.add(i);
        const piece = byId.get(row.pieceId);
        const name = renameFor({ ...piece, label: row.row.name }, length);
        if (name && (await deps.pieces.rename(ctx.userId, row.pieceId, name))) row.row.name = name;
      }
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
      const { swaps, adds } = oneOfEachAnswer(
        rows.map((r) => ({
          key: r.key,
          item: {
            pieceId: r.pieceId,
            name: r.row.name,
            category: r.row.category,
            brand: r.pieceId
              ? (byId.get(r.pieceId)?.brand ?? null)
              : (input.rack.find((x) => x.key === r.key)?.proposal?.brand ?? null),
            anchor: heldKeys.has(r.key),
          },
          held: r.row.keep,
        })),
        {
          swaps: answer.swaps.flatMap((s): LookAskResult['swaps'] => {
            const key = keyAt(s.i);
            const to = key ? target(s.to) : null;
            return key && to ? [{ key, to }] : [];
          }),
          adds: answer.adds.flatMap((a) => target(a) ?? []),
        },
      );
      const result: LookAskResult = {
        intent: answer.intent,
        reply: answer.reply,
        swaps,
        adds,
        back: answer.back.flatMap((i) => keyAt(i) ?? []),
        backAll: answer.intent === 'back' && answer.back.length === 0,
        styled: answer.styled.flatMap((s) => {
          const key = keyAt(s.i);
          if (!key) return [];
          // A length kept on her piece needs no note; a note on how it is worn still stands, and
          // so does anything else it says ("darker green").
          if (!lengthKept.has(s.i) || HOW_WORN.test(s.note)) return [{ key, note: s.note }];
          const rest = noteWithoutLength(s.note);
          return rest ? [{ key, note: rest }] : [];
        }),
        // Kept on her pieces above: the client draws the picture again for them.
        lengths: lengthsOf(out, askCtx).flatMap(({ i, length }) => {
          const key = keyAt(i);
          return key && lengthKept.has(i) ? [{ key, length }] : [];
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
