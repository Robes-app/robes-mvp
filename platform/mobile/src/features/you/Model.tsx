import { queryKeys, useApi } from '@robes/api-client/react';
import type { Facts, Model as ModelData } from '@robes/contracts';
import { twin, you } from '@robes/copy';
import { chosenTones } from '@robes/core/avatar';
import { Icon } from '@robes/icons/native';
import { shadowNative } from '@robes/tokens';
import {
  appCaps,
  EmptyState,
  ErrorText,
  fonts,
  Glass,
  MIN_TOUCH,
  maxFontSizeMultiplier,
  Skeleton,
  Text,
  useColor,
} from '@robes/ui-native';
import { useQueryClient } from '@tanstack/react-query';
import { Image as ExpoImage } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, Text as RNText, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScanLine } from '@/features/looks/ScanLine';
import { errorMessage } from '@/lib/errors';
import { DeleteTwin, hasTwinOnFile } from './DeleteTwin';
import { SettingsGroup, SettingsRow } from './Settings';
import {
  Figure,
  Lineup,
  lineSummary,
  type TwinRead,
  twinRead,
  useDrawTwin,
  useHeldWhile,
  useModel,
  useModelPick,
  useTwinStatus,
} from './twin';
import { useSelfie, useSelfieRead } from './use-selfie';

const copy = you.model;
const tw = twin.twinPage;
const HERO = 520;
// Her picture while she waits for her twin, and the space above her head under the status bar.
const DIMMED = 0.45;
const HEADROOM = 16;
// Her studio behind the headroom: the picture at four times the stage, from its top-left corner.
const BACKDROP = '400%';

