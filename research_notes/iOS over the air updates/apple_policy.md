# Apple App Store policy on over-the-air (OTA) / code-push updates for React Native / Expo apps (as of 17 Dec 2026)

## 1. Exact current rule text (App Review Guidelines 2.5.2, DPLA 3.3.1(B)/(C)) and 2024–2026 changes

### Takeaway
Two Apple texts govern OTA. App Review Guideline 2.5.2 bans downloading or executing code "which introduces or changes features or functionality of the app". The Developer Program License Agreement (DPLA), now §3.3.1(B) (formerly §3.3.2), carves out an exception: downloaded *interpreted* code (JavaScript) is allowed if it doesn't change the app's primary purpose, doesn't bypass OS security, and doesn't create a storefront. The biggest change in 2026 is guideline **2.5.19** (16 Oct 2026). It bans hidden, dormant or undocumented features, and Apple's announcement explicitly frames "adding features or functionality that weren't included in the version of the app that was submitted to App Review" as removable conduct.

### Cited Findings
- **Guideline 2.5.2 (verbatim, App Review Guidelines page "Last Updated: October 16, 2026"):** "Apps should be self-contained in their bundles, and may not read or write data outside the designated container area, nor may they download, install, or execute code which introduces or changes features or functionality of the app, including other apps. Educational apps designed to teach, develop, or allow students to test executable code may, in limited circumstances, download code provided that such code is not used for other purposes. Such apps must make the source code provided by the app completely viewable and editable by the user." — [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- **Guideline 2.5.19 (verbatim, same page, 16 Oct 2026):** "Don't include any hidden, dormant, or undocumented features in your app; your app's functionality should be clear to end users and App Review. Attempting to hide undocumented features in your app binary, such as through code obfuscation or other methods, is grounds for removal of your app from the App Store and termination of your developer account." — [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- **Apple's news post on 2.5.19 (16 Oct 2026):** "This rule clarifies our longstanding prohibition on apps misrepresenting what they do during the App Review process and then changing after approval — for example, adding features or functionality that weren't included in the version of the app that was submitted to App Review. Apps found engaging in this conduct are subject to removal from the App Store and removal from the Apple Developer Program." The post's framing is about bait-and-switch (e.g. "nudification" revealed after approval), with "malicious actors — in some cases coordinated fraud operations". It does not mention remote code or OTA frameworks by name. — [Apple Developer News, "Strengthening App Review Guidelines against nonconsensual intimate imagery and bait-and-switch apps"](https://developer.apple.com/news/?id=vvzx6cul)
- **DPLA §3.3.1(B) "Executable Code" (verbatim, current online agreement, fetched 17 Dec 2026):** "Except as set forth in the next paragraph, an Application may not download or install executable code. Interpreted code may be downloaded to an Application but only so long as such code: (a) does not change the primary purpose of the Application by providing features or functionality that are inconsistent with the intended and advertised purpose of the Application (b) does not bypass signing, sandbox, or other security features of the OS; and (c) for Applications distributed on the App Store, does not create a store or storefront for other Applications." (The next paragraph is the learn-to-program exception: at most 80% of the screen may be executable code, a conspicuous indicator is required, no storefront, and the source must be fully viewable and editable.) — [Apple Developer Program License Agreement](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/)
- **DPLA §3.3.1(C) "Additional Features or Functionality" (verbatim, current):** "Without Apple's prior written approval or as permitted under Section 3.3.9(A) (In-App Purchase API), an Application may not provide, unlock or enable additional features or functionality through distribution mechanisms other than the App Store, Custom App Distribution or TestFlight." — [DPLA](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/)
- **The DPLA preamble to §3.3 covers TestFlight and Ad Hoc too:** "Any Application that will be submitted to the App Store, Custom App Distribution, or TestFlight, or that will be distributed through Ad Hoc distribution, must be developed in compliance with the Documentation and this Agreement, including the Program Requirements set forth below in this Section 3.3." — [DPLA](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/)
- **DPLA change dated 8 Oct 2025:** Apple's news post lists "Section 3.3.1(B): Updated requirements related to interpreted code" and gives no further detail. — [Apple Developer News, Oct 8 2025](https://developer.apple.com/news/?id=fnkpd51y)
- **Historical wording:** In 2015 the clause (then §3.3.2) allowed interpreted code only if it was run by WebKit/JavaScriptCore and did not change the primary purpose. In June 2017 it was loosened to allow downloaded interpreted code as long as it "doesn't completely change the app". — [The Register, 7 Jun 2017](https://www.theregister.com/2017/06/07/apple_relaxes_developer_rules/); [Lawinsider excerpt of 3.3.2](https://www.lawinsider.com/clause/executable-code/_1)
- **Expo's Oct 2026 article still cites "DPLA section 3.3.2"** for the "does not change the primary purpose" text. It notes that the current DPLA requires a developer sign-in and that it cites a publicly filed copy. — [Expo, "What is an over-the-air update" (published 1 Oct 2026, verified 12 Sep 2026)](https://expo.dev/articles/updates-and-rollouts/over-the-air-updates). Shorebird's FAQ cites the current numbering, "Section 3.3.1(B)". — [Shorebird FAQ](https://docs.shorebird.dev/code-push/faq/)
- **Other 2026 guideline revisions:** 6 Feb 2026 (random/anonymous chat placed under UGC), 8–9 Jun 2026 (stricter low-quality/spam rules in 4.3(b)), and 16 Oct 2026 (1.2 NCII, 2.5.19, Section 5, plus 2.3.14 creative assets and 3.1.1(a) link rules per secondary reporting). None of these change 2.5.2 itself. — [Mac Observer](https://www.macobserver.com/news/apple-app-review-guidelines-2026-changes-explained/); [MacRumors, 9 Jun 2026](https://macrumors.com/2026/06/09/app-store-guidelines-low-quality-apps/); [9to5Mac, 16 Oct 2026](https://9to5mac.com/2026/10/16/apples-new-app-store-rules-crack-down-on-ai-nudification-and-bait-and-switch-apps/?extended-comments=1)
- **Related metadata rules (current):** 2.3.1(a) says "All new features, functionality, and product changes must be described with specificity in the Notes for Review section of App Store Connect (generic descriptions will be rejected) and accessible for review." 2.3.12 says "Apps must clearly describe new features and product changes in their 'What's New' text." — [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)

### Inferences
- The operative test is functional rather than technical. Pushing a JS bundle is permitted by the DPLA. Using it to deliver features App Review never saw is what 2.5.2 and the new 2.5.19 target.
- The 8 Oct 2025 DPLA change appears to be mainly (1) renumbering from 3.3.2 to 3.3.1(B) and (2) narrowing the storefront condition to "Applications distributed on the App Store" (likely tied to EU alternative distribution). The current text no longer has the old WebKit/JavaScriptCore-only language. Apple published no changelog, so this is inferred by comparing the current text with older quoted versions.
- 2.5.19 raises the stakes. Before it, an OTA-delivered "new feature" was a grey-zone 2.5.2 issue. Now Apple's own announcement describes post-approval feature additions as grounds for app removal *and* developer-account termination. The intent is aimed at fraud, but the wording is broad.

### Gaps
- I couldn't retrieve the exact pre-Oct-2025 DPLA text from an Apple primary source (the dated PDFs were not retrievable), so the precise diff of the 8 Oct 2025 change is unconfirmed.
- I couldn't confirm whether 2.5.2 and 2.5.19 are on Apple's "Notarization Review Guidelines Only" list for EU alternative distribution.

## 2. What is allowed vs not allowed OTA

### Takeaway
Bug fixes, copy, styling/layout and asset changes to JavaScript the reviewed binary already runs are broadly accepted. The following are not allowed: new native code (also technically impossible OTA), new permissions/entitlements, SDK upgrades, changing the app's purpose, delivering unreviewed features, and anything that changes payment or IAP flows.

### Cited Findings
- Expo says EAS Update can change an app's "non-native pieces (such as JS, styling, and images)". It is not suitable for changes to native code or native dependencies, app permission changes, SDK version updates, or anything that "requires a new app binary version". — [Expo EAS Update FAQ](https://docs.expo.dev/eas-update/faq/)
- Expo: "One of the rules of Expo Update is that you need to follow the rules of the platforms and app stores you are building for". Following the guidelines "usually means changes to your app's behavior need to be reviewed." — [Expo EAS Update FAQ](https://docs.expo.dev/eas-update/faq/)
- Expo's 2026 article lists what is allowed: fixing JavaScript the reviewed app already runs (bug fixes, layout changes, copy, bundled assets). Not allowed: adding features or functionality the reviewer never saw, turning the app into something else, and native modules/permissions/SDK changes. It says an OTA update "does not replace store review of the binary." — [Expo article, Oct 2026](https://expo.dev/articles/updates-and-rollouts/over-the-air-updates)
- Bitrise (updated 13 Nov 2026) says Apple applies a functional test: "whether the update changes what the app fundamentally does". Allowed: bug fixes, performance, copy, assets, minor UI polish, content through existing features. Not allowed: payment/subscription flow changes and core-purpose changes. — [Bitrise](https://bitrise.io/blog/post/what-app-stores-allow-with-ota-updates-apple-and-google-policy-explained)
- **IAP:** Guideline 3.1.1 says "If you want to unlock features or functionality within your app ... you must use in-app purchase. Apps may not use their own mechanisms to unlock content or functionality." DPLA §3.3.1(C) bars enabling additional functionality through channels other than App Store/TestFlight. — [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/); [DPLA](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/)
- **Guideline 4.7.2:** apps "may not extend or expose native platform APIs or technologies to the software without prior permission from Apple." This rule is about hosted mini-apps, not your own JS, but it supports the principle that downloaded JS may only reach native APIs already in the reviewed binary. — [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- Shorebird's position (for Flutter code push, run through an interpreter on iOS): if updates don't change the app's purpose, it fits Apple's guidelines, and deliberately breaking the guidelines violates Shorebird's ToS. — [Shorebird FAQ](https://docs.shorebird.dev/code-push/faq/)

### Inferences
- A practical rule: if a change would need a line in "What's New" (2.3.12) or in Notes for Review (2.3.1(a)) as a new feature, it should ship in a reviewed binary. Things that can carry a generic "bug fixes and improvements" note are the safe OTA class.
- Feature flags are a grey area under 2.5.19. Shipping a feature in the binary but hidden from App Review, then turning it on later, matches "dormant ... features" closely. A flag that *disables* a reviewed feature (kill switch) is low-risk. A flag that *reveals* an unreviewed one is high-risk.

### Gaps
- Apple has published no list or official guidance of "OTA-safe" change types. The allowed/not-allowed lists above come from vendors (Expo, Bitrise, Shorebird), who all have a commercial interest in OTA.

## 3. Real-world enforcement cases and Apple's stance on Expo/EAS Update and CodePush

### Takeaway
Apple has never publicly endorsed or banned Expo Updates or CodePush. Major enforcement has targeted tools that swap *native* behaviour (Rollout.io and JSPatch in 2017) and apps that run *generated* code (Replit, Vibecode and Anything in 2026). React Native JS-bundle OTA has survived for years. Individual 2.5.2 rejections citing OTA SDKs do occur sporadically.

### Cited Findings
- **March 2017, Rollout.io/JSPatch:** Apple warned developers and rejected or removed apps, citing 2.5.2 and DPLA 3.3.2. Apple's message said the app "appears to contain code designed explicitly with the capability to change your app's behavior" and "has the potential to load private frameworks, private methods, and enable future feature changes." — [Michael Tsai blog, 8 Mar 2017](https://mjtsai.com/blog/2017/03/08/apple-rejecting-apps-that-use-rollout); [The Register, 9 Mar 2017](https://www.theregister.com/2017/03/09/apple_burns_bridge_for_hot_patching/)
- Commentary at the time (Nick Lockwood): "AFAICT, RN isn't affected." — [Michael Tsai blog](https://mjtsai.com/blog/2017/03/08/apple-rejecting-apps-that-use-rollout). Expo's CEO argued that React Native JS "will only call into a set of native calls that have been audited and reviewed at App Store submission time" (as quoted by Bitrise). — [Bitrise](https://bitrise.io/blog/post/what-app-stores-allow-with-ota-updates-apple-and-google-policy-explained)
- **Microsoft CodePush was retired 31 Mar 2025** along with App Center, and the GitHub repo is archived. — [react-native-code-push GitHub](https://github.com/Microsoft/react-native-code-push)
- **Sporadic OTA-SDK rejections:** GitHub issues and Expo forum threads report 2.5.2/3.3.2 rejections in which Apple asked developers to remove CodePush classes, or cited code "designed explicitly with the capability to change your app's behavior or functionality after App Review approval". — [react-native-code-push issue #1297](https://www.github.com/microsoft/react-native-code-push/issues/1297); [issue #982](https://www.github.com/microsoft/react-native-code-push/issues/982); Expo forum threads (e.g. [25851](https://forums.expo.dev/t/app-store-rejection-remote-code-updates-guideline-2-5-2/25851), [41956](https://forums.expo.dev/t/disabled-ota-with-updates-enabled-to-false-but-still-rejected-with-this-code-combined-with-a-remote-resource/41956)). These threads are older (roughly 2018–2020). The Expo forum now redirects to Discord, so I couldn't read their resolutions.
- **March 2026, vibe-coding apps:** Apple blocked updates to Replit and Vibecode under 2.5.2 unless they changed features. The reported compromises: Replit opens generated apps in an external browser instead of an in-app web view, and Vibecode stops generating software for Apple platforms. Apple said the policy "is not targeted specifically at vibe coding apps". When it finds a violation it "generally explains the issue and works with the developer toward compliance." Apple pointed MacRumors to 2.5.2 and to the DPLA's "does not change the primary purpose" clause. — [MacRumors, 18 Mar 2026](https://www.macrumors.com/2026/03/18/apple-blocks-updates-for-vibe-coding-apps/) (original reporting by The Information)
- An app called **Anything** was reportedly removed under 2.5.2 in March 2026. — [Bitrise](https://bitrise.io/blog/post/what-app-stores-allow-with-ota-updates-apple-and-google-policy-explained); [9to5Mac](https://9to5mac.com/2026/03/18/apple-pushing-back-on-vibe-coding-iphone-apps-developers-say/) (secondary)
- One third-party writeup describes 2.5.2 as interpreted unpredictably, even though Expo Updates has shipped for years. A Patch article notes there is no Apple certification of any OTA vendor. — search summaries of [patchrelease.com](https://patchrelease.com/blog/what-apple-allows-ota-updates) and [Monterail](https://www.monterail.com/blog/react-native-app-store) (vendor sources; low weight)

### Inferences
- The enforcement pattern is that Apple acts on *capability to change behaviour in unreviewed ways*: native swizzling, private APIs, running arbitrary or generated code, bait-and-switch. It does not act on the mere presence of expo-updates. For an ordinary consumer app pushing its own JS fixes, the practical rejection risk is low. The highest-risk scenario is a reviewer noticing that the live app differs materially from the reviewed one (e.g. via a user report or a later review), which can now draw 2.5.19 penalties.
- Enforcement is usually case-by-case negotiation (blocked updates, requests to change), not instant removal, per Apple's own statement in the vibe-coding case.

### Gaps
- I found no documented 2025–2026 case of an ordinary Expo/EAS Update app being rejected or removed solely for using EAS Update.
- I found no public Apple statement naming Expo or EAS Update.

## 4. Best-practice guidance: what to ship OTA vs in a store build

### Takeaway
Industry consensus: OTA for JS bug fixes, copy, styling, assets and small UI tweaks within existing features. A reviewed binary for new features, new screens or flows that change what the app does, native modules, permissions/entitlements, SDK upgrades, and any purchase/paywall change. Use runtime versioning, staged rollouts and rollback.

### Cited Findings
- Expo best practices: use OTA for JavaScript fixes and store releases for everything else; treat OTA updates as bound by the same guidelines; use feature flags to hide a broken feature while a native fix is reviewed; use staged rollouts and keep a rollback path; make sure each update targets the matching runtime version. — [Expo article, Oct 2026](https://expo.dev/articles/updates-and-rollouts/over-the-air-updates)
- Expo's "when to use" table excludes native code/dependencies, permission changes and SDK upgrades from OTA. — [Expo EAS Update FAQ](https://docs.expo.dev/eas-update/faq/)
- Bitrise's allowed list: bug fixes, performance, copy/text, assets, minor UI polish, content updates via existing features. Its not-allowed list: payment/subscription flows and core-purpose changes. — [Bitrise](https://bitrise.io/blog/post/what-app-stores-allow-with-ota-updates-apple-and-google-policy-explained)

### Inferences
- A workable house rule: "OTA if it fixes or polishes something App Review already saw; binary if it adds something App Review hasn't seen." Pair it with a regular binary cadence so new features go through review promptly. Faster review times make the "constant reviews" cost smaller than it seems.
- Kill-switch flags (turning a reviewed feature *off*) are defensible. Hidden-then-revealed flags conflict with 2.5.19.

### Gaps
- No Apple-authored best-practice document exists.

## 5. TestFlight and review of a binary that contains expo-updates (disclosure?)

### Takeaway
No Apple rule requires disclosing that an app contains an OTA updater. TestFlight builds are bound by the same DPLA §3.3 rules, and guideline 2.2 asks that "significant updates" to a beta be submitted to TestFlight App Review. That logically covers big changes pushed OTA to TestFlight testers.

### Cited Findings
- **Guideline 2.2 (verbatim):** "Any app submitted for beta distribution via TestFlight should be intended for public distribution and should comply with the App Review Guidelines ... Significant updates to your beta build should be submitted to TestFlight App Review before being distributed to your testers." — [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- The DPLA §3.3 program requirements (including §3.3.1(B)) apply to apps submitted to the App Store, Custom App Distribution, **TestFlight**, or Ad Hoc. — [DPLA](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/)
- 2.3.1(a) requires new features and functionality to be described "with specificity in the Notes for Review", and 2.5.19 requires functionality to be "clear to end users and App Review". — [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- Expo's FAQ does not describe any disclosure requirement for OTA. — [Expo EAS Update FAQ](https://docs.expo.dev/eas-update/faq/). Bitrise doesn't cover disclosure or TestFlight either. — [Bitrise](https://bitrise.io/blog/post/what-app-stores-allow-with-ota-updates-apple-and-google-policy-explained)

### Inferences
- Many teams don't mention expo-updates in review notes, and nothing requires it. What does matter is that every feature in the binary is visible and described at review time (2.3.1(a), 2.5.19). Mentioning in Review Notes that the app receives JS bug-fix updates via Expo is optional and low-cost. I found no evidence either way on whether it helps or hurts.
- Internal TestFlight testers (team members) skip Beta App Review entirely. External testers need the first build of a version reviewed. Pushing a major new feature OTA to external testers could conflict with 2.2's "significant updates" language. Bug-fix OTA to testers is routine.

### Gaps
- I found no authoritative source on whether App Review checks for, or comments on, embedded expo-updates during review.
- I didn't verify Apple's TestFlight documentation for the internal vs external tester review distinction in this session. It is based on general knowledge, so verify before relying on it.

## 6. EU DMA / alternative distribution (brief)

### Takeaway
This is marginal for an App Store app. The current DPLA limits the "no storefront" condition to App Store apps, and apps distributed through alternative EU marketplaces or web distribution go through Notarization review rather than full App Review. That doesn't create a practical OTA loophole for an App Store app.

### Cited Findings
- DPLA §3.3.1(B)(c): the storefront restriction now applies "for Applications distributed on the App Store". — [DPLA](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/)
- The guidelines intro: "In some markets and on certain platforms, developers can also distribute notarized apps from alternative app marketplaces and directly from their website," with a subset marked "Notarization Review Guidelines Only". — [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- 2.3.1(a) penalties now include "a block from installing via alternative distribution". — [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)

### Inferences
- EU alternative distribution doesn't free a US/UK-focused App Store app from the 2.5.2/3.3.1(B) limits. The interpreted-code conditions (a) and (b) apply to every distribution channel.

### Gaps
- I didn't confirm which specific guidelines apply under Notarization review.
