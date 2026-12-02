import { useApi, useApiClient } from '@robes/api-client/react';
import type { Piece } from '@robes/contracts';
import { wardrobe } from '@robes/copy';
import {
  anchorName,
  type Source,
  type Sources,
  sourceBalance,
  styleSources,
  toggleSource,
} from '@robes/core/looks';
import { Icon } from '@robes/icons/native';
import { Button, fonts, Image, Text, useColor, useToast } from '@robes/ui-native';
import { useRouter } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDockYield } from '@/features/looks/dock-yield';
import { PromptDock, StylingCard } from '@/features/looks/StylingCard';
import { nativeAnalytics } from '@/lib/analytics';
import { errorMessage } from '@/lib/errors';
import { pieceSource } from '@/lib/images';
import { handPieceStart } from '@/lib/piece-start';
import { PieceFooter, SparkleDisc } from './PieceFooter';

const copy = wardrobe.piece;
const CHIP_CLOSE = 30;
// How long a screen takes to arrive. iOS presents no sheet over a screen still sliding in, so a
// box asked for with the page (the Shop piece's sparkle) went up to nothing and the tap looked
// dead (Annie, 2 Dec); it opens once the page has settled.
const ARRIVE_MS = 600;

// What the box needs of the piece or the wish it styles.
export type StyleTarget = Pick<Piece, 'id' | 'label' | 'brand' | 'category' | 'image'>;

