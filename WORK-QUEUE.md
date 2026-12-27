# Scan & Action — Work Queue

> **THIS IS THE ONLY BOARD.** Where any other file in this repository disagrees
> with it about what is open, **this file wins.** `docs/DASHBOARD_REDESIGN_PROGRESS.md`
> is frozen as of 2026-09-09 with a pointer back here, every other file in
> `docs/` is a dated snapshot, and `DEFERRED.md` has never existed.
>
> **REWRITTEN 2026-09-23 for a new stage (see THE STAGE).** Everything removed is
> in git: `git show 9751e8139e2acd844c3e32eee85fe4bf74716917:WORK-QUEUE.md`.
> Titles that the tree still cites are listed at the bottom, so no citation
> dead-ends.
>
> **CITE ITEMS BY QUOTED TITLE, NEVER BY LINE NUMBER.** Inside items, anchor code
> by a string you can grep, and prove it resolves to exactly one place.
>
> **THE RULE FOR THIS FILE.** A line asserting something about a system outside
> this repository (Play, Apple, Paddle, the database, Supabase, Resend, Google
> Cloud, Railway) carries the call that answers it, or does not assert it. A date
> is not a substitute. Where no programmatic call exists, name the system and the
> exact question, never a cached answer. Claims about this repository need no
> instrument: the reader can open the file.
>
> **BEFORE YOU END A REPORT: STANDING RULE 6.** The owner runs no manual tests
> on his phone. Never close with "install build N" or "check this setting on
> your iPhone". Read rule 6 under STANDING RULES at the bottom of this file
> first: it sits 2,800 lines down, and on 2026-10-13 a session that had just
> proved a change on the simulator, the emulator and the browser still ended
> its report by asking him to install the TestFlight build and check it.

## THE STAGE — design, then the Apple App Store

- **Set 2026-09-23 by the owner:** make the app's design and interfaces modern,
  then publish on the Apple App Store. Everything else is secondary.
- **Premise:** the app has zero Play downloads and no user besides the owner (his
  statement). A read-only reading the same day agreed: since 2026-08-01, zero
  uploads and zero sign-ins by members of any organisation outside his three,
  against 54 uploads in his own three over the same window (the control). The
  three: owner `d8b34ee3`, owner `5ce3e185`, review account `22d51116`.
  Instrument: from `apps/backend`, inside `SET TRANSACTION READ ONLY` with
  `SHOW transaction_read_only` asserted `on` first, count `Document.uploadedAt`
  and `auth.users.last_sign_in_at` on or after `2026-08-01`, joined through
  `Membership`, for organisations whose id starts with none of the three
  prefixes; then the same counts for the three, as the control.
