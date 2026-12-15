'use client';

import { queryKeys, useApi, useApiClient, useApiMutation } from '@robes/api-client/react';
import {
  LEGACY_CATEGORY,
  type Proposal,
  type Season,
  STYLIST_LOOKS_MAX,
  STYLIST_STYLED_MAX,
  type StylistBench,
  type StylistLook,
  type StylistProposalInput,
  type StylistRackPiece,
  type StylistStyling,
} from '@robes/contracts';
import { admin as copy, filters } from '@robes/copy';
import { SINGLE_SLOTS, slotOf } from '@robes/core/looks';
import {
  AlertDialog,
  Button,
  ErrorText,
  Field,
  Pill,
  Select,
  Switch,
  TextArea,
  useToast,
} from '@robes/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { PHOTO_ACCEPT, putPhoto } from '@/lib/upload';
import { when } from '../dates';
import { comingWishes, wishKey } from './coming-wishes';
import { sendNeeds } from './send-ready';

// The workbench (plan 2026-12-10-stylist-first-looks §5.2): looks built from her wardrobe, her
// wishlist, pieces to find and the Shop, each drawn on her as each piece is worn. Every change is
// saved as it is made; the page asks again only while a drawing is out. Send lands the looks
// ticked, one to three, in her Suggested (§5.5; Annie, 11 Dec), once each of them is ready. A look
// sent stays as the record; the set stays open, so she keeps styling and sending, a look added
// at a time (Annie, 15 Dec 2026).

const b = copy.styling.bench;
const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const satisfies readonly Season[];
const TAGS_MAX = 2;
const NAME_MAX = 22;
const POLL_MS = 4000;

type Piece = StylistBench['pieces'][number];
type Patch = {
  name?: string;
  note?: string | null;
  pieces?: StylistRackPiece[];
  proposals?: StylistProposalInput[];
  styling?: StylistStyling;
  tags?: string[];
  seasons?: Season[];
};

// A stored piece to find as the workbench sends it back (the fields it may set).
const asInput = (p: Proposal): StylistProposalInput => ({
  key: p.key,
  name: p.name,
  category: p.category,
  color: p.color,
  brand: p.brand,
  retailerHint: p.retailerHint,
  pricePoint: p.pricePoint,
  role: p.role,
  wishlistItemId: p.wishlistItemId,
  ...(p.url ? { url: p.url } : {}),
  ...(p.picture ? { picture: p.picture } : {}),
  ...(p.note ? { note: p.note } : {}),
  ...(p.stillAssetId ? { stillAssetId: p.stillAssetId } : {}),
});

function Thumb({ src, alt = '' }: { src: string | null; alt?: string }) {
  return (
    <span className="block size-12 shrink-0 overflow-hidden rounded-[6px] bg-surface-sunk">
      {src ? (
        // biome-ignore lint/performance/noImgElement: a short-lived signed URL the image optimiser can't fetch
        <img src={src} alt={alt} loading="lazy" className="size-full object-cover" />
      ) : null}
    </span>
  );
}