// You › Your digital twin (legacy 2026-10-20 redline 3a; plan 2026-11-05 §1.4–1.5; redlines
// R1–R11, R15–R18 of 2026-11-05; designs "C · Fold into the twin" and "C · After the twin is
// made", "C · Twin made, Robes model picked", 13 Dec). With no twin: a Robes model's portrait as
// the hero, Create your digital twin as the one commitment, then the lineup in its own card;
// Colouring and Body shape are the twin's and stay hidden until she has one. Once she has one:
// the lineup with her first, then the doors, open while she stands on her twin and greyed shut
// while a Robes model is picked; under them, Delete my digital twin (DeleteTwin).
// Web twin: app/src/app/(app)/you/model/model-view.tsx.
export function Model() {
  const router = useRouter();
  const query = useModel();
  const style = useApi('me.style.get');
  const dna = useApi('me.dna.get');
  const queryClient = useQueryClient();
  const { pick, pending } = useModelPick();
  const selfie = useSelfie();
  const read = useSelfieRead();
  const muted = useColor('ink-muted');
  useDrawTwin('mount');
  // The doors read what Colouring and Body shape just wrote: a read landing elsewhere (the web, or
  // the screen she came back from) must show on the door, never a cached "One close-up reads…".
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.route('me.style.get') });
      void queryClient.invalidateQueries({ queryKey: queryKeys.route('me.dna.get') });
    }, [queryClient]),
  );
  if (query.isError) return <EmptyState title={errorMessage(query.error)} />;
  const model = query.data;
  if (!model || !style.data || !dna.data)
    return <Skeleton width="100%" height={HERO} className="rounded-none" />;
  const onRobes = model.stand?.on === 'robes';
  const hasTwin = !onRobes || hasTwinOnFile(model);
  const colour = style.data.colour;
  const line = lineSummary(dna.data);
  const drewHer = twinRead(model, dna.data.facts);
  const error = read.error;
  return (
    // The hero is full-bleed under the status bar (R1); the gutter belongs to what sits under it.
    <ScrollView contentContainerClassName="pb-12">
      <Stage
        model={model}
        facts={dna.data.facts}
        read={drewHer}
        reading={read.reading}
        onRetake={onRobes ? undefined : selfie.start}
      />
      <View className="gap-5 px-6 pt-3">
        {error ? <ErrorText>{error}</ErrorText> : null}
        {!hasTwin ? (
          <>
            {/* The one commitment: a card with a dashed camera tile, saying what the twin brings. */}
            <SettingsGroup>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${tw.createTwin}, ${tw.createTwinSub}`}
                onPress={selfie.start}
                className="flex-row items-center gap-4 p-4"
                testID="twin-add-selfie"
              >
                <View
                  className="h-[68px] w-14 items-center justify-center rounded-soft border border-warm-line bg-surface-sunk"
                  style={{ borderStyle: 'dashed' }}
                >
                  <Icon name="camera" size={18} color={muted} />
                </View>
                <View className="flex-1 gap-1">
                  <Text style={{ fontFamily: fonts.displayRegular, fontSize: 20 }}>
                    {tw.createTwin}
                  </Text>
                  <Text size="caption" tone="muted">
                    {tw.createTwinSub}
                  </Text>
                </View>
                <Icon name="forward" size={16} color={muted} />
              </Pressable>
            </SettingsGroup>
            <SettingsGroup>
              <View className="gap-3 p-4">
                <RNText
                  maxFontSizeMultiplier={maxFontSizeMultiplier.label}
                  className="text-ink-muted uppercase"
                  style={appCaps}
                >
                  {tw.orRobesModel}
                </RNText>
                <Lineup model={model} pick={pick} pending={pending} />
              </View>
            </SettingsGroup>
          </>
        ) : (
          <>
            <Lineup model={model} pick={pick} pending={pending} />
            {/* On a Robes model her doors stand greyed and shut: they are her twin's. */}
            <View
              accessibilityState={{ disabled: onRobes }}
              style={onRobes ? { opacity: 0.5 } : undefined}
              pointerEvents={onRobes ? 'none' : 'auto'}
            >
              <SettingsGroup>
                <SettingsRow
                  first
                  label={tw.colouring}
                  sub={colour?.season || tw.colouringSub}
                  {...(onRobes ? {} : { onPress: () => router.push('/you/model/colouring') })}
                />
                <SettingsRow
                  label={tw.bodyShape}
                  sub={line || tw.bodyShapeSub}
                  {...(onRobes ? {} : { onPress: () => router.push('/you/model/body') })}
                />
              </SettingsGroup>
            </View>
          </>
        )}
        {hasTwinOnFile(model) ? (
          <DeleteTwin
            building={(read.reading || model.twin.status === 'pending') && !model.twin.imageUrl}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

// The hero (redlines R3–R5): 520pt tall, full width, the picture covering it — a Robes model held
// at 50% 30%, her twin centred — and a hard edge to the ground beneath. On a Robes model, its tag
// sits bottom-left (R8); on her own, the redraw control bottom-right (R15) and her colour words
// as the caption (R16).
function Stage({
  model,
  facts,
  read,
  reading,
  onRetake,
}: {
  model: ModelData;
  facts: Facts;
  read: TwinRead;
  reading: boolean;
  onRetake?: () => void;
}) {
  const ink = useColor('ink');
  const faint = useColor('ink-faint');
  const onRobes = model.stand?.on === 'robes';
  const robesModel = onRobes ? model.robesModels.find((m) => m.n === (model.preset ?? 1)) : null;
  const empty = !onRobes && read === 'none';
  // Nothing on file: the empty figure alone, never a catalog portrait of someone who isn't her.
  const image = onRobes
    ? (model.stand?.imageUrl ?? null)
    : empty
      ? null
      : (model.twin.imageUrl ?? model.cell.imageUrl);
  const chosen = chosenTones(model);
  const caption = onRobes
    ? ''
    : tw.caption(
        chosen.skin === null ? '' : (copy.skinNames[chosen.skin] ?? ''),
        chosen.hair === null ? '' : (copy.hairNames[chosen.hair] ?? ''),
      );
  const drawing = onRobes
    ? robesModel?.status === 'pending'
    : model.twin.status === 'pending' || model.cell.status === 'pending';
  const failed =
    !onRobes &&
    (model.twin.status === 'failed' || (!model.twin.imageUrl && model.cell.status === 'failed'));
  const chip = useTwinStatus(reading, drawing);
  const insets = useSafeAreaInsets();
  // One wait from Use photo to her twin (Annie, 10 Nov): the picture she had stays, dimmed under
  // the scan, until her twin lands; the caption goes quiet while the status speaks.
  const busy = reading || drawing;
  const shown = useHeldWhile({ image, onRobes }, busy);
  const caps = (text: string) => (
    <RNText
      maxFontSizeMultiplier={maxFontSizeMultiplier.label}
      className="text-ink uppercase"
      style={appCaps}
    >
      {text}
    </RNText>
  );
  return (
    <View className="gap-2">
      <View className="overflow-hidden bg-surface-sunk" style={{ height: HERO }}>
        {/* Her shape under the photograph: the ghost until anything is on file. */}
        {shown.onRobes ? null : (
          <View className="absolute inset-0" style={{ opacity: empty ? 0.22 : 1 }}>
            <Figure
              facts={facts}
              adj={model.adj}
              presence={model.presence}
              tone={{
                skin: model.swatches.skin[model.skin] ?? '',
                hair: model.swatches.hair[model.hair] ?? '',
              }}
            />
          </View>
        )}
        {shown.image && shown.onRobes ? (
          <ExpoImage
            source={{ uri: shown.image }}
            contentFit="cover"
            contentPosition={{ top: '30%', left: '50%' }}
            accessibilityLabel={tw.robesModel}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              opacity: busy ? DIMMED : 1,
            }}
          />
        ) : shown.image ? (
          <View className="absolute inset-0" style={{ opacity: busy ? DIMMED : 1 }}>
            {/* Her picture starts under the status bar, its own studio behind it, so her head
                never sits against the top of the screen. The studio is the picture's top-left
                corner, blown up and blurred: wall only, never a second blurred head (Annie,
                10 Nov). */}
            <ExpoImage
              source={{ uri: shown.image }}
              contentFit="cover"
              contentPosition="top left"
              blurRadius={24}
              accessible={false}
              testID="twin-backdrop"
              style={{ position: 'absolute', top: 0, left: 0, width: BACKDROP, height: BACKDROP }}
            />
            <ExpoImage
              source={{ uri: shown.image }}
              contentFit="cover"
              contentPosition="top"
              accessibilityLabel={copy.imageAlt}
              style={{
                position: 'absolute',
                top: insets.top + HEADROOM,
                left: 0,
                right: 0,
                bottom: 0,
              }}
            />
          </View>
        ) : shown.onRobes ? (
          <View className="absolute inset-0 items-center justify-center">
            <Icon name="user" size={36} color={faint} />
          </View>
        ) : null}
        {shown.onRobes ? (
          // R8: the tag, bottom-left, on glass.
          <View
            className="absolute bottom-4 left-4 h-7 flex-row items-center gap-2 rounded-pill px-3"
            testID="twin-robes-tag"
          >
            <Glass tone="veil" className="absolute inset-0 rounded-pill" />
            <View className="size-1.5 rounded-pill bg-ink-faint" />
            {caps(tw.robesModel)}
          </View>
        ) : null}
        {busy ? <ScanLine /> : null}
        {chip ? (
          // The status on the stage while she is read and drawn (designs 06–07): a dot and one
          // line, level with the back disc.
          <View
            className="absolute right-3.5 h-8 flex-row items-center gap-2.5 rounded-pill px-3.5"
            style={{ top: insets.top + 20 }}
            accessibilityLiveRegion="polite"
            testID="twin-status"
          >
            <Glass tone="veil" className="absolute inset-0 rounded-pill" />
            <View className="size-1.5 rounded-pill bg-accent-warm" />
            {caps(chip)}
          </View>
        ) : null}
        {empty && !busy ? (
          // Nothing on file: the invitation sits in the stage, over the ghost figure.
          <View className="absolute inset-0 items-center justify-center px-[34px]">
            <Text italic size="caption" tone="faint" className="text-center">
              {tw.stageEmpty}
            </Text>
          </View>
        ) : caption && !busy ? (
          // R16: Cormorant italic 300 at 20, 18pt from the left and the bottom.
          <RNText
            maxFontSizeMultiplier={maxFontSizeMultiplier.body}
            className="absolute right-16 bottom-[18px] left-[18px] text-ink"
            style={{ fontFamily: fonts.displayItalic, fontSize: 20, lineHeight: 27 }}
          >
            {caption}
          </RNText>
        ) : null}
        {onRetake ? (
          // R15: the redraw control — 44pt of glass with a lift, 14pt from the bottom-right.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tw.retake}
            onPress={onRetake}
            className="absolute items-center justify-center rounded-pill"
            style={[
              { right: 14, bottom: 14, width: MIN_TOUCH, height: MIN_TOUCH },
              shadowNative.float,
            ]}
            testID="twin-retake"
          >
            <Glass tone="veil" className="absolute inset-0 rounded-pill" />
            <Icon name="refresh" size={18} color={ink} />
          </Pressable>
        ) : null}
      </View>
      {failed && !drawing ? (
        <View className="px-6">
          <Text tone="muted">{tw.twinFailed}</Text>
        </View>
      ) : null}
    </View>
  );
}
