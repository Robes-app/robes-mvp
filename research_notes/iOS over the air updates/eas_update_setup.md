# EAS Update (expo-updates) setup for the Robes iOS app: tailored guide and operating model (Dec 2026)

Scope: `platform/mobile`. Expo SDK 58 (`expo ~58.0.17`), React Native 0.88.0, pnpm monorepo (`@robes/*` workspace packages), two local native modules (`modules/robes-lift`, `modules/robes-storefront`). EAS Build profiles `development` / `staging` / `production` set `APP_VARIANT` and `EXPO_PUBLIC_*` values in the profile `env` blocks of `eas.json`. `cli.appVersionSource: remote`, `autoIncrement: true`, and production uses `ios.credentialsSource: local`. `app.json` has `version: 0.11.0`, `extra.eas.projectId: f0944c88-f3d7-4d52-a5eb-af04401320e7` and `owner: nialljoemaher`. `app.config.ts` is a dynamic config that spreads `app.json` and overrides name, scheme, bundle id and associated domains per variant. `expo-updates` is not installed yet; `platform/docs/runbooks/ios-release.md` lists OTA as a "Follow-up (not built)" that "would need a policy first". The runbook also says "There is no staging iPhone app: every TestFlight build talks to production", and `submit.staging.ios.ascAppId` is still a placeholder. Every repo detail above comes from reading the files directly. Everything below is from external sources unless marked as an inference.

## 1. Install and config steps; runtimeVersion policy choice; how fingerprint works

### Takeaway
Run `npx expo install expo-updates`, then `eas update:configure`, then set `channel` on each eas.json build profile, then rebuild. A binary built without expo-updates can never receive updates. Expo's docs still make `appVersion` the default policy that `eas update:configure` writes and the recommended one, and they call `fingerprint` "experimental / not yet widely recommended". Expo's own EAS Workflows production example, however, is built around fingerprints. For Robes, `appVersion` fits the existing version-numbered release and API-contract process best, as long as one rule is enforced: any native change requires bumping `app.json` `version`.

