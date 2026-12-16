import { useApi, useApiMutation } from '@robes/api-client/react';
import { wardrobe } from '@robes/copy';
import { isShopRefusal, LINK_IMPORT_LIMIT_MS } from '@robes/core/jobs';
import { pastedShop } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/native';
import {
  Button,
  Em,
  ErrorText,
  FINE_EDGE,
  fonts,
  Heading,
  MIN_TOUCH,
  PrimaryScope,
  Text,
  useColor,
} from '@robes/ui-native';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  type TextInputInstance,
  View,
} from 'react-native';
import { PinnedAction } from '@/components/PinnedAction';
import { useAiConsentGate } from '@/features/consent/AiConsent';
import { nativeAnalytics } from '@/lib/analytics';
import { errorMessage } from '@/lib/errors';
import { isTerminal } from '../looks/ideas';
import { destinationOf, reviewHref } from './add/flow';
import { JOB_POLL_MS } from './inbox';

const copy = wardrobe.add.link;

// Paste a link (design "Add Piece — Handoff", redline 04): the URL field with Paste inside it
// (the link is almost always on the clipboard) and a clear ×, one line on where the piece goes
// (chosen on the Add pieces sheet), and "Read the page" docked above the keyboard. The isolated
// fetcher reads the page (SEC-40), then Review opens on the piece — nothing files before it; a
// page that can't be read keeps her here. A shop that refuses us (403) gets the blocked card
// (link import handoff, 16 Dec 2026, board A): its web address, one line, and Add a screenshot
// in place of Read the page; a read with no answer after LINK_IMPORT_LIMIT_MS stops spinning and
// offers the same. Web twin: components/wardrobe/link-import.tsx.
export function LinkImport() {
  const router = useRouter();
  const params = useLocalSearchParams<{ to?: string; url?: string; from?: string }>();
  const entry = params.from === 'shop' ? 'shop' : 'add_pieces';
  const ink = useColor('ink');
  const faint = useColor('ink-faint');
  // A link pasted on the Add pieces sheet (PRD rev 3 §7.4) arrives here and is read at once.
  const [url, setUrl] = useState(params.url?.trim() ?? '');
  const to = destinationOf(params.to);
  const field = useRef<TextInputInstance>(null);
  const start = useApiMutation('imports.link');
  const consent = useAiConsentGate();
  // The link last sent to be read; each send is a new value, so the time limit starts afresh.
  const [sent, setSent] = useState<{ url: string } | null>(null);
  const [late, setLate] = useState(false);
  const jobId = start.data?.jobId ?? '';
  const job = useApi(
    'jobs.get',
    { params: { id: jobId } },
    {
      enabled: jobId !== '',
      refetchInterval: (q) => (isTerminal(q.state.data) ? false : JOB_POLL_MS),
    },
  );
  const inboxId = job.data?.status === 'succeeded' ? job.data.output.inboxId : undefined;
  const failed = job.data && isTerminal(job.data) && !inboxId;
  const working = start.isPending || (jobId !== '' && !isTerminal(job.data));
  // She changed the link since it was sent: what that read said no longer stands.
  const stale = !!sent && url.trim() !== sent.url;
  const timedOut = late && working && !stale;
  const reading = working && !late;
  const blocked = !!failed && isShopRefusal(job.data?.error) && !stale;
  const shop = sent ? pastedShop(sent.url) : null;

  function read(link: string) {
    setLate(false);
    setSent({ url: link });
    const started = pastedShop(link)?.domain;
    if (started) nativeAnalytics.track('link_import_started', { domain: started, entry });
    start.mutate({ input: { url: link, as: to } });
  }

  useEffect(() => {
    if (!sent) return;
    const timer = setTimeout(() => setLate(true), LINK_IMPORT_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [sent]);
  const domain = shop?.domain ?? '';
  useEffect(() => {
    if (blocked && domain) nativeAnalytics.track('link_import_blocked', { domain, entry });
  }, [blocked, domain, entry]);
  useEffect(() => {
    if (timedOut && domain) nativeAnalytics.track('link_import_timeout', { domain, entry });
  }, [timedOut, domain, entry]);

  const screenshot = () =>
    consent.gate(() => router.replace({ pathname: '/wardrobe/camera', params: { to } }));
  const byHand = () => router.replace({ pathname: '/wardrobe/manual', params: { to } });

  useEffect(() => {
    if (inboxId) router.replace(reviewHref({ to, link: inboxId }));
  }, [inboxId, router, to]);
  const handed = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the link she arrived with, once.
  useEffect(() => {
    const given = params.url?.trim();
    if (!given || handed.current) return;
    handed.current = true;
    read(given);
  }, [params.url]);

  async function paste() {
    const text = (await Clipboard.getStringAsync().catch(() => '')).trim();
    if (text) setUrl(text);
  }

  const empty = url.trim() === '';
  return (
    <PrimaryScope>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView contentContainerClassName="gap-5 px-6 pb-6" keyboardShouldPersistTaps="handled">
          <Heading size="md" style={{ fontSize: 26 }}>
            {copy.title} <Em>{copy.wink}</Em>
          </Heading>
          <View className="gap-2">
            <Text size="caption" tone="faint" className="uppercase tracking-[2px]">
              {copy.label}
            </Text>
            <View className="min-h-12 flex-row items-center rounded-crisp border border-hairline bg-surface-raised pl-4">
              <TextInput
                ref={field}
                accessibilityLabel={copy.label}
                value={url}
                onChangeText={setUrl}
                placeholder={copy.placeholder}
                placeholderTextColorClassName="accent-ink-faint"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                maxLength={2048}
                className="flex-1 py-3 text-base text-ink"
              />
              {empty ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={copy.paste}
                  onPress={() => void paste()}
                  style={{ minHeight: MIN_TOUCH }}
                  className="justify-center pr-3 pl-2"
                >
                  <View className="rounded-pill border border-hairline bg-surface-raised px-3 py-1">
                    <Text size="caption" style={{ color: ink }}>
                      {copy.paste}
                    </Text>
                  </View>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={copy.clear}
                  onPress={() => setUrl('')}
                  style={{ width: MIN_TOUCH, height: MIN_TOUCH }}
                  className="items-center justify-center"
                >
                  <Icon name="close" size={16} color={faint} />
                </Pressable>
              )}
            </View>
          </View>
          {start.isError ? (
            <ErrorText>{errorMessage(start.error)}</ErrorText>
          ) : blocked ? (
            <View
              accessibilityRole="alert"
              className="gap-1.5 rounded-card border-rule-mid bg-surface-raised p-5"
              style={{ borderWidth: FINE_EDGE }}
            >
              <Heading size="md">{copy.blocked(shop?.address ?? '')}</Heading>
              <Text
                tone="muted"
                style={{ fontFamily: fonts.displayRegularItalic, fontSize: 17, lineHeight: 21 }}
              >
                {copy.blockedLine}
              </Text>
            </View>
          ) : failed || timedOut ? (
            <Text size="small" tone="muted" accessibilityRole="alert">
              {copy.failed}
              {timedOut ? null : (
                <>
                  {' '}
                  <Text
                    size="small"
                    accessibilityRole="button"
                    className="underline"
                    onPress={() => field.current?.focus()}
                  >
                    {copy.fixIt}
                  </Text>
                  {' · '}
                  <Text
                    size="small"
                    accessibilityRole="link"
                    className="underline"
                    onPress={byHand}
                  >
                    {wardrobe.add.review.fillIn}
                  </Text>
                </>
              )}
            </Text>
          ) : null}
          {/* Where it files, under the card (board A); the link files it to the other place. */}
          <View className="flex-row items-center justify-between gap-3">
            <Text size="small" tone="muted">
              {copy.filingTo[to]}
            </Text>
            <Text
              size="small"
              tone="muted"
              accessibilityRole="link"
              className="underline"
              onPress={() => router.setParams({ to: to === 'wishlist' ? 'wardrobe' : 'wishlist' })}
            >
              {copy.switchTo[to]}
            </Text>
          </View>
        </ScrollView>
        <PinnedAction>
          {blocked || timedOut ? (
            <>
              <Button onPress={screenshot}>{copy.addScreenshot}</Button>
              <Button variant="quiet" onPress={byHand}>
                {wardrobe.add.review.fillIn}
              </Button>
            </>
          ) : (
            <Button
              disabled={empty || reading}
              loading={reading}
              loadingLabel={copy.reading}
              onPress={() => read(url.trim())}
            >
              {copy.read}
            </Button>
          )}
        </PinnedAction>
      </KeyboardAvoidingView>
      {consent.ask}
    </PrimaryScope>
  );
}
