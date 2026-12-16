'use client';

import { lookbook as copy, filters as filterCopy, nav } from '@robes/copy';
import { lookFacets } from '@robes/core/filters';
import { lookbookCounts, showLookbookSearch } from '@robes/core/looks';
import { waitingSeed } from '@robes/core/seeds';
import { Icon } from '@robes/icons/web';
import { Button, CardSkeleton, EmptyState, ErrorText, Eyebrow, IconButton, Tabs } from '@robes/ui';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { FilterRow } from '@/components/filters/filter-row';
import { FilterSheet } from '@/components/filters/filter-sheet';
import { useLookFilters } from '@/components/filters/use-look-filters';
import { errorCopy } from '@/lib/error-copy';
import { useLetGo, useLooksByStatus, useSaveLook } from '@/lib/look-states';
import { DeleteSuggestion } from './delete-suggestion';
import { DraftTile, SavedTile, SuggestedTile } from './look-tiles';
import { NewLookSheet } from './new-look-sheet';

export type LookbookTab = 'saved' | 'suggested';
const TABS = [copy.tabs.saved, copy.tabs.suggested] as const;
type TabLabel = (typeof TABS)[number];
const labelOf = (tab: LookbookTab): TabLabel =>
  tab === 'saved' ? copy.tabs.saved : copy.tabs.suggested;
const SKELETONS = ['a', 'b', 'c'] as const;

