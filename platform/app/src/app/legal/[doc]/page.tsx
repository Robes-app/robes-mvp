import { type LegalBlock, type LegalRows, legal, you } from '@robes/copy';
import { Eyebrow, Heading, Text } from '@robes/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

const { docs } = legal;

// Own keys only: `in` would also accept inherited names like "toString".
function isDoc(doc: string): doc is keyof typeof docs {
  return Object.hasOwn(docs, doc);
}

type Props = { params: Promise<{ doc: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { doc } = await params;
  if (!isDoc(doc)) return {};
  return { title: docs[doc].metaTitle, description: docs[doc].intro };
}

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');
const link = 'text-ink underline underline-offset-4';
const number = (i: number) => String(i + 1).padStart(2, '0');

function Rows({ rows }: LegalRows) {
  const wide = (rows[0]?.length ?? 0) > 2;
  return (
    <div className="overflow-x-auto">
      <table className={cx('w-full border-t border-hairline text-sm', wide && 'min-w-[560px]')}>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, i) =>
                i === 0 ? (
                  <th
                    key={cell}
                    scope="row"
                    className={cx(
                      'border-b border-hairline py-2.5 pr-3 text-left align-top font-normal text-ink',
                      wide ? 'w-1/4' : 'w-2/5',
                    )}
                  >
                    {cell}
                  </th>
                ) : (
                  <td
                    key={cell}
                    className={cx(
                      'border-b border-hairline py-2.5 pr-3 align-top font-light text-ink-muted',
                      wide && i === 1 && 'w-1/2',
                    )}
                  >
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Block({ b }: { b: LegalBlock }) {
  if (typeof b === 'string') return <Text tone="muted">{b}</Text>;
  if (Array.isArray(b))
    return (
      <ul className="flex list-disc flex-col gap-1.5 pl-5">
        {b.map((item) => (
          <Text as="li" key={item} tone="muted">
            {item}
          </Text>
        ))}
      </ul>
    );
  return <Rows rows={(b as LegalRows).rows} />;
}

const blockKey = (b: LegalBlock): string =>
  typeof b === 'string'
    ? b
    : Array.isArray(b)
      ? (b[0] ?? '')
      : ((b as LegalRows).rows[0]?.[0] ?? '');

function SectionHeading({ n, text, italic }: { n: number; text: string; italic?: string }) {
  return (
    <Heading
      level={2}
      className="flex items-baseline gap-3 text-3xl leading-tight md:gap-4 md:text-4xl"
    >
      <span className="text-accent-warm text-lg md:text-2xl">{number(n)}</span>
      <span>
        {text}
        {italic ? <i> {italic}</i> : null}
      </span>
    </Heading>
  );
}

// Laid out as www.byrobes.com's legal pages (site.css `.page`, `.legal`, `.clause`, `.rows`): one
// copy of the text, read on the web, the phone app and the waitlist email alike.
// Public: the legal texts are linked from sign-in and the waitlist email too.
export default async function LegalPage({ params }: Props) {
  const { doc } = await params;
  if (!isDoc(doc)) notFound();
  const d = docs[doc];
  const contactN = d.sections.length;
  const box = 'rounded border border-hairline bg-surface p-6 md:p-7';
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-12 px-6 pt-12 pb-24 md:gap-16 md:pt-18">
      <div className="flex max-w-3xl flex-col gap-4">
        <Eyebrow tone="faint">{legal.kicker}</Eyebrow>
        <Heading level={1} className="text-5xl leading-none md:text-7xl">
          {d.title} <i>{d.titleItalic}</i>
        </Heading>
        <Text tone="muted" className="md:text-lg">
          {d.intro}
        </Text>
      </div>
      <div className="flex flex-wrap items-start gap-10 md:gap-16">
        <nav
          aria-label={legal.contents}
          className="flex flex-[1_1_220px] flex-col border-t border-hairline text-sm md:sticky md:top-8"
        >
          {[
            ...d.sections.map((s) => ({ id: s.id, nav: s.nav })),
            { id: 'contact', nav: d.contactHeading },
          ].map((s, i) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="flex min-h-11 items-center gap-3 border-b border-hairline text-ink-muted hover:text-ink"
            >
              <span className="w-6 font-display text-lg text-ink-faint">{number(i)}</span>
              {s.nav}
            </a>
          ))}
        </nav>
        <article className="flex min-w-0 max-w-3xl flex-[999_1_560px] flex-col gap-10 md:gap-12">
          {d.sections.map((s, i) => (
            <section
              key={s.id}
              id={s.id}
              className={cx('flex scroll-mt-24 flex-col gap-3', s.boxed && box)}
            >
              <SectionHeading n={i} text={s.heading} italic={s.headingItalic} />
              {s.body.map((b) => (
                <Block key={blockKey(b)} b={b} />
              ))}
            </section>
          ))}
          <section id="contact" className={cx('flex scroll-mt-24 flex-col gap-3', box)}>
            <SectionHeading n={contactN} text={d.contactHeading} />
            <Text tone="muted">
              {d.contactLead}{' '}
              <a href={`mailto:${you.helpEmail}`} className={link}>
                {you.helpEmail}
              </a>
            </Text>
            {d.contactNote ? <Text tone="muted">{d.contactNote}</Text> : null}
          </section>
        </article>
      </div>
    </main>
  );
}