### Cited Findings
- Setup commands: `npm install --global eas-cli`, `eas login`, then `npx expo install expo-updates` (with `npx pod-install` only for bare projects), then `eas update:configure`. — [Expo docs: Get started with EAS Update](https://docs.expo.dev/eas-update/getting-started/)
- `eas update:configure` writes `runtimeVersion`, `updates.url` (which contains the project ID) and `extra.eas.projectId` (if missing) to app.json. For bare (non-CNG) projects it also writes `EXUpdatesURL` and `EXUpdatesRuntimeVersion` into Expo.plist. — [Get started](https://docs.expo.dev/eas-update/getting-started/)
- Channels are set per build profile in eas.json, for example `"production": { "channel": "production" }`. Without EAS Build, the channel is set through `updates.requestHeaders["expo-channel-name"]` instead. — [Get started](https://docs.expo.dev/eas-update/getting-started/)
- Testing a release build: non-development builds "download updates in the background at startup and apply them on the next restart". To see an update, force-close and reopen the app, up to twice. — [Get started](https://docs.expo.dev/eas-update/getting-started/)
- The guide recommends `registerRootComponent` over `registerApplication` so that update assets load correctly in release builds. This mostly matters for projects not created with create-expo-app. Robes uses `expo-router/entry`, which already handles it. — [Get started](https://docs.expo.dev/eas-update/getting-started/)
- `updates.url` and `runtimeVersion` are both required config. The docs page for `expo-updates` SDK 58 shows the recommended version `~58.0.24`. — [Expo SDK 58 Updates reference](https://docs.expo.dev/versions/latest/sdk/updates/)
- **Policies:**
  - `appVersion` sets the runtime version to the project's `version`, so it is "1.0.0" and not "1.0.0(1)".
  - `nativeVersion` = `"[version]([buildNumber|versionCode])"` and requires manual management of build numbers.
  - `fingerprint` "automatically calculates the runtime version" using `@expo/fingerprint` during builds and updates.
  - A custom string, or a per-platform value under `ios`/`android`, overrides the top level.
  - Sources: [Updates reference](https://docs.expo.dev/versions/latest/sdk/updates/); [Runtime versions](https://docs.expo.dev/eas-update/runtime-versions/); the build-number exclusion is from search-result snippets of [EAS Update debug docs](https://docs.expo.dev/eas-update/debug/).
- `sdkVersion` policy: the SDK 58 Updates reference does not document it (no section). Treat it as legacy and unsuitable for bare/custom-native apps. This is unverified; see Gaps.
- `eas update:configure` sets `"runtimeVersion": { "policy": "appVersion" }` by default, and the deployment guide recommends that policy. "The `fingerprint` policy is described as experimental and not yet widely recommended." — [Expo docs: Deployment](https://docs.expo.dev/eas-update/deployment.md). Older SDK reference pages (SDK ≥51) called fingerprint "beta, not yet stable" (search snippet of [Updates reference v54](https://docs.expo.dev/versions/v54.0.0/sdk/updates/)). The SDK 58 reference page no longer labels it beta, experimental or stable — [Updates reference (latest)](https://docs.expo.dev/versions/latest/sdk/updates/). **Conflict:** the docs pages disagree on fingerprint's maturity.
- Risk with `appVersion`: "if you change native code without bumping the app version, the runtime versions won't change and you get a mismatch". Fingerprint "makes incompatible updates unlikely" but means builds are needed more often. — [Runtime versions](https://docs.expo.dev/eas-update/runtime-versions/)
- Shipping an update that calls native code missing from a build causes errors, and expo-updates "may roll back to the previous working update". — [Runtime versions](https://docs.expo.dev/eas-update/runtime-versions/)
- Fingerprint mechanism:
  - It hashes "app dependencies, custom native code, native project files, and configuration", with SHA-1 by default, per source, and you can diff it with `diffFingerprints`.
  - Presets: `strict` (even a version bump changes it), `balanced` (default), and `relaxed` (also ignores icons and the bundle id/package).
  - Tuning: `.fingerprintignore` (gitignore syntax), `fingerprint.config.js` (`sourceSkips` bitmask, `ignorePaths`, `fileHookTransform`).
  - Pitfalls: anonymous/raw config-plugin functions are not serialisable, so editing them does not change the hash. node_modules packages contribute only `name@version`. `ignorePaths` does not partial-match (use `**/build`).
  - Source: [Expo Fingerprint reference](https://docs.expo.dev/versions/latest/sdk/fingerprint/)
- Fingerprint was renamed from `fingerprintExperimental` and moved to build-time calculation in expo-updates 0.25 (2024). A `fingerprint:generate` CLI and an override for the build-time fingerprint were added at the same time. — [expo-updates CHANGELOG](https://github.com/expo/expo/blob/main/packages/expo-updates/CHANGELOG.md)
- Unreleased (59.0.0, the SDK 59 branch): an Android fix to "Create the embedded fingerprint and manifest on every build, so a repeat release build does not embed a stale runtime version after a native change". The fix is not yet in SDK 58. — [expo-updates CHANGELOG](https://github.com/expo/expo/blob/main/packages/expo-updates/CHANGELOG.md)
- 58.0.13 changed `runtimeversion:resolve` / `configuration:syncnative` to load `.env` and app config in the native build's mode. — [CHANGELOG](https://github.com/expo/expo/blob/main/packages/expo-updates/CHANGELOG.md)

### Inferences
- **Concrete Robes config (proposed).** Add the following to `app.json` → `expo`. If `eas update:configure` cannot edit the dynamic `app.config.ts`, it can write to `app.json`, which `app.config.ts` already spreads (`...config`).
  ```json
  "runtimeVersion": { "policy": "appVersion" },
  "updates": {
    "url": "https://u.expo.dev/f0944c88-f3d7-4d52-a5eb-af04401320e7",
    "checkAutomatically": "ON_LOAD",
    "fallbackToCacheTimeout": 0
  }
  ```
  Add the channels to `eas.json`: `"production": { ..., "channel": "production" }`, `"staging": { ..., "channel": "staging" }` and `"development": { ..., "channel": "development" }`. The `https://u.expo.dev/<projectId>` URL format comes from my prior knowledge and was not quoted on the pages I fetched; let `update:configure` write it.
- **Why `appVersion` for Robes.** The runbook already bumps `app.json` `version` for every tester-visible build. It keys API compatibility on the app version (`x-robes-app-version`, `contracts/<version>.json`, `app-versions.ts` minimum/latest). With `appVersion`, "runtime 0.11.0" = "every 0.11.0 binary", which maps one-to-one onto the existing contract model. Because `appVersionSource: remote` + `autoIncrement` touch only the build number, and `appVersion` ignores the build number, several TestFlight builds of 0.11.0 all receive the same updates. The rule this requires: **any PR that changes native code must bump `version`**. Native code here means adding or upgrading a package with native code, changing a config plugin or `app.json` plugin options, editing `modules/robes-*`, or an SDK upgrade. This rule belongs in `platform/CLAUDE.md`.
- **Why not `fingerprint` (yet), and its Robes-specific pitfalls:**
  1. `app.config.ts` reads `APP_VARIANT` at evaluation time and changes `bundleIdentifier`, scheme and associated domains. If the variable differs between build and update (see §2), the fingerprints differ and the update silently never matches. The `relaxed` preset ignores the bundle id, but not scheme or entitlements.
  2. The pnpm workspace packages and the two local native modules are hashed, so the behaviour is correct but builds are required more often.
  3. It decouples OTA compatibility from the app version, so the contract model would need to key on fingerprint, not version.
  4. Expo's docs disagree on its maturity.
  
  Fingerprint is worth revisiting if CI adopts the EAS Workflows "fingerprint → get-build → build or update" pattern (§6). Even then, `eas fingerprint:compare` can be used as a CI guard while keeping `appVersion`. That command is from my prior knowledge and is not verified here.
- A hybrid that is safe for Robes: keep `appVersion`, and add a CI check that fails when `npx @expo/fingerprint` changes between `main` and the PR while `app.json` `version` did not change. This catches a forgotten bump.

### Gaps
- I could not confirm whether `eas update:configure` (eas-cli ≥16) writes into `app.json` or refuses on a dynamic `app.config.ts`. Check the CLI output on first run.
- The `sdkVersion` policy is not documented on the SDK 58 page, so I could not confirm its current status.
- I found no Expo statement dated late 2026 that changes the "appVersion recommended" guidance.

## 2. Channels vs branches; mapping to eas.json; publishing; environment variables

### Takeaway
A channel is baked into the binary at build time (via the eas.json profile). A branch is an ordered list of updates. By default `eas update --channel X` publishes to the branch linked to channel X. Since SDK 55 `eas update` **requires `--environment`**, and **it does not read the `env` block of the eas.json build profile**. Robes currently sets `APP_VARIANT` and `EXPO_PUBLIC_API_URL` only in eas.json profiles, so these must be mirrored into EAS environment variables, or an OTA will ship with the wrong variant or API URL.

### Cited Findings
- "Channels are specified at build time and exist inside a build's native code." "Branches are an ordered list of updates, similar to a Git branch." Linking a different branch to a channel changes what builds on that channel receive. — [Expo docs: EAS CLI for updates](https://docs.expo.dev/eas-update/eas-cli/)
- Commands: `eas channel:list|view|create|pause|resume|protect`, `eas branch:list|view|delete|rename`, `eas update --branch <b> --message "..."`, `eas update --auto` (git branch name + last commit message), `eas update:view <group>`, `eas update:republish --group <id>` / `--branch <b>`. — [EAS CLI for updates](https://docs.expo.dev/eas-update/eas-cli/)
- Publish: `eas update --channel [channel-name] --message "[message]" --environment [environment-name]`, which runs `npx expo export` and uploads. "`--environment` is required in SDK 55 and later." — [Get started](https://docs.expo.dev/eas-update/getting-started/)
- With `--environment`, "only the environment variables from the specified Expo Services environment will be used during the update process", and local `.env` files are ignored. "Any `EXPO_PUBLIC_` variables in your application code will be replaced inline with the corresponding values from your Expo Services environment." On SDK ≤54, omitting the flag falls back to `.env`. — [Expo docs: Environment variable usage](https://docs.expo.dev/eas/environment-variables/usage/)
- "The `--environment` flag ensures the same environment variables are used for both your update and build jobs." In Workflows, update jobs default to `production` unless set otherwise. Secret-visibility variables are "not available during the update process". — [Env var usage](https://docs.expo.dev/eas/environment-variables/usage/)
- The default environments are `development`, `preview` and `production`. Custom names require the Production or Enterprise plan. Anything in client code is public. — [Expo docs: EAS Update env vars](https://docs.expo.dev/eas-update/environment-variables/)
- Recommended simple flow: `eas update --channel staging`, then `eas update --channel production`, or promote the tested bundle with `eas update:republish --destination-channel production`. Promotion requires the same commit, the same env vars and the same code-signing config. — [Expo docs: Deployment](https://docs.expo.dev/eas-update/deployment.md)
- During a branch-based rollout you must use `--branch` and not `--channel`. — [Rollouts](https://docs.expo.dev/eas-update/rollouts/)

### Inferences
- **Proposed Robes channel and environment map:**

  | eas.json profile | channel | EAS environment | APP_VARIANT | EXPO_PUBLIC_APP_ENV | EXPO_PUBLIC_API_URL |
  |---|---|---|---|---|---|
  | production | `production` | `production` | production | production | https://app.byrobes.com |
  | staging | `staging` | `preview` | staging | staging | https://staging.byrobes.com |
  | development | `development` | `development` | development | dev | (local) |

  Create these with `eas env:create`, or in the dashboard. Then either add `"environment": "production"` (etc.) to each build profile so builds and updates read one source of truth and the `env` blocks can be removed, or keep both in sync. `eas env:create` is from my prior knowledge; the docs reference `eas env:pull`.
- **Critical pitfall: `APP_VARIANT`.** `app.config.ts` defaults to `'development'` when `APP_VARIANT` is unset. An `eas update --environment production` run without `APP_VARIANT=production` in the production EAS environment exports with the *dev* app config. The manifest's `expoConfig` (name, scheme) would then be wrong, and under a fingerprint policy the runtime would not match at all.
- Today only the `production` channel has users: TestFlight + the App Store, `com.byrobes.app`. The `staging` channel is dormant until the Robes Staging app exists. Until then, a "staging" step can be a per-update rollout (§4), or internal-group testers on a separate branch via `eas channel:rollout`.
- **API-contract interaction (Robes-specific).** An OTA changes the JS, including request shapes, while the native `version` (and therefore `x-robes-app-version`) stays the same. Under `appVersion`, an OTA to runtime 0.11.0 must stay compatible with `contracts/0.11.0.json`. Otherwise the compat test (`packages/api-client/src/compat.test.ts`) no longer describes what 0.11.0 clients send. Options:
  - Treat each OTA as needing contract parity with its runtime version.
  - Or re-save the contract on publish.
  - Optionally send `Updates.updateId` as an extra header for observability in PostHog.

### Gaps
- I did not verify whether the `environment` field on an eas.json build profile and a profile `env` block can coexist without precedence surprises.

## 3. How updates load at runtime

### Takeaway
By default (`checkAutomatically: ON_LOAD`, `fallbackToCacheTimeout: 0`), the app launches immediately from the cached or embedded bundle, downloads any new update in the background, and runs it on the **next cold start**. For faster adoption, use `useUpdates()` to detect a downloaded update and either prompt the user or call `reloadAsync()` at a safe moment.

### Cited Findings
- `checkAutomatically` takes `ON_LOAD` (default), `ON_ERROR_RECOVERY`, `WIFI_ONLY` or `NEVER` (JS API only). `fallbackToCacheTimeout` defaults to `0`; on iOS it is `EXUpdatesLaunchWaitMs`. Other options: `enabled` (default true), `useEmbeddedUpdate` (true), `requestHeaders`, `maxUpdatesToKeep` (2), `enableBsdiffPatchSupport` (true), `disableAntiBrickingMeasures` (false). — [Updates reference SDK 58](https://docs.expo.dev/versions/latest/sdk/updates/)
- The `useUpdates()` hook exposes:
  - `isChecking`, `isDownloading`, `isRestarting`, `isStartupProcedureRunning`
  - `isUpdateAvailable`, `isUpdatePending`
  - `availableUpdate`, `downloadedUpdate`, `currentlyRunning`
  - `downloadProgress`, `checkError`, `downloadError`
  - `lastCheckForUpdateTimeSinceRestart`, `restartCount`
  - Source: [Updates reference](https://docs.expo.dev/versions/latest/sdk/updates/)
- `checkForUpdateAsync()` only queries the server. Requests may be rate-limited, and the docs say not to poll. `fetchUpdateAsync()` downloads, and the update applies on the next cold start unless `reloadAsync()` is called. `reloadAsync(options?)` accepts `reloadScreenOptions`; don't put logic after awaiting it. These calls reject in Expo Go and dev mode. — [Updates reference](https://docs.expo.dev/versions/latest/sdk/updates/)
- The reference also lists reload-screen controls (`showReloadScreen`/`hideReloadScreen`), `setExtraParamAsync`, `readLogEntriesAsync`, and the overrides `setUpdateURLAndRequestHeadersOverride` (which requires `disableAntiBrickingMeasures: true`) and `setUpdateRequestHeadersOverride`. — [Updates reference](https://docs.expo.dev/versions/latest/sdk/updates/)
- Fixed bugs worth knowing:
  - 57.0.9 (July 2026): `isUpdatePending` wrongly became true after a no-op check.
  - 58.0.1: iOS now reports startup download failures through `downloadError` (previously dropped).
  - Unreleased (SDK 59): `useUpdates()` could miss a state change between the first render and listener attach.
  - Source: [expo-updates CHANGELOG](https://github.com/expo/expo/blob/main/packages/expo-updates/CHANGELOG.md)

### Inferences
- **Recommended Robes pattern.** Keep the defaults for a fast launch. In the root layout, watch `useUpdates().isUpdatePending`. When it becomes true, call `Updates.reloadAsync()` the next time the app goes to the background or returns to Home. Alternatively, show a one-line toast ("A new Robes is ready.") that reuses the existing latest-version toast copy pattern, which fits the "text to an absolute minimum" principle. Never reload mid-flow (camera, look generation). On foreground, a throttled `checkForUpdateAsync()` + `fetchUpdateAsync()` (for example at most once per hour) speeds adoption without polling. For emergency fixes, also consider a server-driven "must reload" flag through the existing `/api/v1` version endpoint. This is speculative.
- `fallbackToCacheTimeout > 0`, for example 3000 ms, would block the splash screen on network. Not recommended for a camera/wardrobe app used on the go.

### Gaps
- I found no official adoption-rate data (time for X% of users to pick up an update).

## 4. Rollouts, rollback, republish, embedded fallback, emergency launch

### Takeaway
EAS supports per-update percentage rollouts (`--rollout-percentage`, `eas update:edit`, `eas update:revert-update-rollout`) and branch-based channel rollouts (`eas channel:rollout`). It supports rollback to a previous update or to the binary's embedded bundle (`eas update:rollback`, `eas update:roll-back-to-embedded`), and republish (`eas update:republish`). On the client, error recovery falls back to the previous working update or the embedded one, and reports `isEmergencyLaunch` / `emergencyLaunchReason`.

### Cited Findings
- Per-update rollout: `eas update --rollout-percentage=10`. Change the percentage with `eas update:edit`, finish by setting it to 100, revert with `eas update:revert-update-rollout`, or replace with `--force-end-active-rollout` (EAS CLI ≥24.9.0). That flag also works with `update:republish`, `update:rollback` and `update:roll-back-to-embedded`. "Only one rollout can be in progress for a given branch, platform, and runtime version." Reverting deletes the rollout group. — [Expo docs: Rollouts](https://docs.expo.dev/eas-update/rollouts/)
- Branch-based rollout: `eas channel:rollout` (interactive), ended by "Republish and revert" or "Revert". Only one branch per channel can be rolled out at a time. — [Rollouts](https://docs.expo.dev/eas-update/rollouts/)
- Rollback: `eas update:rollback` either re-publishes an earlier update or rolls back to the embedded update. "Publishing again after a rollback sends the new update to all clients." — [Expo docs: Rollbacks](https://docs.expo.dev/eas-update/rollbacks/)
- Republish "is similar to a Git reversion, where the correct commit is placed on top". — [EAS CLI](https://docs.expo.dev/eas-update/eas-cli/)
- `isEmergencyLaunch` is true when the app fell back to the embedded update after newer updates had run. `emergencyLaunchReason` describes the failure. — [Updates reference](https://docs.expo.dev/versions/latest/sdk/updates/)
- SDK 58.0.0 hardened launch: iOS and Android repair "ready" updates missing their launch asset instead of failing every cold start, register updates transactionally, and preserve the real emergency-launch reason. Unreleased (SDK 59): Android writes assets atomically after hash verification, fixing the "Buffer is smaller than the size stated in the file header" startup crash, and logs carry stable keys (`UpdatesLogMessageKey`). — [expo-updates CHANGELOG](https://github.com/expo/expo/blob/main/packages/expo-updates/CHANGELOG.md)
- `channel:pause` / `channel:resume` exist to stop updates being served on a channel. — [EAS CLI](https://docs.expo.dev/eas-update/eas-cli/)

### Inferences
- **Robes release recipe for a JS-only fix:**
  1. Merge it to `beta`.
  2. Sync to `main`.
  3. Run `eas update --channel production --environment production --message "<PR title>" --rollout-percentage=10`.
  4. Watch PostHog errors and sessions, plus `isEmergencyLaunch` captured as a PostHog property.
  5. Run `eas update:edit` to go to 50, then 100.
  6. If anything goes wrong, run `eas update:revert-update-rollout`, or `eas update:roll-back-to-embedded` when in doubt.
- Capture `Updates.updateId`, `Updates.channel`, `Updates.runtimeVersion`, `isEmergencyLaunch` and `emergencyLaunchReason` as PostHog super-properties, so crashes can be attributed per update.
- Since the order is "sync → workers → build", an OTA must also come **after** production (Vercel) has the API it needs. OTAs fit the same "production accepts old and new first" two-step rule.

### Gaps
- I did not find documented server-side automatic rollback on crash-rate thresholds in EAS. Rollback appears to be manual.

## 5. Code signing, assets, bundle size, Hermes

### Takeaway
End-to-end update signing exists, but it requires the EAS **Production or Enterprise plan**. Adding, rotating or removing a key needs a new runtime version (that is, a new build). Since SDK 58, bsdiff bundle patches are on by default and work against the embedded bundle, which cuts download size.

### Cited Findings
- Code signing:
  - Generate keys with `npx expo-updates codesigning:generate --key-output-directory ../keys --certificate-output-directory certs --certificate-validity-duration-years 10 --certificate-common-name "..."`.
  - Configure with `npx expo-updates codesigning:configure --certificate-input-directory certs --key-input-directory ../keys`, which adds `updates.codeSigningCertificate` and `codeSigningMetadata`.
  - Rebuild with a new runtime version.
  - Publish with `eas update --private-key-path ../keys/private-key.pem`. Signing happens locally.
  - "Binaries with expired certificates won't apply new updates." Rotating or removing the key requires a new runtime version.
  - Only available on the Production or Enterprise plans.
  - Source: [Expo docs: Code signing](https://docs.expo.dev/eas-update/code-signing/)
- `enableBsdiffPatchSupport` defaults to true. — [Updates reference](https://docs.expo.dev/versions/latest/sdk/updates/)
- Bsdiff fixes:
  - 58.0.1 applies bundle diffs against the embedded bundle (previously it fell back to a full download).
  - 58.0.6: iOS now honours `enableBsdiffPatchSupport: false`, which was previously ignored, and only applies a diff when the manifest has a launch-asset hash.
  - Source: [expo-updates CHANGELOG](https://github.com/expo/expo/blob/main/packages/expo-updates/CHANGELOG.md)
- Asset fixes:
  - 58.0.0: iOS serves embedded assets from the binary on first launch without copying them, reuses embedded assets with the same key instead of re-downloading them, adds `updates.excludeFromBackup` (iOS), and fixes blank images for `@1.5x`/`@4x` scale variants in release builds.
  - 58.0.11: fixes duplicate-scale `packagerHash`, which made updates re-download assets already in the binary.
  - Unreleased (SDK 59): adds an iOS privacy manifest declaring the EAS client ID and crash data sent with update requests.
  - Source: [CHANGELOG](https://github.com/expo/expo/blob/main/packages/expo-updates/CHANGELOG.md)

### Inferences
- Code signing is optional. HTTPS + EAS already protect transport. Signing defends against a compromised Expo account or CDN. Because enabling it later costs a rebuild, decide **before** the first OTA-capable App Store build. Robes already keeps signing keys outside git (Niall's deploy kit), so a `../keys/private-key.pem` held in that kit fits the existing model. CI publishing would then need the key as a CI secret.
- Because 58.0.6 and 58.0.11 fixed asset and diff bugs, pin `expo-updates` at ≥58.0.11 (`npx expo install` picks the SDK-compatible patch, ~58.0.24 per the docs).
- I found no Hermes-specific setup. `eas update` exports Hermes bytecode as part of `npx expo export` (my prior knowledge; not confirmed in a fetched page).
- The SDK 59 privacy-manifest addition suggests that on SDK 58 the App Store privacy manifest may not declare expo-updates' client-ID traffic. Check the privacy answers when adding expo-updates.

### Gaps
- No source confirmed bundle size limits or Hermes bytecode details for EAS Update in SDK 58.
- I did not check EAS Update pricing or MAU limits for Robes' plan.

## 6. CI integration and PR preview updates; recent SDK changes

### Takeaway
Expo's recommended CI is **EAS Workflows** (`.eas/workflows/*.yml`). The canonical "deploy to production" workflow fingerprints the project, looks for an existing build with that fingerprint, and either builds and submits or publishes an OTA. A one-job workflow publishes a preview update per git branch. For Robes, whose production iOS builds use local credentials and a private deploy kit with altool, the simplest fit is a GitHub Actions job (or a manual command) that runs `eas update` on `main` after the sync.

### Cited Findings
- Deploy-to-production workflow:
  - A `type: fingerprint` job feeds `type: get-build` jobs (`fingerprint_hash`, `profile: production`, `wait_for_in_progress: true`).
  - If no build exists, `type: build` + `type: submit` run.
  - If one exists, a `type: update` job runs with `channel: production`, `platform: ios`.
  - The workflow triggers on push to `main`.
  - Source: [EAS Workflows: deploy to production](https://docs.expo.dev/eas/workflows/examples/deploy-to-production/)
- Preview updates: on `push` to `branches: ['*']`, a job with `type: update`, `environment: development` and `params.branch: ${{ github.ref_name || 'test' }}`. Previews open in development builds or through QR codes on the Expo dashboard. — [EAS Workflows: publish preview update](https://docs.expo.dev/eas/workflows/examples/publish-preview-update/)
- Recent SDK changes relevant to updates:
  - SDK 55: `--environment` required.
  - SDK 56 (expo-updates 56.0.0): minimum iOS 16.4.
  - SDK 58: the launch-robustness, asset and bsdiff fixes above.
  - Unreleased (SDK 59): a structured log-key API, an Android stale-fingerprint fix, and SwiftPM support.
  - Sources: [Get started](https://docs.expo.dev/eas-update/getting-started/); [expo-updates CHANGELOG](https://github.com/expo/expo/blob/main/packages/expo-updates/CHANGELOG.md); [CHANGELOG sdk-56](https://github.com/expo/expo/blob/sdk-56/packages/expo-updates/CHANGELOG.md)
- SDK 58 general notes: RN 0.88, the Strict TypeScript API by default, and Android R8 by default. — [Expo SDK 58 changelog](https://expo.dev/changelog/sdk-58) (via search summary)
- One third-party report: after an SDK upgrade with `appVersion`, OTAs no longer reach older builds, and a new native build is required. This is expected behaviour. — [GitHub issue (third-party project)](https://github.com/S540d/Energy_Price_Germany/issues/542)

### Inferences
- **Robes CI proposal:**
  1. `.github/workflows/platform-eas-update.yml`, `workflow_dispatch` only at first. Its inputs are a message and a rollout %. It checks out `main`, runs `pnpm install` and `pnpm --filter @robes/tokens build` (the same as the `eas-build-post-install` hook, since `eas update` exports locally and needs built workspace packages), then `npx eas-cli update --channel production --environment production --platform ios --message ... --rollout-percentage ...` with `EXPO_TOKEN` in the GitHub `production` environment.
  2. A guard step that fails if native code changed since the build for the current `version`. Compare `npx @expo/fingerprint` output with a fingerprint saved at build time, for example committed alongside `contracts/<version>.json`.
  3. Later, branch previews to a dev build through the EAS Workflows preview example, once dev builds include expo-updates.
- Because the TestFlight build path (deploy kit, local credentials, altool) is outside EAS Workflows, the full "fingerprint → build or update" workflow does not drop in. It could if production moved to EAS-managed credentials and `eas submit`.
- Add an OTA section to `ios-release.md`. The order stays: sync → workers → (OTA **or** build). An OTA is valid only when the runtime version (= `app.json` `version`) equals a version already in TestFlight or the App Store, and no native diff exists.
- The first step to enable OTA is a **new native build** (for example 0.12.0) that includes expo-updates. Builds 0.11.0 and earlier can never receive updates.

### Gaps
- I did not fetch the EAS Workflows pricing or quota for update jobs, or the `expo/expo-github-action` docs for PR-comment previews.
- I did not research Apple App Review policy on OTA JS updates (guideline 3.3.1(b)/2.5.2: interpreted code may be updated only if it doesn't change the app's primary purpose). This needs a separate source check.
- I could not see the expo-updates changelog entries for 56.x/57.x feature additions in detail. The filtered changelog showed only the iOS 16.4 bump as breaking.