- **The recovery track is dead. Do not resume it.** Its items left with it.
- **The privacy rules stand as engineering discipline** (the owner, same day).
- **Order:**
  1. The board rewrite (#239).
  2. **The Apple developer account is ready** (the owner, 2026-09-23). Everything
     left on the Apple track is engineering work: nothing on it is his to decide
     or pay for.
  3. Design step 1: **DONE 2026-09-23, ledger-first chosen.** See DECIDED below.
  4. **DONE 2026-09-28: the iOS platform and the CI → TestFlight pipeline.**
     Four PRs: #260 (`d7ac2519`, the platform and the workflow), #261
     (`dade606f`, a wrong signing fix), #262 (`27e9ac7a`, its revert), #263
     (`1428dd2c`, purpose strings and the privacy manifest). Build 1.0.0 (5)
     from run 36366768462 passed Apple processing, joined the internal group
     "Internal" automatically, and is installed on the owner's iPhone from
     TestFlight. Every later design commit is judged there. The pipeline's
     hardening (job isolation, pinned actions, pipefail) is the PR of
     2026-09-28 that records this line; see APPLE TRACK.
  5. **The build order**, ruled 2026-09-23 and not to be reshuffled by taste:
     1. the categorizer, with its backfill and its measurement (bar below);
     2. the summary endpoint;
     3. the ledger home (design step 4). **Precondition:** the duplicate
        re-evaluation has been WRITTEN, not only merged, and its dry run
        re-run plans 0 changes (see "Duplicates the rule engine never saw").
     Nothing visual is drawn until the "Other" share on his own receipts is a
     measured number rather than 43 of 47. **Measured 2026-09-23** (see "The
     categorizer is rebuilt" under Step 1). Design steps 2, 3 and 5 to 7 follow.
  6. Submission, once design steps 1 to 5 are done and every APPLE TRACK blocker
     is closed.

## NOW 2026-12-23 — In-App Purchase (route A): four PRs, backend first

Pro is sold in the iOS app through In-App Purchase (decided 2026-11-25, see
below), with our own StoreKit plugin in Swift beside `DocumentScannerPlugin.swift`
rather than a package. Four code PRs, squash-merged in this order:

1. **Backend: verify App Store transactions (#352): MERGED 2026-12-23**, squash
   `5a043855`. `GET /api/version` answers what is live. `APP_STORE` billing
   source, one workspace per Apple subscription, an enforced end date, and
   `POST /api/billing/apple/transaction`. Off until `APPLE_IAP_ENABLED` is
   `true` on the backend: until then the route answers 503 and writes nothing.
   Anchor: `apps/backend/src/services/billing/apple/`.
2. **Backend: App Store Server Notifications (#354): MERGED 2026-12-23**, squash
   `95744069`. `GET /api/version` answers what is live.
   Renewals, expiry, refunds and revocations at `POST /api/webhook/apple`, on
   the same switch. Its record of a refund (`AppStoreRefund`) outlives the
   workspace.
3. **iOS: the StoreKit bridge: IN PROGRESS (2026-12-27)**, used by no screen yet,
   and version 1.2. It also
   rewords the header comment of `apps/frontend/tests/iosFreeTier.test.tsx`:
   any merge that touches `apps/frontend/**` starts an iOS build, so that edit
   waits for a PR that spends one anyway.
4. **iOS: the paywall**, the legal texts, and the free-tier clamp lifted for
   builds that can sell Pro. It also handles `PurchaseIntent` (see "Purchases
   made outside the app" below). The privacy text says that Apple transaction ids
   and dates of refunded purchases are kept after account deletion.

PRs 1 and 2 touch no `apps/frontend/**` file and start no `ios-testflight.yml`
run. **The switch goes on after PR 2
is deployed and its notification addresses are entered in App Store Connect,
and before the first sandbox purchase; not before.**
**After launch, `APPLE_IAP_ENABLED` is not a pause switch:** turning it off
stops renewals and refunds too.

**Set by the owner, 2026-12-27.** Each line names where the current value is read.
- **The switch is ON in production.** Instrument: `POST /api/webhook/apple` with
  the body `{}`. It answers 400 `SIGNED_PAYLOAD_REQUIRED` when on and 503
  `APPLE_IAP_DISABLED` when off, and stores nothing either way.
- **The subscription group "Scan & Action Pro" holds both products,** monthly and
  yearly, at one level, at the prices of the public landing page. No offers, 174
  countries, Family Sharing off, billing grace period off. Read in App Store
  Connect › the app › Subscriptions.
- **Streamlined Purchasing is ON.** Apple refused to turn it off until a build
  with StoreKit is approved. Same page.
**CHECK 2027-01-06: met 2026-12-26.** PR 2 is merged, and `GET /api/version`
answered `95744069`.

**Open, found on the way:**
- **Purchases made outside the app name no workspace. Decide in PR 4.** With
  Streamlined Purchasing on, a customer can buy on the App Store without opening
  the app. That transaction carries no `appAccountToken`, so the backend refuses
  it (`no_account_token` in `bindTransaction.ts`) and the buyer has paid for
  nothing.
  - To decide: whether a transaction with no token, whose
    `originalTransactionId` no workspace holds, binds to the first workspace that
    posts it. The risk is a shared Apple ID: the first person to open the app
    gets the subscription.
  - If it binds, Apple's "Set App Account Token" call (App Store Server API) can
    write the workspace onto the subscription, so that later renewals name it.
    It needs an App Store Server API key on the backend.
  - **Turn Streamlined Purchasing off after 1.2 is approved.** Apple: "your
    latest approved binary must include the necessary StoreKit APIs", with a link
    to `PurchaseIntent` (App Store Connect Help, "Manage streamlined purchasing",
    read 2026-12-27). PR 3 does not contain it, so PR 4 must, or the setting
    stays locked after the approval.
  - Off does not close the case: the same page says offer codes and promo codes
    are not affected.

  **CHECK 2027-01-15.**
- **A transaction the backend refuses for good is never finished. Decide in PR 4.**
  The rule is to finish only after the backend accepted. An expired, refunded or
  replaced transaction gets a 422 that no retry changes, so the app posts it again
  at every launch, and each post counts toward the limit of 60 in 15 minutes
  (`appleTransactionLimiter`). To decide: whether the app also finishes on that
  422. A 403, a 409 and a 503 stay unfinished either way. **CHECK 2027-01-15.**
- **The Paid Apps Agreement must read Active before the first sandbox purchase.**
  Without it Apple returns an empty product list and no error (Apple, TN3186).
  Read in App Store Connect › Business › Agreements. This replaces the 2026-10-07
  ruling "no Paid Apps Agreement is needed", which was for version 1.
  **CHECK 2027-01-15.**
- **Guard the documented `prisma migrate deploy` step.** The header comments of
  `accountController.integration.test.ts` and `appleBilling.db.test.ts` give the
  command by hand, and it migrates whatever address it is handed. To do: one
  script that asks `localTestDatabaseUrl` in
  `apps/backend/src/testSupport/localTestDatabase.cjs` first, and the comments
  name the script. **CHECK 2027-01-15.**
- **Redact the real Supabase project ref from this file.** To do: write `<ref>`
  in both places (`grep -nE '[a-z]{20}\.supabase\.co' WORK-QUEUE.md`). It stays
  in the git history and in the public web bundle, so this is tidiness and not a
  secret being closed. **CHECK 2027-01-15.**
- **An `APP_STORE` row may be a sandbox purchase.** Since the switch went on, a
  TestFlight purchase stores a real row. Read `Subscription.environment` before
  counting customers or income: only `PRODUCTION` rows are paid.
- **A 401 "Invalid signature" on the Paddle webhook sends no Discord alert.**
  It leaves one `console.warn` (`Invalid signature received` in
  `webhookController.ts`), so a mismatched secret is silent until somebody reads
  the log. To do: one alert, rate limited, because anybody can post to a public
  address. **CHECK 2027-01-15.**
- **`scripts/backfillSubscriptions.ts` must not be run again once an App Store
  row exists.** It gives a Paddle row to every PRO workspace without an
  override, which would leave an App Store subscriber on PRO for good. To do:
  skip workspaces that hold an `APP_STORE` row, or delete the script; its one
  run is done. **CHECK 2027-01-15.**
- **Postgres in CI: DONE (2026-12-26, #357).**
  Before it, the App Store database tests (`appleBilling.db.test.ts` and
  `appleNotifications.db.test.ts`, both in
  `apps/backend/src/services/billing/apple/`) ran only locally; CI skipped them
  and stayed green. The task was to add a Postgres service to the
  backend job, keeping the job's name byte for byte. **DONE** by the PR that
  adds this line: the job starts Postgres 17, the major version production runs
  (`SHOW server_version`), applies the migrations, and runs both files and
  `accountController.integration.test.ts`, each on a database of its own.
- **Account deletion test guard: allowlist localhost only.** Opened 2026-12-26,
  in progress until this item ends in DONE.
  `apps/backend/src/controllers/accountController.integration.test.ts` empties
  every table of the database in `TEST_DATABASE_URL`, and its guard is a list of
  forbidden hosts that a direct `db.<ref>.supabase.co` address passes. To do: the
  rule the App Store database tests use (host `127.0.0.1` or `localhost`, no
  `host` parameter), in one helper that all three files share.

  **DONE** by the PR that adds this line: the rule is
  `apps/backend/src/testSupport/localTestDatabase.cjs`, used by all three files.

**Decided by the owner, 2026-12-23, for PR 2:**
- **Lapsed.** A lapsed App Store row may move to a second workspace when the same
  Apple subscription is bought there. Both must be true: the first workspace's
  row has lapsed, and the signed `appAccountToken` names the buyer's workspace.
  Otherwise the 409 stands.
- **A refund ends Pro only for the period it covers.** A `REFUND` or `REVOKE`
  ends Pro when the refunded transaction covers the current paid period. One for
  an older period is recorded, so that transaction never grants Pro again, and
  the current paid period stays active. `REFUND_REVERSED` works as before.
- **Refunded.** A refunded row may move the same way, but only for a transaction
  Apple signed after the refund. The refund is remembered by Apple's original
  transaction id, apart from the workspace, so a refunded transaction never
  grants Pro again, account deletion and a new sign-up included.
- **No `appAccountToken`.** A renewal or an offer redemption without one is
  accepted only for the workspace that already holds that subscription.
  Otherwise it is refused with an alert.

## NOW 2026-12-06 — Android Google sign-in fix (#350); versionCode 7 waits for it and for the SHA-1 reading

**#350 fixes the two causes recorded below under "NOW 2026-12-05", at the root,
Android only.**
- (a) `SocialLogin.initialize` gets the Apple block on iOS only
  (`nativeInitOptions` in `src/lib/socialAuth.ts`).
- (b) `MainActivity` implements `ModifiedMainActivityForSocialLoginPlugin`
  and forwards Google's authorization result (`onActivityResult`, the
  plugin's request-code range) to the plugin.

iOS init options are pinned equal to what iOS always sent. `/login` renders
pixel-identically on web, iOS and Android stubs (0 differing pixels; control
iOS vs web: 490,272). versionCode stays 7, 1.1.1.

**Emulator proof** (API 36, R8 release, throwaway key): "Continue with Google"
opens Google's add-account sheet (`MinuteMaidActivity`), and a dismissal is
silent. With (a) reintroduced alone: `apple.android.redirectUrl is null or
empty`. With (b) alone: `You CANNOT use scopes without modifying the main
activity`. Each shows "Sign-in did not complete". The R8 keep check reads
8/8.

**What the emulator cannot show:** a completed sign-in. That needs a real
Google account and an Android OAuth client whose SHA-1 is the certificate the
app was installed with.

**Supabase accepts the token's audience (public instrument, no console):**
`curl -sS -o /dev/null -w '%{redirect_url}'
'https://ujpdvjaxitgykrrsblfk.supabase.co/auth/v1/authorize?provider=google&redirect_to=https://www.scan-action.com/login'`
redirects with `client_id` equal to `GOOGLE_WEB_CLIENT_ID` in
`src/lib/googleClientIds.ts`. Control: `provider=github` answers 400.

On Android the plugin asks Credential Manager for a token for that web
client (`setServerClientId` / `GetSignInWithGoogleOption(webClientId)`), so
the token's `aud` is a client Supabase lists. The backend never sees Google
tokens; it trusts the Supabase session.

**The owner's reading before the versionCode 7 upload** (decision 2 of
2026-10-18, never recorded as done; read only, change nothing unless a value
differs):
1. Play Console › Test and release › App integrity › App signing: copy "App
   signing key certificate" SHA-1, all 20 bytes, and "Upload key certificate"
   SHA-1.
2. Google Cloud console, project `scan-and-action` (number 685415837332) ›
   APIs and Services › Credentials › OAuth 2.0 Client IDs: open each client
   of type Android. Package name must read `com.scanaction.app`.
   "Scan & Action Android Play" must hold the app-signing SHA-1 byte for byte.
   The second Android client must hold the upload SHA-1.
3. Same project › OAuth consent screen (Google Auth Platform › Audience):
   publishing status "In production". "Testing" admits listed test users
   only.

**If 2 differs or a client is missing**, the only console change is: Create
credentials › OAuth client ID › Application type "Android" › Package name
`com.scanaction.app` › SHA-1 = the Play app-signing value. No client id goes
into the app.

A Play-installed build is re-signed with the app-signing key, so that client
is the one that matters. The upload-key client matters only for a build
installed outside Play.

**Merge order:** this board PR first (board-only, no TestFlight run), then
#350. #350 touches `apps/frontend/**`, so its merge starts one
`ios-testflight.yml` run, which takes the next run number as its build number
(`gh run list --workflow=ios-testflight.yml --limit 1`). The iOS build in App
Review is not changed by it.

Then build and upload the versionCode 7 bundle as under "NOW 2026-12-05" (the
owner's step and its readings). **CHECK 2026-12-13:** #350 is merged and the
SHA-1 reading above is recorded here, or this line says why not.

## NOW 2026-12-05 — Android R8 (#348): versionCode 7, 1.1.1; Google sign-in on Android fails before R8

**PR #348 (Android only).** R8 on for the release build (`minifyEnabled true`,
`shrinkResources true`, `proguard-android-optimize.txt`), keep rules in
`apps/frontend/android/app/proguard-rules.pro`, resource keeps in
`res/raw/keep.xml`, versionCode 7, versionName 1.1.1. `android-build.yml`
now also builds the unsigned release APK and runs
`apps/frontend/scripts/check-r8-keeps.mjs`, which fails when a class named in
`capacitor.plugins.json` (or `MainActivity`, `MessageHandler`,
`PluginManager`) is renamed or removed in `mapping.txt`.
- **Measured on a local unsigned build of #348's tree:** DEX 15,188,628 bytes
  in two files before (Play's explorer read "15.2 MB" for bundle 6) and
  3,404,368 in one after; 62.3% of classes renamed; the eight `.so` files
  byte-identical and 16 KB aligned before and after.
- **Proof, API 36 emulator, throwaway signing key:** cold start, sign-in
  screen, EN/FR/AR, the Add-a-document sheet, camera permission and capture,
  the system file picker, both uploads reaching a local fixture mock, the
  `/auth/confirm` App Link cold and warm, and 0 `ClassNotFoundException` or
  `PluginLoadException` in logcat. Failing control: without the plugin keep
  rules R8 deletes the four `com.capacitorjs.plugins.*` classes, the camera
  reports "not implemented on android" and the App Link lands on `/login`.
- **Instrument after upload:** Play Console › App bundle explorer › bundle 7:
  "DEX code optimization", "Obfuscation", "Total uncompressed DEX".
- **Rule-5 fallback:** set `minifyEnabled` and `shrinkResources` to `false` in
  `apps/frontend/android/app/build.gradle`; nothing else depends on them.

**Google sign-in on Android fails with R8 on or off.** On the emulator,
identically on #348 and on `main`: `SocialLogin.initialize` rejects
"apple.android.redirectUrl is null or empty" (`nativePlugin` in
`apps/frontend/src/lib/socialAuth.ts` passes the iOS Apple config on every
platform), and with Apple left out, `login` rejects the `email`/`profile`
scopes because `MainActivity` does not implement
`ModifiedMainActivityForSocialLoginPlugin`. The button shows "Sign-in did
not complete". Both lines date from #258. A fix is its own PR: Android-only
config in `nativePlugin`, and either no scopes on Android or the activity
interface. Its full proof needs an Android OAuth client matching the Play
app-signing SHA-1 (Google Cloud › Credentials: the exact question is which
SHA-1s the Android client lists). **CHECK 2026-12-12: DONE 2026-12-06, the fix PR is #350 ("NOW 2026-12-06" above).** Was: the fix PR exists, or
this line says why not.

**Merge order:** this board PR first (board-only: no `ios-testflight.yml`
run), then #348. #348 touches `apps/frontend/**`, so its merge starts one
`ios-testflight.yml` run, which takes the next run number as its build
number (`gh run list --workflow=ios-testflight.yml --limit 1`). The iOS build
in App Review is not changed by it.

**The owner's step, after #348 merges and before any upload.** The same
procedure as bundle 6 ("CLOSED 2026-10-26 — the Play release", step 6), in
the main checkout only (its untracked `.env` gives the web bundle its
Supabase URL), on `main` after `git pull`: in `apps/frontend`, `npm run build`
then `npx cap sync android`; in `apps/frontend/android`, `.\gradlew.bat
bundleRelease`. The bundle is
`apps/frontend/android/app/build/outputs/bundle/release/app-release.aab`.
Readings before upload:
- Supabase host in the web bundle: `unzip -p app-release.aab
  'base/assets/public/assets/*.js' | grep -o '[a-z0-9]\{20\}\.supabase\.co'
  | sort -u | wc -l` prints 1, not 0.
- R8 ran: `unzip -l app-release.aab` lists one `base/dex/classes.dex` of
  about 3.4 MB and `BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map`.
- The version: `bundletool dump manifest --bundle app-release.aab` reads
  `android:versionCode="7"` and `android:versionName="1.1.1"`.
- Play, re-read on the day: App bundle explorer, every track and draft,
  shows no code 7 already used.

## NOW 2026-11-25 (later) — store pages for App Store Connect (#346)

**PR #346 (frontend only).** Two new public pages, for App Store Connect's
fields:
- Privacy Policy URL: `https://www.scan-action.com/privacy/app`
- Support URL: `https://www.scan-action.com/support/app`

Both show the iOS text on every platform, under a header with no links. Their
only links are the support address and `/privacy/app`, so no tap from them
reaches the web landing. `/privacy` and `/support` keep their web text.

The iOS texts of Terms, Privacy, Delete account and Refund no longer say that a
fee, an arrangement or a charge exists outside the app. The delete sheet's
warning (`deleteAccountOutsideAppWarning`) is kept by the owner's ruling. It
shows only when `/user/me` returns `hasActiveBilling`.

Anchor: `tests/iosNoPlanWording.test.tsx` (`IOS_HINTS`, `STORE_PAGES`,
controls D and E). Its merge starts one `ios-testflight.yml` run.

**Decided by the owner, 2026-11-25:** the build used is the first one that
carries #346.

**Merge order:** this board PR first (board-only: no `ios-testflight.yml`
run), then #346.

**The owner's steps, once #346 is merged and production serves it.**
Instrument: read the asset path from the HTML of `https://www.scan-action.com/`,
then grep that JS for `covers the Scan & Action app for iPhone and iPad`.
Verify by size and content-type: a stale asset path answers 200 with HTML.
1. App Store Connect › Privacy Policy URL: `https://www.scan-action.com/privacy/app`.
2. App Store Connect › the 1.1 version › Support URL, in every localization
   the version has: `https://www.scan-action.com/support/app`.
3. Attach build 42 once it reads `VALID` and `APP_STORE_ELIGIBLE`
   (`/iris/v1/builds?filter[app]=<appId>&include=preReleaseVersion`).

**CHECK 2026-11-28:** both fields read the new paths and build 42 is attached,
or this list says which step waits and why.

## NOW 2026-11-25 — iOS: no plan wording on any screen (#344); In-App Purchase is route A

**The state of the iOS submission** is read in App Store Connect, never here.
Instrument: `/iris/v1/reviewSubmissions/<id>` → `state`.

**Decided by the owner, 2026-11-25: route A.** Pro is offered in the iOS app
through In-App Purchase. This replaces "In-App Purchase is out of scope for
now" in "NOW 2026-11-07". Two rulings that bind the later PRs:
1. A sandbox purchase may grant Pro. It is stored with a sandbox flag and
   ends on Apple's signed expiry.
2. No second review account. At submission, the PRO override comes off the
   existing review account in one controlled write, on the owner's word, with
   a control proving that no other organisation changed. Not before.

**PR #344 (frontend only).** No iOS screen or toast names a plan, Pro, a
price, a subscription, billing or "unlimited", in en, fr or ar: the
multi-file toast, the delete sheet and the legal pages have iOS texts. The
web landing's Pro card says "Up to 200 scans every 24 hours". Anchor:
`tests/iosNoPlanWording.test.tsx`, which renders every route `App.tsx`
declares as the iOS app and fails when a declared route is not scanned. Its
merge starts one `ios-testflight.yml` run (paths `apps/frontend/**`).

**Merge order:** this board PR first (board-only: no `ios-testflight.yml`
run), then #344.

**Next on route A:** Apple transaction verification (backend), App Store
Server Notifications (backend), then StoreKit and the iOS paywall (frontend
and native). The iOS scan of #344 stays in force: the paywall extends its
allowed words, and "unlimited" stays banned.

## NOW 2026-11-07 — the iOS app on the free tier; then 1.1 to App Review

**Instruments for the iOS submission**, from the signed-in App Store Connect
page: `/iris/v1/reviewSubmissions/<id>` → `state`;
`/iris/v1/apps/<appId>/appStoreVersions` → `appStoreState`. What they answer is
not copied here.

**Decided by the owner, 2026-11-07.** The iOS app serves every workspace the
free tier and names no plan, no Pro and nothing to buy. In-App Purchase is
out of scope for now (**SUPERSEDED 2026-11-25: route A, see "NOW
2026-11-25"**). The web and the Android app keep their behaviour. The
code is PR #342, "iOS: hold the app to the free tier"; anchors:
`effectivePlan` in `apps/backend/src/services/entitlement/clientPlatform.ts`
and `isIOSApp` in `apps/frontend/src/native/shell.ts`. Its merge starts one
`ios-testflight.yml` run on the 1.1 train.

**The six 1.1 fixes noted on 2026-10-30, decided 2026-11-07:**
1. Toasts that nobody sees (`toast-container` in
   `apps/frontend/src/contexts/ToastContext.tsx`): **in #342**, every
   platform.
2. The Settings plan card while the plan loads (`const { plan = 'FREE' } =
   context;` in `SettingsScreen.tsx`): **not shown in the iOS app after
   #342**; the web and Android in a later PR.
3. The Pro card's description (`proActiveDesc` in `strings.ts`): **not shown
   in the iOS app after #342**; the web and Android in a later PR.
4. The upload limit message (`LIMIT_REACHED` in `uploadController.ts`):
   **in #342**, now `Scan limit reached (10 scans).`
5. The rail's refresh message (`planRefreshChecking` in `strings.ts`): **not
   reachable in the iOS app**; the web in a later PR.
6. The iPad window (`TARGETED_DEVICE_FAMILY = 1` in `project.pbxproj`):
   **after 1.1 is approved**, as its own version.

**The owner's steps, in this order, once #342 is merged and its build reads
`VALID` and `APP_STORE_ELIGIBLE`** (`/iris/v1/builds?filter[app]=<appId>&include=preReleaseVersion`):
1. **App Store Connect › the iOS version › Version: change 1.0 to 1.1**, then
   attach the new build. Builds 36 to 39 and the new one are on the 1.1
   train, so a 1.0 version cannot take them.
2. **App Store Connect › App Review Information › Notes:** say that the iOS
   app is free, with 10 scans per workspace, and offers nothing to buy.
3. Submit the version.
**CHECK 2026-11-12:** the version reads 1.1 with the new build attached, or
this list says which step waits and why.

**Play trader status, by February 2027 (the owner's date).** Play Console,
the developer account's trader status declaration: declared or not. **CHECK
2027-01-15.**

**Search Console, after #339.** The owner's step: Search Console › Sitemaps ›
add `https://www.scan-action.com/sitemap.xml`. **CHECK 2026-11-14:** the
sitemap reads "Success", and URL Inspection on `https://www.scan-action.com/`
reads "URL is on Google".

**Visibility readings, every Friday from 2026-11-13.** Recorded as read, not
interpreted:
- Play: the three public pages (`hl=en&gl=us`, `hl=ar&gl=ma`,
  `hl=fr&gl=ma`) show the three listing names (see "NOW 2026-10-29").
- Search Console › Performance, `www.scan-action.com`, last 7 days:
  impressions and clicks.
- The App Store page, once 1.1 is live.

## NOW 2026-10-29 — Play 1.1 is live; the listing is in Google's review; Apple 1.0 still waiting

**Play 1.1 (versionCode 6) is released.** The record is under "CLOSED
2026-10-26 — the Play release" below.

**The Play listing, three languages, in Google's review since 2026-10-29.**
Saved in Play Console at 13:35Z and sent for review by the owner the same day
at about 13:45Z ("Submit 5 changes for review" in Publishing overview).
Managed publishing is on, so nothing reaches the store until he presses
"Publish changes" after Google's approval. What was sent, counted by the
console's own counters (code points):
- **en-US**, the default and the only localization that existed before (the
  live Arabic and French store pages were Google's automatic translations):
  app name "Scan & Action: Receipt Scanner" (30/30), short description
  78/80, full description 2135/4000.
- **Arabic (ar), added:** "Scan & Action: ماسح الإيصالات" (29/30), short
  78/80, full 1754/4000. Category, screen and button names are the `ar:`
  block's own words in `apps/frontend/src/i18n/strings.ts`.
- **French (France, fr-FR), added:** "Scan & Action: Scan de reçus" (28/30),
  short 72/80, full 2551/4000, from the `fr:` block's words.
- Every claim in the three texts was checked against `main` with `git grep`
  (14 claims found; 3 planted false claims, Excel export, offline, mileage,
  not found). No price and no plan sentence is in any description.
- **Instrument:** Play Console › Publishing overview. "Changes not yet
  submitted for review" means the owner has not sent them; "In review" means
  Google has them; "Changes ready to publish" means approved and waiting for
  his press. After publishing, the public pages at `hl=en&gl=us`,
  `hl=ar&gl=ma` and `hl=fr&gl=ma` show the three names. **CHECK 2026-11-05**
  if Google has not answered by then.

**Apple 1.0: read 2026-10-29 12:38Z, still `WAITING_FOR_REVIEW`.** The
instruments of "NOW 2026-10-26": `reviewSubmissions` `lastUpdatedDate` still
`2026-10-17T21:05:54Z`; `appStoreVersions` lists 1.0 only, no 1.1 record;
build 35 `VALID`; Resolution Center 0 threads (control: the owner's two other
apps on the team read 1 each); case 103008624524 listed under "Your open
support cases" on developer.apple.com › Contact with no visible reply; nothing
from Apple in the mailbox. **CHECK 2026-10-31:** the same readings and the
case page. Never cancel and resubmit.

**Apple 1.1 metadata, queued until 1.0 leaves review:** subtitle "Receipt
Scanner & Expense Log" (29/30; the field is empty today) and keywords
`scan,tracker,invoice,bill,spending,budget,ledger,pdf,ocr,currency,dirham,arabic,french,bookkeeping`
(98 of 100; nothing in it repeats the name or the subtitle, as App Store
Connect's "Creating your product page" asks). Entered on the 1.1 App Store
version once one can be created; 1.0's metadata is not touched while it waits.

**Website search presence: PR #339.** `apps/frontend/public/robots.txt`,
`sitemap.xml` (the seven public routes), the landing head (title, description,
canonical, og and twitter tags about receipts and expenses, no model vendor),
each of the six other public pages setting its own title and canonical, and
`xml` added to the iOS web-bundle allowlist in `ios/ci/assemble.sh`. The cause
of the old answers (200 with the SPA's HTML for both files): the files did not
exist; Vercel's `/(.*)` catch-all runs only after the filesystem misses, as
`/manifest.webmanifest` proves. **After its merge, the owner's step:** Search
Console › Sitemaps › add `https://www.scan-action.com/sitemap.xml`. The merge
starts one `ios-testflight.yml` run under the 1.1 train. Noted, not changed:
`https://scan-action.com/` answers `307` to `www.`, a Vercel domain setting
(`308` is the permanent form); the canonical tag covers it either way.

**Play "DEX code optimization" notice, read 2026-10-28, Play's date February
2027.** **PR exists: #348 (2026-12-05), see "NOW 2026-12-05" above.** The production dashboard says "DEX code optimization is below our
threshold … Obfuscation (1%) … Fix by Feb 2027". The release build has
`minifyEnabled false` (`apps/frontend/android/app/build.gradle`,
`buildTypes.release`). The item, one native PR of its own, after the listing
review:
1. `minifyEnabled true` (R8), with `proguard-rules.pro` keeping what the
   Capacitor bridge reaches by reflection: `com.getcapacitor.**`, the
   `@CapacitorPlugin` classes of the plugins in `package.json`, and the
   WebView JavaScript interface.
2. versionCode 7 (6 is consumed), versionName 1.1.1 or as the owner decides.
3. Proof on the API 36 emulator before any upload: cold start, Google
   sign-in, one photo upload reaching the ledger, the `/auth/confirm` App
   Link, and `adb logcat` free of `ClassNotFoundException` and
   `NoSuchMethodError`.
4. Safe fallback: if the minified build fails any step, nothing ships and
   `minifyEnabled false` stays; Play's notice is a recommendation with a date,
   not a block. **CHECK 2026-12-15:** the PR exists, or this item is re-dated
   with the reason.
Also raised by Play on the same page, not acted on: "Your app uses deprecated
APIs or parameters for edge-to-edge" (release 6 (1.1)). Read Play's detail
page for the named APIs before changing anything.

## NOW 2026-10-26 — Apple 1.0 still waiting; iOS 1.1 bump, then Play

**Apple, read 2026-10-26 02:32Z.** Version 1.0, build 35, reads
`WAITING_FOR_REVIEW`; its review submission was last updated
2026-10-17T21:05:54Z and the version's History page shows no change after
"Waiting for Review", Oct 17 9:03 PM. Instrument: signed in to App Store
Connect, `fetch('/iris/v1/reviewSubmissions?filter%5Bapp%5D=6816574766')`
→ `state`, `lastUpdatedDate`; and the app › History page. Resolution Center
held 0 threads for this app (`/iris/v1/apps/6816574766/resolutionCenterThreads`;
control: the owner's other two apps on the team read 1 each). No agreement,
tax, age-rating, privacy or build item was open that day (Business page;
`ageRatingDeclaration`; `dataUsagePublishState`; the attached build reads
`APP_STORE_ELIGIBLE`). Re-read all of it; do not quote it.
- **The owner sent Apple a status question on 2026-10-26, case ID
  103008624524** (developer.apple.com › Contact › App Review › "Other App
  Review questions"). Expedited review does not apply: Apple reserves it for a
  critical bug fix or an event
  (developer.apple.com/help/app-review/after-submitting-for-review/request-expedited-review).
- **CHECKED 2026-10-29 12:38Z: unchanged.** The readings are in "NOW
  2026-10-29" above; the next check is 2026-10-31. Never cancel and resubmit
  to "bump" the queue: Apple's status page says a resubmission starts a new
  review.

**The owner's decisions, 2026-10-26:**
1. **The iOS marketing version moves to 1.1 in its own PR (#337), before
   #300 and #333.** Today every merge under `apps/frontend/**` uploads a
   TestFlight build under 1.0, and once 1.0 is approved such an upload is
   refused (ITMS-90062, see "Risk to settle at the verdict" below). After
   #337 the pipeline uploads under 1.1, a new TestFlight train; the 1.0 App
   Store version keeps build 35. This removes the reason Play merges waited
   for Apple's verdict: **they no longer wait for it.**
2. **Play frame 2 is `02-capture-alt.png`** ("Photograph a receipt, or add a
   photo or PDF"), from `store/play/1.1/` (#335).

**The merge order, ruled 2026-10-26 (supersedes the merge order of
2026-10-18 below):** one merge at a time; each code merge waits until the
`ios-testflight.yml` run it starts on `main` has finished.
1. The board PR that records this section. Board-only: no TestFlight run.
2. **#337, the 1.1 bump.** Then prove its run (below) before step 3.
3. **#300** (Android App Link). Wait for its TestFlight run.
4. **#333** (versionCode 6, versionName "1.1"), last, so the commit the
   owner builds the Play bundle from has everything under it. If #300 is
   not ready, #333 merges alone, as ruled on 2026-10-18.

**The proof that #337 did what it says, after it merges:**
- The run's "Export and upload to App Store Connect" step prints
  `Uploaded build <run number> (marketing version from the Xcode project)`.
  That line does not print the version, so it proves the upload, not 1.1.
- **1.1:** in App Store Connect, the build with that number:
  `fetch('/iris/v1/builds?filter%5Bapp%5D=6816574766&filter%5Bversion%5D=<run number>&include=preReleaseVersion')`
  → the included `preReleaseVersions` `version` reads `1.1`. Control: build
  35 through the same call reads `1.0.0` (read 2026-10-29 12:39Z; until then
  this line said `1.0`, a prediction nobody had read).
- **1.0 untouched:** `/iris/v1/apps/6816574766/appStoreVersions` → version
  `1.0` still reads `appStoreState` `WAITING_FOR_REVIEW` (or later, by
  Apple's hand), and `/iris/v1/appStoreVersions/<1.0 id>/build` → `version`
  still `35`.

## CLOSED 2026-10-26 — the Railway incident (2026-10-21) and the rotation

### The incident and the abuse check, 2026-10-22 to 10-23

**Railway's disclosure, 2026-10-21** (blog.railway.com "Security Disclosure:
Wednesday October 21st"): an attacker may have read decrypted environment
variables; deployments are paused platform-wide. The owner's email "Urgent:
Railway Security Disclosure - Rotate Credentials" is the general notice to all
customers, not a statement that this account was affected (the owner, 2026-10-22).

**The owner's decision, 2026-10-22:** wait for Railway deploys, then rotate
everything in one sitting with one deploy, database password last; revoke at
once on any sign of abuse.

**Railway variables, production service `scan-and-action`:** 18 on
2026-10-22 (the owner's reading of the Variables tab); the names are in the
private record (security hardening item 3). Re-ask Railway's Variables tab,
names only.

**Instruments used for the abuse check (re-run them, do not quote results):**
- Supabase logs: Logs Explorer (or the dashboard's `analytics/endpoints/logs.all`)
  over `edge_logs`, `supavisor_logs` (group by `metadata.peer_ip`, `user`,
  `local`), `postgres_logs`. The org is on the Free plan: about one rolling day
  of retention, so read the same day or lose it.
  The backend's own pooler signature is the stale sweep
  (`SWEEP_INTERVAL_MS` in `staleSweepService.ts`), one connection every 5 min
  from a Railway address (AS400940).
- Coverage limits of these logs: security hardening item 2, in the private
  record.
- Resend: dashboard › Logs and › Emails (the key is send-only, so the API cannot
  list them). Supabase Auth SMTP sends through Resend with a Resend key as the
  password; rotating the Resend key means updating Supabase › Auth › SMTP too.

**DONE 2026-10-22: the legacy HS256 shared-secret signing key is revoked**
(the owner's approval, same day). Not a Railway variable; a copy sat in the
untracked `apps/backend/.env` as `SUPABASE_JWT_SECRET`, and Supabase still
listed the key as "previously used" (still verifying tokens).
- Before: no code reads `SUPABASE_JWT_SECRET` (`git grep`); the backend checks
  tokens through `supabase.auth.getUser`, and `jsonwebtoken` only signs the
  Apple ES256 client secret; the live web bundle carries a publishable key
  and no legacy JWT; legacy JWT API keys were already disabled; 0 edge
  functions, 0 DB functions or triggers carrying a bearer or JWT; access
  tokens live 3600 s (`app.settings.jwt_exp`) and the last was issued
  2026-10-17T21:09Z under ES256.
- Revoked at 2026-10-22T03:27:57Z. Instrument: Management API
  `GET /v1/projects/<ref>/config/auth/signing-keys` reads HS256 `revoked`,
  ES256 `in_use`. JWKS lists only ES256 before and after (it never lists a
  shared secret), so JWKS cannot prove this; the signing-keys status can.
- After: `/api/version` 200 serving `main`; the stale sweep connected from
  Railway at 03:29:15Z; Auth health 200; drift probe run 39717286798
  `POLICY-OK`, its signup answered 422 at 03:31:22Z.
- The `SUPABASE_JWT_SECRET` line is gone from the local `apps/backend/.env`
  (never tracked).

**Daily read 2026-10-23 (window 2026-10-22T03:31Z to 2026-10-23T02:42Z). No sign of abuse.**
- Supabase supavisor: 785 lines, all as db user `postgres`.
  - 354 from one Railway address (RDAP "Railway", the backend), spread over the whole window.
  - 4 from the owner's machine's public IP (ipify) at 02:19:44 to 02:20:09Z. That was the session's read-only RLS catalog check.
  - 285 from 10.106.x with local=true (Supabase internal), and 142 with no IP.
- Supabase edge: 11 lines.
  - 03:31:13Z: health, `node`, publishable key, a Maroc Telecom address. The previous session's after-check.
  - 03:31:22Z and 12:43:30Z: signup 422, `node`, publishable key, Microsoft IPs. These are drift-probe runs 39717286798 (dispatch) and 39780691364 (schedule), both success.
  - The rest are `@supabase-infra/mgmt-api` from AWS IPs (Supabase internal). The last two used an HS256 `supabase_admin` JWT, issuer supabase, on `/admin/v1/network-bans/retrieve`. That was Supabase infra, triggered by the owner's dashboard load at 02:40Z.
  - No `sb_secret_` key and no service_role JWT on any of the 11 lines (every line inspected with values masked).
- Supabase postgres_logs: 11 lines of checkpoints. One "connection reset by peer" at 04:52:20Z beside a forced checkpoint.
- Resend: 0 sends since the last read; last send 5 days ago. The application log holds 3 GETs at 2026-10-22T02:21:19-20Z (`/api-keys`, `/domains`, `/emails`), all 401 "restricted to only send emails", key `scan-and-action-production`, UA `node`. They predate the window and match the previous session's `keymodel.js` (written 02:20).
- Gemini, project gen-lang-client-0493028299 (slot /u/2): 0 requests on all keys over the last 7 days. Control: the 90-day view peaks at 164 a day. October spend $3.46 of the $20 cap.
- Gmail: no alert from Railway, Supabase, Resend, Google Cloud or Paddle since the last read, and no Railway "impacted customer" email.
- Railway (status.railway.com, read 2026-10-23 ~02:25Z): builds and deploys running for all plans since 2026-10-22T23:22Z. The incident is still "Identified" and new signups are paused.
- **Done:** the rotation below (two deploys, not one: see why there).

### The rotation, 2026-10-23 to 2026-10-26

The secrets in the table below are replaced; the Paddle webhook secret was
rotated in its own sitting (done 2026-12-23). Two deploys, not one: the database
password reset cuts new connections for the running process, so it needed its
own redeploy right after it. No value, hash or partial key appears here.

**What was rotated, and how each was proven** (all times UTC):

| Secret | New | Live | Proof |
|---|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | secret key `railwaybackend_2026_10` (created 10-23 03:07Z) | deploy `3ab0dc14`, 10-24 22:08:00Z | backend calls in `edge_logs` attributed to the new key by prefix; signed file URL returned (signed with this key) |
| `GEMINI_API_KEY` | `railway_backend_2026_10b` (AI Studio, 10-23) | same deploy | one real scan COMPLETED at 22:08Z; per-key metrics show exactly its 2 calls |
| `RESEND_API_KEY` | `scan-and-action-production-2026-10` | same deploy | Resend "Last used"; Supabase Auth SMTP also moved to it: a recovery email at 23:57:26Z is attributed to the new key in Resend's per-key filter, the old key's filter as control |
| `APPLE_SIWA_PRIVATE_KEY`, `APPLE_SIWA_KEY_ID` | key `5V3JCX4V4S` (created 10-23, SIWA for `NQ23SMHXJV.com.scanaction.app`) | same deploy | Railway snapshot only. **Not proven end to end**: Apple answers `invalid_grant` before client auth, so a fake code proves nothing (controls showed it). The first real Apple-linked deletion logs `apple_revocation revoked` or `failed … invalid_client` |
| `DATABASE_URL`, `DIRECT_URL` (password) | dashboard reset 10-25 00:51:35Z | deploy `67d620bc`, live ~00:53:10Z | new password connected through both URLs before staging; old password refused through both after ("authentication failed"); stale sweep clean; **outage 0 s** (probe 297/299 200, the 2 refusals caused by the check's own global sign-out) |
| `DISCORD_ALERT_WEBHOOK_URL` | new webhook, same channel | same deploy | `?wait=true` test message, HTTP 200, created by the new webhook |

- Each deploy: Railway's `deploymentSnapshot` matches the variable store
  18/18 (compared in memory, yes/no only; control: the old deployment
  mismatched on exactly the rotated names), and `/api/version` equals `main`
  (`4d543d30`).
- A first SQL route for the password failed safely: `ALTER ROLE postgres` is
  refused (42501, "Only superuser"); the dashboard reset is the only route.

**What was deleted or revoked:**

| Old credential | When | Evidence it was unused first |
|---|---|---|
| Supabase legacy HS256 signing secret | 10-22 03:27:57Z | see above |
| Gemini "Gemini API Key" | 10-24 22:56:25Z | per-key metrics: 0 requests in 7 and 14 days; restorable from the Credentials "deleted" list for 30 days |
| Resend `scan-and-action-production` | 10-24 23:58–23:59:06Z | SMTP proven on the new key first; after-check email Delivered 23:59:15Z |
| Supabase secret `railwaybackend` | 10-25 ~00:05:18Z | `edge_logs`: 0 requests since the new key went live |
| Apple key `6FK6CRV5DJ` | 10-25 ~18:53:40Z | only consumer was the backend, already on `5V3JCX4V4S`; iOS sign-in is native (`socialAuth.ts:154`, Apple's public keys, no private key); deletion never blocks on revocation (`accountController.ts:60-71`). Keys page after: only `5V3JCX4V4S` |
| Supabase secret `default` (2026-03-22, never in Railway) | 10-26, by the owner between 01:56Z and 02:17Z (the session's click was blocked by its classifier). Keys page at 02:17:37Z: secret `railwaybackend_2026_10` only, publishable `default`, legacy keys disabled | `edge_logs` 2026-10-25 12:17Z to 10-26 01:53Z: 0 requests; local `.env` calls attributed to `railwaybackend_2026_10` (marker call at 01:49Z); no file, CI secret or workflow holds it. Gap: 10-25 00:05Z to ~12:00Z is past log retention (about 12–14 h on Free, not a day) |
| Railway CLI login on the owner's machine | 10-26 01:54:53Z | `railway whoami` → "Unauthorized"; every credential field in `~/.railway/config.json` null |

**After-check of the service-role path:** **pass**, 10-26 02:17:40–44Z, after the `default` deletion. Review account: `GET /documents/recent` 200; `GET /documents/<the 22:08 scan>` 200, REJECTED, signed file URL present. Sign-out scope proven: auth.sessions for the account 0 → 2 (two minted) → 1 after one `signOut({ scope: "local" })` → 0 after the second; a global sign-out would have read 0 after the first.

**What remains:**
- The old Discord webhook "Scan Action Alerts": deleted by the owner on
  2026-10-26 (his statement; Discord has no call this repository makes).
- Paddle webhook secret rotation: **done 2026-12-23.**
- Tidying outside this rotation: security hardening item 4, in the private
  record.
- The new Apple key's first real use (see the table).
- **The private record** (outside git, the owner's machine): the full
  incident record and the numbered security hardening items. The public
  board names an item by number only.

**Instruments, for the next incident:** per-key Supabase attribution from
`edge_logs` (apikey prefix mapped to a key name inside the dashboard page);
Resend's Emails "All API keys" filter (SMTP sends included); Gemini per-key
metrics in Google Cloud; Railway `deploymentSnapshot` vs the variable store;
`supabase-js` `signOut()` defaults to GLOBAL, so checks use `{ scope: 'local' }`.

## CLOSED 2026-10-26 — the Play release: 1.1, versionCode 6 (was NOW 2026-10-18)

**RELEASED 2026-10-26.** Folded in on 2026-10-29 from the owner's private
record of 2026-10-28; the plan below it is kept as written, with its steps
marked.
- Merges that day: #337 (`95b5f760`, 05:14 +01), #300 (`d9c42fe0`,
  05:45 +01), #333 (`72afe685`, 06:05 +01). The owner built the bundle after
  #333: versionCode 6, versionName 1.1.
- At about 09:10 +01 the owner pressed "Publish 7 changes" (managed
  publishing): production release 6 (1.1) at 100%, plus six listing changes:
  the icon `apps/frontend/assets/store/play-store-icon-512.png`; the feature
  graphic `store/play/1.1/feature-graphic-1024x500/feature-graphic.png`; the
  five phone screenshots `01-home`, `02-capture-alt`, `03-detail`,
  `04-queue`, `05-search` from `store/play/1.1/phone-1080x1920/`; both tablet
  slots emptied; and two phrases removed from the description ("in seconds",
  "accurately and instantly").
- Read 2026-10-28 02:17 to 02:25Z. Play Console › Production: "Active ·
  Latest release: 6 (1.1) · 178 countries / regions", "Released on Oct 26
  9:10 AM"; Production history: "5 (1.0) … Replaced on Oct 26, 2026, 9:10
  AM"; Publishing overview: "Last published on October 26, 2026", "Changes
  ready to publish" empty; Internal testing "Inactive · Draft release: 6
  (1.1)" (never rolled out) and Closed testing Alpha "4 (1.0)" unchanged. The
  public page (`play.google.com/store/apps/details?id=com.scanaction.app&hl=en_US&gl=US`,
  not signed in): "Updated on Oct 26, 2026", "What's new in 1.1", exactly
  five screenshots; each listing image fetched at `=s0` hashes byte for byte
  to its file at `main`, seven of seven (control: each live image mismatched
  ten other candidates, the old icon and the unchosen `02-capture.png` among
  them).
- Steps 7 to 9 below are done. The private record says nothing about steps
  4 (the SHA-1 byte comparison) and 5 (Test Lab); this file does not know
  whether they were done.
- Two notices Play raised on the production dashboard are open items under
  "NOW 2026-10-29".


**Apple is untouched by this track.** Version 1.0 is WAITING_FOR_REVIEW with
build 35 (recorded under "Submission" in APPLE TRACK). Nothing below changes
an iOS file. One thing still reaches iOS: see the merge gate in step 2.

**The Play Console reading, 2026-10-18, by the owner** (Play has no call this
repository can make; the question to re-ask before any upload is in step 6):
account "UnicornApps Studio", app `com.scanaction.app`; Production release
5 ("1.0") is live, with the old UI; version codes 1 to 5 are consumed. An
upload consumes its code permanently, drafts and discarded releases
included, so the next bundle is versionCode 6.

**The owner's decisions, 2026-10-18:**
1. versionName "1.1", versionCode 6. In PR #333.
2. The Play App Signing SHA-1 is compared IN FULL (all 20 bytes) with the
   Android OAuth client "Scan & Action Android Play" (begins `FD:F1:41:78`).
   The owner pastes the Play value (Play Console › Test and release › App
   integrity › App signing key certificate) and the client's value (Google
   Cloud console, project `scan-and-action` › Credentials). A prefix match is
   not a match.
3. A Google sign-in run in Firebase Test Lab before release, at zero cost.
4. The owner runs the signed `bundleRelease` himself. The session never
   touches `key.properties` or the keystore.

**The ordered Play plan.** One native change in flight at a time; nothing is
merged without the owner.
1. **This board PR merges first.** Board-only: `ios-testflight.yml` does not
   run (its paths are `apps/frontend/**` and itself).
2. **SUPERSEDED 2026-10-26: #333 no longer waits for Apple's verdict.** The
   wait existed because any merge under `apps/frontend/**`, an Android-only
   one included, starts `ios-testflight.yml` on `main`, which uploaded a
   TestFlight build of marketing version 1.0 while that version was in
   review. #337 moves the marketing version to 1.1 first; the order is in
   "NOW 2026-10-26" above.
3. **#300 (the Android App Link): REFRESHED and PROVEN 2026-10-18.**
   Deferred by the owner on 2026-10-12 "until before the Play release". Now
   at head `65f89380a19cc0d9867a69045298349bd27ea6cc`: `main` (`e82b2940`)
   merged into the branch, with no force-push, so the old head `fcf324ee`
   stays in its history. The tree is byte-identical to a rebase. Its first
   Gradle build in CI, "Android debug build (no signing, no secrets)", passed
   in run 39158299555. `https://www.scan-action.com/.well-known/assetlinks.json`
   answers 200 with `com.scanaction.app` and the Play app-signing SHA-256
   (`curl -sS` it). Emulator witnesses (API 36, a debug build of that tree
   with the real web bundle; commands and output in #300):
   - `pm get-app-links com.scanaction.app` reads `www.scan-action.com: 1024`
     (unverified; the debug key `85:E3:…` is not in assetlinks.json).
   - Unverified, the `/auth/confirm` link opens Chrome: the fallback, and
     today's behaviour.
   - With the host enabled for the app (`pm set-app-links-user-selection`,
     the state a verified Play install reaches on its own), the link
     cold-starts the app (`LaunchState: COLD`,
     `Activity: com.scanaction.app/.MainActivity`) on `/auth/confirm`.
   - Control: `/settings` on the same host resolves to Chrome alone
     (`pm query-activities`: 1 activity), and the app does not start.
   - **EXPIRY of the verified half:** `adb shell pm get-app-links
     com.scanaction.app` on a Play-installed build reads `verified`. That
     needs a Play install, which the board records as blocked on a Google
     account on the emulator.
   **One native change in flight** means one merge, and the TestFlight run it
   starts, at a time (#299 and #300, 2026-10-12). Two native PRs open side
   by side do not break it; two merges back to back would.
4. **The SHA-1 comparison (decision 2),** any time before step 7. Also
   compare the upload key's SHA-1 (same App integrity page, "Upload key
   certificate") with the second Android client.
5. **Firebase Test Lab (decision 3): ZERO COST ONLY.** Stop and name the
   amount if any screen asks for a billing account or a plan upgrade. Unknowns
   to settle before the run, none verified: whether Test Lab runs on the
   Spark plan with no billing account at today's quotas; whether Robo
   completes the Credential Manager sheet in this WebView app (documented
   only for standard widgets). **What it can prove:** Test Lab installs an
   APK it is given, never the Play-signed build, so a sign-in there proves the
   client of whatever key signed that APK (the upload key), not the Play
   client. The Play client is proven by step 4's byte comparison. A
   zero-cost run on the Play-signed build itself is Play's own pre-launch
   report, which runs on real devices when a bundle reaches a testing track
   (whether internal testing triggers it is unverified: read Play Console ›
   Release overview after the upload).
6. **The owner's `bundleRelease` (decision 4), with three readings before
   upload:**
   - **Build from the main checkout only.** The web bundle takes its
     Supabase URL from the untracked `.env` in that checkout; the tracked
     `.env.production` does not supply it. A bundle built in a clean clone
     carries no Supabase host and opens on a BLANK page ("supabaseUrl is
     required" in the WebView console), with every check green, including
     `android-build.yml`, whose APK is built exactly that way. Witnessed
     2026-10-18 on the API 36 emulator. Reading: `unzip -p
     app-release.aab 'base/assets/public/assets/*.js' | grep -o
     '[a-z0-9]\{20\}\.supabase\.co' | sort -u | wc -l` prints 1, not 0.
   - **The version:** `bundletool dump manifest --bundle app-release.aab`
     reads `android:versionCode="6"` and `android:versionName="1.1"`.
   - **Play, re-read on the day:** App bundle explorer, every track and
     draft, shows no code 6 already used.
7. **DONE 2026-10-26 as production release 6 (1.1) at 100%; the internal-testing draft of the same code was never rolled out.** **Upload to internal testing, then promote the same bundle to
   production.** The same code 6 travels; nothing is consumed twice.
8. **DONE 2026-10-26.** **In the same release, upload the listing icon**
   `apps/frontend/assets/store/play-store-icon-512.png` (the RELEASE-TIME
   STEP under "The icon and the splash"). Its parity with the launcher icons
   and with the iOS icon of build 35 is measured in #333: every pixel
   difference above 8/255 lies on the glyph's anti-aliased edge.
9. **The Play listing assets: made 2026-10-18, #335. DONE 2026-10-26: uploaded and published with release 6, both tablet slots emptied.** The
   live listing is stale (the owner's reading, 2026-10-18: the old icon, an
   old feature graphic with a device, and pre-restyle screenshots). #335 adds
   `store/play/1.1/`: five phone screenshots at 1080 x 1920 in direction C,
   with the App Store set's order and captions, captured on the Android
   emulator with the App Store set's invented October fixtures; and a
   1024 x 500 feature graphic with no device. `store/` is outside
   `apps/frontend/**`, so merging #335 starts no TestFlight run.
   - **Frame 2: DECIDED 2026-10-26 by the owner, `02-capture-alt.png`,**
     "Photograph a receipt, or add a photo or PDF". The Android sheet reads
     "Take photo" and "Choose file". `SCANNER_PLATFORMS` is `['ios']`
     (`apps/frontend/src/native/documentScanner.ts`), so the approved
     "Scan a receipt, or add a photo or PDF" names a control Android does
     not show.
   - Uploaded by the owner in Play Console › Store presence › Main store
     listing, in the same release as the listing icon (step 8). The question
     to ask on the same page: do the 7-inch and 10-inch tablet slots still
     hold shots of the pre-redesign UI? If they do, remove them in the same
     update; this set is phone only. Data safety: re-read against what 1.1
   collects ("App Privacy details (Apple) and Data Safety (Play)").

**The production backend serves `main`** (2026-10-18T19:30:55Z):
`curl -sS https://scan-and-action-production.up.railway.app/api/version`
answered 200 `{"commit":"e82b29404f65b5286db60f8c12da99894ac0b4c7"}`, which is
`main` (#334).

**The merge order of 2026-10-18 is SUPERSEDED by the one ruled 2026-10-26
("NOW 2026-10-26" above):** board PR, then #337 (iOS 1.1), then #300, then
#333, each code merge after the previous one's `ios-testflight.yml` run has
finished. #335 (assets) is merged (`4d543d30`). Play merges do not wait for
Apple's verdict on 1.0.

**Risk to settle at the verdict, not verified for this account (closed by
#337 once it merges, by the owner's choice of 2026-10-26):** once
Apple approves 1.0, App Store Connect refuses new builds of an approved
marketing version (ITMS-90062, "must contain a higher version than that of
the previously approved version"). `ios-testflight.yml` uploads under the
Xcode project's marketing version ("Uploaded build 35 (marketing version from
the Xcode project)", run 39066913751). So after approval the TestFlight run
that #300 and #333 each start may fail at upload and turn `main` red, though
nothing ships from it. Instrument: the upload step of the first such run.
The owner chose on 2026-10-26: bump the iOS marketing version to 1.1 first,
in its own PR (#337).

**Risks found 2026-10-18, none caused by #333, each the owner's to rank:**
- **The new UI needs Android System WebView 88 or later.** On the API 30
  emulator image (WebView 83.0.4103.106), Login draws a light lower half,
  grey pill fills, and "Show" cut at the right edge; the WebView reports
  `CSS.supports('selector(:where(a))')` false, `inset-inline-start` false,
  and flex `gap` ignored. The same APK is clean on API 36. A device that
  installs from Play normally updates its WebView through Play. A guard
  (read the WebView version natively and say "update Android System
  WebView") would be its own native PR, after this release.
- **A light flash between the splash and the app on API 30:** about 27
  screencaps (around 4 s on the emulator) of `#F2F3F8` before the dark
  Login draws. Cosmetic.
- **The status bar is a light band over the dark app** on both emulators,
  with white icons nearly invisible in places. Cosmetic.

## NOW 2026-09-25 — the ~2 s wait is fixed; next, Detail then Search, from zero

**The owner could not judge the redesign (#246) on his iPhone: Home and Queue
sat on their skeletons.** Measured from his signed-in browser against
production, every authenticated route answered in 1.75 to 2.5 s to first byte,
whatever it returned. Detail and numbers under "Every authenticated request
cost 1.75 to 2.5 s" in the DESIGN TRACK, Step 3 inputs. **Ruled order, not to
be reshuffled:**

1. **The perf PR** (#247): the per-token auth context cache and
   request timeouts, with the screens naming a timeout instead of showing grey
   blocks. Code only.
   **DONE:** merged as #247 (`1d569e9`).
2. **The region move.** **DONE 2026-09-25, by the owner:** the backend runs in
   **EU West (Amsterdam, `europe-west4`)**, one replica; `us-east4` was removed.
   Nothing else changed.
   - **The database** is Supabase in **AWS eu-west-1 (Ireland)**, reached
     through the Supavisor pooler: runtime `DATABASE_URL` on port 6543
     (transaction mode, `pgbouncer=true`), `DIRECT_URL` on the same pooler,
     port 5432 (session mode). This is read from `apps/backend/.env`, the local
     copy: Railway's own variables are dashboard-only.
   - **The measured effect:** the Railway edge-to-backend leg fell from ~130 ms
     to 55 to 64 ms, and a database query from the backend from ~280 ms to
     ~80 ms. Numbers are under "Every authenticated request cost 1.75 to 2.5 s"
     (DESIGN TRACK, Step 3 inputs).
3. **The owner judged #246 on his iPhone, 2026-09-25, at `81a2b6d`.**
   - **Approved:** Home, Queue, Activity, Settings and the tab bar.
   - **NOT approved:** Search and the receipt Detail screen, especially Detail's
     top part above the receipt image. His words: they "do not reach the level
     of a product people pay for", are "complicated and disorganised", their
     "design is not modern", and they "look as if they belong to another app".
   - #246 gives those two screens the shared surfaces only. Its diff leaves
     their structure and copy as in production.
4. **#246 merges** with that recorded.
5. **The Detail PR: DONE.** Approved by the owner on his iPhone at
   `8dbda49` on 2026-09-25 ("simple and good"), merged as #248 (`cc8b0c9`).
6. **Next: three redesigns, each in its own PR and its own judgement on the
   owner's phone.**
   - **Search**, planned under step 6.
   - **Home**, rejected by the owner on 2026-09-25 although approved at #245
     (step 4).
   - **Login**, rejected by the owner on 2026-09-25 (step 5).
   - **ORDER RULED by the owner on 2026-09-25: Search, then Login, then
     Home.** Each is its own PR.
     1. **Search first. DONE:** approved by the owner on his iPhone on
        2026-09-26, with his real data, at `4796d30`: September 2026 read
        USD 2,989.92 from 5 receipts, as the ledger does; "Pizza" read
        USD 750.00 from 1 receipt, its copies under "Found, not counted".
        One defect he found there (every uncounted row wore the Other tile)
        was fixed in the same PR at `1032852`, proven by tests that fail on
        `4796d30`. The backend route went first as #251 (`7e3172e`), so the
        new screen never reached a backend without it; the screen merged as
        #250 (`4c6772a`). Board item (f) closed with it (Step 1 inputs).
     2. **Login second. DONE:** approved by the owner on his iPhone on
        2026-09-26 and merged inside #255 (see "The visual language, Login,
        the landing" below). #254, the first Login redraw, was closed into
        #255, which carried its commit.
     3. **Home last.** The owner gives his reasons first. **Home is not to be
        started before he has.** They are still not recorded (2026-09-26).
        Home now wears the approved visual language (#255); that is a restyle,
        not the redraw this item waits for, so its EXPIRY is not met.

**The visual language, Login, the landing, Detail without the tab bar and the
Queue card: APPROVED and MERGED 2026-09-26.** The owner judged all of them on
his iPhone at the #256 preview (head `1868ea5`), in Arabic and English.
- **#255, merged as `402ae72`:** the HorizonX "Trading Dashboard" kit's visual
  language across the app (`styles/tokens.css`, `components/ui/`): dark page
  `#0F1014`, accent `#3563F0` under white text, pill tab bar with the scan
  button at its centre, 96 px web rail. Login redrawn in a new anatomy (the
  brand in the accent card, a Sign in / Create account switch, pill fields),
  with #254's behaviour and tests. Detail draws no tab bar on a pushed screen
  and its Approve / Reject bar sits above the safe area. The Queue card is the
  receipt as Detail shows it (merchant, ledger amount, the receipt's date, one
  status). A document never wears the Other tile: the backend's fallback
  "Other" is read as no category (`wornCategory` in `lib/documentCategory.ts`).
- **#256, merged as `5836fba`:** the public landing rebuilt on the structure of
  HorizonX's "Vantro" landing (read from its public preview; nothing
  downloaded), in the app's language, dark first, en / fr / ar. Its mockups
  are the app's own screens labelled as an example; the price is written once
  each; no dash in any landing string (`landingCopyDashes.test.ts`).
- **No raw kit file is in the repository.** The decoded kit and the harness
  live in `D:\RAGHAD JAD\horizonx-kits\`, outside it.
- **Neither PR touched the backend:** `git rev-parse <sha>:apps/backend` gives
  the same tree id before #255 and after #256.

**NEXT, ruled 2026-09-26: the iOS platform and the CI → TestFlight pipeline
(THE STAGE, item 4).** Every remaining design step is now blocked on it or
judged around it: the native scanner and the reading state (DESIGN TRACK
step 3), the icon and splash (step 5), the store screenshots (step 7), and
submission itself. Everything the owner has judged so far ran as a web page
in Safari, which cannot show a native camera, a splash screen or the App
Store's review build. Home waits on the owner's reasons whatever comes next,
so it cannot be the next thing started. **The one input is the owner's:** an
App Store Connect API key (Issuer ID, Key ID and the `.p8` file), created
signed in to his Apple account, then stored as Actions secrets. No Apple
credential is configured today; ask `gh secret list`. **EXPIRY (met
2026-09-28):** a CI run on `main` uploads a build that installs from
TestFlight on his iPhone. Build 1.0.0 (5) did; THE STAGE item 4 has the PRs.

**Error copy that blames the connection when the connection is fine: OPEN on
three screens (recorded 2026-09-26).** Search showed "Connection interrupted"
for a `404` from a backend without its route. #250 fixed Search only:
`lib/requestErrors.ts` tells no response (a rejected fetch or a timeout) from
a status, and only the first says "connection". The same mislabel remains on:
- **Home:** `title={locked ? s.accountLockedTitle : s.connectionError}` in
  `LedgerScreen.tsx`. Every failure, a `500` or a `401` included, is titled
  "Connection interrupted".
- **Queue:** `s.queueFetchError` in `ReviewQueueScreen.tsx`. The title is
  neutral, but the message tells the user to check the connection for every
  failure.
- **Overview:** `setError(s.dashboardConnectionError)` and the same
  `s.connectionError` title in `DashboardScreen.tsx`. When both of its calls
  fail, for any reason, it says it could not connect.
- **Not affected:** Detail (a timeout alone mentions the connection).
- **The fix is Search's:** the service throws `HttpStatusError` or
  `NetworkError` through `fetchOrNetworkError`; the screen asks
  `isConnectionFailure`. Home's belongs to the Home redesign; Queue and
  Overview can go in any small PR.
- **EXPIRY:** no screen says "connection" for a response that arrived.

**Prisma `relationJoins`: REJECTED 2026-09-25.** It cut the review, detail and
ledger reads from 4 statements to 1, but it is a preview feature (since 5.7.0,
still preview on the installed 6.19.2). Enabling it makes `join` the default
for EVERY top-level relation query in the backend: eleven call sites,
`exportCsv`, the ask path and billing's `resolveBillingOrg` among them, not
only the three it was meant for.
- **The evidence it is equivalent covers today's rows only.** Responses were
  byte-identical, and `ledgerReconcile.ts` found 0 mismatches over 161
  documents in 42 months.
- **Nested arrays have no guaranteed order** under either strategy, and facts
  are read with `find` by key.
- **The region move removes most of its value.** Four statements at ~20 ms is
  80 ms.
- **If the three reads still matter after the move,** write them as raw SQL
  rather than flip a global flag.

## DECIDED 2026-09-23 — ledger-first

**The owner chose ledger-first** after running all three direction prototypes
on his iPhone in one sitting. Capture-first and inbox-first are **decided
against, not deferred**: do not reopen them as runners-up.

**Why, in his words as relayed:** it is the only one of the three that gives a
reason to open the app without a receipt in hand; it is closest to what he
reached for when he showed the visual level he wants; and it makes the product
read as a money product rather than a scanning utility, which changes what it
can be priced as later. He chose it knowing it carries the biggest backend bill
of the three.

**What would reopen it, and nothing else:** the categorizer failing its bar (see
the build order) on his own receipts after a real rebuild. A screen full of
"Other" is not an argument for another structure; it is the bar unmet.

**The prototypes are spent.** They were the instrument for this decision and
are not inputs to the build. They stay as private claude.ai pages (titles
"Scan & Action Capture", "Scan & Action Ledger", "Scan & Action Inbox"; find
them with the Artifact tool's `list`); their links are not recorded here.

**Four facts read from the code on 2026-09-23, which set the build order:**
1. **A rebuilt categorizer reaches no existing document.** `categorizeAndSave`
   in `persistence.ts` returns early when a `category` fact exists and runs
   only inside a persist. Of 386 documents, 47 carry a category. Without a
   backfill, a rebuild changes nothing on screen.
2. **The by-category answer is wrong in the ask path too.** `group_expenses` in
   `queryExecutor.ts` joins on `cat."key" = 'EXPENSE_CATEGORY'`, which nothing
   writes; the categorizer writes `category`. That makes **eight** wrong reads
   in the old summary paths, not seven.
3. **The per-currency rule already exists.** `sum_expenses` groups
   `TOTAL_AMOUNT` by `currency` and returns `isMixedCurrency`. The prototype
   drew what the code does; it did not invent the rule. It holds for the home
   screen at any number of currencies: per currency, never summed, the currency
   carrying the most spend as the figure and the rest as subordinate lines.
   Conversion, if ever wanted, is a separate reporting-currency feature.
4. **The current home has no money in it.** `dashboardStatsService` counts
   documents by `processedAt`. The ledger home needs an endpoint that does not
   exist.

**The categorizer commit: what it must prove before it can be merged.**
- The category comes from the extractor, as a fixed enum in the existing Gemini
  call, stored as the `category` fact with its source; the keyword matcher stays
  only as the fallback when the model returns nothing.
- A paced backfill script classifies stored `rawText` for **his own
  organisations and the review account only** (CONSTRAINT), and may overwrite
  an existing `category` fact.
- A measurement script prints, for a labelled set of at least 40 of his own
  receipts in both scripts (labelled from the text, spot-checked by him), the
  set's size, the accuracy, and the "Other" share.
- On the nine prototype receipts, the grocery receipt and the Arabic bakery come
  out Food.
- Existing tests and the extraction-shape tests are green.
- The merge replaces "43 of 47" on this board with the measured figure. DONE in
  the categorizer PR; the figure and its caveats are under "The categorizer is
  rebuilt" in the DESIGN TRACK.

**Amended 2026-09-23, from reading the set the measurement would run on.** His
organisations hold 154 documents with text; 144 carry an amount. Read for
labelling, they are mostly stock receipt images and templates, and they
repeat: one supermarket receipt is there ten times, one "Shop Name" template
twelve. Labelled, they give 101 receipts (43 templates, forms and screenshots
skipped), which dedupe to **53 distinct receipts**. **Only two documents carry
Arabic, and neither is a receipt** (an invoice template and a subscriptions
dashboard). So the bar's "at least 40 in both scripts" cannot be met on what
exists: the Latin side is measured on 53 distinct receipts, and **the Arabic
side is not covered by this set**; the measurement says so rather than
pretending. The labels are `scripts/categorizerLabels.json` (id prefix →
label only; no merchant or amount in the repository).

**The summary endpoint commit, second, after the backfill has run:** built
fresh (month, by category, by currency, key `category`), the three dead paths
deleted and `group_expenses` fixed or removed, proved by exact totals against a
hand-computed fixture. Its status rule: count COMPLETED and NEEDS_REVIEW rows
that carry an amount, exclude REJECTED, and exclude a flagged duplicate until
he keeps it.

## CLOSED 2026-09-23 — subscriptions: zero subscribers, nobody is charged

The owner settled it: **there are zero subscribers, and nobody is being charged
anything.** The three `Subscription` rows (`source PADDLE`, `status ACTIVE`, all
created 2026-06, none recording a `currentPeriodEnd`) are **dead data**. This
file once called them "paying customers". That was a reading of our own table,
never of anyone being charged. **Do not send the owner to a dashboard about
them.**

**One trap, for whoever cleans them up.** Two of the rows sit in the owner's
own organisations, `d8b34ee3` and `5ce3e185`, and those organisations are PRO
only through them:
- `planOverride` is null on both (read 2026-09-23).
- `derivePlan` gives PRO while any source is ACTIVE.

So a cleanup that recomputes the plan (anything through
`applyEntitlementChange`) drops both to FREE, which caps his own accounts at the
free scan limit in `uploadController.ts`. Set `planOverride = PRO` on both
first, or leave the rows alone.

## CONSTRAINT — other people's rows never become design material

**Nothing from an organisation outside the owner's three (`d8b34ee3`,
`5ce3e185`, `22d51116`) becomes prototype content, demo data, a test fixture or
a store screenshot.**

- **The June accounts came from the closed test.** 22 accounts outside his
  organisations were created in 2026-06 (read 2026-09-23: `auth.users.created_at`
  by month, through `Membership`). This file recorded that test's testers as 25
  people from a Fiverr seller who created their own in-app accounts.
- What their documents show is unknown, and the empty ones were never read.
- The March accounts fall under the same rule, because the database cannot say
  whose they are.
- **Use the owner's own receipts, or synthetic ones.**

## APPLE TRACK

### Done in code, never run on iOS

- **In-app account deletion.** `DELETE /api/account` is served by
  `AccountController.deleteAccount` and opened from `DeleteAccountModal.tsx`,
  and there is a public `/delete-account` page. Apple 5.1.1(v): *"If your app
  supports account creation, you must also offer account deletion within the
  app."*
- **The native no-sell gate.** `isNativePlatform` in `native/shell.ts` is
  `Capacitor.isNativePlatform()`, which is true on iOS as on Android.
- **There has never been an iOS build.** `apps/frontend/ios` does not exist, and
  `@capacitor/ios` is not in `apps/frontend/package.json`, while
  `@capacitor/android` is. So the old line "account deletion works on iOS too"
  was never observed. **Verify both on the first TestFlight build.** For
  deletion, delete a throwaway account in-app, then run the query in "Orphaned
  app rows": its count must not grow.
- **The Apple developer account is ready** (the owner, 2026-09-23). Nothing on
  this track is his to decide or pay for; what remains is engineering work.

### Facts corrected 2026-09-23, each with what was read

- **A Mac is not required to build, sign or ship.**
  - The repository is public (`gh api repos/{owner}/{repo} --jq .visibility`).
  - GitHub's runner reference
    (docs.github.com/en/actions/reference/runners/github-hosted-runners), read
    2026-09-23: *"Use of the standard GitHub-hosted runners is free and unlimited
    on public repositories."* `macos-latest`, `macos-14`, `macos-15` and
    `macos-26` are on that list.
  - The plan: build, sign with an App Store Connect API key, and upload to
    TestFlight in CI, at $0. TestFlight puts each build on the owner's iPhone.
  - **What CI cannot give** is Safari's Web Inspector attached to the app on the
    phone. If iOS-only rendering bugs appear, that is when a Mac earns its price.
  - Two conditions:
    - Signing material lives only in Actions secrets and is never echoed,
      because this repository's logs are public.
    - If the repository ever goes private, the quoted sentence stops applying.
- **Version 1 needs no in-app purchase.**
  - Apple 3.1.3(f), read 2026-09-23 at
    developer.apple.com/app-store/review/guidelines: *"Free apps acting as a
    stand-alone companion to a paid web based tool (i.e. VoIP, Cloud Storage,
    Email Services, Web Hosting) do not need to use in-app purchase, provided
    there is no purchasing inside the app, or calls to action for purchase
    outside of the app."*
  - That condition is the native INVARIANT below, already enforced in code.
  - **The named risk is 3.1.3(b)**, on the same page: *"Apps that operate across
    multiple platforms may allow users to access content, subscriptions, or
    features they have acquired in your app on other platforms or your web site
    … provided those items are also available as in-app purchases within the
    app."* A reviewer who reads the app under (b) rather than (f) will ask for
    IAP, so the review notes must argue (f).
  - **RULED 2026-10-07: no Paid Apps Agreement is needed to submit version 1.**
    Apple (App Store Connect Help, "Sign and update agreements", read
    2026-10-07): *"To sell your apps on the App Store or offer In-App
    Purchases, the Account Holder must sign the Paid Apps Agreement."* Version
    1 does neither: it is free on the store, and the app holds no purchase
    code (`grep` for StoreKit, SKProduct, RevenueCat and in-app-purchase over
    `apps/frontend/src`, `ios/App/App` and `package.json`: no match);
    `PaywallModal.tsx` returns early under `isNativePlatform()`. The Free Apps
    Agreement reads Active, Aug 27, 2026 to Aug 27, 2027 (Business ›
    Agreements, 2026-10-07). The banner there ("To offer apps or other in-app
    purchases, you must update your legal entity information prior to signing
    the Paid Apps Agreement") is a prerequisite of the Paid agreement, not of
    submission. **It becomes required the day IAP is added** (3.1.3(b), or the
    deferred RevenueCat item); then: the legal entity update, then the Paid
    Apps Agreement with its tax forms and a bank account, all the owner's.
    **EXPIRY:** IAP enters the plan. **EXPIRED 2026-11-25:** see "NOW 2026-12-23".
- **ATT is moot for the product, not for the binary.** App Tracking
  Transparency was on this list only for ads, and ads left the plan on
  2026-09-23. But `Info.plist` carries `NSUserTrackingUsageDescription` since
  #263, because `@capgo/capacitor-social-login` links the Facebook SDK by
  default and Apple's scan reads the linked code. Removing it is a submission
  blocker below.

### Blockers this file never had

- [x] **The iOS platform and the TestFlight pipeline: DONE 2026-09-28.** Build
  1.0.0 (5) is installed on the owner's iPhone from TestFlight. What it took,
  each with what was read:
  - **The repository:** `apps/frontend/ios` is the Capacitor 8 SPM template
    (#260 = `d7ac2519`). `.github/workflows/ios-testflight.yml` archives,
    signs and uploads on `macos-26` (Apple: uploads must be "built with Xcode
    26 or later" since 2026-04-28), on push to main touching `apps/frontend/**`
    or the workflow file, and on manual dispatch, never on pull_request.
  - **Signing:** API-key automatic signing, no certificate or profile in
    secrets. Secrets `ASC_ISSUER_ID`, `ASC_KEY_ID`, `ASC_KEY_P8` live in the
    GitHub Environment `testflight`, restricted to deployments from `main`
    (`gh api repos/{owner}/{repo}/environments/testflight` shows the policy,
    `gh secret list --env testflight` the names). The key has the Admin role.
    - **RULED 2026-10-07: Admin is required in practice; App Manager is not
      enough, whatever Apple's roles table says.** Apple's table
      (developer.apple.com/support/roles, parsed from the raw HTML) checks
      "Create and revoke distribution certificates" and "Create and delete
      distribution provisioning profiles" for App Manager, so a team key with
      that role was created (Users and Access › Integrations › App Store
      Connect API › Team Keys; the dialog offers roles only, no separate
      Certificates, Identifiers & Profiles grant), its secrets swapped into
      the `testflight` environment, and one run dispatched: **37616885844**.
      The assembly, the certificate sweep (GET /v1/certificates answered, 1
      certificate listed) and the archive (development signing) all passed;
      the export failed in 11 s with `error: exportArchive Cloud signing
      permission error` and `No signing certificate "iOS Distribution"
      found`, four times. No build was uploaded (run number 18 is a gap in
      the build numbers). The Admin key's secrets were restored from the
      owner's stored `.p8`, and the rollback was proven by run
      **37620796106**: assemble, sweep, archive, export and upload all green,
      build 19 uploaded. The App Manager key (ID 2B2D78FJD4) is to be
      revoked by the owner; its `.p8` was shredded the same hour, so no one
      holds its private key. So cloud-managed
      App Store signing through `-allowProvisioningUpdates` needs Admin, and
      the exposure of that key is bounded by the pipeline instead: the
      environment deploys from `main` only, the key exists on one runner
      for the archive and export only, and the project it signs is the
      commit (#287), never the artifact.
    - **The rollback assumption that was wrong:** "keep the old key's
      values available" is not something GitHub offers (secrets are
      write-only). The rollback worked because the Admin `.p8` still existed
      at `D:\keys\`. ~~Before any future key swap, confirm the outgoing key's
      `.p8` is on disk~~ (superseded below).
    - **RULED 2026-10-09 by the owner: no `.p8` is kept on any machine. The
      rollback for a key swap is a NEW key**, generated free in Users and
      Access › Integrations › Team Keys, its three secrets set in the
      `testflight` environment, the old key revoked. A plain-text Admin key
      on disk is the whole Apple team for anyone who reaches the machine,
      and this PC is to be sold.
      - **Read 2026-10-09:** Team Keys, Active (2): `ZZG9KP5UBK` "Scan
        Action CI", Admin, last used Oct 9, 2026, and `62PF9JC44N` "KnowFlow
        CI", Admin (the other product on the same team); Revoked (1):
        `2B2D78FJD4` (App Manager), Oct 7, 2026. Secrets `ASC_KEY_ID` and
        `ASC_KEY_P8` last set 2026-10-07T12:24:44Z
        (`gh api repos/{owner}/{repo}/environments/testflight/secrets`).
      - **The pipeline needs no local file:** `ios-testflight.yml` takes the
        key only from `secrets.ASC_KEY_P8`, writes it to
        `$RUNNER_TEMP/asc` on the GitHub-hosted runner (`macos-26`, job
        API `runner_name` "GitHub Actions 1000011040") and deletes it at the
        end; no path on this PC appears in it. Run **37912863180** (push of
        #294) logged `ASC_KEY_P8: ***`, archived, exported and uploaded
        **build 21**.
      - **The file is gone, and was already gone:** a name scan of
        2,579,348 files (`C:\Users`, `D:\`, `C:\ProgramData`,
        `C:\Windows\Temp`, both `$Recycle.Bin`) found no
        `AuthKey_ZZG9KP5UBK.p8` and no `AuthKey_62PF9JC44N.p8`. Both were
        deleted by hand after the KnowFlow session reported them
        (2026-10-08), not through the Recycle Bin, so an
        overwrite-before-delete was no longer possible. `git log --all
        --diff-filter=A --name-only` holds no `.p8`, `.p12`, `.pfx`, `.jks`
        or keystore. The disk is one NVMe SSD (Crucial P3) with TRIM on
        (`fsutil behavior query DisableDeleteNotify` = 0), so deleted
        blocks are normally discarded, but no tool can prove that from
        software.
      - **What closes it for the sale:** a full wipe before the PC leaves
        (Windows "Reset this PC › Remove everything" with drive cleaning,
        or the SSD maker's sanitize). That covers every key file listed in
        the PR recording this, not just this one. Rotating `ZZG9KP5UBK` to a
        new key is the fallback if the PC leaves without a wipe.
  - **The archive signs for DEVELOPMENT and the export re-signs for the App
    Store.** Run 36355312731 (2026-09-27): "Your team has no devices from
    which to generate a provisioning profile". #261 forced `Apple Distribution`
    on the target; run 36355938894: "App has conflicting provisioning
    settings. App is automatically signed for development, but a conflicting
    code signing identity Apple Distribution has been manually specified".
    #262 reverted it; `iosPlatform.test.ts` forbids the override.
  - **Recorded facts about the owner's Apple account, both load-bearing, do
    not remove:** **CORRECTED 2026-10-01:** there is no single Development
    certificate. A hosted runner keeps no private key, so every run's
    automatic signing creates a new one, all named "Created via API", and
    Apple caps them at ten. Run 13 (36789875056, the scanner merge, 2026-09-30
    23:15Z) failed its archive with "Your account has reached the maximum
    number of certificates" and "No profiles for 'com.scanaction.app'", 45
    minutes after run 12 had succeeded and made the tenth. Read through the
    ASC API with the owner's local Admin key (2026-10-01): 10 DEVELOPMENT
    certificates expiring 2027-09-27 to 2027-09-30, 0 profiles (Xcode-managed
    profiles are not listed), one app and one bundle id on the team
    (`com.scanaction.app`; KnowFlow is not on it). The owner approved
    revoking all ten; done through the API, count 0 after; revocation does
    not touch builds already on TestFlight, which Apple re-signs at upload.
    **The durable fix** (the PR recording this): the signing job, after the
    key is placed, deletes every DEVELOPMENT certificate named "Created via
    API" that is older than six hours (age read from expirationDate minus one
    year, since Apple gives no created date and names every API-made
    certificate the same), so a certificate that a run in progress on this
    team may be using is never touched, whichever project the run belongs
    to. Cost: the cap returns only if more than ten runs start within six
    hours across the team. No certificate or .p12 becomes a secret. The sweep
    warns and continues on an API failure; the archive is what fails a run.
    Instrument for the state: `GET /v1/certificates` with a JWT from the key.
    **The sweep's first execution is the run after this PR merges;** the
    `testflight` environment deploys from `main` only, so no pull request can
    run it. Devices holds the owner's iPhone, "Abo Jad iPhone", iPhone 15,
    identifier `00008120-00060CC93A72201E`, registered 2026/09/28; the
    development profile cannot exist without it. The Distribution certificate,
    the App Store profile and the development profile for `com.scanaction.app`
    are what the console shows; read it there, this file does not track them.
  - **Purpose strings:** build 4 (run 36357884582) was rejected in processing,
    ITMS-90683, missing `NSPhotoLibraryUsageDescription`. #263 added the five
    keys every linked plugin can reach (camera, photo library read and add,
    microphone, tracking) in `Info.plist`, localized in `en`, `fr`, `ar`
    `InfoPlist.strings`, and the app's `PrivacyInfo.xcprivacy` (UserDefaults,
    `CA92.1`, for the social login plugin that ships no manifest). The test
    derives the keys from the plugin sources. Build 5 passed processing.
  - **Build numbers:** `CFBundleVersion` = the workflow run number (6 is
    next); `CFBundleShortVersionString` = `MARKETING_VERSION` 1.0.0 in the
    Xcode project, changed only by PR. `manageAppVersionAndBuildNumber` on.
  - **Builds are App Store eligible since 2026-10-17 (#330, `19f1ac2d`).**
    Until then `ExportOptions.plist` set `testFlightInternalTestingOnly`, so
    builds 5 to 34 "cannot be distributed via external TestFlight or the App
    Store" (`buildAudienceType INTERNAL_ONLY`). #330 removed the key and the
    stale comment tying it to the token-revocation item (closed 2026-09-30,
    #272); `iosPlatform.test.ts` pins the key absent and lints the plist on
    the Linux runner; `ios/ci/assemble-mutations.sh` is unchanged (two
    `<true/>` remain for its flip; its `export-options` case refused the
    tampered plist on the PR, run 39059804615). The first eligible build is
    35; its record is under "App Store Connect, version 1.0" below.
  - **Automatic distribution works:** build 5 joined the internal group
    "Internal" on processing with nobody clicking (the owner, 2026-09-28).
  - **HARDENED 2026-10-07 (#287, `f67d46c2`): the signing job archives the
    commit, not the artifact.** Found by a read-only review from the KnowFlow
    repository (its docs/store/STORE_PATH.md, section 8.5): job `testflight`
    archived the project job `web` produced after `npm ci` and `cap sync`, as
    received, with the key on the runner; a package script in `web` could
    have written a Run Script build phase, a manifest, a source or
    ExportOptions.plist. No evidence any did. Now `testflight` checks the
    commit out (git only, no token persisted), downloads the artifact outside
    the workspace, and `ios/ci/assemble.sh` decides what it contributes before
    the key exists: every tracked file under ios/ byte-identical or the job
    fails naming it; the web bundle through an allowlist of inert types, no
    symlink, no hidden file (Xcode copies the `public` folder reference
    verbatim); the generated capacitor.config.json and config.xml equal to
    `ios/ci/expected`; the five plugin packages fetched from the registry at
    the lockfile's tarballs and verified against its sha512, patched, the
    social-login manifest from the committed hook output, and the artifact's
    copies compared. `ios-audit.yml` proves it on every PR with no secret:
    the fixtures against a real sync, the untouched assembly on macOS, and
    `ios/ci/assemble-mutations.sh` on Linux: 1 untouched assembled, 12
    tampered artifacts refused before any archive (run 37607035376). First
    run on main: 37612042008, build 17, assemble step 5 of 15, key placed at
    step 11, archive and upload green. The KnowFlow claim that this team
    also hosts KnowFlow is not supported by the console: Apps lists one app.
  - **Hardened 2026-09-28 (the PR recording this):** two jobs, the Admin key
    never on a runner that has run npm (`web` builds and syncs with no
    environment secret and hands an artifact to `testflight`, which has no
    checkout, no setup-node, no npm and runs only xcodebuild); every action
    pinned to a full commit SHA with the release as a comment, moved only by
    Dependabot PRs (`.github/dependabot.yml`); `set -eu -o pipefail` with the
    output filter wrapped, so a failing xcodebuild fails its step. Three
    describes in `iosPlatform.test.ts` pin each rule; all failed against the
    previous workflow.
  - **What runs while the key exists (the owner's objection, 2026-09-28,
    upheld):** Swift packages are resolved and fetched, and their manifests
    evaluated, in a step BEFORE the key is written; then, still without the
    key, every fetched `Package.swift` is scanned and the job fails if any
    declares a build tool plugin or a macro (none does; audited 2026-09-28
    across capacitor-swift-pm, ion-ios-camera, facebook-ios-sdk,
    GoogleSignIn-iOS, AppAuth-iOS, GTMAppAuth, gtm-session-fetcher, Alamofire
    and the five Capacitor plugins); the archive runs with
    `-disableAutomaticPackageResolution -onlyUsePackageVersionsFromResolvedFile`
    and never `-skipPackagePluginValidation` or `-skipMacroValidation`. A
    manifest is Swift code SwiftPM runs under `sandbox-exec` with
    `(deny default) (allow file-read*)` and no network (`Sandbox.swift`,
    swiftlang/swift-package-manager): it can read what the runner user can
    and leak only through its own output, so it runs while there is nothing
    to read. Residual: a manifest that misses SwiftPM's cache is re-run
    during the archive, sandboxed; the archive step prints the count of
    manifest cache files touched (0 expected).
  - **Fixed versions: DONE 2026-09-30 (the PR recording this).**
    `ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved`
    is committed: eleven pins, taken from artifact
    `package-resolved-5454f465...` of run 36693536724 (build 11), sha256
    `3a4d8dc1...24a20`, byte-identical to build 10's artifact (run
    36644629023), and its eleven identities are the eleven checkouts that
    run's signing job listed. The signing job's resolve step carries
    `-onlyUsePackageVersionsFromResolvedFile` and a `cmp` proving the file
    left the step unchanged; `ios-audit.yml` runs the same strict resolution
    on a pull request before its build. **Its `paths` are the iOS project,
    `capacitor.config.ts`, `patches/`, `package.json` and the lock file only
    (read 2026-10-04): a pull request that changes web code alone runs no
    simulator smoke test, and nothing on the PR says so. Dispatch it by hand
    on such a branch: `gh workflow run ios-audit.yml --ref <branch>`, then
    `gh run list --workflow=ios-audit.yml --branch <branch>`.** **When a plugin change moves the
    package graph,** the audit fails, resolves again without the flag and
    prints the new file in its log: commit that. An upstream release can no
    longer move the build without a commit here.
  - **Still tag-pinned, deliberately:** `ci.yml` and
    `password-policy-drift.yml`; they hold no Apple secret, and editing
    `ci.yml` risks every merge, so they are a separate change.
  - **A failed run touches nothing:** main, Railway and Vercel are unaffected;
    a failed upload consumes no build number. Retry with "Run workflow"; fix
    by PR.
- [x] **Placeholder text that 2.1(a) forbids is reachable today. CLOSED
  2026-09-30 by #271 (4951b2c2, TestFlight build 10).** The overview's two
  `dataComingSoon` sites became `overviewChartEmpty` and `overviewStatusEmpty`
  (copy that says what the widget will show and what starts it, en/fr/ar); the
  key is deleted from all three catalogues and `settingsLegalPanel.test.tsx`
  asserts it stays gone. The served production bundle carries the phrase only
  inside the inlined commit message (`VITE_VERCEL_GIT_COMMIT_MESSAGE`), which no
  screen renders. `ProfileScreen.tsx`'s `moreSettingsSoon` is unrouted and
  untouched (design step 5). Apple 2.1(a):
  *"placeholder text, empty websites, and other temporary content should be
  scrubbed before submission."*
  - `SettingsScreen.tsx`: **CLOSED by the design rollout PR (2026-09-25).** The
    "System information / Coming soon" panel and its seven strings
    (`comingSoon`, `systemInfo`, `v1Preview`, `invoiceHistory`,
    `teamManagement`, `apiKeyGen`, `webhookConfig`) are deleted from the screen
    and from all three catalogues; `designRollout.test.tsx` asserts the keys
    no longer exist.
  - `DashboardScreen.tsx`: `s.dataComingSoon` ("Data coming soon") appears at two
    sites, one in each panel without data. That describes a new account's first
    screen.
  - `ProfileScreen.tsx` holds a third, but nothing imports or routes it. It goes
    in design step 5.
  - **EXPIRY:** no `comingSoon`, `moreSettingsSoon` or `dataComingSoon` string can
    render in a native build.
- [ ] **No support page. STALE 2026-10-07: the page EXISTS.** #268
  (`2850da7`, 2026-09-29) added the public `/support` route
  (`apps/frontend/src/App.tsx`) carrying support@scan-action.com, and the
  production bundle served on 2026-10-07 contains it. What remains is the
  console half of the EXPIRY: paste `https://www.scan-action.com/support`
  into App Store Connect (the owner).
  - App Store Connect requires a Support URL. `App.tsx` declares `/`, `/login`,
    `/privacy`, `/terms`, `/refund`, `/delete-account` and the app screens, and
    nothing else. Contact addresses appear only on the legal pages and on
    `/delete-account`.
  - The address the page should carry is `support@scan-action.com`. Before
    publishing, verify it still routes: an SMTP `RCPT TO` against the domain's
    MX, with no message sent, and a deliberately fake address on the same domain
    as the control, which must be refused. The 2026-09-05 run of that probe is
    in git history.
  - **EXPIRY:** a public page with support contact exists, and its URL is in App
    Store Connect.
- [x] **No privacy-policy link inside the native app. CLOSED 2026-09-30 by #271
  (4951b2c2, TestFlight build 10).** Settings gained a Legal panel between
  Preferences and the plan: Privacy Policy and Terms of Service rows, each a
  router Link to `/privacy` and `/terms`, on the same Panel and IconTile pieces
  as every other row, in en/fr/ar. `settingsLegalPanel.test.tsx` renders web
  and native, FREE and PRO: the panel names no price or plan, and the Go PRO
  button appears on web FREE only. The owner reviewed the preview on his iPhone
  (2026-09-30). The EXPIRY below is met: the linked copy names the operator
  (#269) and carries no purchase link. Found 2026-09-23 while writing this
  rewrite.
  - Apple 5.1.1(i): *"All apps must include a link to their privacy policy in the
    App Store Connect metadata field and within the app in an easily accessible
    manner."*
  - The only in-app `<Link to="/privacy"` is in `LandingScreen.tsx`, and a native
    build never renders the landing: `LandingRoute` in `App.tsx` sends native `/`
    to `/dashboard` or `/login`.
  - **Linking it triggers the INVARIANT's own note.** `PrivacyPolicy.tsx` says
    payments are processed by Paddle, and mentions subscription cancellation.
  - **EXPIRY:** a native build links a privacy policy whose copy carries no
    purchase link and no call to action.
- **Scope: v1 is iPhone-only.** Set the device family to iPhone when the platform
  is added. At iPad width (768 CSS px and up, `useIsDesktop`), New Scan opens the
  desktop upload dialog instead of `CaptureSheet`, which would be a second layout
  to design and review.

### Sign-in with Google and Apple — the owner's condition for both stores

Set by the owner on 2026-09-26: Google and Apple sign-in on the Login screen
before republishing on Play and publishing on the App Store. **Merged as
#258 = `a67149bc` on 2026-09-27**, squash of head `5f84c2d1` with an identical
tree (`48711e54`), after the owner reviewed the preview Login on his iPhone.
Instruments, re-run rather than quoted: `curl -sS https://<railway-host>/api/version`
served the merge SHA 100 s after merge; the production bundle, read from
freshly served HTML, carries `signInWithOAuth({provider:"google",...})` and
`signInWithIdToken(...)` by minified structure, and the pre-merge bundle
carried neither (the control). The rulings, each with what was read:

- **Google is what makes Apple mandatory, not the reverse.** Apple 4.8 "Login
  Services", read 2026-09-26 at developer.apple.com/app-store/review/guidelines
  (page dated June 8, 2026): apps that use a third-party login *"such as
  Facebook Login, Google Sign-In ... must also offer as an equivalent option
  another login service"* that *"limits data collection to the user's name and
  email address"*, *"allows users to keep their email address private"* and
  does not collect interactions for advertising; not required if *"Your app
  exclusively uses your company's own account setup and sign-in systems."*
  The section no longer names Sign in with Apple. Email and password cannot
  keep an address private; Sign in with Apple can.
- **Apple on iOS only, native, no secret.** Supabase's Apple guide: *"If
  you're building a native app only, you do not need to configure the OAuth
  settings"*, and for the web flow *"Apple requires you to generate a new
  secret key every 6 months"*. Apple's usage guidelines *recommend*, and do
  not require, offering it on other platforms. Reversing this costs a Services
  ID, a `.p8` key, a client secret pasted into Supabase that expires every six
  months, and a monitor for that expiry of exactly the class this repository's
  CLAUDE.md warns cannot be trusted quietly. Owner: the owner, if ever.
- **The way out of an Apple-only account on the web and Android** is the
  Settings card "Sign in on other devices" (`SetPasswordCard.tsx`): a signed-in
  user sets a password, and `supabase/auth` `user.go`
  (`ensureEmailIdentityForPassword`) creates the email identity, so the same
  address and that password sign in anywhere. It depends on nothing outside
  the app. The passive route, a reset mail to the relay address, works only
  after the relay registration below and only if the person finds their relay
  address in iOS Settings.
- **The lockout cannot return.** `ensureUser` keys on the Supabase uuid;
  Supabase attaches a verified-email identity to the existing user (docs,
  auth-identity-linking: *"If a match is found, the new identity is linked to
  the user"*), so the uuid does not change; a Hide-My-Email relay is a new uuid
  and a new address. `authMiddleware.identityLinking.test.ts` holds the three
  shapes and the control. **Live reading once the owner has signed in with
  Google on his own address:** from `apps/backend`, inside
  `SET TRANSACTION READ ONLY`, count `auth.identities` rows for his uuid
  (expect 2) and the `"User"` row count (expect unchanged).

**On the phone, 2026-09-28, build 1.0.0 (5), the owner's iPhone.** Continue
with Apple: the native sheet, "Share My Email", the dashboard of a new empty
account. Continue with Google: the native sheet, `tornido.maroc2024@gmail.com`,
which had no app account; a new empty account; Settings shows that address and
the "Sign in on other devices" card, as designed; no password was set. Nothing
else was tested on the phone (not the camera, not deletion, not a scan). **Two
production users now exist that did not before, both the owner's:** the Google
one above, and the Apple one, whose relay or shared address the owner has not
read. They are his rows and may be read; instrument, from `apps/backend` inside
`SET TRANSACTION READ ONLY`: `auth.identities` with `provider IN
('apple','google')` (expect 3: the 2026-09-27 link plus these two) and the
`"User"` rows created on or after 2026-09-28 (expect 2). The "REVISIT when
`provider = 'apple'` exceeds the owner's own" line below now starts from 1.
**2026-09-30: the Apple one is gone.** The owner deleted it in-app on build
11 (see the revocation item below); the Google one stays. The line below
starts from 0 again.

**Conditions still blocking the first App Store submission (2026-09-28, the
revocation row removed 2026-09-30), the index; details under each item:**

| Condition | Owner | EXPIRY |
|---|---|---|
| Trader status for the EU (VERIFIED 2026-10-12 12:39, the owner's reading) | the owner, App Store Connect | MET: at submission, ask App Store Connect again whether the trader status reads verified |

**Submission preparation, read and set on 2026-10-15 (the PR recording this
line is the push-delivery probe; see "The push event that was never
processed" below).**

- **Merges that day.** #327 (`4dd2bdcd`, the board) at 14:18:27Z: CI and
  Password policy drift ran on push, Vercel production deployment
  `dpl_a4pZG3TYxTytZxDZZfgiqUEdoxEz` READY for that commit, Railway status
  `amiable-dream - scan-and-action` success, `/api/version` reported
  `4dd2bdcd` (all read that day). #328 (`1449e6f8`, the plain screenshots,
  `store/` only) at 16:37:18Z: see the next item.
- **The push event that was never processed (#328, `1449e6f8`).** `main`
  moved (`git ls-remote origin refs/heads/main`), but GitHub never processed
  the push: `gh api repos/{owner}/{repo} --jq .pushed_at` stayed at
  2026-10-15T16:31:47Z (the branch push before the merge), `commits/1449e6f8/
  check-suites` reads `total_count` 0, `check-runs` 0, `status` 0 statuses,
  no Vercel deployment for the commit (`GET /v6/deployments?projectId=
  prj_EoI5sC5liuxOWe3nBMAKYviAnVUV`), `/api/version` still `4dd2bdcd`, 35
  minutes on. No repository webhook exists (`hooks` reads 0), Actions is
  enabled (`actions/permissions`), no incident on githubstatus.com for the
  day. The merged tree was still verified: `1449e6f8`'s tree
  `54e712991f85e0752f450f5daaf59e06b7ebee44` equals the tree of `acc9457f`,
  the merge commit PR run 38769773748 checked out and passed. Production is
  unaffected: the commit changed nothing under `apps/`. Diagnosis: a one-off,
  not broken delivery, about 80%. **The probe:** the merge of the PR
  recording this line (store files and this board, nothing under `apps/` or
  `.github/`). Five readings on its merge commit: a `push` run of CI and of
  Password policy drift; `pushed_at` equal to the merge time; a Vercel
  production deployment READY for the commit, read from the Vercel API
  filtered to the project; the Railway status success; `/api/version` on the
  commit. **If any reading is missing, the submission-build PR does not
  merge** and the case goes to GitHub support with both commits.
- **App Store Connect, version 1.0 (Prepare for Submission), as set that
  day by a session in the owner's signed-in browser.** App Accessibility:
  Dark Interface declared for iPhone, saved as a draft (the console: "You can
  publish your accessibility support for devices that have an app version
  released on the App Store"); nothing else declared, by the owner's
  decision (Larger Text: the text cap is about 1.35, Apple asks about 200%;
  Sufficient Contrast: the audit measures text only; VoiceOver and Voice
  Control untested). Proof for Dark Interface: run 38784782735
  (`proof/dark-interface`), nine common tasks with no stored theme under the
  system in Dark and in Light, plus the in-app Switch to dark mode, every
  dark frame's contrast audit clean. App Review Information › Notes: the
  owner's approved text (1,492 characters, exact), arguing 3.1.3(f) and
  naming where to scan and where Approve and Reject are; Sign-In
  Information: "Sign-in required" checked, User name and Password empty,
  the owner's to type. App Privacy: unchanged (published 17 days earlier, 6
  data types, no Diagnostics). Two checks behind that: no `SENTRY_DSN`
  anywhere in the production service's resolved variables (`railway
  variables --service scan-and-action --environment production --json`,
  names only, 18 keys besides `RAILWAY_*`; the owner's own reading agrees),
  and the Discord alerts (`DISCORD_ALERT_WEBHOOK_URL`) are sent only from
  `webhookController.ts`, the Paddle web-billing path, carrying Paddle and
  our own UUIDs and an error message, never an email or a name
  (`discordAlert.ts` contract lines 15 to 18); web purchases are not data
  collected from the app. Age rating: complete, 4+, every question answered
  (`/iris/v1/apps/6816574766/appInfos?include=ageRatingDeclaration` from
  the signed-in page; the three empty fields are the Kids band, the Korean
  GRAC number and the optional age-suitability URL). Builds 5 to 34 read
  `buildAudienceType INTERNAL_ONLY` (`/iris/v1/builds?filter[app]=6816574766`),
  by design of `testFlightInternalTestingOnly` in `ExportOptions.plist`,
  removed by #330 (below). The push-delivery probe #329 (`1033bffa`) passed
  all five readings, re-read 2026-10-17: CI push run 38811097538 and drift
  push run 38811097611 success, `pushed_at` 2026-10-15T21:35:55Z equal to
  `merged_at`, Vercel status success (`CT4jCyabFX6nHXEgNVYN2mSUJv3R`) and
  Railway status success on the commit, `/api/version` serving `1033bffa`.
- **SUBMITTED TO APP REVIEW 2026-10-17T21:03:08Z: version 1.0, build 35,
  `WAITING_FOR_REVIEW`, reviewSubmission `168c9ede-0343-49f9-9769-75465a15e70d`,
  release MANUAL.** The day's record, each line with the call that read it:
  - **#331 (board only) merged as `150ba1b299b2071341cc9d88992e8968bb5ea96a`**
    at 20:26:42Z, squash pinned to head `7812e8a2`, parent `1033bffa`, one
    file. Check-runs Backend, Frontend, Password policy drift success; push
    runs CI 39066735642 and drift 39066735664 success; no TestFlight run
    (`actions/runs?head_sha=` lists two); statuses Vercel and Railway success.
  - **#330 (submission build) merged as `19f1ac2d0fd9d2851737d5e2f5930c9252b80d1b`**
    at 20:29:17Z, squash pinned to head `8e4d1f8f`, parent `150ba1b2`, two
    files. Check-runs Backend, Frontend, Password policy drift, iOS — web
    bundle and Capacitor sync, iOS — archive, sign, upload to TestFlight, all
    success; push runs CI 39066913763, drift 39066913767, iOS — TestFlight
    39066913751 success; statuses Vercel success and Railway success.
    Railway `/api/version` polled every 10 s: `150ba1b2` through 20:31:41Z,
    `19f1ac2d` from 20:31:51Z (154 s after the merge). Vercel: the GitHub
    status's deployment `CHynA83xFH7H5UjgHJNhE38mHHXL` success, and the served
    `assets/index-BBvxYM3B.js` (804955 bytes) embeds `19f1ac2d` once and
    neither older SHA. **Not read from the Vercel API:** the CLI token in
    the Vercel auth file is expired (403 `invalidToken`) and the dashboard was
    signed out in the controlled browser; `vercel login` reopens that reading.
  - **TestFlight run 39066913751: "Uploaded build 35 … for commit
    19f1ac2d…"** at 20:34:32Z. iris at 20:36:25Z: build 35, id
    `75d2d095-994f-4b15-9c25-56c1cb541368`, `VALID`, `APP_STORE_ELIGIBLE`,
    `usesNonExemptEncryption false`; build 34 beside it still `INTERNAL_ONLY`
    (the control). Internal testers hold it: `buildBetaDetail`
    `internalBuildState IN_BETA_TESTING`, the group "Internal"
    `hasAccessToAllBuilds true` (`builds/<id>/betaGroups` answers 403
    `GET_RELATED`, not an empty list).
  - **Build 35 attached** (Add Build listed it as the only enabled row, radio
    value equal to the iris id; no export compliance question appeared) and
    **"App Store Version Release" set to "Manually release this version"**,
    one Save; read back `releaseType MANUAL`, `build 75d2d095…`.
  - **Demo sign-in typed by the owner** (User name and Password under
    App Review Information, "Sign-in required" checked); the API reads both
    set and never shows the values.
  - **Price Free:** the first Add for Review said "Unable to Add for Review.
    The items below are required to start the review process: You must
    choose a price tier in Pricing." Pricing and Availability › Add Pricing:
    base United States (USD), $0.00, 174 comparable prices all 0.00,
    confirmation 175 rows, Save. `appPriceSchedules/6816574766`: base USA,
    manual price point `customerPrice 0.0, proceeds 0.0`, 174 automatic
    prices all 0. Pricing "will go into effect when your app status is Ready
    for Sale" (the console).
  - **Availability, all 175 countries or regions (the owner's decision,
    2026-10-17), set after the submission:** the dialog offered "Make your app
    available in all 175 countries or regions", asked for no declaration or
    agreement, and warned only about pre-order and "all future countries or
    regions"; Confirm saved it. Page: "175 Available"; API
    `appAvailabilityV2`: `availableInNewTerritories true`, 175 territory
    rows `available true`, each with content statuses `CANNOT_SELL` and
    `AVAILABLE_FOR_SALE_UNRELEASED_APP` (the unreleased state, uniform, not
    an exclusion). The version stayed `WAITING_FOR_REVIEW` with the same
    reviewSubmission id after the change. Changes "appear on the App Store
    within 24 hours".
  - **Add for Review, second time:** no missing item; "1.0 Ready for Review";
    Draft Submission "iOS App 1.0, 1.0.0 (35), Item Ready to Submit". **Submit
    for Review:** "1 Item Submitted. It can take up to 48 hours to be
    reviewed. You'll get an email when the review is complete." API:
    `appStoreState WAITING_FOR_REVIEW`, `submittedDate
    2026-10-17T21:03:08.479Z`, item `READY_FOR_REVIEW`.
  - **OPEN after this line:** (1) the App Review outcome: Resolution Center
    messages on the version page and email; a rejection needing code means a
    new build and a new Add for Review, a question is answered in the thread;
    (2) release by the owner after approval ("Pending Developer Release",
    then Release This Version; the price takes effect at Ready for Sale);
    (3) the Vercel CLI login is expired, so the Vercel API reading is off
    until `vercel login`; (4) the untracked `scratchpad/` folder in the
    repository root (ten PNG copies from the screenshot upload) is still to
    be deleted; (5) the sign-in keyboard fix, post-launch (DESIGN TRACK,
    "Login rejected by the owner on 2026-09-25"); (6) the review reason on
    the queue cards, post-launch (KEPT OUTSIDE BOTH TRACKS); (7) the Google
    Play track is next ("Conditions blocking republishing on Play" below).
- **Token revocation on account deletion: confirmed closed by #272**
  (2026-09-30; the item "Submission is BLOCKED until Apple token revocation
  on account deletion ships" below holds the evidence). The comment in
  `ExportOptions.plist` tying the key to it is stale, as marked; #330
  corrects it.
- **DECIDED 2026-10-17, the owner's: "App Store Version Release" is
  "Manually release this version"** (`releaseType MANUAL`), set with the
  build attach and read back from the API. It read "Automatically release
  this version" from 2026-10-15 until then. Approval now ends in "Pending
  Developer Release", and the owner releases.
- **POST-LAUNCH, the owner's decision 2026-10-17: the sign-in screen with
  the keyboard up.** The flaw is cosmetic, the reviewer can sign in, and the
  submission build stays minimal, so the fix is not part of #330 and is not
  a blocker. Recorded with the proposed `AuthScreen.tsx` change under
  "Login rejected by the owner on 2026-09-25" in the DESIGN TRACK.

**Conditions blocking republishing on Play (opened 2026-10-08).** The Android
row moved here from the App Store list: the owner's sign-in condition for the
App Store was met on iOS on 2026-09-28 (the first TestFlight build signed in
with Apple and with Google), and an Android sign-in gates Play only.

| Condition | Owner | EXPIRY |
|---|---|---|
| Android Google sign-in unverified | the owner, a borrowed device | one Google sign-in on a Play-installed build |

- [x] **Remove the Facebook SDK, then the tracking string. CLOSED 2026-09-30 by
  #270 (960eccd8).** The route below was taken as written. The audit is
  `.github/workflows/ios-audit.yml`: on a pull request touching the iOS paths,
  a macOS simulator build with no signing and no secret, then `otool -L`, the
  embedded Frameworks directory, the SwiftPM checkouts and `nm -u` on
  `App.app/App`, with UIKit and capacitor-swift-pm as positive controls; the
  same `otool -L` reading runs on the archive in `ios-testflight.yml` before
  every upload. Readings: PR runs 36637731099 and 36638543614, then the device
  archives of TestFlight builds 9 (run 36643747082) and 10 (run 36644629023):
  52 load commands each, UIKit present, no AppTrackingTransparency, no FBSDK,
  no Facebook, no facebook checkout among the eleven SwiftPM resolved,
  `nm -u` for ATTracking empty. `NSUserTrackingUsageDescription` and its three
  localizations were removed in the PR's second commit, after the first
  reading; the manifest keeps `NSPrivacyTracking` false. The import guard is
  `patches/@capgo+capacitor-social-login+8.5.11.patch` on `postinstall`; a
  plugin bump fails `npm ci` until it is regenerated. Not verified: the Android
  build under the plugin's `facebookDisabled` source set, which the same
  provider map now selects (CI runs no Gradle). The owner's objection,
  2026-09-28: `NSUserTrackingUsageDescription` exists only because
  `@capgo/capacitor-social-login` links `facebook-ios-sdk` unconditionally in
  its `Package.swift`; the app uses neither Facebook nor tracking, and a
  tracking prompt string in an app that does not track invites a 5.1.1 or
  5.1.2 question and must agree with the App Privacy answers.
  - **Route: the plugin's own switch,** not a fork and not another plugin.
    `capacitor.config.ts`, `plugins.SocialLogin.providers = { google: true,
    apple: true, facebook: false, twitter: false }`. The plugin's
    `capacitor:sync:before` hook (`scripts/configure-dependencies.js`, 8.5.11)
    comments the Facebook package and products out of its `Package.swift`
    (SPM honoured upstream since issues #432 and #445), and the workflow's
    `web` job runs `cap sync ios`. In `FacebookProvider.swift` the only
    `ATTrackingManager.requestTrackingAuthorization` call (line 179) sits
    inside `#if canImport(FBSDKLoginKit)` (lines 19 to 235); the stub compiled
    without Facebook never calls it.
  - **Measure before deleting the key:** line 9 `import AppTrackingTransparency`
    is outside that guard, so the binary may still link the framework. Add a
    CI step running `otool -L` on the built `App.app/App` and print the
    frameworks; remove `NSUserTrackingUsageDescription` only when
    AppTrackingTransparency is absent, else patch the import guard
    (patch-package) first. The purpose-string test derives keys from plugin
    SOURCE text, so it must learn the guard in the same PR.
  - Owner: engineering. **EXPIRY:** in the table above.
- [x] **Trader status for the EU. VERIFIED by Apple 2026-10-12 at 12:39**
  (the owner's reading in App Store Connect; no call from a session can read
  it). This was the last external App Store blocker. Re-read it at submission
  rather than trusting this line.
  The Digital Services Act requires a trader
  status declaration in App Store Connect for apps distributed in the EU;
  Apple removes apps without one from the EU storefront. Read Apple's current
  page (App Store Connect Help, "Provide trader status") at submission time
  rather than this line; the owner declares as a trader with his business
  contact details, which then appear on the product page in the EU.
  - **Submitted 2026-10-07 by the owner (he pressed Confirm):** trader, as an
    individual, Abdelfettah Amellah. Address Al Mhamid, Marrakech 40160,
    Morocco (no street line, by the owner's choice; the form accepted it);
    phone +212 610 650 105; email support@scan-action.com. Email and phone
    verified by code; identification documents uploaded by the owner.
    Business › Agreements now reads Compliance › Digital Services Act, 27
    Countries or Regions, last updated Oct 7, 2026, **In Review**. Apple
    publishes the address, phone and email on the EU product page once
    verified (Apple's DSA help page, read 2026-10-07). Review time: not
    documented by Apple.
  - **The real console path differs from Apple's docs.** The docs say
    Business › Agreements tab › scroll to the Compliance section › Digital
    Services Act › Complete Compliance Requirements. Live on 2026-10-07,
    before the declaration, there was no Compliance section:
    *Complete Compliance Requirements* was a link in a **red banner at the
    top** of Business › Agreements. The Compliance table appears only after
    submitting.
  - **Per app: already set, nothing to do.** Apps › Scan & Action › App
    Information › "App Store Regulations **&** Permits" › Digital Services
    Act reads, on 2026-10-07 while the account level is In Review: *"This
    developer has identified itself as a trader for this app."* The account
    declaration carried over.
  - **The email code's route.** support@scan-action.com is Cloudflare Email
    Routing (MX `route{1,2,3}.mx.cloudflare.net`; RCPT TO probe 2026-10-07:
    `250` for support@, `550 5.1.1` for a made-up address). Apple's code
    arrived in **tornido.maroc@gmail.com** (the owner, 2026-10-07). The
    Gmail connected to sessions, tornido.maroc2024@gmail.com, has never
    received mail addressed to support@, so a session cannot read that inbox.
  - Owner: the owner, App Store Connect. **EXPIRY:** Business › Agreements ›
    Compliance › Digital Services Act reads verified (not In Review), read
    in the console.
- [x] **Submission is BLOCKED until Apple token revocation on account deletion
  ships. CLOSED 2026-09-30 by #272 (`5454f465`, TestFlight build 11, run
  36693536724), proven by one real deletion on the owner's iPhone.**
  - **What shipped:** on iOS the delete dialog opens one more Apple sheet
    (`reauthenticateWithApple` in `socialAuth.ts`) and sends its authorization
    code with `DELETE /api/account`; `appleRevocationService.ts` exchanges it
    at `/auth/token` and revokes at `/auth/revoke`, with a client secret
    minted per call. Nothing is stored. A failed, skipped or unconfigured
    revocation never blocks the deletion and is named in the response
    (`appleRevocation`). The plugin setup gained `useProperTokenExchange`,
    which every Apple sign-in now goes through.
  - **Configuration:** `APPLE_TEAM_ID`, `APPLE_CLIENT_ID`, `APPLE_SIWA_KEY_ID`
    and `APPLE_SIWA_PRIVATE_KEY` on the Railway service `scan-and-action`
    (project `amiable-dream`, production). Ask
    `railway variable list --json` from `apps/backend` and print the names
    only. The key exists nowhere else once the owner's local copy is deleted;
    if Railway loses it, a new Sign in with Apple key is created in the Apple
    Developer account and this one revoked there.
  - **Part A, the owner, about 09:17 to 09:19Z, build 11:** Continue with
    Apple signed in (the sign-in change works); the dialog showed the Apple
    line; the Apple sheet cancelled; the dialog stayed open with "The Apple
    confirmation was cancelled. Your account was not deleted."
  - **Part B, the owner, about 09:22 to 09:25Z:** Scan & Action was listed in
    iPhone Settings, Sign in with Apple (the control); the empty Apple account
    was deleted with the sheet completed; no "Apple still lists" message; the
    app is gone from that list (the decisive reading, his).
  - **What was read afterwards, 2026-09-30:** Railway HTTP logs for deployment
    `b8df3268` (`railway logs <id> --http --json`) show exactly one
    `DELETE /api/account` in 09:15 to 09:30Z: 09:23:54Z, 200, 2334 ms upstream,
    1856 bytes in, 39 bytes out, an iPhone user agent. 39 bytes is the length
    of `{"ok":true,"appleRevocation":"revoked"}`; `skipped` has the same
    length and `failed` has 38, so the byte count alone cannot separate
    revoked from skipped. The deployment log for the same window holds no
    `apple_revocation` line, and `skipped`, `failed` and `not_configured`
    each write one, so skipped is excluded; the control for that stream is
    its ten `[DocumentController]` lines in the window. Supabase admin
    `listUsers`, read from `apps/backend`: 32 users, `app_metadata.providers`
    google 2, email 31, apple 0 (33 users and apple 1 before the deletion);
    no auth user and no `"User"` row with the deleted address or the uuid
    prefix `d204c01c`; the Google account `6e9f5dc5` created the same day is
    still there (the control). `listUsers` returns every user with an empty
    `identities` array, so count providers from `app_metadata`, never from
    `identities` on a list.
  - **A revoked outcome now writes a log line** (the PR recording this):
    `[AccountController] apple_revocation revoked user=<uuid>`. Before it,
    success left nothing in the log and was read as the absence of a failure,
    as above.
  - **`main` went red on the merge commit, and nobody looked.** #272's head
    passed `Backend — typecheck & build` at 2026-09-29T23:58Z; the same job
    failed on `5454f465` at 09:03Z (`gh api
    repos/{owner}/{repo}/commits/5454f465/check-runs`). Cause:
    `appleRevocation.test.ts` minted a five-minute token at a fixed
    `2026-09-30T00:00:00Z` and verified it against the wall clock, so it
    could pass only until 00:05Z. Production was never affected (test only;
    Railway deployed and served the commit). The PR recording this verifies
    at the minting instant (`clockTimestamp`). A required check gates the
    head when it ran, not the merge when it lands: read the push run on
    `main` after a merge.
  - **Not verified:** the `failed` path against Apple itself (tests only),
    and deletion of an Apple-linked account from the web, which reports
    `skipped` and shows the note telling the person where Apple still lists
    the app.
  - **The item as it stood:** Apple's "Offering account deletion in your app"
    support page, read 2026-09-26: *"Apps that support Sign in with Apple
    should use the Sign in with Apple REST API to revoke user tokens."*
    `AccountController.deleteAccount` deleted the Supabase identity and called
    nothing at Apple.
  - Cost: the Team ID, a Sign in with Apple key ID and its `.p8` as Railway
    secrets (never in this repository, never in chat), a client-secret JWT
    minted per call from the key, and one call to Apple's `/auth/revoke`
    before the identity is deleted, skipped for users with no Apple identity.
  - Owner: engineering, with the key created by the owner in his Apple account.
  - **EXPIRY:** before the first App Store review submission. TestFlight is
    internal; review is where Apple judges this. Deferred from
    `feat/social-sign-in` by the owner's ruling of 2026-09-26.
- [x] **The three iOS edits: JUDGED 2026-09-28 on build 5.** Apple and Google
  both signed in natively on the owner's iPhone; Google did not hang after
  consent, so edit 2 stays unmade; the nonce setting stayed OFF and worked.
  1. DONE: `Info.plist` carries the reversed Google iOS client id as a URL
     scheme; `iosPlatform.test.ts` derives it from `googleClientIds.ts`.
  2. NOT MADE, on evidence: Capacitor 8's SPM template has no
     `application(_:open:options:)` at all (URLs reach `SceneDelegate`), and
     the plugin's SPM package pulls GoogleSignIn-iOS 9 whose AppAuth user
     agent is `ASWebAuthenticationSession`, which hands the callback URL to the
     session itself; `GIDSignIn.handle(url)` matters only under Guided Access
     (AppAuth `OIDExternalUserAgentIOS.m`, read 2026-09-27). Importing
     GoogleSignIn in the app target would also need the product linked to it,
     which the CLI-managed `CapApp-SPM` does not do. **If the first build's
     Google sign-in hangs after consent:** add `import GoogleSignIn` and
     `GIDSignIn.sharedInstance.handle(context.url)` in
     `SceneDelegate.scene(_:openURLContexts:)`, link the product, record it.
  3. DONE: `App/App.entitlements` with `com.apple.developer.applesignin` =
     `Default`, wired by `CODE_SIGN_ENTITLEMENTS` in both configurations.
  - **EXPIRY (met 2026-09-28):** the first TestFlight build signs in with
    Apple and with Google.
- [x] **CLOSED 2026-10-08 with Step 10 below. DUPLICATE, marked 2026-10-07:
  "Step 10" below supersedes this item.** It names only the apex domain; Step 10 registers both
  `scan-action.com` and `send.scan-action.com`, with the reason. Follow Step
  10. **Register `scan-action.com` as an email source for Apple's Private
  Email Relay.** Apple ("configuring-your-environment-for-sign-in-with-apple",
  read 2026-09-26): *"you must register your outbound email domains ... as email
  sources for the Private Email Relay Service"*, authenticated by SPF and/or
  DKIM, and the DKIM `d=` domain must match the From domain exactly. Resend
  sends From `noreply@scan-action.com`. Until registered, every mail to a
  Hide-My-Email user bounces: the welcome mail (non-fatal by test) and a
  password-reset link.
  - Owner: the owner, in Certificates, Identifiers & Profiles. Free.
  - **EXPIRY:** the domain shows verified there, and a test mail to a relay
    address of the owner's own Apple ID arrives.
- [ ] **The Android splash is repainted `#0F1014` and UNVERIFIED** (the owner,
  2026-09-27, Q2): `SPLASH_NAVY` in `generate-android-icons.py` moved from
  `#0f172a` and the eleven `splash.png` files were regenerated in
  `feat/ios-testflight`; no device has shown them. Judged with the Google item
  below on a borrowed device.
  - **Shown on the emulator 2026-10-18 (#333's APK):** API 36, the system
    splash at `#0F1014` with the mark; API 30, `splash.png` at `#0F1014` on
    88.3% of the screen. No physical device yet.
- [ ] **Android Google sign-in is UNVERIFIED and stays so until a device
  exists.** The owner's phone is an iPhone and there is no Android device
  (the owner; the 2026-09-04 pass used a borrowed Samsung). The path is the same plugin call as
  iOS, held by `socialAuth.test.ts`, but Credential Manager also needs the
  Android OAuth client to carry the SHA-1 of the Play App Signing key (Play
  Console, App integrity) and of the upload key; a mismatch fails with
  `[28444] Developer console is not set up correctly` on the device only.
  Both Android clients exist since 2026-09-27 (the owner); whether their
  SHA-1s match the installed APK is exactly what only a device can say.
  - Owner: the owner. **EXPIRY:** one Google sign-in on a Play-installed build
    on a borrowed Android device.
  - **REGISTERED 2026-10-07, NOT ACTED ON: the emulator route is refused.**
    Proposed that day: the local Android emulator (WHPX usable, an API 36
    `google_apis` AVD exists), a Google Play system image, the app installed
    from Play's internal testing track, and one Google sign-in on the
    emulator. That sign-in needs a Google account password typed on the
    emulator; the owner refuses to type an email or Google password anywhere
    in this workflow, and the session never types one. **Open question for a
    later run:** a route that proves the Play-signed build's Credential
    Manager sign-in with no password typed by anyone, or a plain statement
    that none exists. Leads to test, none verified: Firebase Test Lab's Robo
    automatic sign-in with a Google test account it creates (documented for
    standard Android widgets; whether it completes the Credential Manager
    sheet in this WebView app is unverified); and a config-only check, the
    Play App Signing SHA-1 (Play Console › App integrity) byte-compared
    with the Android OAuth clients' SHA-1s, which proves the `[28444]`
    mismatch absent but is not a sign-in.
- [ ] **A Hide-My-Email sign-in by someone who already has an email-and-password
  account makes a second, empty account.** Ruled invisible in v1 (the owner,
  2026-09-26): the backend refuses every address-keyed read on a request (#147),
  so the duplicate cannot be detected, and the only signal is an empty ledger.
  The cure when it matters is Supabase manual linking (`linkIdentity`, beta)
  from Settings, which needs "Enable Manual Linking" in the dashboard.
  - **REVISIT when** a read-only count of `auth.identities` with
    `provider = 'apple'` exceeds the owner's own; 1 from 2026-09-28, his, and
    0 since he deleted that account on 2026-09-30 (read as
    `app_metadata.providers` over Supabase admin `listUsers`).
- [x] **The owner's console work, verified by a read and not by his word.
  DONE 2026-09-27.** Instrument: `GET https://<project>.supabase.co/auth/v1/settings`
  with the publishable key from the served bundle. On 2026-09-26 its
  `external` map showed `email` only; on 2026-09-27 it reads `apple`, `email`,
  `google`, with `mailer_autoconfirm: false` unchanged.
  - Google Cloud project `scan-and-action`, consent screen External and In
    production, clients Web, iOS, and two Android (Play App Signing SHA-1 and
    upload SHA-1), by the owner. The two public client ids are committed in
    `apps/frontend/src/lib/googleClientIds.ts` (`.env.production` is
    read-denied to the tooling; an env var of the same name still wins). The
    web client's secret is in Supabase only.
  - One conditional stays: Supabase's Google guide says to enable "Skip nonce
    check" for iOS. The plugin forwards a nonce, so it is left OFF; if the
    first iOS Google sign-in fails naming the nonce, turn it on and record it.
- [x] **LINKED, proven live on the preview, 2026-09-27.** From the owner's
  signed-in Chrome, "Continue with Google" on the `feat/social-sign-in`
  preview, choosing `tornido.maroc@gmail.com`, whose email-and-password
  account is `0b240bed`; no password was typed; the consent screen, then the
  dashboard with that account's September receipts. Read-only reading
  afterwards, from `apps/backend` inside `SET TRANSACTION READ ONLY`:
  `auth.users.raw_app_meta_data->'providers'` = `["email","google"]`,
  `auth.identities` for the uuid = `["email","google"]`, `"User"` rows for the
  uuid = 1 and for the address = 1; totals `auth.users` 31 before and after,
  `"User"` 31, social identities 0 before and 1 after. No production user was
  created; nothing to clean up. Control on the same session: Settings shows
  no "Sign in on other devices" card, since the account has an email identity.
- [x] **Brand verification on the Google consent screen. CLOSED 2026-10-08
  on its EXPIRY, read with no account.** Headless Playwright Chromium (not
  the owner's Chrome), www.scan-action.com/login, "Continue with Google",
  landed on accounts.google.com `/v3/signin/identifier` and read: "Sign in
  / to continue to Scan & Action", "Before using this app, you can review
  Scan & Action's Privacy Policy and Terms of Service." Nothing typed, no
  account picked. The redirect_uri host is still the Supabase project host,
  so the name comes from the published branding, not from a domain change;
  the control is the 2026-09-27 reading below, the same flow naming that
  host. Observed live before: the
  chooser and the consent page read "to continue to
  ujpdvjaxitgykrrsblfk.supabase.co", not "Scan & Action", because the
  project has no verified brand (Supabase's Google guide: *"Branding and
  Verification show a logo and name instead of the Supabase project ID in the
  consent screen"*). Free; Google says brand verification "may take a few
  business days". Sign-in works without it.
  - Owner: the owner, Google Auth Platform, Branding, with a logo and the
    `scan-action.com` domain. **EXPIRY:** the consent page names the app.
  - **Read live 2026-10-08, nothing submitted, nothing changed.** Chrome is
    signed in as the project's only principal (IAM page: Owner, Organization
    Administrator). Audience: External, **In production**. Data Access:
    `openid`, `userinfo.email`, `userinfo.profile` only; Verification Center:
    data-access verification "not required". Branding: name "Scan & Action",
    **no logo**, home `https://www.scan-action.com`, `/privacy`, `/terms`,
    authorized domains `scan-action.com` and the project's `*.supabase.co`
    host; status "needs to be verified", button **Verify branding**, which per
    Google's brand-verification help page starts an evaluation that "usually
    completes in a few minutes" (not a multi-day manual review).
  - **Blocker 1, domain ownership: NOT verified.** Search Console for the
    owning account, `resource_id=sc-domain:scan-action.com`, answers "you don't
    have access to this property"; public TXT for `scan-action.com`
    (`dns.google/resolve?type=TXT`) holds only the Cloudflare SPF, no
    `google-site-verification`. Fix, the owner's hand: Search Console, Add a
    website, Domain, `scan-action.com`, copy the TXT it shows, add it in
    Cloudflare as TXT, name `@`, content `google-site-verification=<value>`,
    proxy n/a, then Verify. Additive; touches no existing record. (The session
    stopped before Search Console showed the value: the auto-mode classifier
    refused the Continue click as a domain change.)
  - **Blocker 2, privacy policy: says nothing about Google user data.**
    Google's requirement: it "must disclose how the app accesses, uses,
    stores, and/or shares Google user data". `/privacy` (rendered, read
    2026-10-08) names Gemini, Supabase and Paddle and never Google Sign-In.
    Fix: a paragraph in `apps/frontend/src/screens/PrivacyPolicy.tsx` (all
    three languages): with Google (or Apple) sign-in we receive name, email
    and profile picture, use them only to create and identify the account,
    store them in Supabase, never share or sell them, deleted with the account.
  - **Risk, not a blocker until seen:** the `*.supabase.co` authorized domain
    cannot be verified by us (`supabase.co` is on the Public Suffix List, so
    the project host is its own top private domain). Developer reports split:
    some passed after replying that it is the auth provider, some stuck. The
    certain fix is a Supabase custom domain, which costs money: not taken.
  - **CORRECTION 2026-10-08: the 7-day lapse DID apply.** This line said it
    could not, because the screen is In production. Wrong: the lapse is about
    the *branding* result, which has its own publish step whatever the
    screen's publishing status. Google answered the owner's press with "Your
    branding has been verified, but is not yet being shown to users. Publish
    it before the verified result expires in 7 days.", and he pressed
    Publish branding the same minute, so nothing was lost.
  - **Order:** privacy paragraph merged and serving, then the TXT record and
    Search Console verified, then the owner presses **Verify branding**; a
    logo (120x120 PNG) may be added in the same pass.
  - **Blocker 2 CLOSED 2026-10-08 by #290 (c2a1a1c0).** Live `/privacy`
    (rendered, `[data-privacy-sign-in]`) shows "4. Signing in with Google or
    Apple"; deletion is now section 7. Push runs on c2a1a1c0: CI,
    Password policy drift, iOS TestFlight, Vercel all success.
  - **Blocker 1 in progress.** The Domain property `scan-action.com` exists
    in Search Console, unverified; its TXT value is shown under "Any DNS
    provider" (not the "Start verification" route, which grants Google
    access to the Cloudflare account). The record is not yet in Cloudflare:
    the controlled Chrome profile was not signed in to Cloudflare. **EXPIRY:**
    `dns.google/resolve?name=scan-action.com&type=TXT` returns the
    `google-site-verification` record and Search Console reads Verified.
  - **Blocker 1 CLOSED 2026-10-08.** The owner added the TXT record (name
    `@`) in Cloudflare himself. `dns.google/resolve?name=scan-action.com&type=TXT`
    returned it byte for byte on the first poll, beside the unchanged SPF (2
    TXT records). Search Console: "Ownership auto verified", method Domain
    name provider; the ownership page reads "You are a verified owner".
    **Keep the TXT record:** removing it un-verifies the domain.
  - **Verified and published 2026-10-08, without a logo.** The owner pressed
    Verify branding, then Publish branding. Read afterwards: Branding,
    "Your branding has been verified and is being shown to users.";
    Verification Center, the same for branding, and data access "Verification
    is not required since your app is not requesting any sensitive or
    restricted scopes."; the console's only notification, "Verify branding
    information", succeeded. The `*.supabase.co` authorized domain was NOT
    flagged. Nothing paid.
  - **Not yet observed:** the consent page itself. Chrome extension reads on
    `scan-action.com` were refused in that session ("Permission denied for
    reading pages on this domain"), so the EXPIRY stays open until someone
    taps Continue with Google on www.scan-action.com and reads the chooser:
    it should name Scan & Action instead of the Supabase project host.
  - **Logo, optional, owner's hand:** a 120x120 PNG of the shipped iOS icon
    was made but could not be uploaded by tooling (the console's file input
    is not reachable). Adding one later means verifying and publishing the
    branding again; whether the verified name keeps showing in the meantime
    has not been checked, so do it only with time to finish both steps.
- [x] **Step 10, the Private Email Relay registration. CLOSED 2026-10-08:
  both domains were ALREADY registered, and this item never knew.** Read
  live in Certificates, Identifiers & Profiles › Services › Sign in with
  Apple for Email Communication › Configure (the path Apple documents;
  the page lands at `/account/resources/services/configure`): Email
  Sources lists `scan-action.com` (Domain, STATUS green check "SPF") and
  `send.scan-action.com` (Domain, green check "SPF"). Nothing was added or
  changed; no registration date is shown, so who registered them and when
  is unknown (not this session).
  - **What the status proves, and what it does not.** Apple's help page:
    *"The table will display if the registered email source passed an SPF
    check."* So both domains pass Apple's SPF check. The portal shows no
    DKIM status and no delivery; the owner ruled the status sufficient
    (2026-10-08), so the relay delivery in the EXPIRY below was not run.
  - **Public DNS re-read 2026-10-08 (`dns.google/resolve`), unchanged from
    2026-09-27:** apex TXT `v=spf1 include:_spf.mx.cloudflare.net ~all`
    (plus the Search Console token); `send.` TXT `v=spf1 include:amazonses.com
    ~all` and MX `feedback-smtp.eu-west-1.amazonses.com`;
    `resend._domainkey` holds a key; `_dmarc` `v=DMARC1; p=none;`. Nothing
    in DNS was touched.
  - **Residual, not a blocker:** the Supabase auth mail's From address is
    still read only by inference (Resend accepts only verified domains). If
    a Hide-My-Email user ever reports a missing reset mail, read Supabase ›
    Authentication › SMTP settings first.
  - The original entry, kept for its reasoning. Read 2026-09-27 through
    public DNS only, nothing changed:
  - The backend welcome mail: Resend, From `noreply@scan-action.com`
    (`mailer.ts`, `DEFAULT_MAIL_FROM`, and `MAIL_FROM` in Railway). Supabase
    auth mail (confirm, reset): custom SMTP through Resend ("Where a
    confirmation email comes from"); its From address is read in Supabase,
    Authentication, SMTP settings, and Resend accepts only a verified domain,
    so it is on `scan-action.com` too.
  - DNS: `scan-action.com` TXT `v=spf1 include:_spf.mx.cloudflare.net ~all`
    (Cloudflare email routing, the inbound side, not Resend);
    `send.scan-action.com` TXT `v=spf1 include:amazonses.com ~all` and MX
    `feedback-smtp.eu-west-1.amazonses.com` (Resend's envelope sender, the
    Return-Path); `resend._domainkey.scan-action.com` holds the DKIM key, so
    the signature's `d=` is `scan-action.com` and matches the From domain;
    `_dmarc.scan-action.com` is `v=DMARC1; p=none;`.
  - Apple ("configure-private-email-relay-service"): outbound mail must pass
    SPF and/or DKIM; for SPF the envelope-sender domain must be registered and
    match exactly; for DKIM the `d=` domain must match the From domain and be
    registered. So register BOTH: `scan-action.com` (satisfies the DKIM check
    for every mail) and `send.scan-action.com` (satisfies the SPF check on the
    envelope). No DNS change is needed first; cost 0.
  - Owner: the owner, Certificates, Identifiers & Profiles, Services, Sign in
    with Apple for Email Communication. **EXPIRY:** both domains show verified
    there, and a welcome mail to a relay address of the owner's own Apple ID
    arrives.

### Kept, with the reason each has now

- [ ] **App Privacy details (Apple) and Data Safety (Play): complete truthfully.**
  Required to submit.
  - Derive the processor list from the code at submission time, never from a
    list here.
  - **STALE 2026-10-07: the list below omits Sentry.** `@sentry/react` and
    `@sentry/node` are dependencies of both apps, each gated on a DSN. The
    production frontend bundle read 2026-10-07 carries Sentry code but no
    `ingest.sentry.io` host, so the web side sends nothing today; whether
    `SENTRY_DSN` is set on Railway is a dashboard read (the owner). If set,
    Sentry belongs in this list.
  - Today that list is Google Gemini (document analysis), Supabase (auth,
    database, storage) and Resend. Resend carries transactional mail, and
    Supabase Auth mail through custom SMTP; see "Where a confirmation email comes
    from".
  - Recipient addresses go to Resend, a US email processor.
  - **EXPIRY:** the labels are submitted, and match the build and the Gemini tier.
- [ ] **STALE 2026-10-07: the project IS on the paid tier.** AI Studio
  shows project `gen-lang-client-0493028299` as "Niveau 1" (paid Tier 1)
  on its Usage and Spend pages, read 2026-10-07, with a $20 monthly cap.
  The label is written to the paid tier's terms, not the free tier's;
  re-read https://ai.google.dev/gemini-api/terms at writing time.
  **Gemini's data terms in the privacy label: write it for the free tier.**
  - The label must say what Google does with document content. On the free tier,
    Google may use submitted content to improve its products (terms:
    https://ai.google.dev/gemini-api/terms).
  - Write the label to that disclosure unless the key is shown to be on the paid
    tier. A label that discloses more than happens is true, and one that
    discloses less is not, so submitting needs nobody's decision and nobody's
    payment.
  - **EXPIRY:** the label is written.
- [ ] **The reviewer's first scan must work. Measure it before submitting.** This
  replaces the extraction-reliability tracking, which was justified by uploaders
  who do not exist.
  - Measure on the current model, with the owner's own phone photos of real
    receipts, through the TestFlight build.
  - Include a few scans inside one minute. In the only era whose failures carry a
    class (2026-09-08/09, one organisation, deliberately bursty load), 13 of its
    20 failures were quota 429s (extraction watch reading of 2026-09-22, in git
    history), and a reviewer's scans can meet a quota.
  - Read the result with `cd apps/backend && npx tsx scripts/extractionWatch.ts 60`,
    which is read-only, enforced by the database.
  - Today's evidence is thin. The watch read the current era at 6 succeeded and
    0 failed (2026-09-23). That bounds the per-upload failure rate only below
    about 39% at 95% confidence (calculated: 1 − 0.05^(1/6)). Showing it is below
    10% takes about 29 clean uploads in a row (calculated: ln 0.05 / ln 0.9).
  - **EXPIRY:** a run sized for the bound wanted, on real receipts, read by that
    command and reported with its population.
- [ ] **Review account `unicornapps.support@gmail.com` (`22d51116`): it STAYS PRO
  as the standing demo account for both stores.** REVERSED 2026-09-23; this used
  to say "revert to FREE after the production review".
  - Why it stays: Apple 2.1(a) says *"include demo account info (and turn on your
    back-end service!) if your app includes a login"*, and Play re-reviews every
    update.
  - It is PRO through `Organization.planOverride`, which the entitlement service
    never writes. Read it with
    `SELECT o."planOverride", o.plan, (SELECT count(*) FROM "Subscription" s WHERE s."organizationId"=o.id) FROM "Organization" o JOIN "Membership" m ON m."organizationId"=o.id JOIN "User" u ON u.id=m."userId" WHERE u.email = <that address>;`.
    `planOverride = PRO` with zero subscription rows is the safe shape.
  - Its documents are ours, so they are acceptable demo content.
  - **If it is ever reset, the instruction this file used to carry was WRONG.**
    It said "set `planOverride = null` (it then derives FREE)".
    - `Organization.plan` is a cache written only on a billing event:
      `data: { plan: newPlan }` in `applyEntitlementChange.ts` is its only writer.
    - Request-time checks read the cached column (`organization?.plan === 'FREE'`
      in `uploadController.ts`).
    - So on an account with no subscription, nulling the override alone leaves
      `plan = PRO` forever.
    - A reset sets **both** `planOverride = null` and `plan = 'FREE'` in one
      statement, as `docs/DASHBOARD_REDESIGN_PROGRESS.md` already said.
  - **EXPIRY:** none while either store reviews updates.

## DESIGN TRACK

### The ruling, and why starting anywhere else produces a well-measured admin panel

**Colour and type are not the cause.** The type pairing is deliberate: Inter plus
IBM Plex Sans Arabic, loaded by the `@fontsource` imports in `main.tsx`.

**The cause is structure. The app is a B2B web admin panel on a phone:**

- The navigation is Dashboard / Recent activity / Search / Queue / Settings (the
  nav items in `Sidebar.tsx`).
- Home reports on the system, not on the person: `s.documentsProcessed` and
  `s.documentsByStatus` in `DashboardScreen.tsx`.
- Settings promises API keys and webhooks (the `s.comingSoon` panel).
- Capture hands the user a plain photo from the phone's generic camera:
  `capture="environment"` in `CaptureSheet.tsx`. `@capacitor/camera` is used only
  for its permission API (`native/camera.ts`).

In an app store, that is what Apple 4.2 excludes: *"Your app should include
features, content, and UI that elevate it beyond a repackaged website."*

**Every design entry this file used to carry corrected one element of that
structure:** a banner's colour, a pill, a table, an empty state. The landing work
measured contrast to four decimals, which is hygiene, not design. **Working that
list, or starting from whichever screen is easiest to change, produces a
well-measured admin panel rather than an app.**

**The ruling: start at the scan → read → result loop, redrawn from zero, not
restyled.** Do not start at login, although a reviewer sees it first:

> **DEFERRED 2026-10-12 by the owner to a post-launch update, not cancelled.**
> He chose to RESTYLE now, before the App Store submission (the soft
> neumorphic language below, in six PRs), then take the store screenshots,
> then submit: the first impression in the store matters more to him than a
> few days. The redraw-from-zero of the loop stays the first design item
> after launch. The arguments under this ruling still hold; only its timing
> moved.

- Both judges decide on the first scan: the reviewer's 4.2 ruling, and a
  first-time visitor's keep-or-delete.
- It is the furthest point from the market's best. System document scanners give
  edge detection, auto-capture, perspective correction and multi-page:
  VisionKit's document camera on iOS, ML Kit's document scanner on Android. The
  plugin choice comes later.
- A flattened, cropped page may also extract better than a raw photo. That is a
  hypothesis, measured in step 3.
- The loop sets the visual language every other screen inherits.

### The order

- [x] **1. Direction: DONE 2026-09-23, ledger-first chosen.** See DECIDED at the
  top. Three prototypes, identical in look and different only in structure,
  each running the same script in Arabic and English under the rule that
  nothing unbuilt appears unframed; the owner chose on his iPhone. The
  prototypes are spent. **Still owed by this step:** a second round, on
  ledger-first, decides the icon and palette (this replaces the old logo item:
  the icon is the App Store's first pixel and a required asset). **Ruled
  2026-09-24: it comes AFTER the ledger home**, as the owner's locked order
  has it (item 4), not with it. The ledger home ships on the current tokens:
  its accent was the prototypes' own (`--sa-accent: #635BFF` in
  `tokens.css` then; **corrected 2026-10-12: the code has said `#3563F0`
  since #255**, read in `apps/frontend/src/styles/tokens.css`), a palette change repaints the finished landing through the
  pin (`landingLightPin.test.tsx`), and judging structure and colour in one
  sitting makes neither judgement readable.
  **Category colours are NOT part of that round (ruled 2026-09-24, on the
  owner's first iPhone judgement of the ledger home).** They carry meaning,
  like the status colours, not brand identity, so they shipped with the home
  (`--sa-cat-*` in `tokens.css`, held to 3:1 in both themes by
  `categoryPalette.test.ts`). The round still owns the app icon and the accent.
  - **The icon round: DONE 2026-10-12, concept A "Viewfinder check" chosen**
    by the owner from three concepts (private page, artifact
    `KWMnD7L81GdwrmX3V4AkcX`), in the icon colour family: navy `#00286D` to
    teal `#00BB9F`, cyan `#8CFCF9`, white. Applied to every app-icon surface
    in #307, **MERGED 2026-10-12 as `aa750c7e`, TestFlight build 26** (run
    38280231382: "ARCHIVE SUCCEEDED", "Uploaded build 26 … for commit
    aa750c7e", no icon-transparency error; `gh run view 38280231382 --log`).
    The live site serves `aa750c7e` with the new favicon and icons
    (byte-compared to the repo), the backend reports it at `/api/version`.
    No screen colour changed there.
  - **DECIDED 2026-10-12 by the owner: the screens move to the icon
    family.** Primary button `#006784` (the mark's middle colour; white on
    it 6.42:1, white on the teal end 2.44:1), the same value settling
    Android's `colorAccent` (which fell back to Capacitor's `#FF4081`).
    **This explicitly REVERSES the blue accent `#3563F0` locked on
    2026-09-26** (the lock lived in `designTokens.test.ts`, "the blue accent
    (locked 2026-09-26)", and in `tokens.css`'s header; #255 shipped it). The five
    assertions in `designTokens.test.ts` that pinned the blue were replaced
    openly: the `describe` is named for the reversal, pins the new ramp, and
    holds the old hexes OUT of `tokens.css`. Landed in PR 1, #309.
  - **The redesign: a modified soft-neumorphic language, DECIDED 2026-10-12
    by the owner, restyle now before submission, six PRs in this order**
    (proposal, measured: artifact `YJEQctuE9fCuaE69po2qbs`; every text,
    button and review-state pair at or above 4.5:1 in both themes by the
    arithmetic `kitLanguage.test.ts` runs). Raised cards and lists on soft
    shadows; text, primary buttons and the review states keep strong
    contrast, because people check amounts and decisions.
    1. **Tokens and primitives: MERGED 2026-10-12 as #309 (`12a24834`),
       TestFlight build 27** (run 38301230198: "ARCHIVE SUCCEEDED",
       "Uploaded build 27 … for commit 12a24834…"; `gh run view 38301230198
       --log`). `tokens.css`, Tailwind,
       `PrimaryButton`, `TextField`, the scan buttons, `.skeleton`, Android
       `colorAccent`. Also the one live contrast defect: `--sa-ink-muted`
       `#858A99` read 3.45:1 on a white card (dates, categories, captions on
       every row); now `#6E7383`, 4.73:1, pinned with the old value as the
       failing control. No screen file. Merging it starts a TestFlight run
       (`apps/frontend/**`).
    2. **Dynamic Type: MERGED 2026-10-13 as #311 (`b561eba3`), TestFlight
       build 28** (run 38408142269: "ARCHIVE SUCCEEDED", "Uploaded build 28
       … for commit b561eba3…"; `gh run view 38408142269 --log`). Served:
       the web bundle at www.scan-action.com embeds `b561eba3` and its CSS
       carries `font-size:min(100%,21.647px)`; the backend's
       `curl -sS https://<host>/api/version` reported
       `{"commit":"b561eba3…"}` (host read from the served bundle). **The
       Dynamic Type evidence is the PR 2 proof, and it stands** (rule 6):
       143 screens audited, 0 overlaps, 0 sideways scroll, nothing cut but
       long merchant names; iOS Simulator run 38397474462 (root 16 /
       19.765 / 21.647px at Large / xxLarge / AX xxxLarge), the Android
       emulator (16 / 20.8 / 21.648px at 1.0 / 1.3 / 2.0) and headless
       Chrome; screenshots on the private page linked from #311's body.
       The harness is on the branch `design/pr2-dynamic-type-proof`,
       **pending deletion, not yet deleted**. Every font
       size in rem; `src/native/textScale.ts` sets one root font size per
       platform, with no native code: the browser's default on the web,
       `-apple-system-body` / 17 on iOS, and on Android a cap over the
       WebView's own scaling. **Measured on main before it** (API 36
       emulator, WebView 133): Android already followed the system font
       scale with NO cap, root 32px at 2.0; iOS followed nothing. **Cap
       23/17 = 1.353** (iOS xxxLarge, the largest non-accessibility size);
       accessibility sizes and Android 1.5 to 2.0 get the cap. Amounts,
       dates and review states wrap instead of truncating; on main the
       Queue card cut its date line at the default size.
       - **The Android build defect from #309: FIXED by #311.** From #309
         (`12a24834`) to #311, `colors.xml` carried `--sa-accent` inside an
         XML comment and `gradlew assembleDebug` failed with "The string
         "--" is not permitted within comments". #311 rewords the comment;
         `textScale.test.ts` ("Android resource XML") reads every XML under
         `android/app/src/main` and fails on a double hyphen in a comment,
         with a planted comment as its control. That test guards this one
         spelling; a CI job that BUILDS Android is "Android build in CI"
         under KEPT OUTSIDE BOTH TRACKS.
       - **Store submission: do NOT tick "Larger Text"** in the App Store
         Connect accessibility labels while the cap stays at 23/17 (about
         135%). Apple's criterion: text can be enlarged "to at least 200% or
         the maximum font size for the system"
         (developer.apple.com/help/app-store-connect/manage-app-accessibility/larger-text-evaluation-criteria,
         read 2026-10-13). Revisit only if PRs 3 to 6 make room to raise
         the cap (`TEXT_SCALE_CAP` in `src/native/textScale.ts`, and the
         `min()` in `index.css` that a test holds equal to it).
       - **The app icon in #309's Detail screenshots was mock data, not a
         defect:** that session's harness set `signedFileUrl` to
         `/icons/icon-512.png` (its own script, in its transcript), and
         Detail renders only `doc.signedFileUrl` there.
    3. **Home and Detail: MERGED 2026-10-13 as #315 (`9922e79b`), TestFlight
       build 29** (run 38434756360: "ARCHIVE SUCCEEDED", "Uploaded build 29
       … for commit 9922e79b…"; `gh run view 38434756360 --log`), served on
       the web and by the backend's `/api/version` at merge. Home's
       totals on a raised card under an eyebrow; Detail's facts as "What was
       read", one column of inset cells. Eyebrows and cell labels use
       ink-secondary, because ink-muted measures 4.27:1 on the light page
       and 4.49:1 on the inset (`softSurfaces.test.ts`). Carries the
       `gradlew` mode and the Gradle checksum line. "Android build in CI"
       went first (#313, done). Proven like PR 2 (rule 6): the proof
       harness, the simulator, the emulator, the browser, screenshots on a
       private page. The owner judges the design from that page; he looks on
       his iPhone only when he chooses (rule 5), never as a step a report
       asks of him.
    4. **Queue, Search, Activity: MERGED 2026-10-14 as #319 (`9e1c48ac`),
       TestFlight build 31** (run 38578719203: "ARCHIVE SUCCEEDED",
       "Uploaded build 31 … for commit 9e1c48ac…"; `gh run view 38578719203
       --log`). Squash-merged pinned to head `6590893…`. Served at merge:
       the bundle at www.scan-action.com embeds `9e1c48ac` (Vercel production
       deployment `dpl_CH3XSqqPeQcbgxSroos47UV6SJfk`, READY), and the
       backend's `/api/version` reported `9e1c48ac`.
       Search's headings become eyebrows and its month totals sit on the
       raised totals card; Queue's Approve and Reject take the card shadow;
       Activity's status drops under the file name at a large text size.
       A contrast audit over every text node of six screens found, on main,
       muted text on the light page (Search, Activity; 4.27:1) and Detail's
       amount-field currency (3.97:1); fixed. Activity's subtitle no longer
       says "(v1: Top 100)".
       - **Filed, not fixed: Home's currency codes wrap unevenly at the
         largest text size** (the owner's review of #315). In Arabic at
         accessibility xxxLarge, "USD" drops under 12,989.92 while "MAD"
         stays beside 1,250.00: each row wraps on its own width, and the
         longer figure runs out of room first. Not a defect (nothing is cut
         or overlapped). Both fixes change the approved Home: put every code
         on its own line (changes the default layout) or step the figures
         down at the largest size (smaller amounts). It belongs to the Home
         redraw, which waits on the owner's reasons ("Home last" above).
    5. **Sign-in, Settings, the sheets: MERGED 2026-10-14 as #321
       (`039328ac`), TestFlight build 32** (run 38612554505: "ARCHIVE
       SUCCEEDED", "Uploaded build 32 … for commit 039328ac…"; `gh run view
       38612554505 --log`). Squash-merged pinned to head `f026afae…`. Served
       at merge: Vercel production deployment
       `dpl_7qqLVMamADChPeinzKZfpnGoyt72` READY with www.scan-action.com,
       its bundle embedding `039328ac`; the backend's `/api/version`
       reported `039328ac`. As opened (2026-10-14): The paywall, the processing tray and the Pro welcome
       move from raw `slate-*` / `blue-*` / `emerald-*` classes onto tokens,
       as lifted sheets (`sheetClass`); the capture, upload and
       delete-account sheets take the same surface. The paywall's words,
       links and Paddle wiring are unchanged (Apple 3.1.3(f) as today). The
       confirm screen's title now names the cause (invalid link, refused
       link, no answer, timeout) in en, fr and ar; before, every failure
       read "This link no longer works", a connection failure included. Two
       contrast failures found on main by the every-node audit, fixed:
       Settings' Delete account button (white on the danger fill, 4.08:1)
       and the language switcher's unchosen languages (muted on its track,
       3.97:1). Merging starts a TestFlight run (`apps/frontend/**`).
    6. **Landing and the legal pages: MERGED 2026-10-14 as #323
       (`330b651f`), TestFlight build 33** (run 38651665618: "ARCHIVE
       SUCCEEDED", "Uploaded build 33 … for commit 330b651f…"; `gh run view
       38651665618 --log`). Squash-merged pinned to head `98f69ef9…`. Served
       at merge: Vercel production deployment
       `dpl_zi9BnHPbiCssKj2jeMAt1goZ5pUJ` READY with www.scan-action.com;
       the backend's `/api/version` reported `330b651f`; the five legal
       pages rendered from www had the same text, title and meta tags as the
       previous production deployment (`039328ac`), and both `/.well-known/`
       files were byte-identical. **THE RESTYLE IS COMPLETE: PRs 1 to 6 are
       merged** (#309, #311, #315, #319, #321, #323). As opened: Styling only: the legal pages' rendered text is
       byte-identical to main in 80 of 80 frames, and as served by the
       preview against production. Fixed on main: 8 failing contrast pairs,
       the landing scrolling sideways at phone width, the hero's lines
       overlapping, and a header pill with no background
       (`bg-surface-raised/95` emits no CSS). Merging starts a TestFlight run.
       - **Decided in #323: two separate PRs follow.** (1) The launch screen
         and splash, native: on Android 12+ the system splash shows the
         launcher icon on the system's default background, never `#0F1014`
         nor `splash.png` (`styles.xml` sets only `android:background`;
         API 36 emulator); the iOS launch screen was not witnessed (run
         38646101154 hung recording, cancelled), and `scaleAspectFill` on
         the 2732 square image predicts the mark at about 96% of a phone's
         width. (2) Increase Contrast and Reduce Transparency, web only:
         the WKWebView reports `prefers-contrast: more` when Increase
         Contrast is on (run 38636861009); the only rule today swaps
         shadows for a ring.
       - **Flagged, not changed:** the landing's "the price on this page is
         the price at checkout" (a static $9 / $59 against a localized,
         tax-aware Paddle total; ask Paddle whether those price ids are
         tax-inclusive in USD), and no `robots.txt` or `sitemap.xml` (both
         answer 200 with the app's HTML).
       - **(1) The launch screen and splash: MERGED 2026-10-15 as #325
         (`0fedd179`), TestFlight build 34** (run 38659076709: "ARCHIVE
         SUCCEEDED", "Uploaded build 34 … for commit 0fedd179…"; `gh run
         view 38659076709 --log`). Squash-merged pinned to head
         `a15b2518…`. Served at merge: Vercel production deployment
         `dpl_3WG62mFArrDv92rAUDdzp4Gh7Ye9` READY with www.scan-action.com;
         the backend's `/api/version` reported `0fedd179`. **DESIGN WORK
         BEFORE SUBMISSION IS COMPLETE.** The Android half reaches users only
         in the next Play release. As opened (2026-10-15): iOS: the storyboard drew the square splash
         aspect-fill, so the mark spanned 74.7% (iPhone SE) to 91.4%
         (iPhone 16 Pro Max) of the width; aspect-fit gives 42.1% on both.
         Measured by the new `ios-audit.yml` job "iOS — launch screen
         geometry", which renders the storyboard on the simulator: red on
         main's storyboard (run 38654879433, throwaway `proof/launch-red`),
         green on #325 (run 38654825013). Android 12+: `values-v31` sets
         #0F1014 and a flat mark, 32.4% of the width on the API 36 emulator
         (the system masks the icon to a 192dp circle, so 42% is not
         reachable there); Android 11 and earlier are pixel-identical before
         and after (API 30 emulator). Merging starts a TestFlight run.
       - **(2) Increase Contrast and Reduce Transparency: DEFERRED by the
         owner on 2026-10-15 to after the App Store submission.** Every text
         pair already passes the every-node contrast check at default
         settings; this is an accessibility improvement, not a visible
         defect. The evidence for the later PR stands: the WKWebView reports
         `prefers-contrast: more` when Increase Contrast is on (run
         38636861009), and the only rule today swaps shadows for a ring.
       - **Open flags, each the owner's to decide:**
         - The landing's "the price on this page is the price at checkout"
           depends on Paddle's settings, which only the owner can see:
           whether the $9 and $59 price ids are tax-inclusive and charged in
           USD. Question for Paddle: are these price ids tax-inclusive, and
           is local-currency pricing on for them?
         - No `robots.txt` or `sitemap.xml`: both answer 200 with the app's
           HTML page.
         - **New (2026-10-15): the privacy policy in the Arabic interface is
           in English except section 4,** which follows the reader's language
           (`PrivacyPolicy.tsx`, `data-privacy-sign-in`). A mixed-language
           page. It is legal text, so whether to translate it (and who
           approves the translation) is decided separately, never in a
           restyle.
    - **What the proposal got wrong, corrected 2026-10-12 from git:** it said
      the "inferred-total flag" did not exist. It does: #279 (`b1f78c16`,
      2026-10-04) added `totalProvenance.ts` (confidence 0.6, sourceSpan
      `Inferred Total`, reason `Total not printed`), and Detail shows it as
      the reason sentence `reasonTotalNotPrinted` under "Needs your
      attention" with the amount field, not as a chip; #280 (`2371c9bd`)
      touched the PDF preview and the processing chip, not the total. Never
      removed; `inferredTotalDetail.test.tsx` passes on `main`. The grep had
      looked for the word "inferred" in the frontend, which names it by the
      reason string. It is a fourth review state for PR 3 to style, not add.
    - **The proposals page drew the header mark as a plain teal square.**
      That was the mockup's own CSS (a placeholder), not a defect of #307:
      `BrandMark` at the header's 28px on `main` keeps its corners and
      check in both themes (rendered from the component, 1x and 3x).
- [ ] **2. The design system, in code.**
  - **Started in the ledger-home PR (2026-09-24):** `components/ui/`
    (`CategoryIcon`, `Panel`, `CountChip`) and the figure / code / label / meta /
    count hierarchy written in `CountChip.tsx`. **The rollout PR (opened
    2026-09-25, after #245 merged as `5b46645`)** moves Search, Queue, Detail,
    Activity, Settings, the result table and the tab bar onto those pieces,
    adds `IconTile` (every non-category icon in a tile) and `DocumentIcon`
    (the category tile from the `category` fact, else a neutral document tile,
    never an invented "Other"), and `lib/documentCategory.ts`, so a receipt is
    the same category on the home, its row and its detail. Detail keeps its
    structure: the result screen is step 3's, redrawn from zero. Settings loses
    the "System information / Coming soon" panel (see APPLE TRACK 2.1(a)).
    `designRollout.test.tsx` holds it. **EXPIRY:** that PR merges.
  - **The owner's judgement of the rollout (2026-09-25, iPhone, `81a2b6d`).**
    Home, Queue, Activity, Settings and the tab bar are approved. **Search and
    Detail are NOT:** "complicated and disorganised", "not modern", "look as if
    they belong to another app". The rollout gives them shared surfaces only;
    each is redrawn from zero in its own PR, Detail under step 3 and Search
    under step 6.
  - **Bills moved off amber in the rollout PR.** `#B7791F` sat 7.4 ΔE from the
    amber review-chip text (`--sa-warning-text`) and read as the same colour
    (owner, 2026-09-25). It is `#5C940D` now, 61 away; `categoryPalette.test.ts`
    compares every fill against the warning text too, with the old Bills as
    the control that fails.
  - Tokens, a type scale, and core components: sheet, list row, field, button,
    tab bar, nav bar.
  - Colour tokens are defined as channels, so opacity modifiers work. Today
    `bg-surface/40` (`DashboardScreen.tsx`, `AreaChart.tsx`) emits no CSS at all:
    Tailwind 3.4 generates no rule for an alpha modifier on a `var()` colour.
  - Carries "Mobile type scale (<md)" and "Step 3".
  - **EXPIRY:** the system ships without repainting the finished landing.
- [ ] **3. The loop.**
  - A native document scanner on both platforms.
  - A reading state that shows the document at once, with its image.
  - A result that shows the image with its fields, edits in place, and flags only
    what needs the owner.
  - Measure extraction success and the "Needs review" rate on his real receipts,
    judged only on rows the current code wrote.
  - **The native scanner, iOS: BUILT 2026-09-30, UNJUDGED until the owner has
    used it on the TestFlight build that follows its merge** (standing rule 5).
    - **What it is:** Apple's VisionKit document camera
      (`VNDocumentCameraViewController`, public API only) behind a plugin in
      the app target, `ios/App/App/DocumentScannerPlugin.swift`, registered by
      `MainViewController.swift`, which `SceneDelegate.swift` installs as the
      root controller (`Main.storyboard` names it too, and that alone did
      nothing: UIKit builds the storyboard scene, then the scene delegate's
      line replaces it). No package was added: `Package.swift` and
      `Package.resolved` are untouched.
    - **The launch smoke test, and what it caught on its first day.** A build
      is not a launch, so `ios-audit.yml` now boots a simulator, installs and
      starts the app with `SA_LAUNCH_SMOKE=1`, and reads the marker file
      `MainViewController` writes (simulator builds only): the class ran, the
      web view finished loading the bundled page as a native Capacitor page,
      the scanner plugin is registered in it. Runs 36727666450, 36730444641
      and 36772794873 (2026-09-30) stayed red on the real branch with no
      marker while the storyboard change was the only wiring: the scene
      delegate still created the plain bridge controller in code, so the
      plugin was never registered and the scanner would have been silently
      absent on the phone, the capture sheet falling back to the camera every
      time. Controls: a storyboard naming a class that does not exist (run
      36727665346, "Unknown class ... in Interface Builder file") and the
      scene delegate with the plain controller, both red. The test costs
      about 15 minutes of free macOS time, most of it the first boot of the
      simulator.
    - **Why not a package.** `@capgo/capacitor-document-scanner` 8.4.6, the
      one maintained plugin with a Swift package, was read on 2026-09-30: its
      `DocScanner.swift` looks up the private class
      `VNDocumentCameraViewController_InProcess`, exchanges its
      `documentCameraController:canAddImages:` and reads `_targets`, `_target`
      and `_action` off gesture recognizers (Apple 2.5.1: public APIs only).
      `@capacitor-mlkit/document-scanner` is Android only by its own README.
      `capacitor-document-scanner` 2.0.0 is Capacitor 5 and CocoaPods, last
      released 2023-05.
    - **What the leaders ship, read the same day.** Expensify's own issue
      (#101916, opened 2026-09-22): "receipt capture on mobile is a viewfinder
      and a shutter", the saved image "the raw frame"; edge detection is a
      project it has just opened. Dext's help page: Single, Multiple and
      Combine modes, up to 50 photos; nothing about cropping.
    - **The contract** (`src/native/documentScanner.ts`): a plugin named
      `DocumentScanner` with `isSupported`, `scan`, `discard`. Android later
      implements the same three over ML Kit's document scanner (Google Play
      services) and adds `'android'` to `SCANNER_PLATFORMS`; no other web
      code changes.
    - **The fallback, held by `documentScanner.test.tsx`:** the camera input
      that was the whole capture path is reached on the web, when the plugin
      is missing from the binary, when the device does not support scanning,
      when the scanner fails (the sheet says so and the button becomes "Take
      photo"), and after a cancel (back on the chooser). The eight sheet tests
      fail against the previous `CaptureSheet.tsx`.
    - **Several pages become ONE PDF** (the owner's objection to "page one
      only", upheld). What was read: the upload route accepts
      `application/pdf` up to 10 MB (`documentRoutes.ts`); `geminiAdapter.ts`
      hands the whole buffer to the model inline with its mime type, in both
      the single-document check and the extraction, so every page is read; a
      long receipt carries its total on the last page, and the total is the
      one field the prompt calls mandatory, so page one alone would lose it.
      In the owner's three organisations 2 PDFs were ever uploaded, both
      `COMPLETED` (read-only count by file extension and status, 2026-09-30,
      control: 159 images); their page counts are unknown, so **a multi-page
      PDF through extraction is unmeasured**. The plugin makes the PDF fit
      10 MB by stepping the page size and JPEG quality down, and refuses
      (`TOO_LARGE`, "scan fewer pages") when it cannot. The sheet says how
      many pages were scanned and that they go as one document.
    - **The cost of that ruling, stated:** VisionKit has no public page
      limit and no way to tell two receipts from two pages. Two different
      receipts scanned in one go become one PDF, which the single-document
      check is there to refuse (`NEEDS_REVIEW`, no extraction). The sheet's
      note says to scan one receipt or invoice at a time. Dext's "Multiple"
      mode (several receipts, one upload each) is not built: a burst of
      uploads is what met the quota on 2026-09-08 and 09.
    - **A PDF has no picture on the result screen: FIXED where the browser
      can draw one (the reading-state PR, 2026-10-04).** `lib/pdfPreview.ts`:
      on an iPhone (WKWebView draws PDFs natively) and wherever
      `navigator.pdfViewerEnabled` is true, the first page sits in the same
      card a photo gets, in a frame that takes no taps so the card still
      opens the original; on Android and anywhere unknown the link row stays
      as it was. Held by `pdfPreview.test.tsx`. The frame on a real iPhone,
      with a real Supabase signed URL, is unwitnessed until the owner scans
      two pages on the build; a frame that shows nothing there means the
      storage response, not the code path, and the link below it still works.
    - **Guards added with it.** The purpose-string and privacy-manifest
      audits now read the app target's own Swift, and fail on an `Info.plist`
      without the camera string (`iosPlatform.test.ts`). A private-API scan
      reads the sources there and the binary's strings in `ios-audit.yml` and
      in the archive step, each proven first on a planted sample carrying the
      Capgo plugin's own lines.
    - **What no run before the phone can show:** the scanner's screen, the
      edges it finds, the camera permission prompt, the bridge reading the
      temporary file (`Capacitor.convertFileSrc`), the PDF's real size and
      whether its JPEG pages are embedded as they are. The simulator build
      proves the project compiles and links; VisionKit reports the scanner
      unsupported on a simulator.
    - **The owner's test on the build:** one receipt; one long receipt over
      two pages (the PDF, and whether the total is read); cancel; Choose file
      still working. **EXPIRY:** he has judged it, and the multi-page
      extraction is a measured number.
    - **Judged on build 1.0.0 (13), 2026-09-30 to 10-01 (run 36789875056,
      attempt 2, `5cee03c5`); the owner moved on 2026-10-04 and ruled that
      nothing below blocks other work.** One receipt: PASSED, witnessed. Two
      pages: reported fine by the owner, NOT witnessed (no screenshot of
      "Pages scanned: 2"). Cancel and Choose file: NOT DONE.
      **The database does not hold a multi-page scan.** Every upload whose
      name the scanner writes (`scan-<stamp>.jpg|pdf`,
      `src/native/documentScanner.ts`) is one of two, both `.jpg`, both in the
      owner's organisation `5ce3e185`, at 2026-09-30T23:43:45Z and 23:53:33Z;
      a scanner-named `.pdf` has never been uploaded (control: 393 documents
      in all, 5 of them PDFs from the file picker). A two-page scan makes a
      PDF by construction (`DocumentScannerPlugin.swift`, `pageCount == 1`
      is the only JPEG branch), so whatever "two pages" was, it did not reach
      the backend as one document. Instrument: from `apps/backend`, inside
      `SET TRANSACTION READ ONLY`, count `Document` rows whose
      `originalFileName ~ '^scan-[0-9]'`, by extension. The EXPIRY above is
      not met: the several-pages-one-PDF path has never run end to end.
  - **The result screen (Detail): REDRAWN FROM ZERO in the detail PR
    (opened 2026-09-25); open until the owner has judged it on his iPhone.**
    The owner rejected the previous one on 2026-09-25 (see "The owner's
    judgement of the rollout" under step 2).
    - **What it shows now, top to bottom** (`DocumentDetailScreen.tsx`): the
      category tile, the merchant as the title, the amount the ledger counts
      (`lib/ledgerAmount.ts`, "Edited" when corrected), the date printed on
      the receipt, ONE status; then "Needs your attention" as plain sentences
      with the fix actions and the retry inside it, only when something needs
      him; the receipt as a card that opens the original; the facts as rows
      with the file name last; Approve / Reject sticky while it waits.
    - **Cut:** the file name as the title, "Verified AI intelligence
      extraction", the 83% badge, the "99% match" labels, the relationships
      section, the status shown three times.
    - **What the leading apps showed (help pages read 2026-09-25).** Dext:
      one state (To review / Ready) and a list naming the exact missing
      fields. Expensify: the failure names the missing fields, errors sit on
      the field they concern. Ramp: a "(required)" label per field, actions in
      one sheet. QuickBooks: the status label under the amount. None shows a
      per-field confidence to the user. Taken: one state, a named list with
      the fix in place. Improved on: the amount leads (none of them puts it
      first), and problems are sentences a person can read, not labels.
    - **Kept, proved byte for byte or by unchanged tests** (the PR lists
      each): Approve, Reject and Retry; the fix-action writes; the
      `detailFacts.ts` allowlist; the lockout handling; the image fallback;
      the money rules; RTL.
    - **The owner's second judgement (2026-09-25, Arabic, the Joe's Pizza
      invoice): the top card approved; four defects fixed in the same PR:**
      the image no longer renders full size inline (a fixed-height cropped
      card that opens the original); Approve / Reject are `fixed` to the
      viewport, clear of the tab bar and the safe area (a `sticky` child of
      Layout's `overflow-y-auto` main never stuck; CLAUDE.md records how the
      screenshot missed it); the total no longer repeats as a row and the file
      row says "file"; every reason and fix-action sentence rewritten in
      plain, specific en/fr/ar.
    - **What the rule engine does not carry, and the smallest change that
      would.** `decision_reason` is a fixed English phrase per rule
      (`ruleEngineService.ts`: A amount > 500, B food and > 50, C no amount,
      D same merchant and amount as another document). So a sentence can
      name the CHECK ("the amount is above the review limit", "another
      receipt has the same merchant and amount") but not the FIGURE (the
      limit, the other receipt). Proposal, not done here and not a rule
      change: the engine writes one more fact, `decision_detail`, a JSON
      string per fired rule (`{ rule: 'A', limit: 500 }`,
      `{ rule: 'D', documentId }`), and the screen reads it to say "above
      500 MAD" and to link the other receipt. Nothing reads or counts that
      fact, so it moves no money.
    - **APPROVED by the owner on his iPhone at `8dbda49` on 2026-09-25**
      (Arabic, the Joe's Pizza invoice: the amount, one status, specific
      sentences, the compact receipt card, and Approve and Reject without
      scrolling; "simple and good"). Merged as #248 (`cc8b0c9`). **EXPIRY
      MET.**
    - **What is wrong above the image.** The title is the file name. "Verified
      AI intelligence extraction" appears on documents that say "Needs review".
      The status is shown three times: the badge, the decision banner and the
      Status tile. The Date tile is the UPLOAD date, while the ledger dates the
      same receipt by `TRANSACTION_DATE`. The amount, the one figure a money
      app leads with, first appears in the facts below the image.
    - **What it must keep, behaviour unchanged:** Approve, Reject and Retry
      extraction (the `reextractable` gate included); the fix actions and what
      they write; the facts allowlist in `detailFacts.ts`; the lockout
      handling; the image fallback; RTL.
    - **Money rule:** the amount at the top is the one the ledger counts (a
      correction beats the extraction, in the extraction's currency, marked
      "Edited" as on Home).
    - **The native scanner and the reading state stay in this step** and wait
      for the iOS build (THE STAGE, item 4). This PR redraws the result screen
      only.
  - **EXPIRY:** it ships on both native builds, with that measurement.
- [x] **4. Home: the ledger home. DONE: approved by the owner on his iPhone at
  `5a4eec1` (English and Arabic, 2026-09-25) and merged as #245 (`5b46645`).**
  His words on the last judgement: the coloured tiles, the four treatments
  inside each card, the plurals, the review card and the single scan button
  all work; the one change asked for, "Other" off grey, went in before the
  merge. Its precondition held: the duplicate
  write ran 2026-09-24 and the dry run, re-run, planned 0 changes. What it
  shows: one figure per currency, category cards, what needs him, and the
  receipts as transactions (`LedgerScreen.tsx`; every rule and its evidence
  in `lib/ledgerView.ts`).
  - **Changed from "the dominant currency as the figure, other currencies
    subordinate" (ruled 2026-09-24, on the owner's brief).** Every currency
    gets a figure of the same size. Choosing a dominant one means comparing
    amounts across currencies, which is a conversion in disguise: INR 290 would
    outrank USD 50. The figures stay in the order `/api/ledger` returns them,
    the unknown currency last.
  - **It replaces the old home at `/dashboard`**; the workspace dashboard (CSV
    export, activity, stats) moved to `/overview`, one tap from the ledger's
    footer, until design step 6 redraws it. Its "Data coming soon" placeholders
    are no longer the first screen of a new account.
  - **The owner's first judgement (2026-09-24): the money was right, the look
    was not.** Icons blended into cards. Answered in the same PR: each
    category got a solid colour tile with a white glyph, and figure, label and
    count each got their own treatment. Arabic and French plurals now use every
    CLDR form. Scanning has one home on a phone, the tab bar's camera button.
    The "needs review" card names both of its numbers: this month's receipts
    and the Queue's total over all months (`GET /api/stats` pendingCount, the
    badge).
  - **EXPIRY MET 2026-09-25:** the owner used it on his iPhone and ruled on it.
  - **REOPENED 2026-09-25: the owner is not satisfied with the Home screen's
    design,** although he approved it at #245. It is redrawn in its own PR.
    - **Third in the ruled order (Search, Login, Home), and NOT to be started
      until the owner has given his reasons** (ruled 2026-09-25).
    - **His reasons are not yet recorded.** Ask them before designing: a
      redraw without them risks a third round on the screen he opens every
      day.
    - **What must hold:** the money rules of step 4 (one figure per currency,
      never summed; money only from `/api/ledger`) and the ledger and
      no-cross-currency tests, unedited.
    - **The row that tiled a receipt with no category as Other: CLOSED by
      #255 (2026-09-26).** `ReceiptRow` reads the category through
      `wornCategory` and draws the neutral tile for none and for the
      backend's fallback "Other"; `documentWearsNoOther.test.tsx` holds it.
      The Other card on Home still totals those receipts.
    - **EXPIRY:** the owner approves a redrawn Home on his iPhone.
- [ ] **5. First run.** Login and signup, an email confirmation that returns to
  the app, the icon and splash, every "coming soon" removed, `ProfileScreen.tsx`
  deleted, and the in-app privacy link.
  - **Login: APPROVED by the owner on his iPhone on 2026-09-26 and merged
    inside #255 (`402ae72`).** The password policy, the recovery routing and
    the lockout were proven byte-identical in that PR. The rest of this step
    (email confirmation back into the app, icon and splash, the "coming
    soon" removals, `ProfileScreen.tsx`, the privacy link) is still open.
  - **The code half MERGED 2026-10-09 as #294 (`8031ae3a`), TestFlight build
    21** (run 37912863180; CI 37912863195 and password-policy drift
    37912863265 green on the push). Removed: the native plan sheet's "Pro is
    coming soon" / "coming in a future update" (en/fr/ar), and
    `ProfileScreen.tsx` with `moreSettingsSoon` and five other keys. Its
    import and `profile` route left `App.tsx` in `67feaa5` (2026-03-27), and
    its JSX literal was in 0 production bundle files (the control was in 1).
    The terms and privacy line is now on Login in both modes and on native.
    The English privacy and terms bodies are pinned LTR under the Arabic
    UI. `firstRunPlaceholders.test.tsx` holds it.
  - **Still open in this step:**
    - **The confirmation and reset links back into the app.** Route: universal
      links / App Links on `https://www.scan-action.com/auth/confirm`, with
      that page as the web fallback. **PR A MERGED 2026-10-09 as #298
      (`5f037880`), TestFlight build 23** (run 37955763659; CI 37955763685
      and password-policy drift 37955763673 green). `assemble.sh` passed
      with a 37-file web bundle carrying `app-links/*.json` (`cap copy ios`
      reproduces 37). Production serves `5f037880`. `/.well-known/
      apple-app-site-association` and `/.well-known/assetlinks.json` answer
      200 with no redirect, as `application/json`, byte-identical to the
      repo. `/auth/confirm` with a fake token got Supabase's real 403 and
      the failed page in en and ar. The first cut, `public/.well-known/`,
      failed ios-audit 37943266429 (`assemble.sh` refuses hidden files and
      extensionless names); the files are served by a Vercel rewrite now.
      - **Read live 2026-10-09 (Supabase, owner's Chrome profile):** Site URL
        `https://www.scan-action.com`; Redirect URLs
        `https://www.scan-action.com/**` and
        `https://scan-and-action-git-*-tornidomaroc-webs-projects.vercel.app/**`
        (no change needed). Custom SMTP on, sender `noreply@scan-action.com`
        ("Scan & Action"), `smtp.resend.com:465`, 60 s per-user interval.
        Both templates linked `{{ .ConfirmationURL }}`, a `supabase.co`
        address, so the tapped link could never be a universal link.
      - **ROLLBACK: the two templates as they stood before the 2026-10-09
        change**, read from the console's editor model and proven identical
        by an in-page equality check (Reset: 832 characters). To roll back,
        paste each body back into Authentication › Emails › Templates and
        Save. The subjects did not change.
        - Confirm sign up, subject `Confirm Your Signup`, body:

          ```html
          <h2>Confirm your signup</h2>

          <p>Follow this link to confirm your user:</p>
          <p><a href="{{ .ConfirmationURL }}">Confirm your mail</a></p>
          ```

        - Reset password, subject `Reset your Scan & Action password`, body:

          ```html
          <h2>Reset your Scan &amp; Action password</h2>

          <p>Hello,</p>

          <p>We received a request to reset the password for your Scan &amp; Action account ({{ .Email }}). Click the button below to choose a new password.</p>

          <p><a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:12px 24px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;">Set a new password</a></p>

          <p>If the button does not work, copy and paste this address into your browser:</p>

          <p style="word-break:break-all;font-size:13px;color:#444444;">{{ .ConfirmationURL }}</p>

          <p>This link can only be used once. If you did not request a password reset, you can safely ignore this email and your password will stay the same.</p>

          <p>Scan &amp; Action<br><a href="https://www.scan-action.com">www.scan-action.com</a></p>
          ```

      - **CHANGED 2026-10-09, after #298 was live and verified** (the owner's
        approval, his turn of 2026-10-09). In each body, every
        `{{ .ConfirmationURL }}` became
        `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
        (Confirm sign up, 1 place) or `…&type=recovery` (Reset password, 2
        places: the button, line 7, and the copy-paste address, line 11).
        Nothing else changed; the subjects are unchanged. Before each edit,
        the live text was checked to equal the rollback above. After saving,
        a fresh tab read back 181 characters (Confirm) and 926 (Reset), equal
        to the approved text, with no `ConfirmationURL` left. Supabase offers
        no preview with data, and the owner ruled out a test mail that would
        expose a live token, so the stored text is the verification.
      - **WITNESSED 2026-10-10 (web signup), see below: a real confirmation
        mail end to end.** Before that, the
        session does not create accounts on production (its safety rules,
        whether through the browser or the API), and reading a reset link
        for a real account would put a live token in a transcript. **The
        smallest step needs the owner once:** sign up in the app with a
        plus-alias of his Gmail (for example
        `tornido.maroc2024+confirm1009@gmail.com`) and any password his
        password manager generates (never needed again). The session then
        reads the mail's link (Gmail; if the classifier refuses the body
        again, as on 2026-10-08, it says so), checks that it points at
        `https://www.scan-action.com/auth/confirm` with a `token_hash`,
        opens it headless, and reads `email_confirmed_at` (read-only). The
        owner then deletes that account in Supabase › Authentication › Users.
        - **Read 2026-10-10: no signup has been made yet. Nothing failed.**
          #302 recorded "the signup never landed" on a wrong premise: the
          owner had not signed up. What it measured still stands as a
          baseline: `auth.users` held 0 rows for `tornido.maroc2024+%` and
          no account newer than 2026-09-28 (control: 32 rows; the served
          bundle's Supabase ref is the backend's `DATABASE_URL` project), and
          Gmail held no mail to the alias. Neither is a failure signal.
          - **The session will not create the account**, even with the
            owner's written authorization: its safety rules forbid creating
            accounts on any host that is not local development, and an
            authorization does not lift them. This is that rule, not the
            auto-mode classifier.
          - **WITNESSED END TO END 2026-10-10, web signup.** The owner ran
            `! node D:/pw-run/signup-confirm1009.mjs` (forward slashes: `!`
            runs Git Bash, which eats backslashes). It drove the live form at
            `https://www.scan-action.com/login` headless, with a password
            generated in memory and never printed or stored, and the Railway
            backend blocked.
            - Signup: GoTrue `POST /auth/v1/signup` 200, no session,
              `confirmation_sent_at` 14:11:06Z. The app showed, verbatim: "We
              sent a confirmation link to this address. Open it to finish
              creating your account." and "Back to sign in".
            - Mail: 14:11:07Z, from `noreply@scan-action.com`, subject
              `Confirm Your Signup`, Inbox. Gmail showed the body this time.
              Link: `https://www.scan-action.com/auth/confirm` with
              `token_hash` (56 characters) and `type=email`, nothing else.
            - Opened by `D:/pw-run/open-sa-confirm.mjs` (backend blocked):
              `POST /auth/v1/verify` 200, landed on `/dashboard`.
            - `auth.users` (read-only): `email_confirmed_at` null before,
              14:11:56Z after.
            - App records: none. `User` 0 for the address, so 0 Membership,
              0 Organization, no welcome mail; `User` total 32 before and
              after. The block was needed and held: the dashboard's
              `GET /api/ledger` and `GET /api/documents/stats` were aborted.
            - What this does not show: the link opening inside the native
              app (#299, #300). The template is project-wide and the form is
              the `AuthScreen` the app bundles, so the mail is the same.
          - **Cleanup DONE 2026-10-10.** The owner deleted account
            `f6d245cf-…-c9028e770e02` in the console (the session's click had
            been denied by the classifier). Read-only after: 0 rows by that
            id, 0 by the address, `auth.users` total 32 (as before the test),
            `User` total 32. Control: the same id lookup had returned 1 row
            earlier in the session.
      - **PR B, #299, the iOS entitlement: merge only when ALL hold.**
        1. Build 23 (#298) is green: it is, run 37955763659.
        2. The owner has turned on **Associated Domains** for App ID
           `com.scanaction.app` in Certificates, Identifiers & Profiles (it
           read OFF on 2026-10-09; Sign In with Apple, known on, was the
           control) and saved.
           - **DONE 2026-10-10: Associated Domains reads ON.** The portal
             was first signed out; the owner signed in with "Sign in with
             iPhone" (no typed password), header "… - NQ23SMHXJV". On the
             edit page of `com.scanaction.app (explicit)`, 2 of 130 boxes were
             ticked before (In-App Purchase, Sign In with Apple, the known-on
             control). The session ticked Associated Domains only ("MDM
             Managed Associated Domains" left off) and stopped; the owner
             clicked Save and Confirm. A fresh tab read exactly 3 ticked
             (Associated Domains, In-App Purchase, Sign In with Apple), by the
             DOM and by eye, with Save disabled (nothing unsaved).
           - **What the save does, from Apple's docs (read 2026-10-10):**
             Account Help, Enable app capabilities: "Provisioning profiles
             that contain a modified App ID become invalid", and "Click Save.
             If a warning dialog appears, click Confirm". QA1878 (2014,
             archived): "does not affect any currently deployed apps that
             were signed with that profile", and Xcode's team profiles "are
             updated automatically". So build 23 keeps working, and the
             TestFlight job (automatic signing, `-allowProvisioningUpdates`
             with the Admin key) regenerates its profile on the next run.
             No fee is named for any capability; the program is already
             paid. Apple documents no disable steps; the rollback is the
             same page with the box cleared, Save and Confirm, which
             invalidates the profiles once more. A board-only merge does
             not start TestFlight (`paths: apps/frontend/**`); #299 does.
        3. #299 is still at head `1125b645`, rebased or not, with CI and
           ios-audit green on that head.
           - **2026-10-10: rebased onto `main` (`677c452f`), no code
             added.** `1125b645` branched from `526dd088`, before #298, so
             its green checks never built #298's native listener with the
             entitlement. After `gh pr update-branch 299 --rebase` it is one
             commit on `main`, the same two files, and its added and removed
             lines are byte-identical to `1125b645`'s. CI and ios-audit re-run
             on the new head before any merge.
        - Merging starts a TestFlight run. It is the first archive whose
          automatic signing meets the new entitlement. Watch: no "doesn't
          include the com.apple.developer.associated-domains entitlement"
          in Archive; "Uploaded build N"; Associated Domains listed on the
          build in App Store Connect; and
          `https://app-site-association.cdn-apple.com/a/v1/www.scan-action.com`
          returns our file. If the archive fails, nothing reaches App Store
          Connect, the run number becomes a gap, and reverting #299 restores
          build 23's inputs.
        - **MERGED 2026-10-10 as `6b4d0a7a` (head `d15cdeb1`), TestFlight
          build 24.** `gh pr view 299 --json mergeCommit,headRefOid`. Run
          38066341877 on `6b4d0a7a`: "ARCHIVE SUCCEEDED", "Uploaded build 24",
          and no "doesn't include the com.apple.developer.associated-domains"
          line (`gh run view 38066341877 --log`).
          - **App Store Connect, the owner's reading (no call from a
            session):** build 24 lists `com.apple.developer.associated-domains`
            with `applinks:www.scan-action.com`, and build 23 does not. To
            re-read: App Store Connect › the app › TestFlight › the build ›
            Build Metadata › Entitlements.
          - **Apple's CDN serves our file, read 2026-10-12:**
            `curl https://app-site-association.cdn-apple.com/a/v1/www.scan-action.com`
            answered 200 `application/json`, byte-identical (`cmp`) to
            `apps/frontend/public/app-links/apple-app-site-association.json`;
            `https://www.scan-action.com/.well-known/apple-app-site-association`
            likewise (200, `application/json; charset=utf-8`).
          - **Not yet seen: a tap on the owner's iPhone.** Build 24 is the first
            build that can show it. Everything below is a simulator.
      - **The native handoff, WITNESSED IN A SIMULATOR 2026-10-10 and held by
        a check from #305.**
        - **The probe** (throwaway branch `probe/ul-sim`, never merged; run
          38074908976, a free `macos-26` runner): the committed entitlements
          in the binary's `__entitlements` section under an ad-hoc signature;
          swcd fetched the association through Apple's CDN (`route: cdn`);
          `/auth/confirm` with a fake token opened the app cold and warm and
          reached its "This link no longer works" screen (Supabase's real
          403); the control `/login` opened Safari. Read from its screenshots
          and `launchctl list`. Its link step ran under `set +e` with no
          assertions, so its green proved nothing by itself. It also used the
          production Supabase project and production's association, not the
          branch's. Branch deleted 2026-10-12 (`git ls-remote` returns
          nothing). Its workflow (id 380680903) is `disabled_manually`; the
          run is kept as evidence.
        - **The check, #305 (open, not merged):** a third job in
          `ios-audit.yml`, "iOS — a confirm link opens the app, offline (no
          Apple CDN, no production, no Supabase)". The test entitlements add
          `?mode=developer` to each committed `applinks` entry; the runner's
          hosts file sends `www.scan-action.com` to a local server that answers
          only what `vercel.json` rewrites, from `dist/`. The bundle is built
          against `https://supabase.invalid`, and the confirm screen must read
          `network`. Cold, warm, and two controls (`/login`, and a tokenless
          `/auth/confirm`) that must stay in Safari, plus a static step tying
          the entitlement to `AUTH_LINK_HOST` and the association.
          - Green: run 38249600821 on `4e761f1e`. Red on purpose: run
            38253651531 on a throwaway branch (`b0a13cce`, deleted) that
            removed only the entitlement. Both halves failed and named it.
          - Not required, and should not be: its path filter would leave a
            required context pending on every PR that skips it.
          - Merging #305 starts a TestFlight run, because its simulator-only
            change to `MainViewController.swift` is under `apps/frontend/**`.
      - **PR C, #300, the Android App Link: merge when** #299's TestFlight
        run is green (so only one native change is in flight at a time), and
        #300 is at head `fcf324ee` with CI green. Merging starts a TestFlight
        run carrying no Android change. Android users get the filter only
        with the next manual Play release; then `adb shell pm get-app-links
        com.scanaction.app` on a Play-installed build must read
        `verified`. The emulator debug build reads `1024` (unverified),
        because it is signed `85:E3:…`, not with the Play key.
        - **2026-10-12: the first condition holds** (run 38066341877, #299's
          TestFlight run, `success`). `gh pr view 300 --json headRefOid`
          reads `fcf324ee`. #305 also starts a TestFlight run, so merge the
          two one at a time.
        - **DEFERRED 2026-10-12 by the owner until before the Play release.**
          Apple submission is the priority. Merge it in the run-up to the
          next Play release, not before.
        - **SUPERSEDED for head and order:** the head is `65f89380`
          (refreshed 2026-10-18) and the order is in "NOW 2026-10-26": after
          #337 (iOS 1.1) and its TestFlight run, before #333.
    - **The icon and the splash.** Order ruled 2026-10-12 by the owner:
      app icon and accent, then the iOS launch screen and the Android splash,
      then the store screenshots (step 7).
      - **The icon: concept A, #307 MERGED 2026-10-12 as `aa750c7e`,
        TestFlight build 26** (see DESIGN TRACK, step 1). One master,
        `apps/frontend/assets/scan-action-mark.svg`, generates every icon
        (iOS 1024, Android adaptive with a new monochrome layer, web, Play
        512). #307 also regenerates both splashes with the new mark at the
        approved 42% width; the splash redesign itself is the next item.
      - **RELEASE-TIME STEP for Play, never before:** upload
        `apps/frontend/assets/store/play-store-icon-512.png` as the Play
        listing icon **in the same Play release** that first ships #307's
        launcher icons. Play rejected the app on 2026-07-17 because the
        launcher icon did not match the listing icon
        (`docs/ANDROID_LAUNCHER_ICON_MISMATCH_MAP.md`). Uploading it earlier
        creates that same mismatch in the other direction. Check it in Play
        Console › Store presence › Main store listing › App icon.
      - The Android `#0F1014` splash is still UNVERIFIED on a device; the
        local emulator can show it.
  - **Login rejected by the owner on 2026-09-25.** It is redrawn in its own
    PR.
    - **What it shows today** (`AuthScreen.tsx`): a dark panel reading "Turn
      documents into actionable intelligence" and "Intellectual automation",
      and a "Continue to dashboard" button. That is the admin-panel vocabulary
      the DESIGN TRACK ruling names.
    - **Why it matters:** Login is the first screen an App Store reviewer and
      every new user sees.
    - **What must hold:** the password policy (`passwordPolicy.ts` and its
      drift test), the recovery routing, the error localisation tests.
    - **EXPIRY:** the owner approves a redrawn Login on his iPhone.
    - **Found 2026-10-15 on the simulator, not fixed (rule 6, STANDING
      RULES):** the email field takes focus on load (`autoFocus` in
      `AuthScreen.tsx`), so the keyboard is up on the reviewer's first
      screen. Run 38793495512 (`proof/signin-keyboard`): iPhone 16e, 17 Pro
      and 17 Pro Max, light and dark. The email field, the password field
      and the Sign in button stay inside the visible area and are the
      topmost element at their centre on every device (a tap reaches them;
      on the 16e the button's bottom is at 401 of 509 visible px). The flaw:
      on the 16e and the 17 Pro iOS scrolls the page by 68 to 82 px, so the
      clock, the battery and the Dynamic Island draw over the "Scan &
      Action" bar and the language pills, and the "Sign in" heading slips
      under the status bar; the keyboard's form bar also covers Continue
      with Apple and Google, which email sign-in does not need. Review risk:
      low for function. **Proposed fix, one small `AuthScreen.tsx` change:**
      no autofocus on native, so the first screen opens with the keyboard
      down, and an opaque band under the status bar as the main `Layout`
      has; proven with the same run before and after.
      **POST-LAUNCH by the owner's decision, 2026-10-17:** not part of the
      submission build (#330). The change, when its turn comes: in
      `AuthScreen.tsx` replace the bare `autoFocus` on the email `TextField`
      (the only `autoFocus` in the file) with
      `autoFocus={!isNativePlatform()}`, importing `isNativePlatform` from
      `../native/shell` (exported at `native/shell.ts:14`; `TextField`
      forwards `InputHTMLAttributes`, `components/ui/TextField.tsx:21`), so
      the web keeps today's behaviour and native opens with the keyboard
      down; then the opaque band under the status bar. Proof: run
      `proof/signin-keyboard` again on the same three devices, before and
      after, and the page scroll on the 16e and the 17 Pro must read 0.
- [ ] **6. The rest.** Documents and search, the review queue, settings with
  account deletion reachable, and the web-only paywall.
  - **Search is redrawn from zero in its own PR. DONE: approved by the owner
    on his iPhone on 2026-09-26 and merged as #250 (`4c6772a`),** after its
    route went first as #251 (`7e3172e`). What it is now: one field
    (merchant or file name), the eight category chips, a month or every
    month, the home's own rows (`components/ui/ReceiptRow.tsx`), a total per
    currency, and the receipts the ledger does not count listed apart with
    their reason and their own category tile. The notes below are the brief
    it was built to. The Detail PR it waited
    for merged as #248. The owner rejected the current screen on 2026-09-25
    (see "The owner's judgement of the rollout" under step 2).
    - **What is wrong with it.** Today it is an "ask your workspace" tool:
      "Workspace insights gallery", "At risk assets", "Executive summary",
      response times in ms. It is not a way to find a receipt. No model is
      called per search, and that stays true.
    - **What it carries:** the ask path's money answer, (f) under Step 1,
      still live. Read 2026-09-25: `sum_expenses` (`queryExecutor.ts`) sums
      `TOTAL_AMOUNT` alone, so it also ignores corrections, on top of the
      statuses and duplicates (f) records. The row-amount defect beside it
      was closed by #248.
    - **What it becomes:** a search field, category chips and a month filter,
      with results as the same rows as Home.
- [ ] **7. Store screenshots: BUILT and APPROVED 2026-10-15, in the PR that
  records this line; the upload to App Store Connect follows its merge.**
  - **What applies, read 2026-10-15:** App Store Connect's version 1.0 page
    asks for "iPhone with Dynamic Island (medium display)" (1206 x 2622 or
    1179 x 2556; Apple's screenshot specifications page lists that class
    under "Required device sizes"); "iPhone with Dynamic Island (large
    display)" (1320 x 2868) is optional and otherwise borrows the medium set.
    No iPad set: the project builds for iPhone only (`TARGETED_DEVICE_FAMILY
    = 1` in `project.pbxproj`, pinned by `iosPlatform.test.ts`). One listing
    localization: English (U.S.), primary. iPhone Duo screenshots become
    required from April 2027 for apps built with the iOS 27.1 SDK or later;
    build 34 was built with Xcode 26.6 (17F113), so not now. Guideline 2.3.3,
    read the same day: screenshots "should show the app in use" and "may also
    include text and image overlays".
  - **The plain set (#328, `1449e6f8`): REJECTED by the owner 2026-10-15** as
    a store presentation; it was uploaded that day into both Dynamic Island
    slots (5 of 10 each) and sat there until 2026-10-17, when it was replaced
    (the DONE bullet below).
    His reference: the captioned dark set of 2026-09-29 from the web harness
    (`D:\RAGHAD JAD\store-screenshots\2026-09-29\`, outside the repository),
    whose six frames he removed from "iPhone with Face ID (large display)"
    the same day (Media Manager › Remove All; the slot now reads 0 of 10 and
    falls back to the Dynamic Island large set, the console's own wording).
  - **Direction C, "Teal field": CHOSEN by the owner from three directions
    and APPROVED as built, frame 1 included.** Each frame is a real simulator
    capture of the restyled app (fictional October data) inside a generic
    phone drawn in CSS, complete to the tab bar, on the brand teal, under a
    caption he approved word for word. Captures: run 38803643978
    (`proof/store-shots-c`, app at `1449e6f8`) for frames 1, 2, 4 and 5; run
    38763571358 for frame 3, because the newer run shot Detail before the
    receipt photo loaded (the app code and the fixtures are byte-identical
    between the runs). Composition: `store/app-store/1.0/source/frame-c.html`
    rendered by `source/render-c.sh` (headless Chrome, device scale factor
    3), the screen at 0.744 of the canvas width, one scale and one caption
    position for all ten files. Checks on all ten: exact pixels, RGB, no
    alpha, caption text exact with no dash, title on two lines, the whole
    phone inside the canvas, the capture's own layout and contrast audits
    clean. `store/app-store/1.0/README.md` has the detail.
  - **DONE 2026-10-17, in App Store Connect › version 1.0 › Media Manager ›
    iPhone, from the owner's signed-in browser, with his approval of "Remove
    All" on exactly the two Dynamic Island slots.** Read before and after
    through the console's own API from the signed-in page
    (`/iris/v1/appStoreVersionLocalizations/<en-US id>/appScreenshotSets?include=appScreenshots`;
    its `sourceFileChecksum` is an MD5, compared with `md5sum` of main's
    blobs at `1033bffa`).
    - **Before:** "iPhone with Dynamic Island (medium display)"
      (`APP_IPHONE_61`) and "iPhone with Dynamic Island (large display)"
      (`APP_IPHONE_67`) each "5 of 10 App Screenshots", all ten files equal
      by MD5 and size to the plain set of #328 (`1449e6f8`); "iPhone with
      Face ID (large display)" (`APP_IPHONE_65`) 0 of 10.
    - **After:** medium, in order 01-home, 02-capture, 03-detail, 04-queue,
      05-search: `3d8bd32dfd36f42b20c209027252304a`,
      `e4041d1ee84e6124c5bbabf8049d7f52`, `4632422bdc0a525dfd490016d0361191`,
      `72b0dce8eca2a84003f226e6e9e4eb45`, `16132f6ae79c129d886fd895c34fec17`,
      all 1206 x 2622; large, same order:
      `283618315ae3681b2a57f046eb11b144`, `1196464236a0e61c96741facfd4aa5fb`,
      `383018c87c33b7511213ddde1694e530`, `3fb0e2b3c4f471c0066f155807ec090f`,
      `d3ffe25172b915edeabb953c5dac020f`, all 1320 x 2868. Every one equals
      main's file under `store/app-store/1.0/`, every one
      `assetDeliveryState COMPLETE` with no error, both slots "5 of 10 App
      Screenshots", no error text on the page.
    - **Face ID large** unchanged, "0 of 10 App Screenshots", "Using Existing
      Assets"; its help popover reads "Until assets are selected for this
      device, these existing assets will be used: App Screenshot, iPhone with
      Dynamic Island (large display)".
    - **Asset Library untouched:** the Remove All dialog states the removed
      files "will remain in your Asset Library unless they're deleted from
      there". No other slot or field, nothing submitted.
    - `store/app-store/1.0/README.md` still says the replacement "was still
      to be done" as of 2026-10-15; that sentence is dated and the README
      itself says it does not track the console. This bullet is the record;
      the README is corrected the next time a PR touches `store/`.

### Inputs, filed under the step that redraws them — not a checklist

> Most of these vanish with the screen they describe. Fixing one in place on the
> current screens is the admin-panel trap above.

**Step 1: "Money by category" — RESOLVED 2026-09-23 by ledger-first.** Home
shows money, so the two things below are now the first two commits of the
build order (see DECIDED). The detail stays here as the record of what is
wrong today. Nothing in the frontend calls `/api/reports` or `/api/expenses`.

1. **The categorizer is rebuilt: the categorizer PR carries it** (extractor enum
   in `expenseCategories.ts`, keywords demoted to fallback,
   `scripts/recategorize.ts` for the backfill, `scripts/categorizerMeasure.ts`
   for the measurement). The backfill ran 2026-09-23: 154 documents in his
   three organisations, all 154 categorized by the model, 0 by keywords, 0 scans
   charged.
   - **MEASURED 2026-09-23, replacing "43 of 47":** on the labelled copies,
     `categorizerMeasure.ts` printed **accuracy 94.1% (95/101)** and **"Other"
     share 6.9% (7/101)**, all 101 from source `extractor_backfill`. Those two
     are the instrument's figures. On the **53 distinct receipts** behind them
     (calculated, counting a receipt right only if every copy is right):
     **50 of 53 right, 6 of 53 stored as Other**, of which 5 are labelled Other
     and 1 (a freight forwarder) is a miss. Re-run, never quote:
     `cd apps/backend && npx tsx scripts/categorizerMeasure.ts scripts/categorizerLabels.json`.
   - **Read these caveats with the number, in this order.**
     1. **The labels were adjudicated by the strategy assistant, not by the
        owner.** He delegated the 53-row spot-check. That is weaker evidence
        than the bar asked for ("spot-checked by him"), and the number carries
        that weakness. One label changed in adjudication (a freight forwarder
        is Transport); three of the assistant's own labels were overruled to
        Other (trade suppliers and unnamed companies are not personal Shopping
        or Office).
     2. **The set is 53 distinct receipts after deduplication**, from 144
        labelled documents: 43 skipped as templates, forms and screenshots (they
        are not receipts and were not counted as misses or as Others), and 101
        receipt copies that repeat heavily (one supermarket receipt ten times).
        Most are stock receipt images, not his own spending.
     3. **Arabic is not covered at all**: the measurement printed
        `arabic: n=0 — NOT COVERED`, because no Arabic receipt exists in his
        accounts (two Arabic documents, an invoice template and a dashboard
        screenshot). Covering it takes new material, outside the categorizer PR:
        he scans fifteen to twenty real Arabic receipts through the app, they
        land in his organisation, and the same two scripts label and measure
        them.
     4. **Identical copies received different categories.** The Walmart
        pet-supplies receipt, five copies: Shopping ×3, Food ×2. The Northwind
        office-supply invoice, three copies: Office ×1, Shopping ×2. That is a
        property of the model on near-identical text, not of the labels, and it
        is recorded as it is: the categorizer is not deterministic across copies
        even at temperature 0. A loop input for the result screen.
   - `expenseCategorizationService.ts` lists `'stationary'` where it means
     `'stationery'`.
   - Its keyword table is Latin-only, while `persistence.ts` passes the
     original-language `rawText`.
   - Run on the nine synthetic receipts in the direction prototypes (2026-09-23),
     it called only the two café receipts Food. The grocery receipt and the
     Arabic bakery came out Other.
2. **A fresh, tested summary query: the ledger PR carries it.** `GET /api/ledger?month=YYYY-MM&tz=<IANA>`
   (`services/ledger/ledgerCore.ts` holds every rule and its evidence; the
   fixture test proves the figures; `scripts/ledgerReconcile.ts` checks them
   against a direct SQL read, read-only). Removed in the same commit, with
   the old wrong reads they carried: (a) and (b) the `monthly_expenses`
   report, (c) `find_upcoming_appointments`, (d) and (e) `/api/expenses/summary`
   with `expenseSummaryService.ts`, and `group_expenses` with the
   `ExpenseCategory` plan filter (both read `EXPENSE_CATEGORY`), plus the rule
   engine's unused `'amount'` fallback. Still open:
   - (f) `sum_expenses` counts every status, `REJECTED` included, unless the user
     asks otherwise, and it counts flagged duplicates and months by upload
     date. So the ask path's "how much did I spend" disagrees with the ledger
     home. **EXPIRY:** it reads the ledger's rules, or the ask path stops
     answering money questions.
     **CLOSED 2026-09-26 by #250 (`4c6772a`).** Both halves of the expiry:
     - **No screen asks the ask path for money any more.** Search reads
       `GET /api/search` (`services/ledger/receiptSearch.ts`), which applies
       `ledgerCore.judge` to every row, so a Search total is the ledger's
       total for the same receipts.
     - **`sum_expenses` itself now reads through `judge`** (`queryExecutor.ts`,
       pinned by `queryExecutor.sumExpenses.test.ts`), for its two remaining
       callers: `POST /api/search`, which the Android closed-testing bundle
       still calls, and `GET /api/reports/:id` (`reportController.ts`), which
       no screen calls.
     - **The measurement that ruled it** (read-only, 2026-09-25, recorded in
       #250's description; the script was not kept): in the owner's
       organisation `5ce3e185`, the old answer read USD **64,825.49** where
       the ledger reads **32,992.35**, CAD 9,638.87 against 8,067.83, CHF
       218.00 against 54.50. Across production, 3 of 24 organisations with
       money differed, 9 of 40 currency lines. The cause: 59 flagged
       duplicates and 8 rejected or unread rows carried a `TOTAL_AMOUNT`,
       and 6 corrections were ignored.
     - **The equivalence** (read-only replay on the owner's organisation, same
       day): Search against `readLedgerMonth` over 18 months, each whole month
       and each of the 8 categories, **162 comparisons, 0 mismatches**.
       `receiptSearch.test.ts` holds the same property on the ledger's own
       fixture, with a control that fails.
     - **Residual, named:** the ask path's period is still the upload date,
       not the printed one. Only the Android bundle and the unused reports
       route can see it.
   - **A corrected receipt can show the wrong amount on a Queue or Search row:
     OPEN money defect, live in production today (recorded 2026-09-25).**
     - **The mechanism.** `searchResultCard.getAmount` returns the FIRST fact
       whose `factType` is `AMOUNT`. A correction is written as a SECOND
       `AMOUNT` fact, `key: 'manual_amount'` with no `currency`
       (`documentController.ts`, the fix-action path). So a corrected
       receipt's row shows the old extracted amount, or a bare number with no
       currency, depending on the order the facts arrive.
     - **The ledger does the opposite** (`ledgerCore.ts` rule 2): the
       correction wins, read in the extracted total's currency. Home and the row
       can therefore disagree for the same receipt.
     - **Where it shows:** the Queue (an approved screen) and Search both use
       `getAmount`. The board records 9 stored corrections.
     - **MEASURED 2026-09-25, read-only:** 391 documents; 10 carry a
       `manual_amount`; all 10 count in the ledger by status; **2 of the 10
       showed the wrong amount** on their Queue / Search row (the extraction,
       the correction ignored; one in `5ce3e185`, one in another
       organisation), 8 matched because the correction re-typed the total.
       The bare-number case has 0 instances: `TOTAL_AMOUNT` always comes
       first in the include order. Re-run, never quote: replay the queue's
       include and compare the first AMOUNT fact with the ledger's rule.
     - **FIXED in the detail PR, not the Search PR** (ruled 2026-09-25 on that
       measurement: a live money defect on a screen the owner approved, and
       the detail needed the same helper): `lib/ledgerAmount.ts` applies the
       ledger's rule, `getAmount` (the Queue and Search rows) and the detail's
       top figure both use it, tested with a corrected document whose facts
       arrive in either order (`ledgerAmount.test.ts`).
     - **CLOSED by #248 (`cc8b0c9`), 2026-09-25.** A read-only replay of the
       shipped helper against production's corrected receipts gave 10
       corrected. The old row rule was wrong on 2 (`32425a09`, `3110b78d`),
       the shipped helper on 0: both now show the correction with its
       currency, marked corrected. The production bundle carries the helper.
       The rendered row was not seen on production: the owner's Chrome is not
       signed in there, and `32425a09` belongs to an organisation outside his
       three.
   - **Duplicates the rule engine never saw are counted: the re-evaluation
     PR carries the fix; the WRITE waits for the owner's order.** In each
     group of copies (same vendor, same amount as the ledger reads it) exactly
     one COMPLETED or NEEDS_REVIEW copy stays counted, and every other copy is
     flagged. Since the currency-ranking PR, the copy that stays counted is the
     one the owner marked valid while it was not a duplicate, else the one with
     the most specific currency (an ISO code other than USD, then USD, then
     none), else the earliest (`duplicateRule.ts` says why for each condition,
     and why currency still does not decide whether two copies are one
     receipt). Before #243, re-evaluating a group flagged every copy, the first
     included. `scripts/duplicateReevaluate.ts` runs that rule ONLY over the
     owner's three organisations and rewrites `decision` facts only, never on a
     row the ledger does not count by status; dry run by default. Re-run it,
     never quote: the dry run prints the plan, the groups, each group whose
     copies disagree on currency with the copy that stays counted, and the
     ledger before and after. **EXPIRY MET 2026-09-24:** the write ran
     (`--expect=50`, 50 documents, decision facts only) and the dry run, re-run,
     planned 0 changes. One limit it does not remove:
     - **A vendor misread escapes it, and the ledger home shows it.** Rule D
       matches the vendor string exactly, so a copy read as another vendor
       stays counted: the 467.85 MAD receipt has seven copies read as BIM MAROC
       (5), MHAMMADI and UNKNOWN, and still counts three times (two in Feb 2026,
       one in Feb 2024). **A known input to the ledger home:** February 2026
       in `d8b34ee3` reads MAD 935.70 from two rows side by side, same day, same
       amount, different vendor (re-run, never quote:
       `npx tsx scripts/ledgerReconcile.ts --org=d8b34ee3 --month=2026-02 --rows`).
       The screen offers no cue for it: a cue is a duplicate rule by another
       name, and this one has not been ruled on. **Nor can the owner reject the
       extra copy today:** Reject is offered only on a NEEDS_REVIEW document
       (`doc.status === 'NEEDS_REVIEW'` in `DocumentDetailScreen.tsx`), and
       these copies are COMPLETED. **EXPIRY:** a rule for this is ruled on with
       its false-positive cost measured, or the detail screen lets the owner
       reject a counted copy and he does.
   - **Two amounts that look misread, both counted.** Neither is a duplicate;
     each is one document whose extracted amount is probably wrong, and each
     sits on the ledger home as real spend. Re-run, never quote, with
     `ledgerReconcile.ts --org=<prefix> --month=<YYYY-MM> --rows`:
     - `d8b34ee3`, March 2026: a single SAR 19,790.00 receipt whose text
       carries no SAR marker (the 2026-09-24 currency census read its
       `rawText`).
     - `d8b34ee3`, July 2017: a USD row of 80,616.00, most of that month's
       USD 80,714.21.
     **EXPIRY:** each is corrected, rejected, or confirmed as right by the owner.
     - **CLOSED by the currency-ranking PR: "Rejecting an original drops the
       receipt."** Any change to one copy now re-checks its whole group
       (`duplicateGroupRecheck.ts`): an upload or re-extraction whatever its
       outcome, a fix action, a status change, and the stale sweep. Rejecting
       the copy that stays counted hands the count to the next copy, and a new
       upload that outranks it takes the count over. Proved in
       `duplicateCurrencyRank.test.ts` through `updateStatus` and
       `processUploadAsync`.
   - **The amount-correction form says MAD, and the stored correction has no
     currency.** `FixActionPanel.tsx` labels the input `s.madUnit` whatever the
     receipt's currency. The ledger reads a correction in the currency of the
     document's extracted total (8 of the 9 stored corrections re-type that
     total exactly). **EXPIRY:** the form shows the document's currency.
   - **A missing currency is stored as USD: FIXED FOR NEW SCANS by the
     currency-ranking PR, stored rows unchanged.** Until then
     `normalizeCurrency` in `geminiAdapter.ts` answered `'USD'` for no answer,
     for "UNKNOWN", for "Rs" and for `د.م.` (the Arabic dirham sign), and
     stored any other 3-letter string as it came ("RS.", "TVA"). Now
     `normalizeExtractedCurrency` keeps an ISO 4217 code, maps a symbol only
     when it names one currency (`₹` INR, `د.م.` MAD, `د.إ` AED, `ر.س` SAR,
     `C$` CAD, `A$` AUD, with `€`, `£` and `DH` as before), and stores no
     currency for anything else, which the ledger shows on its unknown line.
     "Rs" stores none: INR, PKR, LKR, NPR and MUR all print it.
     - **Evidence that stored USD misplaces money**, from the receipt images
       (read 2026-09-24, then deleted):
       - BRIGHTPATH ANALYTICS 7282.31 is a Montreal invoice printing GST + QST
         and a bare `$`, so CAD. Its three copies are stored CAD once and USD
         twice.
       - Flame Kitchen 290 is a Tamil Nadu bill printing "Grand Total : Rs
         290.00", so INR. Its two copies are stored USD first and INR later.
     - Whether those USD readings came from the adapter or from the model is
       not provable: the model's raw answer is not kept, and the old adapter
       gave USD for "$", "Rs" and "USD" alike. The adapter was a sufficient
       cause; it is not a proven one.
     - Of the owner's 144 amounts, 117 are stored USD and 4 of their texts print
       a USD marker; 63 print only a bare `$` and 50 print neither (one of them
       is the Rs bill). Instrument: from `apps/backend`, inside `SET
       TRANSACTION READ ONLY` with `SHOW transaction_read_only` asserted `on`,
       read the `TOTAL_AMOUNT` fact's `currency` and the document's `rawText`
       for the three organisations, and match `\bUSD\b|US\$` and `\$` against
       the text.
     - **Stored rows are not rewritten.** The duplicate ranking repairs which
       copy of a receipt counts, not a lone copy's currency. **EXPIRY:** a
       stored row's currency is corrected by re-extraction or by the owner, or
       the owner accepts USD on his old test receipts.
   - **A bare `$` is stored as USD.** Ruled 2026-09-24: `$` keeps its USD
     reading in the adapter until the prompt is changed, because storing it
     as none today would put every US receipt, an App Store reviewer's first
     scan among them, on the unknown line. The change: the prompt asks for the
     ISO 4217 code decided from the whole document (a printed code, an
     unambiguous symbol, the country of the merchant's address, tax names such
     as GST/QST/HST, the phone format), and for the printed symbol only when
     the document does not settle it; the adapter then maps a bare `$` to none.
     **EXPIRY:** that prompt change is measured before it merges, on paced
     uploads of the owner's `$` receipts that include non-US ones, read with
     `extractionWatch.ts` and a currency census of the uploaded rows, and
     reported with its population. It needs Gemini calls, so it needs the
     owner's order.
   - **A note on a kept duplicate un-keeps it.** The ledger counts a flagged
     duplicate once its latest `review_action` is `marked_valid`.
     `applyFixAction` in `documentController.ts` replaces `review_action` on
     every action, and a flagged row still offers "Save note"
     (`FixActionPanel.tsx`), so a note added after "Mark valid" drops the row
     out of the total again, silently. **EXPIRY:** keeping is recorded in a
     fact no other action overwrites, and the ledger reads that fact.
   - (g) `queryPlanner.ts` pushes `DocumentFact.factType` and `DocumentFact.key`
     filters on `sum_expenses`, and the executor drops them.
     That is harmless only because the executor re-applies the same literals.
     Honouring them would narrow which documents qualify, and move a money
     figure. `queryPlanContract.test.ts` sends readers here for this with
     "see WORK-QUEUE.md"; this file never carried it before 2026-09-23.

**If home does not show money:** delete those routes, and the `rep1`–`rep3` /
`repDesc1`–`repDesc3` strings. **EXPIRY:** the direction decides.

**Step 2: the system**

- **"Mobile type scale (<md)" flattens `font-black` on every phone.**
  - The block with that heading in `apps/frontend/src/index.css` sets
    `.font-black { font-weight: 700; }` inside `@media (max-width: 767px)`. So no
    screen has a heaviest weight on a phone, and on the landing's pricing cards
    the price ties the plan name.
  - The rule exists because heavy, wide-tracked uppercase wrapped letter by
    letter on phones. That reason has to be answered, not only the symptom.
  - `landingTextContrast.test.tsx` derives floors from this block, so changing it
    moves the finished landing's floors: re-measure the landing when it changes.
  - **EXPIRY:** the new type scale replaces the rule deliberately, or keeps it and
    says why in its own comment.
- **Step 3: the landing pin. The new system must not repaint the finished
  landing.**
  - The landing is finished, but it still reaches token utilities: 43 at the
    2026-09-15 count. Re-count against `tailwind.config.cjs` before relying on
    that number.
  - A system that changes `:root` token values repaints the landing in light
    mode, and `landingLightPin.test.tsx` forces the pin to follow `:root` byte for
    byte.
  - **So give the app new tokens, or convert the landing to literals first, and
    delete the pin LAST, after a measurement, never on a prediction.**
  - Measured 2026-09-13: migrating the backgrounds alone strands the foregrounds,
    with text at 1.00:1 and 44 of 62 text nodes below floor in dark. Backgrounds
    and foregrounds move together.
  - The migration skips the hero mock. `LandingScreen.tsx` quotes this ruling
    word for word, so it is kept whole on one line:
    "excluding the hero mock, which #214 made deliberately literal because it is a PICTURE of the product".
    It is about the token migration only, never a contrast exemption.
  - `tokenLiteralPairing.test.ts` reads one class string at a time, so it cannot
    see a flipping background paired with a literal foreground on a child
    element. That is exactly this migration's hazard: measure it in a browser.
  - **EXPIRY:** the system lands and the landing measures unchanged, or the pin is
    deleted after a measurement.
- **The contrast instruments' "no published figure" guard is behind.** The
  `PUBLISHED` list in `contrastSweepInstrument.test.ts` lacks four figures
  published since #231: 17.8525, 6.9627, 1.0463 and 5.9146. (1.0955 is present,
  as the control.) It matters again because the sweeps become the hygiene gate
  on new screens. **EXPIRY:** the first commit that sweeps an app screen appends
  them.

**Step 3: the loop**

- **The reading state. BUILT 2026-10-04 (the reading-state PR), UNJUDGED until
  the owner has used it on the TestFlight build that follows its merge**
  (standing rule 5). The rule it was built to: a document being read shows it,
  however the read started, and the settled state names its verdict.
  - **What it is.** A scan from `CaptureSheet.tsx` opens the receipt screen of
    the new document at once (`navigate` after `trackUpload`; the toast and the
    tray are unchanged). While the row is `PROCESSING` the screen shows the
    picture, "Reading your receipt…" in place of the merchant, the figure's
    place held, one status "Processing", and a note saying where the result
    shows; no facts, no "Needs your attention", no Approve / Reject. It asks
    again every 3 s without the skeleton (`READING_POLL_MS`), says "longer than
    usual" after 90 s and stops asking after 5 min
    (`DocumentDetailScreen.tsx`). A retry from the screen puts it into the
    same state at once and tells the tray (`useProcessingOptional`, so a bare
    render still works). The tray chip, once nothing is in flight, names the
    outcome: a failure, else a document that needs review, else "Processing
    complete" (`processingFailedChip`, `processingNeedsReviewChip`).
    `readingState.test.tsx`, `captureOpensReadingState.test.tsx` and
    `processingChipOutcome.test.tsx` hold it in en/fr/ar; each assertion was
    shown red against the behaviour it replaces.
  - **What was wrong before,** kept for the record: after a retry the screen
    went quiet (`POST /:id/reextract` set `PROCESSING`, the screen had no such
    branch, and `trackUpload` was called from the two upload sheets only); the
    tray said "Processing complete" above a `NEEDS_REVIEW` document.
  - **Not in it: the double skeleton.** Home (`LedgerScreen.tsx`) already
    refreshes without blanking (its own comment at the `refreshCount` effect).
    The screen that still blanks on `fetchData(true)` is `DashboardScreen.tsx`
    at `/overview`, which design step 6 redraws.
  - **JUDGED by the owner on build 15 (2026-10-04): the loop works end to
    end.** One receipt (`scan-20261004-022706.jpg`): the screen opened on it,
    "Reading your receipt…", then Berghotel, 54.50 CHF, Needs review from the
    duplicate rule. The no-total page (`scan-20261004-023106.jpg`): Needs
    review with the "No total line is printed…" sentence, 54.50 at the top.
    Two pages of one receipt (`scan-20261004-023738.pdf`, 2.01 MB): "Pages
    scanned: 2", one PDF, Berghotel, 54.50, Jul 30 2007 read across both
    pages. **The several-pages-one-PDF path has run end to end.** Cancel and
    Choose file: not done on the phone (rule 6 now applies; see below).
  - **Three defects he saw, FIXED in the defects PR (2026-10-04), each cause
    read from the code first, each shown before and after in the harness:**
    1. **An empty grey box where the picture should be, for the whole read.**
       Cause: `getSignedFileUrl.ts` signs a fresh ten-minute URL on every
       detail read, and the reading state's 3 s poll handed each answer
       straight to the screen, so `<img src>` changed every tick and the
       `[signedFileUrl]` effect reset it to the skeleton; on a phone network
       no load finished inside a tick. Fix: the poll keeps the first URL for
       the same document (`DocumentDetailScreen.tsx`, the tick's `setDoc`).
       Harness, image delayed 2.5 s like a phone: before, the card never
       left the skeleton; after, loaded at 4 s and 7 s and settled, one URL.
    2. **The tray chip across Approve / Reject, and over the reason field.**
       Cause: geometry. The chip is `fixed bottom-24` (96 px) for a screen
       with the tab bar; Detail has no tab bar and its bar is `fixed` at
       `safe-area + 0.75rem`, 68 px tall, so with the iPhone's 34 px inset
       the bar spans 46 to 114 px and the chip 96 to 140 px: 18 px over both
       buttons' inner halves. Fix: the tray draws no chip on `/documents/`
       routes (`ProcessingTray.tsx`); the screen carries the state itself,
       the chip returns with the list. Harness with the inset pinned to 34
       px: before, overlap 18 px measured; after, no chip, overlap 0.
    3. **The PDF preview a zoomed fragment ("Walm", a blank strip).** Cause:
       the card showed the PDF through WebKit's plugin in an `<iframe>`,
       which draws at its own zoom and cannot be told to fit or read back.
       Fix: pdf.js (`pdfjs-dist`, loaded on first use, worker as a bundled
       asset) draws page 1 into a canvas at the card's width, cropped from
       the top like a photo (`lib/pdfFirstPage.ts`,
       `components/PdfPagePreview.tsx`); any failure falls back to the link
       row the card had before. Harness: a two-page PDF built the plugin's
       way drew page 1 at 358 x 478 CSS px, the receipt's head readable.
    - **And the two-receipts-in-one-PDF outcome** (his first attempt at check
      3): the refusal is right and stays; the message was wrong because the
      refusal wrote a status and nothing else. `markAsNeedsReview` now takes
      the reason (`MULTIPLE_DOCUMENTS_REASON`, written as the decision facts),
      and Detail says "This file seems to hold more than one receipt or
      invoice, so nothing was read from it. Scan one document at a time and
      upload it again." (en/fr/ar). The emergency fallback with no reason is
      unchanged and still reads "uncertain".
    - Tests: `readingState.test.tsx` (the URL does not rotate),
      `processingChipOutcome.test.tsx` (no chip on a receipt screen),
      `pdfPreview.test.tsx` (drawn, held, fallen back),
      `multipleDocumentsDetail.test.tsx`, `ingestionService.multiDocument
      .test.ts`; four single-line mutants of the fixes each turned the
      matching file red.
  - **What the harness cannot show and the real-backend run does** (rule 6):
    the hand-off from the sheet after a real upload, a real storage URL for
    the picture, and the poll against a real read; see the defects PR for the
    run against the Vercel preview with the review account.
  - **EXPIRY MET 2026-10-04** by the owner's judgement above.
- **What a finished upload shows.** The confirmation panel in `UploadModal.tsx`
  (Done / Manage Files) sits inside the `files.length > 0` block, and has been
  unreachable since #236. Redesign it or delete it.
- **The result screen.** Decide these together:
  - The decision banner is success-tinted beside a "Needs review" status chip.
  - The confidence pill reads "99% match" on almost every row: `TOTAL_AMOUNT` had
    one distinct confidence, `0.99`, across 199 rows (2026-09-11). The mobile
    search card already omits it.
  - The facts table is a three-column `<table>` with headers, usually for two
    rows.
  - The `noFacts` empty state became reachable with #206 and has not been read
    since.
  - Where `category` goes, if the categorizer earns a place, is a layout decision:
    category is a derived judgement, not something read off the page.
- **How often a clean read says "Needs review".**
  - `isWeak` in `persistence.ts` sends a document to review when any of these
    holds (corrected 2026-09-23; an earlier version of this list named only
    three cases):
    - confidence below `CONFIDENCE_THRESHOLD = 0.98`;
    - no date, no amount, or no facts at all;
    - fewer than two of the English anchor words (`total`, `subtotal`, `tax`,
      `vat`, `amount`, `item`, `receipt`, `invoice`, `cash`, `card`, `payment`,
      `merchant`, `store`), matched as substrings of the read text;
    - a template word: "template", "sample", "example", "your business name",
      "lorem ipsum";
    - two or more multi-document markers (invoice, receipt, subtotal, total, tax,
      thank you) that each appear more than once, counted as substrings, so
      "subtotal" also counts as a "total".
  - **Read 2026-09-23: the anchor words are English-only, so a receipt printed
    only in Arabic always lands in "Needs review", however well it was read.**
    Run on the nine synthetic receipts in the direction prototypes, the gate
    flagged four, and three of those were read correctly:
    - an Arabic bakery receipt, with no anchors;
    - a terse fuel receipt, with no anchors;
    - a French pharmacy receipt, with only "total".
  - The 2026-09-23 paced run sent 2 of 4 uploads to review. Both were the invoice
    test image, whose text contains `example` and repeats `invoice` and `total`.
  - How often a real receipt trips it is unmeasured. Recomputing `isWeak` over the
    historical corpus fails its own control, so measure only on rows the current
    code wrote.
  - **MEASURED 2026-10-04 on production `2371c9bd`: 48 of 56 clean real
    receipts landed in "Needs review" with no cause on the receipt (86%,
    Wilson 95% 74% to 93%). Silent errors: 0 of the 7 that landed Processed
    (95% upper bound 35%).**
    - **Sample.** 11 distinct real receipts from the owner's own uploads (of
      95 unique stored files; the rest were templates, stock mock-ups, AI
      images, earlier sessions' fixtures and copies), and 45 of a seeded
      random 140 drawn from Wikimedia Commons' receipt categories (3,532
      photos free-licensed, taken 2010 or later), kept when whole, single and
      legible. Licences: CC BY-SA 4.0 (36), CC BY-SA 3.0 (4), CC BY 4.0 (2),
      CC0 (2), public domain (1). Regions follow Commons: mostly Dutch,
      Taiwanese, Japanese, Polish; 9 English-language receipts in all.
    - **Method.** Merchant, total and date labelled from each image and
      written to disk before any upload. Uploaded one at a time through
      `POST /api/documents/upload` as the owner (org `5ce3e185`), the same
      endpoint Choose file uses; each settled before the next. Cause of each
      status recomputed read-only from the stored text with the conditions of
      `updateDocumentWithExtraction`; control: the recompute reproduced the
      stored status on 56 of 56 rows.
    - **Causes of the 49 rows in Needs review:** English anchor words below
      two, on every non-English receipt (43; French, German, Italian,
      Indonesian, Dutch, Polish, Japanese, Chinese); repeated "total",
      "subtotal", "tax" read as several documents, on English receipts (3 of
      9: Cabana, a US store, TK Maxx); the single-document check refusing a
      file (2: a receipt with its card slip, justified; a Taiwanese
      e-invoice with its sales detail, one transaction, not justified); a
      printed total read as not printed (1, `總計:1`). Only the card-slip row
      had a cause on the paper.
    - **English receipts alone:** 6 of 9 Processed, 3 of 9 in review, all 3
      from the repeated-marker heuristic. That is what an App Store reviewer
      scanning a US receipt meets.
    - **Rule decisions never move status.** `evaluateRulesAndSave` writes
      the decision facts only; status comes from the gate alone. So a
      receipt the duplicate rule flags, or Rule A sends to review, stays
      "Processed" (5 rows here) while Detail shows "Needs your attention".
    - **Reading quality, separately:** total exact on 53 of 54 extracted
      rows; date exact on every scored row; merchant right except the
      collapse below.
    - **Cost:** 110 Gemini calls (56 single-document checks, 54
      extractions, no retries), 158,500 input and 148,076 output tokens,
      $1.57 at the paid tier's published $1.50 / $9.00 per million (AI
      Studio usage, project `gen-lang-client-0493028299`, 3 Oct PT, before
      and after). All 56 rows rejected; read-only: 56 REJECTED in
      `5ce3e185`, none elsewhere, the org's 85 earlier documents unchanged.
    - **EXPIRY:** the gate stops sending a well-read receipt to review for
      its language or for repeating "total", measured the same way with the
      false-review rate reported per language.
    - **CODE HALF DONE 2026-10-05, PR #282:** both conditions left the gate,
      removed rather than replaced. The anchor condition held back exactly
      one bad read in the run (o19, a French receipt whose year was read one
      off, total right), and held it for being French: a date-echo signal
      measured read-only in its place (the stored date in any numeric form,
      Arabic-Indic digits folded, ROC and era years included) catches 0 of
      that 1 and sends 5 of 54 correct reads to review (two English, two
      Japanese, one Dutch). The marker heuristic, narrowed to the owner's
      spec (subtotal and tax no longer counted), still fires on 16 of 162
      earlier rows with text in the owner's orgs, all English, each an
      invoice or receipt printing "invoice", "receipt" or "total" two to
      five times; whole, it fires on 21.
      - **Predicted over the same 56 stored texts, zero cost** (old gate
        recomputed as control, 56 of 56 statuses reproduced): 3 of 56 in
        review, down from 49. By language, old then new: zh 15 then 1 of 16,
        nl 15 then 0 of 15, en 5 then 2 of 11, ja 5 then 0 of 5, pl 5 then 0
        of 5, fr/id/it/de 1 then 0 of 1 each. The 3 are the two
        single-document refusals (decided before this gate) and the `總計:1`
        row (total at 0.6). With no cause on the receipt: 2 of 56 (the
        e-invoice refusal and the `總計` read), down from 48.
      - **The measurement half stays open:** the re-run costs about $1.57
        and needs the owner's approval. The prediction is a recompute of the
        gate, not of the model: it cannot see a different extraction.
      - **RUN 2026-10-07 on production `a0cead0c` (#282 + #283): 1 of 56 in
        review, and that one is the card-slip refusal, which is right. False
        review 0 of 54 correct reads, in every language. EXPIRY MET for the
        gate item.**
        - **Four cells, in review of 56:** old text + old gate 49; old text +
          new gate 3; new text + old gate 49; new text + new gate 1 (stored
          status 1; the new gate reproduced the stored status on 56 of 56).
          Gate effect, same text: 49 to 3 and 49 to 1. Wording effect, same
          gate: 3 to 1 under the new gate, 49 to 49 under the old one (the old
          gate held both target rows anyway for their missing English words).
        - **Targets, both fixed:** c083 (Taiwanese e-invoice with its sales
          detail) not refused, COMPLETED, 75 TWD, as labelled. c119 (`總計:1`)
          now `Primary Total` (printed), COMPLETED, 1 TWD, as labelled.
          No other row's refusal or `totalPrinted` flipped.
        - **Controls, both held:** c004 (receipt with its card slip) refused,
          `Multiple documents`. The owner's Walmart + Berghotel PDF
          (`scan-20261004-023429.pdf`, document `ceedd270`, hash
          `cf2b6dfc8ff3953d`, page 1 Walmart $98.21, page 2 Berghotel CHF
          54.50) refused, `Multiple documents`.
        - **CORRECTION to the plan below:** it named `scan-20261004-023738.pdf`
          as the Walmart + Berghotel control without anyone opening it. It is
          two pages of ONE Berghotel receipt (items on page 1, the total on
          page 2), which is what the build-15 judgement above already said.
          Uploaded as the 57th file it came back COMPLETED, CHF 54.50: the
          right answer, and a positive case of the new "continuation"
          wording. The real control was found by listing every PDF in the
          owner's orgs, opened, and uploaded as the 58th file (worst case 58
          × 3 × $0.0143 = $2.49, inside the cap).
        - **Silent errors: 1 of 55 Processed:** o19, the French receipt whose
          year is read one off (total right). It is the residual registered
          below, unchanged.
        - **Per language (correct reads sent to review / correct reads):** zh
          0/17, nl 0/15, en 0/9, ja 0/5, pl 0/5, de 0/1, id 0/1, it 0/1; fr
          has no correct read (o19 is the date error).
        - **Run mechanics:** 58 uploads as the owner, org `5ce3e185`,
          07:15:46Z to 07:38:04Z. One upload attempt hit a TCP connect timeout
          to Railway (`UND_ERR_CONNECT_TIMEOUT`, no request sent; the org
          count read 141 + 26 = 167 at that moment, so nothing was half
          uploaded) and the run resumed with a connect-only retry. All 58
          rows REJECTED through the app (`{"uploaded":58,"rejected":58}`),
          read-only: 58 REJECTED, the org's 141 earlier documents identical
          to the before snapshot (0 changed).
        - **Cost, read from AI Studio usage (project
          `gen-lang-client-0493028299`, day 6 Oct in the chart's UTC-8, which
          read 0 requests before the run):** Gemini 3.5 Flash 114 requests
          (= 56 × 2 + 2 refusals × 1, exactly), 172.73K input and 158.55K
          output tokens. At the published $1.50 / $9.00 per million: $0.26
          + $1.43 = **$1.69**, $0.029 per upload, inside the $2.50 cap. The
          other product on the same project shows 3 requests that day on its
          own key and on Gemini 2.5 Flash, so the attribution is clean.
          Against 2026-10-04 (1,441 input tokens per call): 1,515 per call,
          +74, the size #283 predicted. The Spend page lags up to 24 h and
          read $1.70 of the $20.00 monthly cap before the run.
      - **The plan as prepared, kept for the method. The re-run, once #283
        (the two prompt wordings) is merged and `/api/version` reports a
        commit holding both #282 and #283:**
        - **Files:** the same 56 (`manifest-owner.json` + `manifest-commons.json`
          from the 2026-10-04 run, copied out of temp into the 2026-10-07
          session scratchpad `run-prev/`), plus one control the 56 never
          held: the owner's two-page PDF `scan-20261004-023738.pdf` (Walmart
          page, Berghotel page; two purchases, hash `0387db891f826480`). 57
          uploads, as the owner, org `5ce3e185`, one at a time through
          `POST /api/documents/upload`, each settled before the next
          (`run.mjs`), then every row REJECTED through `PATCH
          /documents/:id/status` (`reject.mjs`), counts printed, and the
          org's earlier documents counted unchanged before and after.
        - **Calls and cap:** expected 2 calls per upload, 1 if refused, 3
          with a retry: about 112 calls. Priced at the measured $0.0143 per
          call (158,500 in + 148,076 out over 110 calls, 3 Oct), about
          $1.60 expected; worst case 57 × 3 = 171 calls, $2.45. **Hard cap
          $2.50**: `run.mjs` stops before the upload whose worst case would
          pass it, and `PER_CALL` is corrected from 0.0095 to 0.0143 first.
          Read the Spend page before and the usage page after; the price is
          the same-day token delta, not the estimate.
        - **What it measures, per row:** status as written by the current
          gate; `totalPrinted`; the refusal, if any; merchant, total and date
          against the labels written 2026-10-04.
        - **Separating the gate from the wording.** Four cells, two of them
          free: the gate is a pure function of the stored text (`gate.js`),
          the wording changes only what the model returns. Old text + old
          gate = the 2026-10-04 statuses (`gate.json`, 49 in review). Old
          text + new gate = the 2026-10-05 recompute (3 in review). New text
          + new gate = what this run writes. New text + old gate = `gate.js`
          with the old conditions over the new text, free. The gate's effect
          is the difference down a column (same text); the wording's effect
          is the difference across a row (same gate), and it can only show
          on rows whose extraction changed. The two wordings are judged on
          their target rows directly: c083 (e-invoice with sales detail)
          must not be refused and must read 75 TWD; c119 must come back
          `totalPrinted: true` with 1. Their control: c004 (receipt with its
          card slip) must still be refused, and the two-page PDF must still
          be refused, with MULTIPLE_DOCUMENTS as the reason on both. Any
          other row whose refusal or `totalPrinted` flips is reported by
          name as a side effect of the wording.
        - **Expiry of the item:** the false-review rate per language from
          the new text + new gate cell, with the two refusals and the
          `總計` row accounted for individually.
      - **Residual, registered:** a wrong date at 0.99 confidence is
        invisible to the gate (1 of 54 dated reads here). No language-neutral
        signal measured so far catches it at an acceptable false-review cost.
- **Merchants written only in Chinese, Japanese or Arabic collapse into one
  merchant per organisation. FOUND 2026-10-04 by the measurement above.**
  - `canonicalizeEntityName` (`utils/canonicalName.ts`) keeps `[A-Z0-9\s]`
    and deletes everything else, so a name with no Latin letter or digit
    becomes `''`. `resolveOrGenerateEntity` (`entityResolution.ts`) then
    finds the first entity of the org with `canonicalName: ''` and reuses it.
  - Measured: 9 of 9 all-CJK merchants in the run (McDonald's Japan, Camel
    Mart, 伊神切手社, 美麗華百樂園 and five more) were shown as
    "新宇科技服務(股)公司", the first all-CJK merchant uploaded.
  - **Production before the run: no entity had an empty key** (read-only:
    152 entities, 1 empty, created by the run). The run left that entity
    (`7fb4df45`, org `5ce3e185`, 10 rejected documents attached), so the
    next all-CJK or all-Arabic merchant uploaded to that org will read as
    "新宇科技服務(股)公司" until the code is fixed or the entity removed. For a
    Moroccan user this is every receipt printed only in Arabic.
  - The duplicate rule is safe from it: `checkDuplicate` returns false on an
    empty key.
  - **EXPIRY:** an all-Arabic and an all-CJK merchant each resolve to their
    own entity, held by a test that fails on today's code.
  - **FIXED IN CODE 2026-10-05, PR #282.** A name with no Latin letter is
    keyed from the letters it has (`canonicalName.ts`); every name holding a
    Latin letter keeps its key byte for byte (read 2026-10-05: 152 entities,
    0 keys of digits alone, 1 empty). `resolveOrGenerateEntity` never matches
    an empty key. Held by `canonicalName.test.ts` and
    `entityResolution.test.ts`, 9 cases red on `2371c9bd`.
    - **Entity `7fb4df45` stays as it is.** No production write is needed:
      after the fix nothing can match its empty key, and its 10 documents are
      all REJECTED. Removing it would change nothing a user sees.
    - **Side effect, intended:** the duplicate rule (Rule D) now reaches
      Arabic and CJK merchants, since their keys are no longer empty.
- **Registered 2026-10-05 from the same run, each needing a Gemini call to
  verify, so none is in PR #282:**
  - **The single-document check refuses a Taiwanese e-invoice with its sales
    detail** (one transaction, two printed sections). The prompt in
    `geminiAdapter.ts` asks only "more than one distinct document, receipt,
    or business card?". Proposed wording, to test on the next approved run:
    "A receipt printed with its own itemised detail, QR section or
    duplicate stub is ONE document. A card-terminal slip beside a receipt is
    TWO." The card-slip refusal in the run was fair and must stay.
  - **A printed total read as not printed** (`總計:1`, the row then carries
    "Total not printed" at 0.6). The prompt names Total, Amount due, Net to
    pay and Grand total "in any language"; proposed: add 總計, 合計, 合计,
    المجموع, الإجمالي, Montant, Totaal as examples. Verifiable only by a call.
  - **Rule A is currency-blind:** `amount > 500` fires on the face value, so
    JPY 1,200 and TWD 5,041 read as "Amount exceeds threshold" while MAD 500
    does not. In the run: a "$" on a Taiwanese receipt was stored as USD
    (medFirst, TWD 5,041), and "NTD" and "Rp" as no currency; Rule B (food
    over 50) fires on yen, NT dollars, rupiah and rupees the same way. The
    threshold's currency is the owner's call: the smallest change is a
    per-currency table with MAD as the reference and the rule standing down
    when the currency is unknown. Rule decisions never move status, so this
    shows as "Needs your attention" on Detail, not as "Needs review".
- **A total the page never printed is stored as if it had been. RULED
  2026-10-04: it must say "Needs review", with the figure kept as a draft.**
  Found on the owner's iPhone test of build 13: a page with no Total line came
  back as 54.50, the sum of its items.
  - **Why the code cannot tell.** The prompt calls the total mandatory
    (`2. FINAL TOTAL: The actual amount paid/due. Mandatory.` in
    `geminiAdapter.ts`), and its schema has no field saying whether the figure
    was printed or worked out. Every total is then written with confidence
    0.99 and `sourceSpan: 'Primary Total'`. The two rows of that test
    (2026-09-30T23:43:45Z and 23:53:33Z, organisation `5ce3e185`) hold
    exactly that: `TOTAL_AMOUNT` 54.5, confidence 0.99, "Primary Total",
    byte-identical to a printed total.
  - **Why nothing catches it.** `isWeak` in `persistence.ts` and Rule C in
    `ruleEngineService.ts` react to a MISSING amount only, and nothing reads
    how a total was obtained. Those two rows say "Needs review" for an
    unrelated reason: `decision_reason` is "Possible duplicate expense"
    (Rule D) on both. Uploaded once, the page reaches review only if some
    other check happens to fire.
  - **Why it matters here more than in general.** The ledger counts
    `TOTAL_AMOUNT` as money, and Home leads with that figure. A sum of items
    leaves out tax, service, discounts and tip. On page one of a long receipt
    it also leaves out every item on the pages after it: the multi-page
    ruling exists because "a long receipt carries its total on the last
    page". A page with no Total line is most often exactly that page.
  - **The change, BUILT 2026-10-04 in the reading-state PR:** the prompt's
    schema gains `totalPrinted` (true only when a Total / Amount due / Net to
    pay line with that figure is printed, in any language). An explicit
    `false` writes the total at confidence 0.6 with `sourceSpan
    'Inferred Total'` (`totalProvenance.ts`); anything else, the field absent
    included, is today's 0.99 "Primary Total", so a silent model changes
    nothing. The 0.6 sends the document to review through the existing gate
    (`persistence.ts`, `isReviewed`); Rule E in `ruleEngineService.ts` reads
    the span and writes "Total not printed", and stands down once the owner
    has typed the printed amount (`manual_amount`) or kept the figure
    (`review_action marked_valid`). Detail says it in a sentence (en/fr/ar,
    `reasonTotalNotPrinted`) above the same amount field "Missing amount"
    gets. The figure is kept as a draft; the prompt is not changed to refuse
    a sum. No ledger rule changes: `COUNTED_STATUSES` in `ledgerCore.ts`
    counts NEEDS_REVIEW too, so the figure stays in the ledger; what changes
    is that it waits in the Queue with a reason the owner can read, and an
    edit there is what the ledger then counts. No stored row changes: a
    `TOTAL_AMOUNT` without the span is a printed total, as it was read.
  - **Its control, both ways, measured 2026-10-04 against the pinned model
    (`gemini-3.5-flash` reported), two synthetic receipt photos identical but
    for the TOTAL block, from `apps/backend` with the key loaded by dotenv:**
    with a printed "TOTAL 58.86" (items 54.50 plus tax) the answer was 58.86,
    0.99, "Primary Total", overall 0.99; the same page cut before the tax and
    total lines answered 54.50, 0.6, "Inferred Total", overall 0.795. Both in
    about 5 s, the same as before the field. One pair, not a rate: the
    model's honesty on his real receipts is still the unmeasured part.
    `geminiAdapter.totalPrinted.test.ts`, `ruleEngineService.totalNotPrinted
    .test.ts`, `persistence.inferredTotal.test.ts` and
    `inferredTotalDetail.test.tsx` pin the path; each was shown red against
    the behaviour it replaces.
  - **Cost on the extraction side:** one boolean in the JSON answer and two
    prompt sentences; no second call, no schema change in `types/schemas.ts`,
    no latency the probe could see.
  - **EXPIRY:** a total the page does not print is never COMPLETED: it
    always arrives in the Queue saying it was added up. Judge it on the
    owner's phone with the page that found it.
- **Ingestion durations: the wait the reading state is designed around.**
  - The 2026-09-23 paced run took 8.4 s, then 9.9–16.3 s.
  - Every line of `processUploadAsync` in `ingestionService.ts` is a marker with
    no elapsed time, while `queryExecutor.ts` already records `executionTimeMs`.
  - Per-stage durations say which part can shrink. One candidate is the
    `isSingleDocument` validation call: a separate Gemini call on every document,
    before extraction.
- **Every authenticated request cost 1.75 to 2.5 s to first byte, whatever it
  returned.** Measured 2026-09-25 from the owner's signed-in browser against
  production, three runs each:

  | Route | Size | Time to first byte |
  |---|---|---|
  | stats | 420 bytes | 1.75 s |
  | ledger | | 2.1 s |
  | review | | 2.1 s |
  | detail | | 2.2 s |
  | `/api/version`, no auth, no database | | 0.15 s |

  - **The time is round trips, not work.** One statement costs ~126 ms of
    network and under 1 ms of execution: `EXPLAIN ANALYZE` reads 0.27 ms on
    the review base query, and every index the queries need exists.
  - **Where the round trips come from.**
    - Before every handler, the auth middleware makes a Supabase `getUser`
      call, then a User upsert with nested includes.
    - Each `include` then runs as 4 sequential statements.
  - **Root cause: the backend and the database sit in different regions.** See
    "NOW 2026-09-25" at the top.
  - **Fixed in the perf PR (code only):**
    - A one-minute per-token context cache in the middleware
      (`authContextCache.ts`). It never outlives the token's `exp`, and account
      deletion clears it at once. A repeat request skips `getUser`, `ensureUser`
      and `ensureOrganization`.
    - 20 s request timeouts on the ledger, review, stats, detail and activity
      reads, and 10 s on the session read, each named on screen.
    - On the detail screen, the receipt image holds a frame while it loads and
      says "preview unavailable" when it fails.
  - **What the cache serves stale, for at most 60 s.**
    - Only `{id, email, organizationId}`.
    - Plan, billing and money are read from the database on every request.
    - A signed-out token was already honoured by Supabase until its 1-hour
      `exp`, so the cache adds at most one minute to that.
  - **Re-measure, never quote.** From a signed-in tab, time `fetch` to the five
    routes three times each and read the time to first byte. From
    `apps/backend`, inside `SET TRANSACTION READ ONLY`, replay the handler's
    query with Prisma's query log on.
  - **EXPIRY MET 2026-09-25:** after #247 and the region move, a repeat request
    reads 0.25 to 0.48 s on the four authenticated routes, three runs each from
    the owner's signed-in browser:

    | Route | Repeat request |
    |---|---|
    | stats | 252, 447, 258 ms |
    | ledger | 390, 383, 400 ms |
    | review | 378, 399, 383 ms |
    | detail | 424, 456, 483 ms |

    - **First request after 62 s idle:** 0.9 to 1.4 s, against 2.8 to 3.8 s on
      US East. One 4.2 s outlier fell in a slow two-minute stretch that did not
      recur.
    - **What remains:** a query still costs ~80 ms against a ~20 ms round trip,
      i.e. about four round trips per query through the transaction pooler.
      That is the next lever if speed matters again; measure it before blaming
      distance.
- **Row-lock contention (UNCONFIRMED, DORMANT since 2026-09-23).** Ledger-first
  scans one receipt at a time, so its trigger does not fire. It wakes only if
  batch capture is ever added.
  - Every persist increments `scanCount` on the same `Organization` row, so one
    person batch-scanning serialises on that lock.
  - It was seen once: the tenth upload of a 5-second-cadence run took 14.0 s, and
    its persist threw.
  - **Settle it before batch capture ships:** ten uploads at 5 s against ten at
    30 s, reading the class recorded in `delivery_error`. Failures that track the
    cadence mean contention.

**Step 5: first run**

- **The confirmation link leaves the app.**
  - `supabase.auth.signUp({ email, password })` in `AuthScreen.tsx` passes no
    redirect, so the link goes to the Site URL configured in Supabase. When last
    recorded, that was a web page, so a first-time iOS user has to find their
    own way back to the app.
  - The direction decides between a code typed into the app and a link the app
    catches.
  - One signup in 2026-09 never confirmed its email (read-only, 2026-09-23). That
    is n=1: a pointer, not a finding.
- **Where a confirmation email comes from.** Ask Supabase → Authentication, not
  this file:
  - SMTP Settings: custom SMTP through Resend was set up during the closed test,
    to escape the built-in sender's cap.
  - URL Configuration: the Site URL was moved off `http://localhost:3000` during
    the same test.
  - Read both there before changing the confirmation path.
- **The top bar**, observed in the owner's screenshots on 2026-09-11 and never
  measured. In the Arabic UI at phone width, "Scan & Action" is in Latin script
  beside Arabic copy, and a camera button appears twice. Decide both when the
  shell is redrawn.

## KEPT OUTSIDE BOTH TRACKS

### INVARIANT — native (Android and iOS) anti-steering (do NOT violate)

A native build must **never** contain pricing, external-payment links, or any
copy or call to action that steers the user toward paying for PRO outside the
app. **Reflect entitlement state only**: "Pro Active", "Free Tier", the free scan
limit as information. Subscriptions are sold only on the web (Paddle), because
the Morocco-based developer account cannot register as a Google Play merchant.
This is also Apple 3.1.3(f)'s condition, word for word (APPLE TRACK), and
`isNativePlatform()` covers iOS.

- The `isNativePlatform()` gate in `PaywallModal.tsx` is the single most
  important guard. **Keep it intact.**
- On native, the Settings billing card and the scan-limit and multi-document
  triggers in `CaptureSheet.tsx` and `UploadModal.tsx` show neutral status. The
  strings are `freePlanLimitReached`, `freePlanSingleDoc` and `proAutoUnlock`.
- Any new Pro or upgrade surface goes behind `!isNativePlatform()`.
- `/privacy` and `/terms` ARE linked in the app: from Settings since #271 and
  from Login since #294. They name Paddle as the payment processor, as
  information; no price, no purchase link.
- **Ruled 2026-10-09 on two items flagged after #294 (Apple 3.1.1, the 3.1.3
  intro and 3.1.3(f), read that day).** The app unlocks web-bought Pro and
  sells nothing in-app, so 3.1.3(b) does not cover it (it needs the items
  "also available as in-app purchases") and **3.1.3(f) is the exemption it
  stands on**: "no purchasing inside the app, or calls to action for
  purchase outside of the app".
  - **"Start free" in the legal-page header on native: LOW risk.** It leads
    to `/login` with no price, so it is not a purchase call to action, but
    it advertises a paid tier and does nothing inside the app. **#295
    removes it on native.**
  - **"billing portal" in privacy §7: LOW risk under 3.1, but untrue.** The
    same untrue route sat in the native delete-account dialog (en/fr/ar),
    which the reviewer opens for 5.1.1(v), and on `/delete-account`: "the
    App Store or Google Play" and "the billing portal". No purchase SDK has
    ever shipped (`git log -S"@revenuecat" -- apps/frontend/package.json` is
    empty), `Subscription` holds 0 REVENUECAT rows, and neither the
    frontend nor the backend has a billing portal. **#295 names the route
    the Refund Policy already gives: writing to support@scan-action.com.**
    **MERGED 2026-10-09 as #295 (`f82be378`), TestFlight build 22**, after
    the owner approved the legal wording. It was squash-merged pinned to head
    `844dc080`. Push runs: TestFlight 37924557072 ("Uploaded build 22 … for
    commit f82be378"), CI 37924557006, password-policy drift 37924557059,
    all green. `nativeNoStoreBillingClaims.test.tsx` holds it.
  - If in-app purchase ever ships, its store route returns to all three
    places with it.

### Other kept items

- [ ] **Post-launch: show the review reason on the queue cards.** Today a
  queue card renders one status chip from the document's status alone
  (`ReviewQueueScreen.tsx`, `getStatus` in `lib/searchResultCard.ts`); the
  rule engine's reason (`decision_reason`, a fixed English phrase per rule,
  translated by `translateDecisionReasons`) shows only on the receipt's
  Detail. The store frame of the queue was captioned accordingly ("Approve or
  reject what needs a second look"), so nothing on the product page claims
  the reason is on the card. Raised 2026-10-15 during the screenshot review;
  the owner placed it after the App Store submission. Small frontend change;
  reshoot frame 4 afterwards.
- [x] **Android: cap the WebView's text zoom natively: MERGED 2026-10-13 as
  #317 (`9757a2a1`), TestFlight build 30** (run 38453792409: "ARCHIVE
  SUCCEEDED", "Uploaded build 30 … for commit 9757a2a1…"; `gh run view
  38453792409 --log`), served on the web and by `/api/version` at merge.
  Build 30 is iOS and iOS is unchanged by it; the fix reaches users only in
  an Android build, which no CI job uploads to Play. Was: before any Play
  release. `MainActivity` sets the
  WebView's text zoom to `min(fontScale x 100, 135)` in a try/catch; the web
  cap in `textScale.ts` is KEPT, unchanged, as the fallback: it measures the
  zoom actually applied and acts only above 23/17, so it is idle under the
  native cap and holds the text at the cap if the native call fails (the
  owner's objection to removing it, 2026-10-13, accepted). Measured on the
  API 36 emulator at font scale 2.0: back button 44x44, title 32.4px, `1rem`
  16px; with a build whose native call throws, the #311 behaviour (30x30,
  text at the cap). The plan below, written before #317, said to delete the
  Android branch of `rootFontSizeFor`: superseded.
  - **What is wrong:** in the Android WebView, the system font scale zooms the
    glyphs only. rem and em lengths keep resolving against the root the page
    SETS. #311 pulls the root down above the cap (10.824px at font scale 2.0),
    so text lands on the cap but every rem box shrinks to 0.68x. Measured over
    CDP on the API 36 emulator with #315's proof APK: `1rem` laid out as
    10.82px at 2.0 while the root computed as 21.648px; Detail's back button
    went from 44x44 to 30x30px, under the 48dp target; Approve stayed 44px
    high (a px minimum). The overlap audit cannot see a small target.
  - **Before #311**, Android at 2.0 drew text at 2x with spacing at 1x.
    Whether any user sees the regression depends on whether a build made after
    #311 has reached Play: ask the Play Console, every track, drafts included.
  - **The fix:** in `MainActivity`, set the WebView's text zoom to
    `min(round(fontScale x 100), 135)` inside a try/catch that leaves the
    default alone on failure, and delete the Android branch of
    `rootFontSizeFor` in `src/native/textScale.ts` (the root stays 16px, as
    the stylesheet has it). A test holds both. Proof: the CDP measurement
    above, 44px back button and a 135% text size at font scale 2.0.
  - **EXPIRY:** at Android font scale 2.0, every control keeps its size at
    1.0 and text renders at 135%.

- [ ] **Muted text printed straight on the page fails 4.5:1 in light** (found
  2026-10-13). `--sa-ink-muted` `#6E7383` measures 4.73:1 on a card but
  4.27:1 on the light page `#F2F3F8`. #315 fixes it on Home and Detail; PRs 4
  to 6 must check each screen's text that sits on the page, not on a card.
  **EXPIRY:** no `text-ink-muted` element whose background is the page.

- [x] **Android build in CI: DONE, merged 2026-10-13 as #313 (`b1172366`).**
  `.github/workflows/android-build.yml`, check "Android debug build (no
  signing, no secrets)". Proven red on a planted `--` in a `colors.xml`
  comment (run 38419556442, "colors.xml:22:53: Error: The string "--" is not
  permitted within comments", throwaway draft #314 closed unmerged and its
  branch deleted) and green on #313's head (run 38419551385, "BUILD SUCCESSFUL
  in 2m 28s", 3m06s for the job). It differs from the plan below in two ways:
  it runs on `pull_request` only, on the Android paths (`android/**`,
  `capacitor.config.ts`, the npm manifests, `patches/**`, the file itself),
  not on `push` to `main`; and it pins the committed wrapper jar and the
  Gradle download by SHA-256 (restyle PR 3 commits the
  `distributionSha256Sum` line and makes `gradlew` executable).
  - **NOT a required check, and it cannot become one as it stands.** A
    path-filtered workflow does not run on a PR outside its paths, so it never
    reports there, and GitHub leaves a required check pending, which blocks
    that merge. Before it is required: one always-on job that decides
    internally whether to build (or no path filter), then the context name
    copied from the check-runs API, never typed (CLAUDE.md, the em-dash trap).
    Ask `gh api repos/{owner}/{repo}/rules/branches/main` for what is
    required today.
  - The plan as written on 2026-10-13, kept for the record:
  - **Why:** from #309 to #311, `main` could not build for Android ("The
    string "--" is not permitted within comments" in `colors.xml`) and no
    check said so; it was found only because a session happened to build an
    APK. Every check in `ci.yml` is web or backend.
  - **What:** a new workflow file, NOT an edit of `ci.yml` (that file
    produces both required contexts; a YAML mistake there stops every merge,
    see CLAUDE.md). `ubuntu-latest`, Java 21, the runner's preinstalled
    Android SDK: `npm ci`, `npm run build`, `npx cap sync android`,
    `./gradlew assembleDebug`. No secret and no signing: a debug APK is the
    question "does it build". On `pull_request` and on `push` to `main`,
    paths `apps/frontend/**` and the workflow file.
  - **Cost:** free; the repository is public (`gh repo view --json
    visibility`), and Linux minutes on a public repository are not billed.
  - **Why before PR 3:** it lives under `.github/` only, so merging it starts
    no TestFlight run and leaves "one native change in flight" free for
    PR 3; and every restyle PR after it is then built for Android before
    merge. Not before this board PR: the board records state, this adds a
    guard, and neither waits on the other.
  - **Proof before merge:** the job goes red on a planted `--` in a res XML
    comment (a throwaway commit, reverted) and green on the PR's head.
  - **Required check later, not at once:** add it to the ruleset only after
    it has run green on `main` a few times, with the context name copied
    from the check-runs API (CLAUDE.md, the em-dash trap).
  - **EXPIRY:** a PR that breaks the Android build shows a red check.

- [ ] **Welcome email (dormant).** It is built, and held by two switches:
  - `MAIL_POSTAL_ADDRESS` must be set, because `mailer.ts` fails closed without
    a physical address (CAN-SPAM requires one).
  - `WELCOME_EMAIL_ENABLED` must be `true` (`welcomeEmail.ts`).
  - Both are Railway variables, and their values are not recorded here. It
    blocks nothing in this stage.
  - **EXPIRY:** new signups are wanted.
- [ ] **Real in-app purchase (RevenueCat): DEFERRED until there are users.** v1
  ships under 3.1.3(f), with no purchase, so this is not on the Apple track.
  - When it is built, it goes through `applyEntitlementChange`
    (`apps/backend/src/services/entitlement/`), the path the Paddle webhook
    uses. That path takes a row lock, guards against out-of-order events, and
    never writes `planOverride`.
  - Set `app_user_id` to the Supabase user id.
  - Give it a separate webhook with its own signature check. It maps each event
    to a per-source ACTIVE/INACTIVE status, never directly to a plan:
    - `INITIAL_PURCHASE` / `RENEWAL` / `PRODUCT_CHANGE` → ACTIVE.
    - **`CANCELLATION` turns auto-renew off and nothing else.** Access continues
      to the period end, so the source stays ACTIVE. **Never map CANCELLATION
      to FREE.**
    - `EXPIRATION` → INACTIVE. This is the real downgrade point.
    - `BILLING_ISSUE`, grace and dunning → stay ACTIVE.
  - `derivePlan` takes the maximum across sources, so Paddle and RevenueCat rows
    coexist.
  - An earlier mapping in this file sent CANCELLATION, EXPIRATION and
    BILLING_ISSUE to FREE. That was revenue-damaging.
  - **EXPIRY:** the owner decides to sell inside the iOS app.
- [ ] **Orphaned app rows: a privacy question with no decision.** Kept 2026-09-23,
  because deleting it would close it silently.
  - Four `public."User"` rows have no auth identity, and two of them hold two
    documents each that no living account can reach.
  - How they arose is not recorded, except for `1e1c8482`, which is the
    project's own (`docs/PRODUCTION_DATA_FIX_2026-09-04_ORPHAN_1e1c8482.md`).
  - The query:
    `SELECT u.id FROM public."User" u LEFT JOIN auth.users a ON a.id = u.id WHERE a.id IS NULL`.
    Its control, `SELECT COUNT(*) FROM auth.users`, must be non-zero, so that an
    empty result is real. It returned four rows on 2026-09-11.
  - Two uses:
    1. The owner decides retention of those documents under the privacy policy.
    2. It is the check behind the account-deletion verification in APPLE TRACK.
  - The standing rule: never remove an auth identity while leaving its
    `public."User"` row behind. See `IdentityEmailConflictError` in
    `authMiddleware.ts`, and §6 of `docs/FIRST_CUSTOMER_RUNBOOK.md`.
  - **EXPIRY:** the owner rules on retention, and a TestFlight deletion leaves the
    count unchanged.
- **Android release facts nobody would think to search history for.**
  - The package is `com.scanaction.app`.
  - Play App Signing was accepted at the first upload, so Google holds the app
    signing key (Play Console → App integrity).
  - The upload key is at `D:\keys\scan-action-upload.jks`, with `key.properties`
    untracked and gitignored.
  - What Play holds is read in Play Console, on every track including drafts,
    never here. Uploading a bundle consumes its version code permanently.
- [ ] **LOCAL DEV: the local `SUPABASE_SERVICE_ROLE_KEY` is a disabled legacy
  key.**
  - Supabase disabled this project's legacy `anon` / `service_role` keys on
    2026-06-12.
  - A local backend's `supabase.auth.getUser` returns
    `401 {"message":"Legacy API keys are disabled"}`, so every authenticated route
    fails with 401 locally, which reads like a broken login. Production is
    unaffected.
  - **Fix:** replace the local value with a current secret key from the Supabase
    dashboard.
  - **EXPIRY:** someone runs the backend locally against auth.

## STANDING RULES — not tasks

1. **Read before you claim.** A filename, a call path or a code behaviour you have
   not read this session is a hypothesis, including one in your own earlier
   instructions.
2. **No estimate without its population.** An extrapolation is a claim about a
   population. Write the population next to it, or measure the real figure
   instead.
3. **An expiry that only the blocked work can satisfy is a deadlock.** Read the
   expiry aloud and ask who can satisfy it. If the answer is "the item itself",
   rewrite it.
4. **Before writing into anyone else's account, say what they will see.** State
   what changes in their view of their own data, and whether the product
   explains it. This is a precondition beside the safety checks, not a
   follow-up.
5. **A native screen is judged after merge, behind a fallback** (the owner,
   2026-09-30). The owner reviews screens on his iPhone before a merge, and a
   web screen still is. A native piece cannot be: a Vercel preview runs in
   Safari, and TestFlight builds only from `main`, because the `testflight`
   environment's branch policy is `main` alone
   (`gh api repos/{owner}/{repo}/environments/testflight/deployment-branch-policies`),
   a fence the owner chose and keeps. So a native piece merges with a safe
   fallback in place, and he judges it on the TestFlight build that follows.
   The fallback must keep the path that existed before working when the
   native piece fails or is missing, and a test must hold it.
6. **The owner runs no manual tests on his phone** (the owner, 2026-10-04).
   Functional testing is engineering's, by every free means: the unit suites;
   the simulator job (`ios-audit.yml`, dispatched by hand when its path filter
   skips a PR); the phone-viewport harness outside the repository
   (`D:\RAGHAD JAD\sa-search-harness`, `detail.html`, the real `Layout` with
   the service modules replaced; pictures with Playwright at 390 x 844); and
   the real backend with the review account `22d51116`, signed in through an
   admin magic link minted from `apps/backend` with the key dotenv loads,
   with every document it creates rejected afterwards so the ledger is left
   as it was. Each report says what was witnessed (picture, run id) and what
   was not and why. Only an action that genuinely needs a camera on a real
   iPhone is his, named, justified with evidence, and kept to the smallest
   possible step. Rule 5 stands for judgement: he looks at what ships when he
   chooses to; he is not a test script.
   **Restated by the owner, 2026-10-13:** proof comes from the simulator, the
   emulator, the headless browser, the real backend, automated tests and
   screenshots. **Do not propose installing a build or checking a setting on
   his iPhone** unless you have proved it cannot be witnessed any other way,
   and then name the smallest action and why. Native screens signed in, with
   no backend: the PR 2 harness (branch `design/pr2-dynamic-type-proof`,
   `.github/dt-proof/` and `dt-proof.yml`: a fixture network, an in-page
   layout audit, the simulator at any `content_size` and the Android
   WebView over CDP). Copy it before that branch is deleted.

The incidents behind each rule are in git, in the RECURRING FAILURE and recovery
sections of the file at `9751e813`.

## REMOVED 2026-09-23 — titles the tree still cites

> A citation into this file must never dead-end. A search of the live board for a
> removed title returns a clean zero, which reads exactly like "never existed".
> For the full text: `git show 9751e8139e2acd844c3e32eee85fe4bf74716917:WORK-QUEUE.md`.

- **"there is NO re-extraction path anywhere in the tree"**, cited in
  `documentController.reextract.test.ts`. Closed 2026-09-09 when
  `POST /:id/reextract` shipped; removed as history.
- **"`uploadController.ts` now routes its three error-log sites through `formatErrorForLog`"**,
  cited in `uploadController.errorLog.test.ts`. Done 2026-09-06; removed as
  history. The test file itself carries the item's
  reachability correction and the `LIMIT_REACHED` trap.
- **"the closing headline orphans its last word"**, cited in `LandingScreen.tsx`.
  **CLOSED 2026-09-23 as ACCEPTED.** That is the ruling its expiry asked the copy
  pass for: the owner declared the landing finished.
- **The published contrast figures and the card-fill observation** that
  `contrastSweep.browser.js`, `contrastShapeSweep.browser.js` and
  `contrastSweepInstrument.test.ts` describe as "on the board". They are in the
  closed DESIGN PASS entries at `9751e813` and in their PRs. The instruments do
  not read this file.