// Style a piece → draft look (handoff 24 Nov; piece pages design, 2 Dec): the page's sticky footer
// and the box it opens. On her own piece the footer is one ink button, Style this piece; on a wish
// it is the wish's own button (`action`) with the round sparkle beside it. Either opens the draft
// look's own bar (iOS's own sheet), the piece as a chip over the sources and her words, over a
// scrim that closes it. A send — her words, or none, when the piece is the request — starts one
// draft styled around the piece, its anchor, and opens the draft look following it once the bar
// has gone (iOS presents nothing over a sheet still up). × on the chip, the scrim or a swipe down
// closes the bar, and nothing is made. `wish`: a wish she is thinking of buying (Annie, 24 Nov),
// styled with her wardrobe alone at first so she sees whether it is worth buying. `hidden`: another
// sheet of the page is open. `startOpen`: the box is up as the page opens (the Shop piece's
// sparkle). Web twin: app/src/components/wardrobe/piece-style.tsx.
export function PieceStyle({
  piece,
  wish = false,
  hidden,
  action,
  startOpen = false,
}: {
  piece: StyleTarget;
  wish?: boolean;
  hidden: boolean;
  action?: ReactNode;
  startOpen?: boolean;
}) {
  const api = useApiClient();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  // A wish's box opens on her wardrobe, so it needs to know whether she owns anything.
  const summary = useApi('wardrobe.summary', undefined, { enabled: wish });
  const owned = wish ? (summary.data?.total ?? null) : 1;
  const [state, setState] = useState<'spark' | 'bar' | 'thread'>('spark');
  useEffect(() => {
    if (!startOpen) return;
    const arrived = setTimeout(() => setState('bar'), ARRIVE_MS);
    return () => clearTimeout(arrived);
  }, [startOpen]);
  const [prompt, setPrompt] = useState('');
  const [chosen, setChosen] = useState<Sources | null>(null);
  const sources = chosen ?? styleSources(wish, owned ?? 1);
  const [busy, setBusy] = useState(false);
  const dockYield = useDockYield(hidden, () => setState('spark'));
  const close = () => {
    if (!busy) setState('spark');
  };
  const send = async () => {
    if (busy) return;
    const words = prompt.trim() || copy.style.prompt(anchorName(piece.label, piece.brand));
    setBusy(true);
    const tracked = (ok: boolean) =>
      nativeAnalytics.track('prompt_submitted', {
        surface: 'piece',
        intent: 'piece',
        scope: 'none',
        ok,
      });
    try {
      const { jobId } = await api.call('looks.prompt', {
        input: {
          prompt: words,
          draft: true,
          ...(wish ? { anchorWishId: piece.id } : { anchorPieceId: piece.id }),
          balance: sourceBalance(sources),
        },
      });
      tracked(true);
      handPieceStart({ jobId, words, sources });
      setPrompt('');
      dockYield.putAwayThen(() => {
        setState('spark');
        router.push({
          pathname: '/looks/draft/[id]',
          params: { id: 'new', job: jobId, from: piece.id, ...(wish ? { back: 'wish' } : {}) },
        });
      });
    } catch (err) {
      tracked(false);
      toast.show({ message: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };
  const open = () => {
    nativeAnalytics.track('piece_style_opened');
    setState('bar');
  };
  const card = {
    lead: <PieceChip piece={piece} onClose={close} />,
    sources,
    onSource: (which: Source) => setChosen(toggleSource(sources, which, owned ?? 1)),
    wardrobeEmpty: owned === 0,
    placeholder: copy.style.placeholder,
    value: prompt,
    onChange: setPrompt,
    onSend: () => void send(),
    emptySend: 'send' as const,
    busy,
  };
  return (
    <>
      <PieceFooter>
        {action ? (
          <>
            <View className="flex-1">{action}</View>
            <SparkleDisc label={copy.stylePiece} onPress={open} />
          </>
        ) : (
          <Button icon="looks" onPress={open} className="flex-1" testID="prompt-spark">
            {copy.stylePiece}
          </Button>
        )}
      </PieceFooter>
      {state !== 'spark' ? (
        // The scrim: the page stays put behind the bar, and a tap on it closes the bar.
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.style.close}
          onPress={close}
          testID="prompt-scrim"
          className="absolute inset-0 bg-backdrop"
        />
      ) : null}
      {hidden && state === 'spark' ? null : (
        <View
          pointerEvents="box-none"
          className="absolute inset-x-0 bottom-0"
          style={{ paddingBottom: insets.bottom + 8, paddingRight: 6 }}
        >
          <PromptDock
            state={state}
            first
            bare
            noSpark
            line={null}
            working={busy}
            dot={false}
            onRestore={open}
            onExpand={() => setState('thread')}
            onCollapse={() => setState('bar')}
            onMinimise={close}
            covered={dockYield.covered}
            onSheetUp={dockYield.onSheetUp}
            box={<StylingCard {...card} onOpen={() => setState('thread')} />}
          >
            <StylingCard {...card} card autoFocus />
          </PromptDock>
        </View>
      )}
    </>
  );
}

// The piece the box is about (handoff §4.2): its picture, its name in the serif, "{Category} ·
// {Brand}", and × to close the box. Web twin: PieceChip in components/wardrobe/piece-style.tsx.
function PieceChip({ piece, onClose }: { piece: StyleTarget; onClose: () => void }) {
  const muted = useColor('ink-muted');
  const { uri, fit } = pieceSource(piece.image, 40);
  return (
    <View
      testID="piece-chip"
      className="flex-row items-center gap-3 bg-surface"
      style={{ borderRadius: 14, padding: 6 }}
    >
      <View className="overflow-hidden" style={{ width: 40, borderRadius: 7 }}>
        {uri ? (
          <Image source={uri} alt="" {...fit} />
        ) : (
          <View className="bg-surface-sunk" style={{ aspectRatio: 4 / 5 }} />
        )}
      </View>
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} style={{ fontFamily: fonts.display, fontSize: 16 }}>
          {piece.label}
        </Text>
        <Text
          numberOfLines={1}
          className="text-ink-muted"
          style={{ fontFamily: fonts.sans, fontSize: 11.5 }}
        >
          {copy.style.sub(piece.category, piece.brand)}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.style.close}
        onPress={onClose}
        hitSlop={8}
        testID="piece-chip-close"
        className="items-center justify-center rounded-pill border-rule-mid bg-surface-raised"
        style={{ width: CHIP_CLOSE, height: CHIP_CLOSE, borderWidth: 1, marginRight: 6 }}
      >
        <Icon name="close" size={14} color={muted} />
      </Pressable>
    </View>
  );
}
