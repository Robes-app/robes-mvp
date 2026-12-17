# OTA update services for React Native / Expo: alternatives and costs (as of 17 Dec 2026)

All prices are USD as shown on vendor pages fetched 17 Dec 2026, unless noted otherwise. Vendor comparison pages are marketing material, so treat them with caution. GitHub API access was blocked in this session, so repo stats come from the GitHub web pages, and release dates were often not visible.

## EAS Update pricing: plans, MAUs, bandwidth, overage, and what counts as an updated user

### Takeaway
EAS Update (Expo's docs now also call it "Expo Update") bills on two meters: update MAUs and edge bandwidth. Free covers 1,000 MAUs with a hard cap. Starter ($19/mo) covers 3,000 MAUs, then $0.005 per extra MAU and $0.10 per extra GiB. For a startup growing to a few thousand to tens of thousands of users, that comes to roughly $19 to $250 a month. Production ($199/mo, 50k MAUs) only pays off once you pass about 39k MAUs.

### Cited Findings
- Plans on the pricing page: **Free** $0, 1,000 MAUs, 100 GiB, no overage (limited to the included MAUs). **Starter** $19/mo plus usage, 3,000 MAUs, 100 GiB, then $0.005 per MAU for 3,001–200,000 (lower rates in higher tiers), $0.10/GiB. **Production** $199/mo plus usage, 50,000 MAUs, 1 TiB, $0.005 per MAU for 50,001–200,000, $0.10/GiB. **Enterprise** custom pricing, 40 TiB, $0.00208333 per MAU for the first 1M, $0.10/GiB — [Expo pricing](https://expo.dev/pricing)
- Each MAU above a plan's included count adds 40 MiB to the bandwidth allowance. Tier rates are graduated: each rate applies only to users within that tier — [Expo pricing](https://expo.dev/pricing); [Expo docs: usage-based pricing](https://docs.expo.dev/billing/usage-based-pricing/)
- MAU definition: "updated users" are unique users who download at least one update in the billing period. A "user" is a unique app installation on a device, and it counts once per period however many updates it downloads. Installs that download no update are not counted — [Expo docs: usage-based pricing](https://docs.expo.dev/billing/usage-based-pricing/) (page last modified 3 Nov 2026); [Expo pricing](https://expo.dev/pricing)
- The docs page uses the name "Expo Update" and links to the EAS Update docs. A search summary said Expo renamed EAS Update to Expo Update, while the `eas` CLI and `eas.json` keep the old name — [Expo docs](https://docs.expo.dev/billing/usage-based-pricing/). I did not find an official rename announcement.
- Free accounts don't incur overage charges — [Expo billing FAQ](https://docs.expo.dev/billing/faq/)
- Expo has published guidance on estimating update bandwidth and keeping updates small — [Estimate bandwidth](https://docs.expo.dev/eas-update/estimate-bandwidth/); [Expo blog: lean OTA updates](https://expo.dev/blog/how-to-keep-your-ota-updates-lean-and-fast)
- A third-party estimate puts 1M MAU on EAS at about $3,774/month including the base plan, before bandwidth — [Codemagic blog, 19 Aug 2026 (vendor)](https://blog.codemagic.io/react-native-ota-tools-in-2026/)

### Inferences
- Worked examples on Starter, at Dec 2026 list prices, ignoring bandwidth (100 GiB plus 40 MiB per extra MAU is ample for small JS bundles):
  - 1,000 MAU: Free, $0, but capped.
  - 3,000: $19.
  - 5,000: $19 + 2,000 × $0.005 = $29.
  - 10,000: $54.
  - 25,000: $129.
  - 50,000: $254 on Starter versus $199 on Production.
- The break-even between Starter and Production is about 39,000 MAUs.
- Only installs that actually download an update count. If updates ship rarely, the billed MAU count can be well below the active user count.
- The team may already be on an Expo plan for EAS Build. The update MAUs come with that plan, so the marginal cost at small scale may be near zero.

### Gaps
- What happens on Free past 1,000 MAUs (updates stop being served, or something else) is not spelled out beyond "limited to included MAUs".
- I did not verify the exact MAU rates for tiers above 200k. They are not relevant at this scale.

## Alternatives: status, pricing, Expo compatibility, maturity

### Takeaway
For an Expo app the realistic choices are: (1) EAS Update; (2) a self-hosted server that speaks the Expo Updates protocol, such as xprem (formerly expo-open-ota) or Expo's reference server; (3) Hot Updater, open source and self-hosted on your own cloud, with Expo support; or (4) a hosted CodePush-style service (Revopush, Stallion, Codemagic Patch). These use their own SDKs instead of `expo-updates`, and the sources I found do not state their Expo support clearly. Shorebird is Flutter-only and Capgo is Capacitor-focused, so neither fits.

### Cited Findings
**Microsoft App Center CodePush**
- Retired with App Center on 31 March 2025. Microsoft open-sourced a standalone server (microsoft/code-push-server) and archived the SDK and server repos around May 2025, so the upstream is unmaintained — [search summary of the archived README](https://cdn.jsdelivr.net/gh/microsoft/code-push@master/README.md); [Codemagic blog](https://blog.codemagic.io/react-native-ota-tools-in-2026/)
- The Codemagic blog says CodePush did not support the New Architecture — [Codemagic blog](https://blog.codemagic.io/react-native-ota-tools-in-2026/)
- Community forks exist: phorest/code-push-server, and @bravemobile/react-native-code-push, which serves updates from static hosting such as S3 — [phorest fork](https://github.com/phorest/code-push-server); [npm](https://npmjs.com/package/@bravemobile/react-native-code-push)
- One 2026 guide calls self-hosting the old CodePush server "not worth the pain" — [Jatin Thummar 2026 guide](https://jatinthummar.github.io/blog/react-native-ota-updates-after-codepush)

**Revopush (hosted, CodePush-compatible)**
- Plans:
  - Starter: free, 1K MAU, 10 GB.
  - Startup: $25/mo, 50K MAU, 100 GB.
  - Growing: $100/mo, 300K MAU, 1 TB.
  - Business: $250/mo, 500K MAU, 2 TB.
  - Professional: $500/mo, 1M MAU, 5 TB.
  - Overage: $0.03/GB and $1 per 1,000 extra users.
  - Yearly billing saves 10%. Enterprise can deploy on AWS, GCP or your own provider.
  - No EU region and no Expo support are stated — [Revopush pricing](https://revopush.org/pricing)
- Basic features with no fingerprinting. The SDK and CLI are open source; the server is not — [Codemagic blog (vendor)](https://blog.codemagic.io/react-native-ota-tools-in-2026/)

**Stallion (hosted, own SDK `react-native-stallion`)**
- Plans:
  - Free: 10,000 MAU, 50 GB download. No overage; updates pause at the cap.
  - Pro: $64/mo monthly or $51/mo yearly, 100,000 MAU, 2 TB. Overages are billed, but rates are not listed.
  - Enterprise: custom, 1M+ MAU, 30-day trial.
  - On-Premise: custom, self-hosted.
  - The page states no Expo support or data region — [Stallion pricing](https://stalliontech.io/pricing)
- Not a drop-in CodePush replacement. Basic features with no fingerprinting — [Codemagic blog](https://blog.codemagic.io/react-native-ota-tools-in-2026/); [Bitrise CodePush alternatives](https://bitrise.io/blog/post/codepush-alternatives)

**Codemagic Patch**
- First 100K MAU free, then $99/month per additional 100K. The server is open source. Enterprise offers a dedicated server and a DPA — [Codemagic Patch](https://codemagic.io/patch/)
- The blog says Patch works with bare React Native and Expo apps, with a free self-host licence up to 1M MAU. The product page itself mentions only React Native and Capacitor, and does not mention the expo-updates protocol — [Codemagic blog (vendor, 19 Aug 2026)](https://blog.codemagic.io/react-native-ota-tools-in-2026/) vs [Codemagic Patch page](https://codemagic.io/patch/). This is a conflict to verify.

**Hot Updater (open source, self-hosted)**
- gronxb/hot-updater: about 1.9k stars, 2,108 commits. MIT licence, but `@hot-updater/server` and `@hot-updater/console` must show "Powered by hot-updater" if offered as a hosted service to others.
- Storage options: S3, Supabase Storage, Cloudflare R2, Vercel Blob, Neon, Azure Blob. Database options: Supabase, PostgreSQL, Cloudflare D1, Cosmos DB, plus Firebase and DynamoDB.
- The build adapter supports Expo. It works with legacy and New Architecture apps.
- No GitHub releases were visible — [GitHub](https://github.com/gronxb/hot-updater)
- One guide calls it "the most actively developed open-source, self-hosted OTA solution in the React Native ecosystem" — [Jatin Thummar 2026 guide](https://jatinthummar.github.io/blog/react-native-ota-updates-after-codepush)
- Cost is mainly your own cloud bill — [Capgo comparison (vendor)](https://capgo.app/alternatives/hot-updater/)

**Self-hosted Expo Updates protocol servers**
- Expo supports custom servers. The app sets `updates.url` and `runtimeVersion`. The server must implement the Expo Updates protocol spec. Expo publishes a reference implementation (expo/custom-expo-updates-server). Signing uses `updates.codeSigningCertificate` and `updates.codeSigningMetadata`. The docs don't say whether `eas update` can publish to a custom server — [Expo docs: custom updates server](https://docs.expo.dev/distribution/custom-updates-server/)
- **xprem** (github.com/axelmarciano/expo-open-ota now redirects to mercuretechnologies/xprem):
  - About 754 stars. MIT core, with a commercially licensed `ee/` directory.
  - Storage: S3, GCS, Azure, R2, MinIO, Supabase and others. CDN: CloudFront or a custom one.
  - Signs every manifest with your key. Instant rollback and progressive rollouts. Its own CLI is `eoas`.
  - Says it has been in production since early 2025 and is "actively maintained" (self-reported) — [GitHub](https://github.com/axelmarciano/expo-open-ota)
- The Codemagic blog notes that third-party Expo Updates servers "depend on keeping pace with Expo SDK changes" — [Codemagic blog](https://blog.codemagic.io/react-native-ota-tools-in-2026/)

**Shorebird**
- Flutter only. Its 2026 blog describes it as Flutter's OTA solution, built on a custom Dart interpreter. I found no evidence of React Native support — [Shorebird blog](https://shorebird.dev/blog/flutter-vs-react-native)

**Capgo**
- Built for Capacitor apps; the pricing page doesn't mention React Native or Expo support.
- Plans:
  - Solo: $12/mo yearly ($14 monthly), 2K MAU.
  - Maker: $33/mo ($39), 10K.
  - Team: $83/mo ($99), 100K.
  - Enterprise: $208+/mo.
  - Pay as you go: $5 in credits.
  - Bandwidth is unlimited on every plan.
- Run by Digital Shift OÜ (Tallinn, Estonia) and CodepushGo LLC (US). Per-country hosting is Enterprise-only — [Capgo pricing](https://capgo.app/pricing/)

**Others mentioned**
- Cresc offers a hosted RN OTA service with an Expo price comparison. I did not verify it — [Cresc pricing](https://cresc.dev/pricing)
- Bitrise rebuilt a CodePush service after App Center — [Bitrise blog](https://bitrise.io/blog/post/life-after-app-center-how-we-rebuilt-codepush-from-the-ground-up)

### Inferences
- Only EAS Update and the Expo-protocol servers (xprem, Expo's reference server) use `expo-updates` itself. That keeps runtime-version handling, fingerprinting, code signing and anti-bricking measures native to Expo SDK 58.
- Hot Updater, Revopush, Stallion and Patch replace `expo-updates` with their own SDK. That is a bigger migration and adds more lock-in to that SDK.
- At 1k–20k MAU every hosted option is cheap. Revopush is $25 flat up to 50K, Stallion is free up to 10K, and EAS Starter costs $19–$104. Cost should not decide this choice at the startup's scale.

### Gaps
- I could not see current release dates or star counts via the GitHub API (blocked in this session), and the release pages showed no dates.
- I could not confirm Expo SDK 58 compatibility for any third-party tool.
- Revopush's and Stallion's Expo support is not stated on their pricing pages.

## Trade-offs: self-hosting burden, lock-in, data residency (UK/EU company)

### Takeaway
Self-hosting removes per-MAU fees and gives full data control. In return you own code-signing keys, the CDN, rollbacks and keeping up with Expo protocol changes. EAS is GDPR/CCPA/DPF-compliant by its own claim, but I found no EU-hosting option. Lock-in to EAS is low, because `expo-updates` can point at any server that implements the published protocol.

### Cited Findings
- Expo claims to be GDPR-, CCPA- and Data Privacy Framework-compliant "in all scenarios regarding our users' data" — [Expo data & privacy](https://docs.expo.dev/regulatory-compliance/data-and-privacy-protection.md); [Expo GDPR](https://docs.expo.dev/regulatory-compliance/gdpr)
- I found no statement of EU data residency for EAS. A forum thread asks for a sub-processor DPA — [Expo forums](https://forums.expo.io/t/subprocessor-dpa-for-gdpr-compliance/25609); [Expo privacy policy](https://expo.dev/privacy)
- With a self-hosted Expo-protocol server you must implement or run the protocol, set up signing (certificate in the app, private key on the server), and run storage and CDN — [Expo docs](https://docs.expo.dev/distribution/custom-updates-server/); [xprem](https://github.com/axelmarciano/expo-open-ota)
- Overriding the update URL at runtime requires `disableAntiBrickingMeasures: true`, and Expo warns to use it "at your own risk" — [Expo docs](https://docs.expo.dev/distribution/custom-updates-server/)
- Hot Updater can run on infrastructure the team already uses: Supabase, Cloudflare, or AWS S3 plus Postgres — [GitHub](https://github.com/gronxb/hot-updater)
- Stallion On-Premise and Revopush and Capgo Enterprise offer self-deploy or per-country hosting, only at custom or enterprise prices — [Stallion](https://stalliontech.io/pricing); [Revopush](https://revopush.org/pricing); [Capgo](https://capgo.app/pricing/)

### Inferences
- An OTA bundle normally contains app JS and assets, not end-user personal data. The data-residency concern is mainly device and request metadata (IP, install ID) seen by the update CDN. Whether EAS is acceptable depends on the company's DPA position, not on the bundles.
- This project already runs AWS and private Postgres (per the repo's CLAUDE.md). A self-hosted Expo-protocol server on S3 and CloudFront in an EU region is feasible, but it is ongoing operational work. At thousands of users that work costs more than EAS's roughly $19–$130 a month.

### Gaps
- I found no published EAS data-centre or region list and no downloadable Expo DPA. Ask Expo directly.

## Reliability and incident history of EAS Update

### Takeaway
EAS has had occasional publishing-side incidents and broad outages. The ones found were resolved, and most hit Build or Submit rather than update delivery. With `expo-updates`, an outage on the update side means users keep running the embedded or last-downloaded bundle. It does not break the app.

### Cited Findings
- 1 May 2026, "EAS Update publishing failures": publishes failed with "SDK 55.0.0 is not supported". Resolved with a fix — [Expo status](https://status.expo.dev/incidents/w8h9ltjhktjh); [IsDown](https://isdown.app/status/expo/incidents/579879-eas-update-publishing-failures)
- 31 May 2026, "EAS Outage": resolved. The services affected were not visible — [Expo status](https://status.expo.dev/incidents/yw940lp7lm1z)
- 8 June 2026, "EAS Outage": affected Build, Submit and Workflows, not Update — [Expo status](https://status.expo.dev/incidents/fsnzjl9g6b76)
- 12 June 2025: an EAS-wide outage caused by Google Cloud and Cloudflare outages. The affected services included EAS Update and Hosting — [Expo status](https://status.expo.dev/incidents/z8wl0bt8490l)
- Ongoing monitoring is available on third-party trackers — [StatusGator EAS Update](https://statusgator.com/services/expo/eas-update)

### Inferences
- The likely failure modes are a blocked publish (you can't ship a fix for a few hours) or a CDN delivery outage (devices keep their current bundle). Neither breaks installed apps. Self-hosting does not remove these risks; it moves them onto the team.

### Gaps
- I found no uptime SLA for EAS Update on non-Enterprise plans, and no incidents from Jul–Dec 2026 in search results. The status page should be checked directly.
