import type { StylistStyle } from '@robes/contracts';
import { admin as copy } from '@robes/copy';
import { Icon } from '@robes/icons/web';
import { day } from '@/components/admin/dates';
import { Chip, Empty, Facts, Panel, Section, Tile, TileGrid } from '@/components/admin/user-parts';

// Her style, read-only (plan 2026-12-10-stylist-first-looks §5.3, S10): ordered by how much each
// tells the stylist about her taste. Nothing here is copied into the workbench.

const s = copy.styling.style;
const join = (xs: readonly (string | null | undefined)[]) =>
  xs.filter(Boolean).join(' · ') || copy.empty;

function Rows({ rows }: { rows: { key: string; date: string; body: React.ReactNode }[] }) {
  if (rows.length === 0) {
    return (
      <Panel>
        <Empty>{s.empty}</Empty>
      </Panel>
    );
  }
  return (
    <Panel>
      <ul className="max-h-80 overflow-y-auto">
        {rows.map((r) => (
          <li
            key={r.key}
            className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 border-b-[0.5px] border-hairline px-4 py-2.5 font-sans text-sm last:border-b-0"
          >
            <span className="text-xs text-ink-muted tabular-nums">{r.date}</span>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">{r.body}</div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function StylePanel({ style }: { style: StylistStyle }) {
  const d = style.dna;
  const f = s.facts;
  const byList = new Map<string, StylistStyle['brief']>();
  for (const line of style.brief) byList.set(line.list, [...(byList.get(line.list) ?? []), line]);
  const lists = [...byList];
  return (
    // Folded at first, so the workbench is in view; a tap on the header opens it (Annie, 11 Dec).
    <details className="group rounded-tile border-[0.5px] border-rule-mid bg-surface-raised">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-4 [&::-webkit-details-marker]:hidden">
        <span className="type-heading text-ink">{s.title}</span>
        <span className="flex items-center gap-2 font-sans text-sm text-ink-muted">
          <span className="group-open:hidden">{s.show}</span>
          <span className="hidden group-open:inline">{s.hide}</span>
          <span className="transition-transform group-open:rotate-180">
            <Icon name="down" size={18} />
          </span>
        </span>
      </summary>
      <div className="flex flex-col gap-6 border-t-[0.5px] border-rule-mid p-4">
        <Section title={s.inspiration} count={style.inspiration.length}>
          {style.inspiration.length ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-3">
              {style.inspiration.map((l) => (
                <Tile key={l.id} src={l.image} title={l.name} meta={join(l.pieces)} />
              ))}
            </ul>
          ) : (
            <Panel>
              <Empty>{s.empty}</Empty>
            </Panel>
          )}
        </Section>

        <Section title={s.kept} count={style.kept.length}>
          {style.kept.length ? (
            <TileGrid>
              {style.kept.map((l) => (
                <Tile
                  key={l.id}
                  src={l.image}
                  title={l.name}
                  meta={s.worn(l.wears, l.lastWornOn ? day(l.lastWornOn, '') : null)}
                />
              ))}
            </TileGrid>
          ) : (
            <Panel>
              <Empty>{s.empty}</Empty>
            </Panel>
          )}
        </Section>

        <div className="grid gap-6 lg:grid-cols-2">
          <Section title={s.wears} count={style.wears.length}>
            <Rows
              rows={style.wears.map((w) => ({
                key: w.id,
                date: day(w.wornOn, copy.empty),
                body: (
                  <>
                    {w.look ? <span className="text-ink">{w.look}</span> : null}
                    <span className="text-ink-muted">{join(w.pieces)}</span>
                  </>
                ),
              }))}
            />
          </Section>
          <Section title={s.verdicts} count={style.verdicts.length}>
            <Rows
              rows={style.verdicts.map((v) => ({
                key: v.id,
                date: day(v.createdAt, copy.empty),
                body: (
                  <>
                    <Chip tone={v.liked ? undefined : 'danger'}>
                      {v.liked ? s.liked : s.disliked}
                    </Chip>
                    <span className="text-ink">{v.subject ?? v.body ?? copy.empty}</span>
                  </>
                ),
              }))}
            />
          </Section>
        </div>

        <Section title={s.suggestions} count={style.suggestions.length}>
          {style.suggestions.length ? (
            <TileGrid>
              {style.suggestions.map((l) => (
                <Tile
                  key={l.id}
                  src={l.image}
                  title={l.name}
                  meta={l.verdict === 'saved' ? s.saved : s.passed}
                />
              ))}
            </TileGrid>
          ) : (
            <Panel>
              <Empty>{s.empty}</Empty>
            </Panel>
          )}
        </Section>

        <div className="grid gap-6 lg:grid-cols-2">
          <Section title={s.dna}>
            <Facts
              rows={[
                [f.styleTypes, join(d.styleTypes)],
                [f.icons, join(d.styleIcons)],
                [f.brands, join(d.brands)],
                [f.colouring, join([d.season, d.undertone, d.contrast])],
                [f.sizes, s.sizes(d.heightCm, d.sizeUk, d.shoeUk) || copy.empty],
                [f.home, d.homeCity ?? copy.empty],
                [f.currency, d.currency ?? copy.empty],
                [f.level, d.investmentLevel ?? copy.empty],
                [f.gender, d.gender ?? copy.empty],
              ]}
            />
          </Section>
          <Section title={s.brief} count={style.brief.length}>
            {lists.length ? (
              <Facts
                rows={lists.map(([list, lines]) => [
                  s.lists[list] ?? list,
                  <span key={list} className="flex flex-wrap gap-1.5">
                    {lines.map((b) => (
                      <Chip key={b.id} tone={b.state === 'struck' ? 'danger' : undefined}>
                        {b.text}
                        {b.state === 'struck' ? ` · ${s.struck}` : ''}
                        {b.state === 'pending' ? ` · ${s.waiting}` : ''}
                      </Chip>
                    ))}
                  </span>,
                ])}
              />
            ) : (
              <Panel>
                <Empty>{s.empty}</Empty>
              </Panel>
            )}
          </Section>
        </div>
      </div>
    </details>
  );
}