// The Lookbook (Front Door PRD rev 3 §5): SAVED · SUGGESTED as underline tabs with their glyphs
// and the + that opens New Look; one filter row (and sheet) shared by both tabs, its counts
// following the tab in view; the search; drafts as the In progress row; then the grid. With a
// pointer the search stands open (R15: the pull that reveals it is a touch gesture). The native
// twin is LooksView.tsx.
export function Lookbook({ tab }: { tab: LookbookTab }) {
  const router = useRouter();
  const saved = useLooksByStatus('saved');
  const drafts = useLooksByStatus('draft');
  const suggested = useLooksByStatus('suggested');
  const letGo = useLetGo();
  const save = useSaveLook(undefined, 'suggested');
  // `?new=1` (the empty LookPicker's First look): New look up on arrival, once. The address is
  // dropped in place (no navigation to race the sheet's own push), so a later visit opens on the
  // grid. Native twin: LooksView.
  const params = useSearchParams();
  const pathname = usePathname();
  const asked = params.get('new') === '1';
  const [newLook, setNewLook] = useState(asked);
  useEffect(() => {
    if (!asked) return;
    setNewLook(true);
    window.history.replaceState(null, '', pathname);
  }, [asked, pathname]);
  const [sheet, setSheet] = useState(false);
  // A suggestion's Delete look (its card's menu) asks first (design "Suggested looks" 07).
  const [deleting, setDeleting] = useState<string | null>(null);
  // Each tab's count once it holds a look, and the tab in view's always (design "Suggested
  // looks": Saved 1 · Suggested 9, and Suggested 0 when the last has gone). Native twin: LooksView.
  const counted = lookbookCounts(tab, saved.data?.items.length, suggested.data?.items.length);
  const tabCounts = { [copy.tabs.saved]: counted.saved, [copy.tabs.suggested]: counted.suggested };

  const current = tab === 'saved' ? saved : suggested;
  const all = useMemo(() => (current.data?.items ?? []).map(lookFacets), [current.data]);
  // One filter state for both tabs: switching Saved ↔ Suggested keeps it; the counts follow.
  const filters = useLookFilters(all);
  const items = filters.filtered;
  const draftItems = drafts.data?.items ?? [];
  // A seeded drop waiting in Suggested (the Christmas trial) heads that tab. The Lookbook itself
  // always opens on Saved from the menu (staging, 2 Dec 2026); only a door naming the tab opens it.
  const seed = waitingSeed(suggested.data?.items ?? []);
  const drop = seed ? copy.seedDrops[seed] : undefined;
  // The saved empty state's own button makes the look, so the header's + steps aside.
  const savedEmpty =
    tab === 'saved' && saved.data?.items.length === 0 && !draftItems.length && !filters.active;
  return (
    <div className="flex flex-col gap-5">
      {/* The dock names the place; the page title is read to assistive tech (as Diary, Wardrobe). */}
      <h1 className="sr-only">{nav.looks}</h1>
      {/* Pinned under the header while the grid scrolls (TabScreen's toolbar on native). The
          header area carries the faint warm tint (PRD §5.1). */}
      <div className="sticky top-11 z-30 -mx-5 -mt-3.5 flex flex-col gap-3 bg-surface px-5 pt-3.5 pb-3 md:top-16 md:-mx-4 md:-mt-6 md:px-4 md:pt-6">
        <Tabs
          items={TABS}
          value={labelOf(tab)}
          onChange={(label) =>
            router.replace(label === copy.tabs.saved ? '/looks' : '/looks?tab=suggested')
          }
          label={copy.title}
          icons={{ [copy.tabs.saved]: 'bookmark', [copy.tabs.suggested]: 'looks' }}
          counts={tabCounts}
          // New look only on Saved: Suggested is what Robes brings (Annie, P2 15 Nov). The ink +
          // (Annie, 16 Dec: testers missed the white one). Native twin: LooksView.
          trailing={
            tab === 'saved' && !savedEmpty ? (
              <IconButton
                filled
                icon="plus"
                label={copy.newLook}
                onClick={() => setNewLook(true)}
                data-testid="lookbook-new"
              />
            ) : undefined
          }
        />
        <FilterRow
          label={copy.search}
          sheetCount={filters.sheetCount}
          onOpenSheet={() => setSheet(true)}
          seasons={filters.state.seasons}
          onRemoveSeason={filters.toggleSeason}
          quick={filters.quick}
          active={filters.state.wearFor}
          onToggle={filters.toggleWear}
          allCount={filters.allCount}
          onAll={filters.clearWear}
        />
      </div>
      {/* Once there is enough to search: 50+ saved looks (Annie, 16 Nov). */}
      {showLookbookSearch(saved.data?.items.length ?? 0, filters.state.query) ? (
        <label className="flex h-10 items-center gap-2 rounded-pill border-[0.5px] border-rule-mid bg-surface-raised px-3.5">
          <Icon name="search" size={13} className="shrink-0 text-ink-muted" />
          <input
            type="search"
            value={filters.state.query}
            onChange={(e) => filters.setQuery(e.currentTarget.value)}
            placeholder={copy.search}
            aria-label={copy.search}
            className="min-w-0 flex-1 bg-transparent font-sans text-ink text-xs placeholder:text-ink-faint focus:outline-none"
          />
        </label>
      ) : null}
      {tab === 'suggested' && drop ? (
        <header className="flex flex-col gap-2.5 pt-2" data-testid="seed-header">
          <Eyebrow tone="warm">{drop.title}</Eyebrow>
          <p className="font-display font-light text-2xl text-ink leading-[1.15]">
            {drop.line} <em className="text-ink-muted">{copy.seedKeep}</em>
          </p>
        </header>
      ) : null}
      {tab === 'saved' && draftItems.length ? (
        <section aria-labelledby="in-progress" className="flex flex-col gap-2.5">
          <Eyebrow id="in-progress">{copy.inProgress}</Eyebrow>
          {/* The row bleeds past the right gutter so the next draft peeks. */}
          <div className="-mr-5 flex gap-2.5 overflow-x-auto pr-5 pb-1 md:-mr-4 md:pr-4">
            {draftItems.map((l) => (
              <DraftTile key={l.id} look={l} />
            ))}
          </div>
          <div className="mt-3 h-px bg-hairline" />
        </section>
      ) : null}
      {current.isError ? (
        <ErrorText>{errorCopy(current.error)}</ErrorText>
      ) : !current.data ? (
        <ul aria-busy className="grid grid-cols-2 gap-4 md:grid-cols-3">
          {SKELETONS.map((k) => (
            <li key={k}>
              <CardSkeleton />
            </li>
          ))}
        </ul>
      ) : items.length === 0 ? (
        filters.active ? (
          // A filter that matches nothing names it (PRD §5.1): the italic serif line.
          <p
            className="py-8 text-center font-display font-light text-ink text-xl italic"
            data-testid="lookbook-no-match"
          >
            {copy.noMatch}
          </p>
        ) : tab === 'saved' ? (
          draftItems.length ? null : (
            <EmptyState
              icon={
                <span className="flex size-16 items-center justify-center rounded-pill bg-surface-raised text-ink">
                  <Icon name="bookmark" size={22} />
                </span>
              }
              title={copy.savedEmpty.title}
              body={copy.savedEmpty.body}
              action={
                <Button variant="primary" onClick={() => setNewLook(true)}>
                  + {copy.newLook}
                </Button>
              }
            />
          )
        ) : (
          // All done (design "Suggested looks" 08): the sparkle, one line, back to Saved.
          <EmptyState
            icon={
              <span className="flex size-16 items-center justify-center rounded-pill bg-surface-raised text-accent-warm shadow-sm">
                <Icon name="looks" size={22} />
              </span>
            }
            title={copy.suggestedEmpty.title}
            action={
              <Button variant="primary" onClick={() => router.replace('/looks')}>
                {copy.suggestedEmpty.action}
              </Button>
            }
          />
        )
      ) : (
        <ul aria-label={copy.tabs[tab]} className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
          {items.map((look, i) => (
            <li key={look.id}>
              {tab === 'saved' ? (
                <SavedTile
                  look={look}
                  aspect="3:4"
                  priority={i < 3}
                  // No calendar on the photo (Annie, 15 Nov): she schedules from the look.
                  onDelete={() => letGo(look.id)}
                />
              ) : (
                <SuggestedTile
                  look={look}
                  aspect="3:4"
                  onSave={() => save.mutate({ params: { id: look.id }, input: {} })}
                  onDelete={() => setDeleting(look.id)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <FilterSheet
        open={sheet}
        onClose={() => setSheet(false)}
        sections={[
          {
            key: 'season',
            title: filterCopy.season,
            options: filters.seasonSection,
            selected: filters.state.seasons,
            onToggle: (v) => filters.toggleSeason(v as (typeof filters.state.seasons)[number]),
          },
          {
            key: 'wear',
            title: filterCopy.wearFor,
            options: filters.wearSection,
            selected: filters.state.wearFor,
            onToggle: filters.toggleWear,
          },
        ]}
        onClear={filters.clear}
        clearable={filters.active}
        cta={filterCopy.showLooks(items.length)}
        ctaDisabled={items.length === 0}
      />
      <NewLookSheet open={newLook} onClose={() => setNewLook(false)} />
      <DeleteSuggestion id={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
