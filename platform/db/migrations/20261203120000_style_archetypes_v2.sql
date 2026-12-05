-- migrate:up
-- Style archetypes v2 (3 Dec): women and Prefer not to say get Liberty's eight. Their stored
-- picks are renamed to the nearest new style (@robes/core/style-dna TO_WOMEN_STYLE); a style she
-- now holds twice is kept once, at its first place. Nothing is trimmed (Robes never deletes her
-- data): a woman holding more than three keeps them, and the app lets her untick but not add.
-- Men and non-binary are untouched. Old code reads the new names as plain strings, and the server
-- maps on every read, so this rewrite only tidies what is stored.
update app.profiles p
set style_archetypes = (
  select coalesce(array_agg(d.name order by d.pos), '{}')
  from (
    select m.name, min(u.ord) as pos
    from unnest(p.style_archetypes) with ordinality as u(v, ord)
    cross join lateral (
      select case u.v
        when 'Minimal' then 'Minimalist'
        when 'Sculptural' then 'Avant-Garde'
        when 'Bohemian' then 'Romantic'
        when 'Eclectic' then 'Magpie'
        when 'Heritage' then 'Tomboy'
        when 'Utility' then 'Off Duty'
        when 'Off-duty' then 'Off Duty'
        when 'Avant-garde' then 'Avant-Garde'
        else u.v
      end as name
    ) m
    group by m.name
  ) d
)
where p.gender_identity in ('woman', 'unspecified')
  and p.style_archetypes && array[
    'Minimal', 'Sculptural', 'Bohemian', 'Eclectic', 'Heritage', 'Utility', 'Off-duty', 'Avant-garde'
  ];

-- migrate:down
-- Forward-only: fix mistakes with a new migration.