export function Workbench({ initial }: { initial: StylistBench }) {
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const args = { params: { setId: initial.set.id } };
  const benchKey = queryKeys.call('stylist.sets.get', args);
  const { data = initial } = useApi('stylist.sets.get', args, {
    initialData: initial,
    refetchInterval: (q) =>
      q.state.data?.looks.some((l) => l.frame.status === 'pending') ? POLL_MS : false,
  });
  const [active, setActive] = useState(0);
  const [abandoning, setAbandoning] = useState(false);
  const [sending, setSending] = useState(false);
  // The looks ticked to send: none until Liberty picks.
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const open = data.set.status === 'open';
  // Only a look not sent yet can be changed: one sent is the record of what she got.
  const editable = (look: StylistLook) => open && !look.sent;
  const toSend = data.looks.filter((l) => picked.has(l.id));
  const firstNeed = sendNeeds({ looks: toSend, pieces: data.pieces })[0];
  const pick = (id: string, on: boolean) =>
    setPicked((was) => {
      const next = new Set(was);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const piecesById = new Map(data.pieces.map((p) => [p.id, p]));
  const wishImages = new Map(data.wishlist.map((w) => [w.id, w.image]));
  // The look being worked in: the one picked, else the first not sent.
  const working =
    data.looks[active] && editable(data.looks[active]) ? active : data.looks.findIndex(editable);
  const activeLook = working < 0 ? undefined : data.looks[working];

  const replace = (look: StylistLook) =>
    qc.setQueryData<StylistBench>(benchKey, (old) =>
      old ? { ...old, looks: old.looks.map((l) => (l.id === look.id ? look : l)) } : old,
    );
  const failedMessage = (code: string | undefined) =>
    code === 'invalid_input' ? b.notHers : code === 'conflict' ? b.closed : b.saveFailed;
  const failed = (code: string | undefined) => toast({ message: failedMessage(code) });

  const update = useApiMutation('stylist.looks.update', {
    onSuccess: replace,
    onError: (e) => failed(e.code),
  });
  const patch = (look: StylistLook, input: Patch) =>
    update.mutate({ params: { id: look.id }, input });

  const draw = useApiMutation('stylist.looks.frame', {
    onSuccess: () => qc.invalidateQueries({ queryKey: benchKey }),
    onError: (e) =>
      toast({
        message:
          e.code === 'capacity'
            ? b.busy
            : e.code === 'invalid_input'
              ? b.drawRefused
              : b.saveFailed,
      }),
  });
  const send = useApiMutation('stylist.sets.send', {
    onSuccess: (sent) => {
      qc.setQueryData(benchKey, sent);
      toast({ message: b.sent });
    },
    onError: (e) => {
      // The server's own check, if the page was behind it: refresh to show what changed.
      qc.invalidateQueries({ queryKey: benchKey });
      toast({ message: e.code === 'invalid_input' ? b.notReady : failedMessage(e.code) });
    },
  });
  const addLook = useApiMutation('stylist.sets.addLook', {
    onSuccess: (next) => {
      qc.setQueryData(benchKey, next);
      setActive(next.looks.length - 1);
    },
    onError: (e) => toast({ message: e.code === 'conflict' ? b.full : b.saveFailed }),
  });
  const abandon = useApiMutation('stylist.sets.abandon', {
    onSuccess: () => router.push('/admin/styling'),
    onError: () => toast({ message: b.saveFailed }),
  });

  const togglePiece = (piece: Piece) => {
    if (!activeLook) return;
    const on = activeLook.pieces.some((p) => p.pieceId === piece.id);
    patch(activeLook, {
      pieces: on
        ? activeLook.pieces.filter((p) => p.pieceId !== piece.id)
        : [...activeLook.pieces, { pieceId: piece.id, role: null }],
    });
  };
  const addProposal = (look: StylistLook, p: StylistProposalInput) =>
    patch(look, { proposals: [...look.proposals.map(asInput), p] });
  const coming = comingWishes(data.looks);
  // A piece joining her wishlist at Send goes on, or comes off, the look being worked in as her
  // wishes do: the same piece, under its own key on this look.
  const toggleComing = (key: string, proposal: Proposal) => {
    if (!activeLook) return;
    const on = activeLook.proposals.some((p) => wishKey(p) === key);
    const { key: _key, ...rest } = asInput(proposal);
    patch(activeLook, {
      proposals: on
        ? activeLook.proposals.filter((p) => wishKey(p) !== key).map(asInput)
        : [...activeLook.proposals.map(asInput), rest],
    });
  };
  const toggleWish = (wish: StylistBench['wishlist'][number]) => {
    if (!activeLook) return;
    const on = activeLook.proposals.some((p) => p.wishlistItemId === wish.id);
    if (on) {
      patch(activeLook, {
        proposals: activeLook.proposals.filter((p) => p.wishlistItemId !== wish.id).map(asInput),
      });
      return;
    }
    addProposal(activeLook, {
      name: wish.label,
      category: LEGACY_CATEGORY.catch('Other').parse(wish.category),
      color: wish.color ?? '',
      brand: wish.brand ?? '',
      retailerHint: '',
      pricePoint: wish.price ?? '',
      role: null,
      wishlistItemId: wish.id,
      ...(wish.url ? { url: wish.url } : {}),
    });
  };

  return (
    <div className="flex flex-col gap-8">
      {data.set.status === 'abandoned' ? (
        <p className="type-eyebrow text-ink-muted">{b.abandoned}</p>
      ) : data.set.sentAt ? (
        <p className="type-eyebrow text-accent-warm">{b.sentAt(when(data.set.sentAt, ''))}</p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-3">
        {data.looks.map((look, i) => (
          <LookColumn
            key={look.id}
            look={look}
            index={i}
            active={i === working}
            open={editable(look)}
            piecesById={piecesById}
            wishImages={wishImages}
            herTags={data.tags}
            onActivate={() => setActive(i)}
            onPatch={(input) => patch(look, input)}
            onDraw={() => draw.mutate({ params: { id: look.id } })}
            picked={picked.has(look.id)}
            onPick={(on) => pick(look.id, on)}
            drawing={draw.isPending && draw.variables?.params.id === look.id}
          />
        ))}
      </div>
      {open && data.looks.length < STYLIST_LOOKS_MAX ? (
        <div>
          <Button
            variant="outline"
            loading={addLook.isPending}
            onClick={() => addLook.mutate({ params: { setId: data.set.id } })}
          >
            {b.addLook}
          </Button>
        </div>
      ) : null}

      {open ? (
        <>
          {activeLook ? (
            <>
              {/* Stays in view over her pieces, so it's plain which look a tap adds to (Annie, 11 Dec). */}
              <fieldset className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-2 border-b-[0.5px] border-rule-mid bg-surface px-1 py-2">
                <legend className="sr-only">{b.addTo}</legend>
                <span aria-hidden className="type-eyebrow text-accent-warm">
                  {b.addTo}
                </span>
                {data.looks.map((look, i) =>
                  editable(look) ? (
                    <Pill key={look.id} selected={i === working} onClick={() => setActive(i)}>
                      {b.lookNamed(i + 1, look.name)}
                    </Pill>
                  ) : null,
                )}
              </fieldset>

              <section aria-label={b.pieces} className="flex flex-col gap-2">
                <h2 className="type-eyebrow text-accent-warm">{b.pieces}</h2>
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3">
                  {data.pieces.map((p) => (
                    <li key={p.id}>
                      <PickTile
                        label={b.add(p.label, working + 1)}
                        name={p.label}
                        meta={copy.styling.style.worn(p.wears, null)}
                        image={p.image}
                        on={Boolean(activeLook?.pieces.some((r) => r.pieceId === p.id))}
                        onClick={() => togglePiece(p)}
                      />
                    </li>
                  ))}
                </ul>
              </section>

              {data.wishlist.length || coming.length ? (
                <section aria-label={b.wishlist} className="flex flex-col gap-2">
                  <h2 className="type-eyebrow text-accent-warm">{b.wishlist}</h2>
                  <ul className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3">
                    {/* Joining her wishlist at Send, from the looks (Annie, 11 Dec). */}
                    {coming.map((w) => (
                      <li key={w.key}>
                        <PickTile
                          label={b.add(w.proposal.name, working + 1)}
                          name={w.proposal.name}
                          meta={[w.proposal.brand, b.onSend].filter(Boolean).join(' · ')}
                          image={w.image}
                          on={Boolean(activeLook?.proposals.some((p) => wishKey(p) === w.key))}
                          onClick={() => toggleComing(w.key, w.proposal)}
                        />
                      </li>
                    ))}
                    {data.wishlist.map((w) => (
                      <li key={w.id}>
                        <PickTile
                          label={b.add(w.label, working + 1)}
                          name={w.label}
                          meta={[w.brand, w.price].filter(Boolean).join(' · ')}
                          image={w.image}
                          on={Boolean(activeLook?.proposals.some((p) => p.wishlistItemId === w.id))}
                          onClick={() => toggleWish(w)}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <div className="grid gap-6 lg:grid-cols-2">
                <FindForm setId={data.set.id} onAdd={(p) => addProposal(activeLook, p)} />
                <ShopSearch setId={data.set.id} onAdd={(p) => addProposal(activeLook, p)} />
              </div>
            </>
          ) : null}

          {/* Pinned to the foot of the screen, so Send is always in reach (Annie, 11 Dec). */}
          <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-3 border-t-[0.5px] border-rule-mid bg-surface px-1 py-3">
            <Button
              variant="primary"
              disabled={toSend.length === 0 || Boolean(firstNeed) || send.isPending}
              loading={send.isPending}
              loadingLabel={b.sending}
              onClick={() => setSending(true)}
            >
              {toSend.length === 0
                ? b.pickToSend
                : firstNeed
                  ? b.needs(firstNeed.look, firstNeed.needs)
                  : b.send(toSend.length)}
            </Button>
            <Button variant="quiet" onClick={() => setAbandoning(true)}>
              {b.abandon}
            </Button>
          </div>
          <AlertDialog
            open={sending}
            title={b.sendTitle(toSend.length)}
            message={b.sendMessage}
            onDismiss={() => setSending(false)}
            actions={[
              {
                label: b.sendConfirm,
                variant: 'primary',
                onClick: () => {
                  setSending(false);
                  send.mutate({
                    params: { setId: data.set.id },
                    input: { lookIds: toSend.map((l) => l.id) },
                  });
                },
              },
              { label: b.keep, variant: 'outline', onClick: () => setSending(false) },
            ]}
          />
          <AlertDialog
            open={abandoning}
            title={b.abandonTitle}
            message={b.abandonMessage}
            onDismiss={() => setAbandoning(false)}
            actions={[
              {
                label: b.abandonConfirm,
                variant: 'danger',
                onClick: () => {
                  setAbandoning(false);
                  abandon.mutate({ params: { setId: data.set.id } });
                },
              },
              { label: b.keep, variant: 'outline', onClick: () => setAbandoning(false) },
            ]}
          />
        </>
      ) : null}
    </div>
  );
}

function LookColumn({
  look,
  index,
  active,
  open,
  piecesById,
  wishImages,
  herTags,
  onActivate,
  onPatch,
  onDraw,
  drawing,
  picked,
  onPick,
}: {
  look: StylistLook;
  index: number;
  active: boolean;
  open: boolean;
  piecesById: Map<string, Piece>;
  wishImages: Map<string, string | null>;
  herTags: readonly string[];
  onActivate: () => void;
  onPatch: (input: Patch) => void;
  onDraw: () => void;
  drawing: boolean;
  picked: boolean;
  onPick: (on: boolean) => void;
}) {
  const [name, setName] = useState(look.name);
  const [note, setNote] = useState(look.note ?? '');
  const label = b.look(index + 1);
  const empty = look.pieces.length + look.proposals.length === 0;
  const pending = look.frame.status === 'pending';
  const drawn = Boolean(look.frame.image) && !look.frame.stale;
  // One of each (a second pair of shoes, a second bag): flagged, never fixed for her.
  const slots = [
    ...look.pieces.map((p) => {
      const piece = piecesById.get(p.pieceId);
      return slotOf({ name: piece?.label ?? '', category: piece?.category });
    }),
    ...look.proposals.map((p) => slotOf({ name: p.name, category: p.category })),
  ];
  const twice = SINGLE_SLOTS.filter((slot) => slots.filter((x) => x === slot).length > 1);

  return (
    // Working in a look makes it the one her pieces, wishes and finds are added to (Annie, 11 Dec:
    // typing in Look 2 left Look 1 active, and pieces kept landing there).
    <section
      aria-label={label}
      onFocusCapture={onActivate}
      onPointerDownCapture={onActivate}
      className={`flex min-w-0 flex-col gap-3 rounded-tile border-[0.5px] p-3 ${
        active ? 'border-selected-line bg-selected' : 'border-rule-mid bg-surface-raised'
      }`}
    >
      <button
        type="button"
        onClick={onActivate}
        aria-pressed={active}
        className="type-eyebrow flex min-h-11 items-center text-left text-accent-warm"
      >
        {label}
      </button>
      {open ? (
        <Switch label={b.sendThis} checked={picked} onChange={onPick} />
      ) : look.sent ? (
        <p className="type-eyebrow text-accent-warm">
          {look.her ? `${b.lookSent} · ${b.her[look.her]}` : b.lookSent}
        </p>
      ) : null}

      <div className="relative aspect-[4/5] overflow-hidden rounded-[8px] bg-surface-sunk">
        {look.frame.image ? (
          // biome-ignore lint/performance/noImgElement: a short-lived signed URL
          <img
            src={look.frame.image}
            alt={look.name || label}
            className={`size-full object-cover ${look.frame.stale || pending ? 'opacity-50' : ''}`}
          />
        ) : null}
        {look.frame.stale ? (
          <span className="absolute top-2 left-2 rounded-pill bg-surface-raised px-2 py-0.5 font-sans text-xs text-ink">
            {b.stale}
          </span>
        ) : null}
      </div>
      {look.frame.status === 'failed' && !pending ? (
        <p className="font-sans text-sm text-danger">{b.drawFailed}</p>
      ) : null}
      {open ? (
        <Button
          variant="outline"
          disabled={empty || pending || drawn}
          loading={drawing || pending}
          loadingLabel={b.drawing}
          onClick={onDraw}
        >
          {look.frame.image ? b.redraw : b.draw}
        </Button>
      ) : null}

      <Field
        label={b.name}
        value={name}
        maxLength={NAME_MAX}
        disabled={!open}
        hint={b.nameLeft(NAME_MAX - name.length)}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name.trim() !== look.name && onPatch({ name })}
      />
      <Field
        label={b.note}
        value={note}
        maxLength={2000}
        disabled={!open}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => note.trim() !== (look.note ?? '') && onPatch({ note: note || null })}
      />

      <div className="flex flex-col gap-1.5">
        <h3 className="font-sans text-xs text-ink-muted">{b.rack}</h3>
        {empty ? <p className="font-sans text-sm text-ink-muted">{b.emptyRack}</p> : null}
        <ul className="flex flex-col gap-1.5">
          {look.pieces.map((r) => {
            const piece = piecesById.get(r.pieceId);
            const name = piece?.label ?? '';
            return (
              <li
                key={r.pieceId}
                className="flex items-center gap-2 rounded-[8px] border-[0.5px] border-rule-mid bg-surface-raised p-1.5"
              >
                <Thumb src={piece?.image ?? null} />
                <span className="min-w-0 flex-1 font-sans text-sm">
                  <span className="block truncate text-ink">{name}</span>
                  <Worn look={look} rowKey={r.pieceId} name={name} open={open} onPatch={onPatch} />
                </span>
                {open ? (
                  <Button
                    variant="quiet"
                    aria-label={b.remove(name)}
                    onClick={() =>
                      onPatch({ pieces: look.pieces.filter((x) => x.pieceId !== r.pieceId) })
                    }
                  >
                    ×
                  </Button>
                ) : null}
              </li>
            );
          })}
          {look.proposals.map((p) => (
            <li
              key={p.key}
              className="flex items-center gap-2 rounded-[8px] border-[0.5px] border-dashed border-selected-line bg-surface-raised p-1.5"
            >
              <Thumb
                src={
                  p.picture ??
                  (p.stillAssetId ? look.stills[p.stillAssetId] : undefined) ??
                  (p.wishlistItemId ? (wishImages.get(p.wishlistItemId) ?? null) : null)
                }
              />
              <span className="min-w-0 flex-1 font-sans text-sm">
                <span className="block truncate text-ink">{p.name}</span>
                <span className="block truncate text-xs text-ink-muted">
                  {[p.brand, p.pricePoint, b.toFind].filter(Boolean).join(' · ')}
                </span>
                <Worn look={look} rowKey={p.key} name={p.name} open={open} onPatch={onPatch} />
              </span>
              {open ? (
                <Button
                  variant="quiet"
                  aria-label={b.remove(p.name)}
                  onClick={() =>
                    onPatch({
                      proposals: look.proposals.filter((x) => x.key !== p.key).map(asInput),
                    })
                  }
                >
                  ×
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        {twice.map((slot) => (
          <p key={slot} className="font-sans text-sm text-danger">
            {b.twice(slot)}
          </p>
        ))}
      </div>

      <PillGroup label={b.tags} hint={herTags.length ? b.tagsHint : b.noTags}>
        {herTags.map((tag) => {
          const on = look.tags.some((t) => t.toLowerCase() === tag.toLowerCase());
          return (
            <Pill
              key={tag}
              size="sm"
              selected={on}
              disabled={!open || (!on && look.tags.length >= TAGS_MAX)}
              onClick={() =>
                onPatch({
                  tags: on
                    ? look.tags.filter((t) => t.toLowerCase() !== tag.toLowerCase())
                    : [...look.tags, tag],
                })
              }
            >
              {tag}
            </Pill>
          );
        })}
      </PillGroup>
      <PillGroup label={b.seasons} hint={b.seasonsHint}>
        {SEASONS.map((season) => {
          const on = look.seasons.includes(season);
          return (
            <Pill
              key={season}
              size="sm"
              selected={on}
              disabled={!open}
              onClick={() =>
                onPatch({
                  seasons: on
                    ? look.seasons.filter((x) => x !== season)
                    : [...look.seasons, season],
                })
              }
            >
              {filters.seasons[season]}
            </Pill>
          );
        })}
      </PillGroup>
    </section>
  );
}

// How one piece on the look is worn ("untucked", "over the shoulders"; Liberty, 15 Dec 2026): the
// drawing follows it, and a change leaves the drawing stale until it is drawn again. Saved as she
// leaves the line; a look sent shows what it went with.
function Worn({
  look,
  rowKey,
  name,
  open,
  onPatch,
}: {
  look: StylistLook;
  rowKey: string;
  name: string;
  open: boolean;
  onPatch: (input: Patch) => void;
}) {
  const saved = look.styling[rowKey] ?? '';
  const [text, setText] = useState(saved);
  if (!open) {
    return saved ? <span className="block text-xs text-ink-muted italic">{saved}</span> : null;
  }
  return (
    <input
      type="text"
      value={text}
      maxLength={STYLIST_STYLED_MAX}
      placeholder={b.worn}
      aria-label={b.wornLabel(name)}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const worn = text.trim();
        if (worn === saved) return;
        const { [rowKey]: _was, ...rest } = look.styling;
        onPatch({ styling: worn ? { ...rest, [rowKey]: worn } : rest });
      }}
      className="mt-0.5 block min-h-8 w-full rounded-[6px] border-[0.5px] border-rule-mid bg-surface-raised px-2 font-sans text-xs text-ink placeholder:text-ink-muted"
    />
  );
}

// A labelled row of pills, its label set as a field's is, its one line of help under it.
function PillGroup({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-sans text-xs font-medium uppercase tracking-[0.18em] text-ink-muted">
        {label}
      </legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
      <p className="font-sans text-sm text-ink-muted">{hint}</p>
    </fieldset>
  );
}

// A piece Robes would propose by name: what to look for, never a product.
// One of her pieces or wishes to add to the look in hand: her photo, its name and one line, the
// warm fill while it is on that look.
function PickTile({
  label,
  name,
  meta,
  image,
  on,
  onClick,
}: {
  label: string;
  name: string;
  meta: string;
  image: string | null;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      className={`flex w-full flex-col overflow-hidden rounded-tile border-[0.5px] text-left ${
        on ? 'border-selected-line bg-selected' : 'border-rule-mid bg-surface-raised'
      }`}
    >
      <span className="block aspect-[4/5] w-full bg-surface-sunk">
        {image ? (
          // biome-ignore lint/performance/noImgElement: a short-lived signed URL
          <img src={image} alt="" loading="lazy" className="size-full object-cover" />
        ) : null}
      </span>
      <span className="px-2 py-1.5 font-sans">
        <span className="block truncate text-sm text-ink">{name}</span>
        <span className="block truncate text-xs text-ink-muted">{meta}</span>
      </span>
    </button>
  );
}

// A piece for her to buy, added to the look as Robes proposes one: when the look is sent it is
// filed to her wishlist with its shop link, price, photo and the stylist's note (Annie, 11 Dec).
const ShopLink = z.url({ protocol: /^https$/ }).max(2048);
const EMPTY_FIND = { name: '', category: 'Tops', brand: '', url: '', price: '', note: '' };
type Still = { assetId: string; image: string | null };
const READ_MS = 2000;

// Add to wishlist, as she adds a piece (Annie, 11 Dec): a photo, or a pasted link that fills the
// form; or the form by hand. The photo is stored in her account and the link read as hers is,
// held where she never sees it; either reaches her wishlist only with a look that is sent.
function FindForm({ setId, onAdd }: { setId: string; onAdd: (p: StylistProposalInput) => void }) {
  const f = b.find;
  const api = useApiClient();
  const [form, setForm] = useState(EMPTY_FIND);
  const [badLink, setBadLink] = useState(false);
  const [still, setStill] = useState<Still | null>(null);
  const [uploading, setUploading] = useState(false);
  const [paste, setPaste] = useState('');
  const [jobId, setJobId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const filled = useRef<string | null>(null);

  const consentOr = (err: unknown, fallback: string) =>
    (err as { details?: { reason?: string } } | null)?.details?.reason === 'consent_required'
      ? f.noConsent
      : fallback;

  // Her photo renders after the upload; the page asks until it has.
  const photo = useApi(
    'stylist.photos.get',
    { params: { setId, assetId: still?.assetId ?? '' } },
    {
      enabled: Boolean(still && !still.image),
      refetchInterval: (q) => (q.state.data?.status === 'pending' ? READ_MS : false),
    },
  );
  const stillImage = still?.image ?? photo.data?.image ?? null;

  // The pasted link while the page and its photo are read; the form fills once, when it lands.
  const link = useApi(
    'stylist.links.get',
    { params: { setId, jobId: jobId ?? '' } },
    {
      enabled: Boolean(jobId),
      refetchInterval: (q) => {
        const d = q.state.data;
        return !d || d.status === 'working' || d.piece?.reading ? READ_MS : false;
      },
    },
  );
  const piece = link.data?.piece;
  const linkStatus = link.data?.status;
  // What the page said fills the form once; its photo joins when it has been stored.
  useEffect(() => {
    if (!jobId) return;
    if (linkStatus === 'failed') {
      setProblem(b.find.readFailed);
      setJobId(null);
      return;
    }
    if (!piece) return;
    if (filled.current !== jobId) {
      filled.current = jobId;
      setForm((x) => ({
        ...x,
        name: piece.name.slice(0, 120),
        category: LEGACY_CATEGORY.catch(x.category as never).parse(piece.category),
        brand: (piece.brand ?? '').slice(0, 60),
        price: (piece.price ?? '').slice(0, 20),
        url: piece.url && ShopLink.safeParse(piece.url).success ? piece.url : x.url,
      }));
    }
    if (piece.assetId) setStill({ assetId: piece.assetId, image: piece.image });
  }, [jobId, linkStatus, piece]);
  const reading = Boolean(jobId) && (!piece || piece.reading);

  const pickPhoto = async (picked: File | undefined) => {
    if (!picked) return;
    setProblem(null);
    setUploading(true);
    try {
      const done = await putPhoto(
        picked,
        (input, signal) => api.call('stylist.photos.create', { params: { setId }, input, signal }),
        (assetId, signal) =>
          api.call('stylist.photos.complete', { params: { setId, assetId }, signal }),
      );
      setJobId(null);
      setStill({ assetId: done.assetId, image: done.image });
    } catch (err) {
      setProblem(consentOr(err, f.photoFailed));
    } finally {
      setUploading(false);
      if (file.current) file.current.value = '';
    }
  };

  const readLink = async (e: FormEvent) => {
    e.preventDefault();
    const url = paste.trim();
    if (!url) return;
    setProblem(null);
    try {
      const started = await api.call('stylist.links.create', { params: { setId }, input: { url } });
      setStill(null);
      setJobId(started.jobId);
    } catch (err) {
      setProblem(consentOr(err, f.readFailed));
    }
  };

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    if (k === 'url') setBadLink(false);
    setForm((x) => ({ ...x, [k]: e.target.value }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const url = form.url.trim();
    if (url && !ShopLink.safeParse(url).success) {
      setBadLink(true);
      return;
    }
    onAdd({
      name: form.name.trim(),
      category: LEGACY_CATEGORY.catch('Other').parse(form.category),
      color: '',
      brand: form.brand.trim(),
      retailerHint: '',
      pricePoint: form.price.trim(),
      role: null,
      wishlistItemId: null,
      ...(url ? { url } : {}),
      ...(form.note.trim() ? { note: form.note.trim() } : {}),
      ...(still ? { stillAssetId: still.assetId } : {}),
    });
    setForm((x) => ({ ...EMPTY_FIND, category: x.category }));
    setStill(null);
    setJobId(null);
    setPaste('');
  };
  return (
    <section aria-label={f.title} className="flex flex-col gap-2">
      <h2 className="type-eyebrow text-accent-warm">{f.title}</h2>
      <form onSubmit={readLink} className="flex items-end gap-2">
        <Field
          label={f.paste}
          type="url"
          inputMode="url"
          value={paste}
          maxLength={2048}
          onChange={(e) => setPaste(e.target.value)}
        />
        <Button type="submit" variant="outline" loading={reading}>
          {f.read}
        </Button>
      </form>
      <div className="flex items-center gap-2">
        {still || uploading ? <Thumb src={stillImage} alt={form.name} /> : null}
        <input
          ref={file}
          type="file"
          accept={PHOTO_ACCEPT}
          className="sr-only"
          aria-hidden
          tabIndex={-1}
          onChange={(e) => void pickPhoto(e.target.files?.[0])}
        />
        <Button variant="outline" loading={uploading} onClick={() => file.current?.click()}>
          {still ? f.otherPhoto : f.photo}
        </Button>
        {still ? (
          <Button
            variant="quiet"
            onClick={() => {
              setStill(null);
              setJobId(null);
            }}
          >
            {f.removePhoto}
          </Button>
        ) : null}
      </div>
      {problem ? <ErrorText role="alert">{problem}</ErrorText> : null}
      <form onSubmit={submit} className="grid grid-cols-2 gap-2">
        <Field label={f.name} value={form.name} maxLength={120} onChange={set('name')} required />
        <Select
          label={f.category}
          value={form.category}
          onChange={set('category')}
          options={LEGACY_CATEGORY.options.map((c) => ({ value: c, label: c }))}
        />
        <Field label={f.brand} value={form.brand} maxLength={60} onChange={set('brand')} />
        <Field label={f.price} value={form.price} maxLength={20} onChange={set('price')} />
        <div className="col-span-2">
          <Field
            label={f.link}
            type="url"
            inputMode="url"
            value={form.url}
            maxLength={2048}
            onChange={set('url')}
            error={badLink ? f.badLink : undefined}
          />
        </div>
        <div className="col-span-2">
          <TextArea
            label={f.note}
            rows={3}
            value={form.note}
            maxLength={500}
            onChange={set('note')}
          />
        </div>
        <div>
          <Button type="submit" variant="outline">
            {f.add}
          </Button>
        </div>
      </form>
    </section>
  );
}

// The Shop as her own search runs (her market, level and brands): a result is added as Robes'
// Shop pieces are, with its page and picture.
function ShopSearch({ setId, onAdd }: { setId: string; onAdd: (p: StylistProposalInput) => void }) {
  const sh = b.shop;
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const results = useApi(
    'stylist.sets.shop',
    { params: { setId }, input: { q } },
    { enabled: q.length >= 2, retry: false, staleTime: 60_000 },
  );
  return (
    <section aria-label={sh.title} className="flex flex-col gap-2">
      <h2 className="type-eyebrow text-accent-warm">{sh.title}</h2>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(text.trim());
        }}
      >
        <Field
          label={sh.search}
          type="search"
          value={text}
          maxLength={120}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" variant="outline" loading={results.isFetching}>
          {sh.go}
        </Button>
        {text || q ? (
          <Button
            variant="quiet"
            onClick={() => {
              setText('');
              setQ('');
            }}
          >
            {sh.clear}
          </Button>
        ) : null}
      </form>
      {results.error ? (
        <p className="font-sans text-sm text-danger">
          {results.error.code === 'disabled' ? sh.off : sh.failed}
        </p>
      ) : results.data && results.data.items.length === 0 ? (
        <p className="font-sans text-sm text-ink-muted">{sh.none}</p>
      ) : null}
      {/* Held to a box of its own, so a long search never pushes the rest of the page away. */}
      <ul className="flex max-h-[26rem] flex-col gap-1.5 overflow-y-auto">
        {(q ? (results.data?.items ?? []) : []).map((item) => (
          <li
            key={item.id}
            className="flex items-center gap-2 rounded-[8px] border-[0.5px] border-rule-mid bg-surface-raised p-1.5"
          >
            <Thumb src={item.image} />
            <span className="min-w-0 flex-1 font-sans text-sm">
              <span className="block truncate text-ink">{item.name}</span>
              <span className="block truncate text-xs text-ink-muted">
                {[item.brand, `${item.price} ${item.currency}`, item.retailer]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
            <Button
              variant="outline"
              aria-label={sh.add(item.name)}
              onClick={() =>
                onAdd({
                  name: item.name.slice(0, 120),
                  category: item.category,
                  color: '',
                  brand: (item.brand ?? '').slice(0, 60),
                  retailerHint: item.retailer.slice(0, 60),
                  pricePoint: `${Math.round(item.price)} ${item.currency}`,
                  role: null,
                  wishlistItemId: null,
                  url: item.url,
                  ...(item.image ? { picture: item.image } : {}),
                })
              }
            >
              +
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
