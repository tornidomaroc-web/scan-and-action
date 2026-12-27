import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, sep } from 'node:path';

// ============================================================================
// The iOS platform and its TestFlight pipeline (2026-09-27), pinned from the
// side a Linux runner can see. What only the macOS run can prove (signing,
// upload, the buttons on a phone) is not claimed here; what a PR can break
// silently is: the three edits deferred from #258, the export-compliance key,
// the version and device-family settings, the splash colour agreeing across
// the three places that paint it, and the workflow never opening the Admin
// key to a pull request.
// ============================================================================

const F = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');
const ROOT = (rel: string) => readFileSync(join(__dirname, '..', '..', '..', rel), 'utf8');

import { GOOGLE_IOS_CLIENT_ID } from '../src/lib/googleClientIds';

const reversed = (id: string) => id.split('.').reverse().join('.');

describe('Info.plist', () => {
  const plist = F('ios/App/App/Info.plist');
  it('carries the reversed Google iOS client id as a URL scheme, derived from the committed id', () => {
    expect(GOOGLE_IOS_CLIENT_ID).toMatch(/\.apps\.googleusercontent\.com$/);
    expect(plist).toContain(`<string>${reversed(GOOGLE_IOS_CLIENT_ID)}</string>`);
    expect(reversed(GOOGLE_IOS_CLIENT_ID)).toMatch(/^com\.googleusercontent\.apps\./);
  });
  it('declares no non-exempt encryption (HTTPS only), so TestFlight asks no compliance question', () => {
    expect(plist).toMatch(/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);
  });
  it('reads version and build from the build settings, never literals', () => {
    expect(plist).toMatch(/<key>CFBundleShortVersionString<\/key>\s*<string>\$\(MARKETING_VERSION\)<\/string>/);
    expect(plist).toMatch(/<key>CFBundleVersion<\/key>\s*<string>\$\(CURRENT_PROJECT_VERSION\)<\/string>/);
  });
});

describe('entitlements and project settings', () => {
  const pbx = F('ios/App/App.xcodeproj/project.pbxproj');
  it('Sign in with Apple is in the entitlements file the project signs with', () => {
    const ent = F('ios/App/App/App.entitlements');
    expect(ent).toMatch(/<key>com\.apple\.developer\.applesignin<\/key>\s*<array>\s*<string>Default<\/string>\s*<\/array>/);
    expect(pbx.match(/CODE_SIGN_ENTITLEMENTS = App\/App\.entitlements;/g)).toHaveLength(2);
  });
  // Universal links for the confirmation and reset emails (design step 5).
  // ONE domain, applinks only: the AASA file on www.scan-action.com claims
  // only /auth/confirm, so nothing else on the site opens the app. The apex
  // redirects to www with a 307, and Apple does not follow redirects for the
  // association file, so the apex is deliberately absent. Requires the
  // Associated Domains capability on the App ID (owner, developer portal).
  it('Associated Domains carries exactly applinks:www.scan-action.com', () => {
    const ent = F('ios/App/App/App.entitlements');
    const m = ent.match(/<key>com\.apple\.developer\.associated-domains<\/key>\s*<array>([\s\S]*?)<\/array>/);
    expect(m).not.toBeNull();
    const domains = [...m![1].matchAll(/<string>([^<]*)<\/string>/g)].map((x) => x[1]);
    expect(domains).toEqual(['applinks:www.scan-action.com']);
    // The plist holds exactly the two capabilities, nothing picked up by accident.
    expect([...ent.matchAll(/<key>([^<]*)<\/key>/g)].map((x) => x[1])).toEqual([
      'com.apple.developer.applesignin',
      'com.apple.developer.associated-domains',
    ]);
  });
  it('automatic signing under the owner team, bundle com.scanaction.app, in both configurations', () => {
    expect(pbx.match(/CODE_SIGN_STYLE = Automatic;/g)).toHaveLength(2);
    expect(pbx.match(/DEVELOPMENT_TEAM = NQ23SMHXJV;/g)).toHaveLength(2);
    expect(pbx.match(/PRODUCT_BUNDLE_IDENTIFIER = com\.scanaction\.app;/g)).toHaveLength(2);
  });
  // Automatic signing archives for DEVELOPMENT and re-signs for distribution at
  // export; Xcode 26 refuses a distribution identity on an automatically signed
  // target ("conflicting provisioning settings", run 36355938894, after #261).
  // So the archive needs an App Development profile, which needs one device
  // registered on the team (run 36355312731: "no devices"). No identity
  // override belongs in the target.
  it('the App target names no distribution identity (automatic signing picks development)', () => {
    expect(pbx).not.toContain('Apple Distribution');
    expect(pbx).not.toMatch(/"CODE_SIGN_IDENTITY\[sdk=iphoneos\*\]"/);
  });
  it('marketing version 1.2, fixed in the project; build number left to the pipeline', () => {
    expect(pbx.match(/MARKETING_VERSION = 1\.2;/g)).toHaveLength(2);
    expect(pbx.match(/MARKETING_VERSION = /g)).toHaveLength(2);
    expect(pbx.match(/CURRENT_PROJECT_VERSION = 1;/g)).toHaveLength(2);
  });
  it('iPhone only (board: v1 is iPhone-only)', () => {
    expect(pbx.match(/TARGETED_DEVICE_FAMILY = 1;/g)).toHaveLength(2);
    expect(pbx).not.toContain('TARGETED_DEVICE_FAMILY = "1,2"');
  });
});

describe('the splash colour is one value in the three places that paint it', () => {
  it('capacitor.config, the asset script and the launch storyboard agree on #0F1014', () => {
    const cfg = F('capacitor.config.ts');
    expect(cfg).toMatch(/backgroundColor:\s*'#0F1014'/);
    expect(cfg).not.toContain('#0f172a');
    const script = F('assets/generate-android-icons.py');
    expect(script).toMatch(/SPLASH_NAVY = "#0F1014"/);
    const storyboard = F('ios/App/App/Base.lproj/LaunchScreen.storyboard');
    // #0F1014 = rgb(15, 16, 20) = (0.0588, 0.0627, 0.0784)
    expect(storyboard).toMatch(/backgroundColor" red="0\.0588" green="0\.0627" blue="0\.0784"/);
    expect(storyboard).not.toContain('systemColor="systemBackgroundColor"');
    const tokens = F('src/styles/tokens.css');
    expect(tokens).toMatch(/--sa-surface:\s*#0F1014/i);
  });
  it('the iOS asset catalog holds the 1024 icon and the three 2732 splash files the template expects', () => {
    const icon = JSON.parse(F('ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json'));
    expect(icon.images[0]).toMatchObject({ filename: 'AppIcon-512@2x.png', size: '1024x1024' });
    const splash = JSON.parse(F('ios/App/App/Assets.xcassets/Splash.imageset/Contents.json'));
    expect(splash.images.map((i: { filename: string }) => i.filename).sort()).toEqual(
      ['splash-2732x2732-1.png', 'splash-2732x2732-2.png', 'splash-2732x2732.png'],
    );
  });
});

describe('the TestFlight workflow never opens the key to a pull request', () => {
  const wf = ROOT('.github/workflows/ios-testflight.yml');
  it('triggers: push to main (frontend paths) and manual dispatch only', () => {
    expect(wf).not.toMatch(/^\s*pull_request/m);
    expect(wf).not.toContain('pull_request_target');
    expect(wf).toMatch(/on:\s*\n\s*push:\s*\n\s*branches: \[main\]/);
    expect(wf).toMatch(/^\s*workflow_dispatch:/m);
    expect(wf).toMatch(/paths:\s*\n\s*- 'apps\/frontend\/\*\*'/);
  });
  it('runs in the testflight environment on a pinned macOS 26 image with read-only token', () => {
    expect(wf).toMatch(/environment: testflight/);
    expect(wf).toMatch(/runs-on: macos-26/);
    expect(wf).not.toMatch(/runs-on:.*macos-latest/);
    expect(wf).toMatch(/permissions:\s*\n\s*contents: read/);
  });
  it('uses the three API-key secrets and no certificate or profile secret', () => {
    for (const s of ['ASC_KEY_P8', 'ASC_KEY_ID', 'ASC_ISSUER_ID']) expect(wf).toContain(`secrets.${s}`);
    expect(wf).not.toMatch(/P12|CERTIFICATE|PROVISIONING_PROFILE|KEYCHAIN_PASSWORD/);
    expect(wf).toContain('-allowProvisioningUpdates');
    expect(wf).toContain('-authenticationKeyPath');
  });
  it('the key is written under umask 077 and removed even on failure', () => {
    expect(wf).toContain('umask 077');
    expect(wf).toMatch(/if: always\(\)\s*\n\s*run: rm -rf "\$APP_STORE_CONNECT_KEY_DIR"/);
  });
  it('export options: App Store Connect upload, eligible for the App Store (2026-10-17)', () => {
    const plist = F('ios/ExportOptions.plist');
    expect(plist).toMatch(/<key>method<\/key>\s*<string>app-store-connect<\/string>/);
    expect(plist).toMatch(/<key>destination<\/key>\s*<string>upload<\/string>/);
    // The key that made builds 5 to 34 INTERNAL_ONLY is gone from the dict;
    // the comment may still name it, so match the element, not the word.
    expect(plist).not.toMatch(/<key>testFlightInternalTestingOnly<\/key>/);
    expect(plist).toMatch(/<key>teamID<\/key>\s*<string>NQ23SMHXJV<\/string>/);
    expect(wf).toContain('ios/ExportOptions.plist');
  });
  it('export options: well-formed XML with a key for every value (the lint a Linux runner can do)', () => {
    const plist = F('ios/ExportOptions.plist');
    const doc = new DOMParser().parseFromString(plist, 'application/xml');
    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
    const dict = doc.querySelector('plist > dict');
    expect(dict).not.toBeNull();
    const children = Array.from(dict!.children);
    expect(children.length % 2).toBe(0);
    children.forEach((el, i) => expect(el.tagName === 'key').toBe(i % 2 === 0));
    // the tamper case in ios/ci/assemble-mutations.sh flips every <true/>;
    // it needs at least one to flip, or that case fails for the wrong reason
    expect(children.filter((el) => el.tagName === 'true').length).toBeGreaterThan(0);
  });
});

// ----------------------------------------------------------------------------
// Purpose strings and the privacy manifest. Without
// NSPhotoLibraryUsageDescription Apple's processing stops a build with
// ITMS-90683: Apple scans the linked code, not what the app calls, so every
// key a linked plugin can reach must be present. The keys are DERIVED here from the native sources
// of the plugins Package.swift links, so a plugin added or upgraded later that
// reaches a new API fails this test before Apple does.
// ----------------------------------------------------------------------------
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : p.endsWith('.swift') && !p.includes(`${sep}Tests${sep}`) ? [p] : [];
  });

// The provider map capacitor.config.ts hands the social-login plugin. Its
// capacitor:sync:before hook comments the Facebook package out of the plugin's
// Package.swift when facebook is false (2026-09-29), so the FBSDKLoginKit
// module does not exist at compile time and every `#if canImport(FBSDKLoginKit)`
// region is dead. The audit below must read the source the compiler reads.
const socialLoginProviders = (): Record<string, boolean> => {
  const cfg = F('capacitor.config.ts');
  const m = cfg.match(/SocialLogin:\s*\{\s*providers:\s*\{([^}]*)\}/);
  if (!m) return {};
  const out: Record<string, boolean> = {};
  for (const kv of m[1].matchAll(/(\w+):\s*(true|false)/g)) out[kv[1]] = kv[2] === 'true';
  return out;
};

// Drops every line inside a `#if canImport(FBSDKLoginKit)` region (keeping its
// `#else` branch, the stub the compiler builds without Facebook). Nested
// regions inherit the suppression. Any other `#if` is kept whole.
const withoutFacebookRegions = (src: string): string => {
  const stack: Array<{ facebook: boolean; suppress: boolean }> = [];
  const out: string[] = [];
  for (const line of src.split('\n')) {
    const t = line.trim();
    if (/^#if\b/.test(t)) {
      const facebook = /canImport\(FBSDKLoginKit\)/.test(t);
      stack.push({ facebook, suppress: facebook });
      continue;
    }
    if (/^#else\b/.test(t) && stack.length) {
      const top = stack[stack.length - 1];
      if (top.facebook) top.suppress = false;
      continue;
    }
    if (/^#endif\b/.test(t) && stack.length) {
      stack.pop();
      continue;
    }
    if (!stack.some((f) => f.suppress)) out.push(line);
  }
  return out.join('\n');
};

const linkedPluginSources = (opts: { raw?: boolean } = {}): Record<string, string> => {
  const pkg = F('ios/App/CapApp-SPM/Package.swift');
  const facebookOff = socialLoginProviders().facebook === false;
  const out: Record<string, string> = {};
  for (const m of pkg.matchAll(/path: "\.\.\/\.\.\/\.\.\/node_modules\/([^"]+)"/g)) {
    const iosDir = join(__dirname, '..', 'node_modules', m[1], 'ios');
    if (!existsSync(iosDir)) continue;
    const text = walk(iosDir).map((f) => readFileSync(f, 'utf8')).join('\n');
    out[m[1]] = facebookOff && !opts.raw ? withoutFacebookRegions(text) : text;
  }
  return out;
};

// The app target's own Swift (2026-09-30: DocumentScannerPlugin.swift wraps
// VisionKit's document camera). Apple scans the linked code, and code compiled
// into the app is linked code: it is audited with the plugins, under this name.
const APP_TARGET = 'the app target';
const appTargetFiles = (): string[] => walk(join(__dirname, '..', 'ios', 'App', 'App'));
const appTargetSources = (): string => appTargetFiles().map((f) => readFileSync(f, 'utf8')).join('\n');
const auditedSources = (): Record<string, string> => ({ ...linkedPluginSources(), [APP_TARGET]: appTargetSources() });

// API symbol in native code -> Info.plist key iOS requires for it.
const PURPOSE_STRING_MARKERS: Array<[RegExp, string]> = [
  [/AVCaptureDevice|VNDocumentCameraViewController/, 'NSCameraUsageDescription'],
  [/PHPhotoLibrary|PHPickerViewController|PHAsset\b/, 'NSPhotoLibraryUsageDescription'],
  [/UIImageWriteToSavedPhotosAlbum|PHAssetChangeRequest/, 'NSPhotoLibraryAddUsageDescription'],
  [/recordVideo|AVAudioSession|AVMediaType\.audio/, 'NSMicrophoneUsageDescription'],
  [/ATTrackingManager/, 'NSUserTrackingUsageDescription'],
  [/CLLocationManager/, 'NSLocationWhenInUseUsageDescription'],
  [/CNContactStore/, 'NSContactsUsageDescription'],
  [/LAContext/, 'NSFaceIDUsageDescription'],
  [/EKEventStore/, 'NSCalendarsUsageDescription'],
  [/CBCentralManager|CBPeripheralManager/, 'NSBluetoothAlwaysUsageDescription'],
  [/SFSpeechRecognizer/, 'NSSpeechRecognitionUsageDescription'],
];

// Required reason API in native code -> privacy manifest category.
const REQUIRED_REASON_MARKERS: Array<[RegExp, string]> = [
  [/UserDefaults/, 'NSPrivacyAccessedAPICategoryUserDefaults'],
  [/\.modificationDate|\.creationDate|fileModificationDate|\bstat\(|\bfstat\(/, 'NSPrivacyAccessedAPICategoryFileTimestamp'],
  [/systemUptime|mach_absolute_time/, 'NSPrivacyAccessedAPICategorySystemBootTime'],
  [/volumeAvailableCapacity|NSFileSystemFreeSize/, 'NSPrivacyAccessedAPICategoryDiskSpace'],
  [/activeInputModes/, 'NSPrivacyAccessedAPICategoryActiveKeyboards'],
];

const purposeKeysOf = (sources: Record<string, string>): Map<string, string[]> => {
  const out = new Map<string, string[]>();
  for (const [name, src] of Object.entries(sources)) {
    for (const [re, key] of PURPOSE_STRING_MARKERS) {
      if (re.test(src)) out.set(key, [...(out.get(key) ?? []), name]);
    }
  }
  return out;
};
const purposeStringIn = (plistText: string, key: string): string | null =>
  plistText.match(new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`))?.[1] ?? null;
const missingPurposeStrings = (plistText: string, keys: Iterable<string>): string[] =>
  [...keys].filter((k) => (purposeStringIn(plistText, k) ?? '').trim().length <= 20).sort();

describe('purpose strings: every key a linked plugin can reach is present, non-empty, in every language', () => {
  const sources = auditedSources();
  const required = new Map<string, string[]>(); // key -> plugins that reference it
  for (const [plugin, src] of Object.entries(sources)) {
    for (const [re, key] of PURPOSE_STRING_MARKERS) {
      if (re.test(src)) required.set(key, [...(required.get(key) ?? []), plugin]);
    }
  }
  const plist = F('ios/App/App/Info.plist');
  const LANGS = ['en', 'fr', 'ar'];

  it('reads the plugin sources it audits (positive control)', () => {
    expect(Object.keys(sources).sort()).toEqual(
      ['@capacitor/app', '@capacitor/camera', '@capacitor/splash-screen', '@capacitor/status-bar', '@capgo/capacitor-social-login', APP_TARGET],
    );
    expect(required.get('NSCameraUsageDescription')).toEqual(['@capacitor/camera', APP_TARGET]);
    // The tracking call exists in the plugin's text and is compiled out: the
    // raw source names ATTrackingManager (so the stripper, not a missing
    // file, is what removes it), the compiled source does not.
    const raw = linkedPluginSources({ raw: true })['@capgo/capacitor-social-login'];
    expect(raw).toMatch(/ATTrackingManager/);
    expect(sources['@capgo/capacitor-social-login']).not.toMatch(/ATTrackingManager/);
    expect(required.get('NSUserTrackingUsageDescription')).toBeUndefined();
  });

  it('the derived set is exactly the four keys audited on 2026-09-29 (tracking gone with the Facebook provider); a change here is a plugin change to re-audit', () => {
    expect([...required.keys()].sort()).toEqual([
      'NSCameraUsageDescription',
      'NSMicrophoneUsageDescription',
      'NSPhotoLibraryAddUsageDescription',
      'NSPhotoLibraryUsageDescription',
    ]);
  });

  for (const key of [...required.keys()].sort()) {
    it(`${key} is in Info.plist with a non-empty string (App Store Connect reads only this file)`, () => {
      const m = plist.match(new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`));
      expect(m, `${key} required by ${required.get(key)?.join(', ')}`).not.toBeNull();
      expect(m![1].trim().length).toBeGreaterThan(20);
    });
    for (const lang of LANGS) {
      it(`${key} is localized in ${lang}.lproj/InfoPlist.strings`, () => {
        const strings = F(`ios/App/App/${lang}.lproj/InfoPlist.strings`);
        const m = strings.match(new RegExp(`^"${key}" = "([^"]+)";$`, 'm'));
        expect(m).not.toBeNull();
        expect(m![1].trim().length).toBeGreaterThan(20);
      });
    }
  }

  it('the copy names the brand, uses Western digits only and contains no dash', () => {
    for (const lang of LANGS) {
      const strings = F(`ios/App/App/${lang}.lproj/InfoPlist.strings`);
      for (const m of strings.matchAll(/^"NS\w+" = "([^"]+)";$/gm)) {
        expect(m[1]).toContain('Scan & Action');
        expect(m[1]).not.toMatch(/[-–—٠-٩۰-۹]/);
      }
    }
  });

  it('Info.plist is the English copy, byte for byte with en.lproj (the fallback iOS shows for other languages)', () => {
    const en = F('ios/App/App/en.lproj/InfoPlist.strings');
    for (const key of required.keys()) {
      const fromPlist = plist.match(new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`))![1].replace(/&amp;/g, '&');
      const fromStrings = en.match(new RegExp(`^"${key}" = "([^"]+)";$`, 'm'))![1];
      expect(fromPlist).toBe(fromStrings);
    }
  });

  it('the three .lproj files are one variant group in the App target, and fr and ar are known regions', () => {
    const pbx = F('ios/App/App.xcodeproj/project.pbxproj');
    expect(pbx).toMatch(/isa = PBXVariantGroup;\s*children = \(\s*\w+ \/\* en \*\/,\s*\w+ \/\* fr \*\/,\s*\w+ \/\* ar \*\/,\s*\);\s*name = InfoPlist\.strings;/);
    expect(pbx).toMatch(/InfoPlist\.strings in Resources \*\/ = \{isa = PBXBuildFile;/);
    expect(pbx).toMatch(/knownRegions = \(\s*en,\s*Base,\s*fr,\s*ar,\s*\);/);
    for (const lang of LANGS) expect(pbx).toContain(`path = ${lang}.lproj/InfoPlist.strings;`);
  });
});

describe('privacy manifest: required reason APIs in plugins that ship no manifest are declared by the app', () => {
  const sources = auditedSources();
  const categories = new Map<string, string[]>();
  for (const [plugin, src] of Object.entries(sources)) {
    const hasOwnManifest = existsSync(join(__dirname, '..', 'node_modules', plugin, 'ios', 'PrivacyInfo.xcprivacy'));
    if (hasOwnManifest) continue;
    for (const [re, cat] of REQUIRED_REASON_MARKERS) {
      if (re.test(src)) categories.set(cat, [...(categories.get(cat) ?? []), plugin]);
    }
  }
  const manifestPath = join(__dirname, '..', 'ios/App/App/PrivacyInfo.xcprivacy');

  it('the derived set is exactly UserDefaults, from the social login plugin (audit 2026-09-28)', () => {
    expect([...categories.entries()]).toEqual([['NSPrivacyAccessedAPICategoryUserDefaults', ['@capgo/capacitor-social-login']]]);
  });

  it('PrivacyInfo.xcprivacy exists, is in the App target resources, declares no tracking and each derived category with a reason', () => {
    expect(existsSync(manifestPath)).toBe(true);
    const m = readFileSync(manifestPath, 'utf8');
    expect(m).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);
    for (const cat of categories.keys()) {
      expect(m).toMatch(new RegExp(`<string>${cat}</string>\\s*<key>NSPrivacyAccessedAPITypeReasons</key>\\s*<array>\\s*<string>[A-Z0-9]{4}\\.\\d</string>`));
    }
    const pbx = F('ios/App/App.xcodeproj/project.pbxproj');
    expect(pbx).toMatch(/PrivacyInfo\.xcprivacy in Resources \*\/ = \{isa = PBXBuildFile;/);
    expect(pbx).toMatch(/files = \((?:[^)]*)PrivacyInfo\.xcprivacy in Resources/);
  });
});

// ----------------------------------------------------------------------------
// The pipeline's three hardening rules (2026-09-28), pinned on the workflow
// file itself. Read as YAML, not as text, so a step moved between jobs is seen.
// ----------------------------------------------------------------------------
type Step = { name?: string; uses?: string; run?: string; if?: string; env?: Record<string, string>; with?: Record<string, unknown> };
type Job = { 'runs-on': string; environment?: string; needs?: string | string[]; steps: Step[] };
type Workflow = { jobs: Record<string, Job> };

const loadWorkflow = (): Workflow => {
  const { load } = createRequire(import.meta.url)('js-yaml') as { load: (s: string) => unknown };
  return load(ROOT('.github/workflows/ios-testflight.yml')) as Workflow;
};
const stepText = (s: Step) => [s.run ?? '', s.uses ?? '', JSON.stringify(s.env ?? {}), JSON.stringify(s.with ?? {})].join('\n');

describe('1. the Admin key is never on a runner that has run npm', () => {
  const wf = loadWorkflow();
  const jobs = Object.entries(wf.jobs);
  const signing = jobs.filter(([, j]) => j.environment === 'testflight');
  const others = jobs.filter(([, j]) => j.environment !== 'testflight');

  it('exactly one job deploys to the testflight environment, and it needs a job that does not', () => {
    expect(signing.map(([k]) => k)).toEqual(['testflight']);
    expect(others.length).toBeGreaterThan(0);
    const needs = ([] as string[]).concat(signing[0][1].needs ?? []);
    expect(needs).toEqual(['web']);
    for (const [, j] of others) expect(j.environment).toBeUndefined();
  });

  it('the signing job runs no npm, npx or node, installs nothing, and checks the commit out with git alone', () => {
    const steps = signing[0][1].steps;
    for (const s of steps) {
      expect(s.uses ?? '').not.toMatch(/actions\/setup-node/);
      expect(s.run ?? '').not.toMatch(/(^|[\s;|&(])(npm|npx|node|corepack|yarn|pnpm)\b/);
    }
    // the only actions it uses are GitHub's checkout, artifact download and upload, and every one runs BEFORE the key exists
    const uses = steps.map((s) => s.uses).filter(Boolean) as string[];
    expect(uses.map((u) => u.split('@')[0])).toEqual(['actions/checkout', 'actions/download-artifact', 'actions/upload-artifact']);
    // the checkout is the commit being built, and leaves no token in .git/config
    const checkout = steps.find((s) => s.uses?.startsWith('actions/checkout'))!;
    expect(checkout.with).toEqual({ ref: '${{ github.sha }}', 'persist-credentials': false });
    const iDownload = steps.findIndex((s) => s.uses?.startsWith('actions/download-artifact'));
    const iKey = steps.findIndex((s) => s.name === 'Place the App Store Connect key');
    const iRemove = steps.findIndex((s) => s.name === 'Remove the key');
    expect(iDownload).toBeGreaterThan(steps.indexOf(checkout));
    expect(iKey).toBeGreaterThan(iDownload);
    for (const [i, s] of steps.entries()) if (s.uses) expect(i, s.uses).toBeLessThan(iKey);
    expect(iRemove).toBe(steps.length - 1);
    expect(steps[iRemove].if).toBe('always()');
    // between placing and removing the key, only xcodebuild runs, plus the one
    // named sweep of stale Development certificates (pinned below)
    for (const s of steps.slice(iKey + 1, iRemove)) {
      expect(s.uses).toBeUndefined();
      if (s.name === SWEEP) continue;
      expect(s.run, s.name).toMatch(/xcodebuild/);
    }
  });

  // Every run creates a Development certificate (the runner keeps no private
  // key) and Apple caps them at ten; run 13 (2026-09-30) failed its archive on
  // the eleventh. The sweep deletes the stale API-made ones and nothing else.
  const SWEEP = 'Revoke the stale Development certificates earlier runs left (Admin key)';
  it('the certificate sweep runs with the key, before the archive, and reaches only the App Store Connect API', () => {
    const steps = signing[0][1].steps;
    const iKey = steps.findIndex((s) => s.name === 'Place the App Store Connect key');
    const iSweep = steps.findIndex((s) => s.name === SWEEP);
    const iArchive = steps.findIndex((s) => s.name === 'Archive (automatic signing with the API key)');
    expect(iSweep).toBeGreaterThan(iKey);
    expect(iArchive).toBeGreaterThan(iSweep);
    const run = steps[iSweep].run!;
    // the only host, and the only two verbs, on the only resource
    expect(run.match(/https?:\/\/[^"' $]+/g)).toEqual(['https://api.appstoreconnect.apple.com']);
    expect(run.match(/api (GET|DELETE) ['"]?\/v1\/certificates/g)).toEqual(["api GET '/v1/certificates", 'api DELETE "/v1/certificates']);
    expect(run).not.toMatch(/api (POST|PATCH|PUT)/);
    // two ways the first version (692bef74) ended the step under bash -e before
    // the archive: curl globs fields[certificates] without -g ("bad range",
    // exit 3), and a file redirect on the same line as the heredoc is replaced
    // by it, so the filter parsed an empty stdin
    expect(run).toContain('api() { curl -g -sS ');
    expect(run).not.toMatch(/< "[^"\n]*"[^\n]*<<'PY'/);
    expect(run).toContain('json.load(open(sys.argv[1]))');
    expect(run.match(/\$\(api (GET|DELETE) [^\n]*\) \|\| code=000\n/g)).toHaveLength(2);
    // what it deletes: DEVELOPMENT, named "Created via API", older than six hours
    expect(run).toContain('a["certificateType"] != "DEVELOPMENT" or a["displayName"] != "Created via API"');
    expect(run).toContain('dt.timedelta(hours=6)');
    expect(run).toContain('- dt.timedelta(days=365)');
    // the token is minted for ten minutes and never printed; a failed call warns and continues
    expect(run).toContain('"exp": now + 600');
    expect(run).not.toMatch(/echo[^\n]*\$token/);
    expect(run).toMatch(/set -u\n/);
    expect(run).not.toMatch(/set -e/);
    expect(run.match(/::warning::/g)!.length).toBeGreaterThanOrEqual(3);
    // the ES256 signature is openssl's, converted from DER to r||s; no node
    expect(run).toContain('["openssl", "dgst", "-sha256", "-sign", key]');
    expect(run).toContain('r.to_bytes(32, "big") + s.to_bytes(32, "big")');
    expect(steps[iSweep].env).toEqual({ ASC_KEY_ID: '${{ secrets.ASC_KEY_ID }}', ASC_ISSUER_ID: '${{ secrets.ASC_ISSUER_ID }}' });
  });

  it('packages are resolved, fetched and gated for plugins and macros BEFORE the key exists; the archive may not resolve', () => {
    const steps = signing[0][1].steps;
    const iKey = steps.findIndex((s) => s.name === 'Place the App Store Connect key');
    const iResolve = steps.findIndex((s) => /-resolvePackageDependencies/.test(s.run ?? ''));
    const iGate = steps.findIndex((s) => /\\\.plugin\\\(\|plugins:\|\\\.macro\\\(/.test(s.run ?? ''));
    const iArchive = steps.findIndex((s) => s.name === 'Archive (automatic signing with the API key)');
    expect(iResolve).toBeGreaterThanOrEqual(0);
    expect(iGate).toBeGreaterThan(iResolve);
    expect(iKey).toBeGreaterThan(iGate);
    expect(iArchive).toBeGreaterThan(iKey);
    // the resolve step and the archive share the clone directory, and the resolve step proves Package.resolved was written
    expect(steps[iResolve].run).toContain('-clonedSourcePackagesDirPath "$RUNNER_TEMP/spm"');
    expect(steps[iResolve].run).toMatch(/test -f .*swiftpm\/Package\.resolved/);
    // the gate fails the job on a hit, and never reads a secret
    expect(steps[iGate].run).toMatch(/test -z "\$found" \|\| \{[^}]*exit 1; \}/);
    expect(stepText(steps[iGate])).not.toMatch(/ASC_|APP_STORE_CONNECT/);
    // the archive cannot fetch or re-resolve
    for (const flag of ['-clonedSourcePackagesDirPath "$RUNNER_TEMP/spm"', '-disableAutomaticPackageResolution', '-onlyUsePackageVersionsFromResolvedFile']) {
      expect(steps[iArchive].run).toContain(flag);
    }
    // xcodebuild's own refusal of unvalidated plugins and macros is never switched off (the steps, not the comments)
    for (const s of steps) expect(s.run ?? '', s.name).not.toMatch(/-skip(PackagePlugin|Macro)Validation/);
  });

  it('the ASC secrets are referenced in the signing job only; the web job sees no environment secret', () => {
    for (const [name, j] of others) {
      for (const s of j.steps) expect(stepText(s), `${name}: ${s.name ?? s.uses}`).not.toMatch(/ASC_|APP_STORE_CONNECT/);
    }
    const signingText = signing[0][1].steps.map(stepText).join('\n');
    for (const secret of ['ASC_KEY_P8', 'ASC_KEY_ID', 'ASC_ISSUER_ID']) expect(signingText).toContain(`secrets.${secret}`);
  });

  it('the web job hands over the synced iOS project and exactly the five plugin packages Package.swift points at', () => {
    const web = wf.jobs.web;
    const upload = web.steps.find((s) => s.uses?.startsWith('actions/upload-artifact'));
    expect(upload).toBeDefined();
    const paths = String(upload!.with!.path).trim().split('\n').map((p) => p.trim());
    const pkg = F('ios/App/CapApp-SPM/Package.swift');
    const plugins = [...pkg.matchAll(/path: "\.\.\/\.\.\/\.\.\/node_modules\/([^"]+)"/g)].map((m) => `apps/frontend/node_modules/${m[1]}`);
    expect(paths).toEqual(['apps/frontend/ios', ...plugins]);
    expect(upload!.with!['if-no-files-found']).toBe('error');
    const sync = web.steps.findIndex((s) => /cap sync ios/.test(s.run ?? ''));
    expect(sync).toBeGreaterThanOrEqual(0);
    expect(web.steps.indexOf(upload!)).toBeGreaterThan(sync);
    // and the signing job proves that state on its runner before the key is placed
    const proof = wf.jobs.testflight.steps.find((s) => s.name === 'Only the iOS project is on this runner');
    expect(proof?.run).toMatch(/test ! -e node_modules\/\.bin/);
    expect(proof?.run).toContain('test "$(ls node_modules | sort | tr \'\\n\' \' \')" = "@capacitor @capgo "');
    expect(proof?.run).toMatch(/git status --porcelain --untracked-files=no ios/);
  });

  // 2026-10-07: the artifact is untrusted. The signing job archives the
  // commit, and ios/ci/assemble.sh decides what the artifact contributes.
  describe('the artifact is judged by ios/ci/assemble.sh before the key exists, and never archived as received', () => {
    const steps = wf.jobs.testflight.steps;
    const iDownload = steps.findIndex((s) => s.uses?.startsWith('actions/download-artifact'));
    const iAssemble = steps.findIndex((s) => /ios\/ci\/assemble\.sh/.test(s.run ?? ''));
    const iKey = steps.findIndex((s) => s.name === 'Place the App Store Connect key');
    const script = F('ios/ci/assemble.sh');

    it('the artifact is downloaded outside the workspace, and assembled between the download and the key', () => {
      const download = steps[iDownload];
      expect(String(download.with!.path)).toBe('${{ runner.temp }}/from-web');
      expect(iAssemble).toBeGreaterThan(iDownload);
      expect(iKey).toBeGreaterThan(iAssemble);
      expect(steps[iAssemble].run!.trim()).toBe('bash ios/ci/assemble.sh "$RUNNER_TEMP/from-web" "$PWD"');
      expect(stepText(steps[iAssemble])).not.toMatch(/ASC_|APP_STORE_CONNECT/);
    });

    it('every tracked file under ios/ must be byte-identical to the commit, and a difference fails', () => {
      expect(script).toContain('done < <(git ls-files ios)');
      expect(script).toMatch(/cmp -s "\$f" "\$ART\/\$f" \|\| fail "tracked file differs from the commit: \$f"/);
      expect(script).toMatch(/test -f "\$ART\/\$f" \|\| fail "tracked file missing from the artifact: \$f"/);
      expect(script).toMatch(/test "\$tracked" -ge 20 \|\| fail/); // the positive control: an empty listing is not a pass
    });

    it('the web bundle is taken only after an allowlist of inert types, with no symlink and no hidden file', () => {
      const allowed = script.match(/^ALLOWED='([^']+)'$/m)![1];
      expect(allowed).toBe('\\.(html|js|mjs|css|json|webmanifest|map|txt|xml|png|jpg|jpeg|gif|svg|webp|ico|woff|woff2|ttf)$');
      // nothing Xcode compiles or runs is on the list
      for (const ext of ['plist', 'strings', 'storyboard', 'xib', 'xcassets', 'swift', 'm', 'sh', 'rb', 'py', 'mlmodel', 'metal', 'xcdatamodeld', 'intentdefinition', 'entitlements', 'xcconfig']) {
        expect(allowed, ext).not.toMatch(new RegExp(`\\|${ext}\\b|\\(${ext}\\b`));
      }
      expect(script).toMatch(/find "\$PUB" -type l/);
      expect(script).toMatch(/find "\$PUB" -name '\.\*'/);
      // and public is a folder reference in the Resources phase, which Xcode copies verbatim
      const pbx = F('ios/App/App.xcodeproj/project.pbxproj');
      expect(pbx).toMatch(/\/\* public \*\/ = \{isa = PBXFileReference; lastKnownFileType = folder; path = public;/);
      expect(pbx).toMatch(/\/\* public in Resources \*\//);
      expect(pbx).not.toMatch(/PBXShellScriptBuildPhase/);
    });

    it('the generated config files must equal the committed copies, and the copies are current', () => {
      expect(script).toContain('"capacitor.config.json:ios/ci/expected/capacitor.config.json" "config.xml:ios/ci/expected/config.xml"');
      const cfg = JSON.parse(F('ios/ci/expected/capacitor.config.json'));
      expect(cfg.appId).toBe('com.scanaction.app');
      expect(cfg.plugins.SocialLogin.providers).toEqual(socialLoginProviders());
      expect(cfg.server).toBeUndefined();
      expect(cfg.packageClassList).toHaveLength(5);
      expect(F('ios/ci/expected/config.xml')).toContain('<widget ');
    });

    it('the plugin packages come from the registry at the lockfile pins, verified by sha512, then patched and fixed up, and the artifact copies must match', () => {
      expect(script).toContain('case "$url" in https://registry.npmjs.org/*) ;;');
      expect(script).toContain('case "$integrity" in sha512-*) ;;');
      expect(script).toContain('hashlib.sha512(open(sys.argv[1], "rb").read())');
      expect(script).toMatch(/test "\$actual" = "\$integrity" \|\| fail/);
      expect(script).toContain('tar -xzf "$tgz" -C "node_modules/$p" --strip-components=1');
      expect(script).toContain('patch -p1 --forward --batch --silent < "$patch" || fail');
      expect(script).toContain('HOOKED=ios/ci/expected/capgo-capacitor-social-login.Package.swift');
      // the fixture is the tarball's manifest with only the Facebook lines commented
      const hooked = F('ios/ci/expected/capgo-capacitor-social-login.Package.swift');
      expect(hooked.match(/^\s*\/\/.*(facebook-ios-sdk|FacebookCore|FacebookLogin)/gm)).toHaveLength(3);
      expect(hooked).not.toMatch(/^\s*\.(package|product)\(.*(facebook-ios-sdk|FacebookCore|FacebookLogin)/m);
      expect(script).toMatch(/cmp -s "node_modules\/\$p\/Package\.swift" "\$ART\/node_modules\/\$p\/Package\.swift" \|\| fail/);
      expect(script).toMatch(/diff -r "node_modules\/\$p\/ios" "\$ART\/node_modules\/\$p\/ios" >\/dev\/null \|\| fail/);
      // nothing from the artifact or npm is ever executed (the comments say so in words; the commands are what is read)
      const commands = script.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
      expect(commands).not.toMatch(/(^|[\s;|&(])(npm|npx|node|corepack|yarn|pnpm)\b/m);
      expect(script).not.toMatch(/\. "\$ART|source "\$ART|bash "\$ART/);
    });

    it('a refusal leaves nothing an archive could read', () => {
      expect(script).toMatch(/fail\(\) \{\n\s*echo "ASSEMBLE FAIL: \$\*" >&2\n\s*rm -rf node_modules ios\/App\/App\/public ios\/App\/App\/capacitor\.config\.json ios\/App\/App\/config\.xml\n\s*exit 1\n\}/);
    });

    it('ios-audit.yml runs the untouched assembly on macOS, checks the fixtures against a real sync, and runs the mutation suite with the symlink case required', () => {
      const audit = (createRequire(import.meta.url)('js-yaml') as { load: (s: string) => unknown }).load(ROOT('.github/workflows/ios-audit.yml')) as Workflow;
      const names = audit.jobs.audit.steps.map((s) => s.name);
      expect(names).toContain('The committed expectations are what cap sync wrote');
      expect(names).toContain('Assemble from the commit, as the signing job does (untouched artifact)');
      const mut = audit.jobs['assemble-mutations'];
      expect(mut['runs-on']).toBe('ubuntu-latest');
      expect(mut.environment).toBeUndefined();
      const run = mut.steps[mut.steps.length - 1];
      expect(run.run!.trim()).toBe('bash ios/ci/assemble-mutations.sh "$RUNNER_TEMP/artifact" "$GITHUB_WORKSPACE"');
      expect(run.env).toEqual({ REQUIRE_SYMLINK_CASE: '1' });
      for (const s of [...audit.jobs.audit.steps, ...mut.steps]) expect(stepText(s)).not.toMatch(/ASC_|APP_STORE_CONNECT|secrets\./);
      // the suite names the tamper the finding described, and at least ten others
      const suite = F('ios/ci/assemble-mutations.sh');
      expect(suite).toContain('run_case pbxproj-build-phase fail');
      expect(suite).toContain('PBXShellScriptBuildPhase');
      expect((suite.match(/^\s*run_case \S+ fail /gm) ?? []).length).toBeGreaterThanOrEqual(11);
      expect(suite).toContain("run_case untouched 0 '' 'true'");
    });
  });
});

describe('2. every action is pinned to a full commit SHA, with the release as a comment', () => {
  const text = ROOT('.github/workflows/ios-testflight.yml') + ROOT('.github/workflows/ios-audit.yml');
  const uses = [...text.matchAll(/^\s*-?\s*uses:\s*(.+)$/gm)].map((m) => m[1].trim());
  it('the two iOS workflows use at least six actions between them (positive control)', () => {
    expect(uses.length).toBeGreaterThanOrEqual(6);
  });
  for (const u of uses) {
    it(`${u.split('@')[0]} is pinned`, () => {
      expect(u).toMatch(/^[\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
    });
  }
  it('Dependabot watches github-actions, so a pin moves only by pull request', () => {
    const d = ROOT('.github/dependabot.yml');
    expect(d).toMatch(/package-ecosystem: github-actions/);
    expect(d).toMatch(/directory: \//);
  });
});

describe('3. a failing xcodebuild fails its step directly', () => {
  const wf = loadWorkflow();
  // the build invocations are the multi-line `xcodebuild \` ones; `xcodebuild -version` is not one
  const xcodeSteps = wf.jobs.testflight.steps.filter((s) => /^\s*xcodebuild \\$/m.test(s.run ?? ''));
  it('finds the resolve, archive and export steps (positive control)', () => {
    expect(xcodeSteps.map((s) => s.name)).toEqual([
      'Resolve Swift packages (no key on this runner yet)',
      'Archive (automatic signing with the API key)',
      'Export and upload to App Store Connect',
    ]);
  });
  for (const s of xcodeSteps) {
    it(`${s.name}: pipefail is on, the filter is wrapped so its status cannot mask xcodebuild's, stderr is captured`, () => {
      const run = s.run!;
      expect(run).toMatch(/^set -eu -o pipefail$/m);
      // the pipeline: xcodebuild ... 2>&1 | tee <log> | { grep -E '<filter>' || true; }
      expect(run).toMatch(/2>&1 \| tee "\$RUNNER_TEMP\/\w+\.log" \| \{ grep -E (-i )?'[^']+' \|\| true; \}$/m);
      // never the unwrapped form, whose `|| true` swallows the whole pipeline
      expect(run).not.toMatch(/\| grep -E[^{]*\|\| true$/m);
      // the #261 filter survives
      expect(run).toContain(': (error|warning):');
    });
  }
});

// ----------------------------------------------------------------------------
// The Facebook SDK is out of the binary (2026-09-29): the provider map, the
// import guard, the audit that reads the linked binary on a PR, and the same
// audit on the archive before an upload. The reading itself (otool -L) is the
// macOS job's; what a PR can silently undo is pinned here.
// ----------------------------------------------------------------------------
describe('the Facebook provider is off, and the AppTrackingTransparency import is guarded', () => {
  it('capacitor.config.ts hands the plugin google and apple on, facebook and twitter off', () => {
    expect(socialLoginProviders()).toEqual({ google: true, apple: true, facebook: false, twitter: false });
  });
  it('the patch guards the import behind canImport(FBSDKLoginKit), and postinstall applies it', () => {
    const patch = F('patches/@capgo+capacitor-social-login+8.5.11.patch');
    expect(patch).toContain('-#if canImport(AppTrackingTransparency)');
    expect(patch).toContain('+#if canImport(FBSDKLoginKit) && canImport(AppTrackingTransparency)');
    expect(patch.match(/^\+\+\+ /gm)).toHaveLength(1); // one file, the provider; never the manifest the sync hook owns
    const pkg = JSON.parse(F('package.json'));
    expect(pkg.scripts.postinstall).toBe('patch-package');
    expect(pkg.devDependencies['patch-package']).toBeDefined();
    const installed = readFileSync(join(__dirname, '..', 'node_modules/@capgo/capacitor-social-login/ios/Sources/SocialLoginPlugin/FacebookProvider.swift'), 'utf8');
    expect(installed).toContain('#if canImport(FBSDKLoginKit) && canImport(AppTrackingTransparency)');
    expect(installed).not.toMatch(/^#if canImport\(AppTrackingTransparency\)$/m);
  });
  it('NSUserTrackingUsageDescription is gone from Info.plist and every InfoPlist.strings (removed after the audit run 36637731099 read a binary without AppTrackingTransparency)', () => {
    expect(F('ios/App/App/Info.plist')).not.toContain('NSUserTrackingUsageDescription');
    for (const lang of ['en', 'fr', 'ar']) expect(F(`ios/App/App/${lang}.lproj/InfoPlist.strings`), lang).not.toContain('NSUserTrackingUsageDescription');
    // and the four remaining keys are still there (the removal took one key, not the file)
    for (const lang of ['en', 'fr', 'ar']) expect(F(`ios/App/App/${lang}.lproj/InfoPlist.strings`).match(/^"NS\w+UsageDescription" = /gm)).toHaveLength(4);
    const manifest = F('ios/App/App/PrivacyInfo.xcprivacy');
    expect(manifest).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);
    expect(manifest).not.toContain('NSPrivacyTrackingDomains');
  });
  it('the stripper keeps the #else stub and drops the guarded body (control on a synthetic source)', () => {
    const src = ['a', '#if canImport(FBSDKLoginKit)', 'FB', '#if canImport(AppTrackingTransparency)', 'ATT', '#endif', '#else', 'STUB', '#endif', '#if os(iOS)', 'IOS', '#endif', 'z'].join('\n');
    expect(withoutFacebookRegions(src).split('\n')).toEqual(['a', 'STUB', 'IOS', 'z']);
  });
});

describe('the binary audit runs on a pull request without secrets, and on the archive', () => {
  const text = ROOT('.github/workflows/ios-audit.yml');
  const wf = (() => {
    const { load } = createRequire(import.meta.url)('js-yaml') as { load: (s: string) => unknown };
    return load(text) as Workflow & { on: Record<string, unknown>; permissions: Record<string, string> };
  })();
  it('triggers on pull_request restricted to the paths that change what Xcode links or where a confirm link lands, plus manual dispatch', () => {
    const pr = wf.on.pull_request as { branches: string[]; paths: string[] };
    expect(pr.branches).toEqual(['main']);
    expect(pr.paths).toEqual([
      'apps/frontend/ios/**',
      'apps/frontend/capacitor.config.ts',
      'apps/frontend/patches/**',
      'apps/frontend/package.json',
      'apps/frontend/package-lock.json',
      '.github/workflows/ios-audit.yml',
      'apps/frontend/public/app-links/**',
      'apps/frontend/vercel.json',
      'apps/frontend/src/App.tsx',
      'apps/frontend/src/native/NativeAuthLinks.tsx',
      'apps/frontend/src/lib/authLinks.ts',
      'apps/frontend/src/screens/AuthConfirmScreen.tsx',
      '.github/launch-probe/**',
      '.github/origin-probe/**',
      'apps/frontend/src/services/apiConfig.ts',
      'apps/frontend/src/native/shell.ts',
      '.github/storekit-probe/**',
      'apps/frontend/src/native/storeKit.ts',
      'apps/backend/src/services/billing/apple/products.ts',
    ]);
    expect(wf.on.workflow_dispatch).toBeDefined();
    expect(text).not.toContain('pull_request_target');
    expect(wf.permissions).toEqual({ contents: 'read' });
  });
  it('a macOS audit job, a Linux mutation job, a macOS launch screen job, a macOS universal link job, a macOS origin job and a macOS purchase job, no environment, no secret reference, no signing', () => {
    expect(Object.keys(wf.jobs)).toEqual(['audit', 'assemble-mutations', 'launch-geometry', 'universal-link', 'origin', 'storekit']);
    expect(wf.jobs.storekit['runs-on']).toBe('macos-26');
    expect(wf.jobs['launch-geometry']['runs-on']).toBe('macos-26');
    expect(wf.jobs['universal-link']['runs-on']).toBe('macos-26');
    expect(wf.jobs.origin['runs-on']).toBe('macos-26');
    expect(wf.jobs.origin.steps.find((s) => s.name === 'Build for the iOS Simulator (unsigned)')?.run).toContain('CODE_SIGNING_ALLOWED=NO');
    const job = wf.jobs.audit;
    expect(job['runs-on']).toBe('macos-26');
    expect(wf.jobs['assemble-mutations']['runs-on']).toBe('ubuntu-latest');
    for (const j of Object.values(wf.jobs)) expect(j.environment).toBeUndefined();
    expect(text).not.toMatch(/secrets\./);
    for (const j of Object.values(wf.jobs)) for (const step of j.steps) expect(stepText(step), step.name).not.toMatch(/ASC_|APP_STORE_CONNECT|authenticationKey|allowProvisioningUpdates|archive/);
    const build = job.steps.find((s) => s.name === 'Build for the iOS Simulator (unsigned)');
    expect(build?.run).toContain('CODE_SIGNING_ALLOWED=NO');
    expect(build?.run).toContain("-destination 'generic/platform=iOS Simulator'");
  });
  it('the audit reads otool -L with UIKit as the positive control, and fails on tracking or Facebook by an explicit if', () => {
    const audit = wf.jobs.audit.steps.find((s) => s.name === 'Audit the binary');
    expect(audit?.run).toMatch(/otool -L "\$bin"/);
    expect(audit?.run).toMatch(/grep -q 'UIKit\.framework' .* \|\| \{ [^}]*exit 1; \}/);
    expect(audit?.run).toMatch(/if grep -iqE 'AppTrackingTransparency\|FBSDK\|Facebook' [^\n]*; then\n[^\n]*exit 1\n\s*fi/);
    // never the negated form, which set -e ignores
    expect(audit?.run).not.toMatch(/^\s*! /m);
  });
  it('the universal link job reaches no Apple CDN, no production and no Supabase, and derives its entitlements from the committed file', () => {
    const steps = wf.jobs['universal-link'].steps;
    const run = (name: string) => steps.find((s) => s.name === name)?.run ?? '';
    const bundle = steps.find((s) => s.name === 'Build the web bundle against addresses that never resolve, and sync iOS') as { env?: Record<string, string> } | undefined;
    expect(bundle?.env).toEqual({
      VITE_SUPABASE_URL: 'https://supabase.invalid',
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_ci_never_sent',
      VITE_API_URL: 'https://backend.invalid/api',
    });
    const build = run('Build for the Simulator with the committed entitlements in developer mode');
    expect(build).toContain('ios/App/App/App.entitlements');
    expect(build).toContain("d + '?mode=developer' if d.startswith('applinks:')");
    const serve = run("Serve this commit's association on www.scan-action.com, on this runner");
    expect(serve).toContain('"$PWD/dist" "$PWD/vercel.json"');
    expect(serve).toContain('127.0.0.1 www.scan-action.com');
    const links = run('Open the confirm link through the system, cold and warm, and two links the app must not claim');
    expect(links).toMatch(/^set \+e -u$/m);
    expect(links).toContain('"confirm":"network"');
    expect(links).toContain('https://www.scan-action.com/login');
    expect(links).toContain("'https://www.scan-action.com/auth/confirm?type=email'");
    // Nothing in the job may name a real Supabase project or read the live site's bundle.
    expect(JSON.stringify(steps)).not.toMatch(/https:\/\/[a-z0-9]{20}\.supabase\.co|assets\/index-/);
  });
  it('the archive step in ios-testflight.yml takes the same reading before the export', () => {
    const tf = loadWorkflow();
    const archive = tf.jobs.testflight.steps.find((s) => s.name === 'Archive (automatic signing with the API key)');
    expect(archive?.run).toMatch(/otool -L "\$bin"/);
    expect(archive?.run).toMatch(/grep -q "UIKit\.framework"/);
    expect(archive?.run).toMatch(/if grep -iqE "AppTrackingTransparency\|FBSDK\|Facebook" [^\n]*; then [^\n]*exit 1; fi/);
  });
});

describe('the web build is untouched by the platform', () => {
  it('no server.url, and the iOS project is outside every web input', () => {
    const cfg = F('capacitor.config.ts');
    expect(cfg).not.toMatch(/server\s*:/);
    const vite = F('vite.config.ts');
    expect(vite).not.toContain('ios');
    const tsconfig = F('tsconfig.json');
    expect(tsconfig).not.toContain('ios');
  });
});

describe('Swift package versions are fixed by a committed Package.resolved', () => {
  const REL = 'ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/Package.resolved';
  type Pin = { identity: string; kind: string; location: string; state: { revision?: string; version?: string } };
  const resolved = JSON.parse(F(REL)) as { pins: Pin[]; version: number };

  it('every pin is a remote package at a full revision and a version (positive control: eleven pins)', () => {
    expect(resolved.pins).toHaveLength(11);
    for (const p of resolved.pins) {
      expect(p.kind, p.identity).toBe('remoteSourceControl');
      expect(p.state.revision, p.identity).toMatch(/^[0-9a-f]{40}$/);
      expect(p.state.version, p.identity).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });
  it('the Capacitor pin is the version CapApp-SPM asks for exactly', () => {
    const exact = F('ios/App/CapApp-SPM/Package.swift').match(/capacitor-swift-pm\.git", exact: "([^"]+)"/);
    expect(exact).not.toBeNull();
    expect(resolved.pins.find((p) => p.identity === 'capacitor-swift-pm')?.state.version).toBe(exact![1]);
  });
  it('no pin is the Facebook SDK', () => {
    expect(resolved.pins.map((p) => p.identity).join(' ')).not.toMatch(/facebook/i);
  });
  it('the signing job resolves with the committed file or fails, and proves the file left the step unchanged', () => {
    const steps = loadWorkflow().jobs.testflight.steps;
    const resolve = steps.find((s) => /-resolvePackageDependencies/.test(s.run ?? ''));
    expect(resolve?.run).toContain('-onlyUsePackageVersionsFromResolvedFile');
    expect(resolve?.run).toMatch(/cp "\$resolved" "\$RUNNER_TEMP\/Package\.resolved\.committed"[\s\S]*xcodebuild[\s\S]*cmp "\$RUNNER_TEMP\/Package\.resolved\.committed" "\$resolved" \|\| \{[^}]*exit 1; \}/);
  });
  it('the pull-request audit runs the same strict resolution before it builds, and its build may not resolve', () => {
    const { load } = createRequire(import.meta.url)('js-yaml') as { load: (s: string) => unknown };
    const steps = (load(ROOT('.github/workflows/ios-audit.yml')) as Workflow).jobs.audit.steps;
    const iResolve = steps.findIndex((s) => s.name === 'Resolve Swift packages from the committed Package.resolved');
    const iBuild = steps.findIndex((s) => s.name === 'Build for the iOS Simulator (unsigned)');
    expect(iResolve).toBeGreaterThanOrEqual(0);
    expect(iBuild).toBeGreaterThan(iResolve);
    expect(steps[iResolve].run).toMatch(/if strict -onlyUsePackageVersionsFromResolvedFile && git diff --exit-code -- "\$resolved"; then/);
    expect(steps[iResolve].run).toMatch(/else[\s\S]*exit 1\s*\n\s*fi/);
    for (const flag of ['-disableAutomaticPackageResolution', '-onlyUsePackageVersionsFromResolvedFile']) expect(steps[iBuild].run).toContain(flag);
  });
});

// ----------------------------------------------------------------------------
// The app target's own Swift (2026-09-30, the system document scanner). Until
// this date every native line came from a package under node_modules, and the
// audits above read only those. Code compiled into the app is linked code too.
// ----------------------------------------------------------------------------
describe("the app target's own Swift is audited like a plugin's", () => {
  const pbx = F('ios/App/App.xcodeproj/project.pbxproj');
  const names = appTargetFiles().map((f) => f.split(sep).pop()!).sort();

  it('reads the five Swift files of the app target (positive control)', () => {
    expect(names).toEqual(['AppDelegate.swift', 'DocumentScannerPlugin.swift', 'MainViewController.swift', 'SceneDelegate.swift', 'StoreKitPlugin.swift']);
    expect(appTargetSources()).toMatch(/VNDocumentCameraViewController/);
  });
  it('every Swift file on disk is compiled by the App target, and the project names no Swift file that is not on disk', () => {
    for (const n of names) {
      expect(pbx, n).toMatch(new RegExp(`/\\* ${n.replace('.', '\\.')} in Sources \\*/ = \\{isa = PBXBuildFile;`));
      expect(pbx, n).toMatch(new RegExp(`/\\* ${n.replace('.', '\\.')} \\*/ = \\{isa = PBXFileReference; lastKnownFileType = sourcecode\\.swift;`));
    }
    const phase = pbx.match(/isa = PBXSourcesBuildPhase;[\s\S]*?files = \(([\s\S]*?)\);/)![1];
    expect([...phase.matchAll(/\/\* (\S+) in Sources \*\//g)].map((m) => m[1]).sort()).toEqual(names);
    // object ids are unique: a duplicated id makes Xcode drop one of the two objects silently
    const ids = [...pbx.matchAll(/^\t\t([0-9A-F]{24}) \/\* [^*]+ \*\/ = \{/gm)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(20);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('the scene delegate makes MainViewController the root controller (the storyboard names it too), and it registers the scanner and purchase plugins', () => {
    // SceneDelegate installs the root controller in code over the storyboard scene;
    // the storyboard class alone changed nothing at runtime (launch smoke run
    // 36772794873, 2026-09-30: no marker, no plugin).
    const sd = F('ios/App/App/SceneDelegate.swift');
    expect(sd).toContain('window?.rootViewController = MainViewController()');
    expect(sd).not.toContain('CAPBridgeViewController()');
    const sb = F('ios/App/App/Base.lproj/Main.storyboard');
    expect(sb).toContain('customClass="MainViewController" customModule="App" customModuleProvider="target"');
    expect(sb).not.toContain('customClass="CAPBridgeViewController"');
    const vc = F('ios/App/App/MainViewController.swift');
    expect(vc).toMatch(/class MainViewController: CAPBridgeViewController/);
    expect(vc).toMatch(/override open func capacitorDidLoad\(\) \{\s*bridge\?\.registerPluginInstance\(DocumentScannerPlugin\(\)\)\s*bridge\?\.registerPluginInstance\(StoreKitPlugin\(\)\)/);
    // the name JavaScript asks for is the name Swift registers
    const plugin = F('ios/App/App/DocumentScannerPlugin.swift');
    expect(plugin).toMatch(/public let jsName = "DocumentScanner"/);
    expect(F('src/native/documentScanner.ts')).toMatch(/registerPlugin<DocumentScannerPlugin>\('DocumentScanner'\)/);
    for (const method of ['isSupported', 'scan', 'discard']) {
      expect(plugin).toContain(`CAPPluginMethod(name: "${method}", returnType: CAPPluginReturnPromise)`);
    }
    const store = F('ios/App/App/StoreKitPlugin.swift');
    expect(store).toMatch(/public let jsName = "StoreKitPurchases"/);
    expect(F('src/native/storeKit.ts')).toMatch(/registerPlugin<StoreKitPurchasesPlugin>\('StoreKitPurchases'\)/);
    for (const method of ['getProducts', 'purchase', 'restore', 'startTransactionUpdates', 'finish']) {
      expect(store).toContain(`CAPPluginMethod(name: "${method}", returnType: CAPPluginReturnPromise)`);
      expect(store).toContain(`@objc func ${method}(_ call: CAPPluginCall)`);
    }
  });
  it('from the app target ALONE the camera string is required, whatever the plugins link', () => {
    expect([...purposeKeysOf({ [APP_TARGET]: appTargetSources() }).keys()]).toEqual(['NSCameraUsageDescription']);
  });
  it('the check fails against an Info.plist without the camera string, or with an empty one (control), and passes on the real file', () => {
    const plist = F('ios/App/App/Info.plist');
    const keys = [...purposeKeysOf({ [APP_TARGET]: appTargetSources() }).keys()];
    expect(missingPurposeStrings(plist, keys)).toEqual([]);
    const without = plist.replace(/\s*<key>NSCameraUsageDescription<\/key>\s*<string>[^<]*<\/string>/, '');
    expect(without).not.toBe(plist);
    expect(missingPurposeStrings(without, keys)).toEqual(['NSCameraUsageDescription']);
    const emptied = plist.replace(/(<key>NSCameraUsageDescription<\/key>\s*<string>)[^<]*(<\/string>)/, '$1$2');
    expect(emptied).not.toBe(plist);
    expect(missingPurposeStrings(emptied, keys)).toEqual(['NSCameraUsageDescription']);
  });
  it('the scanner keeps nothing and calls nothing: no network, no defaults, no photo library, no log', () => {
    const src = F('ios/App/App/DocumentScannerPlugin.swift').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
    expect(src).not.toMatch(/URLSession|URLRequest|https?:\/\/|UserDefaults|PHPhotoLibrary|UIImageWriteToSavedPhotosAlbum|NSLog|print\(/);
    expect(src).toMatch(/FileManager\.default\.temporaryDirectory/);
    expect(src).not.toMatch(/documentDirectory|cachesDirectory/);
  });
  it('the purchase bridge sends nothing, stores nothing and logs nothing: the signed text goes to JavaScript only', () => {
    const src = F('ios/App/App/StoreKitPlugin.swift').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
    expect(src).not.toMatch(/URLSession|URLRequest|https?:\/\/|UserDefaults|FileManager|Keychain|NSLog|CAPLog|os_log|Logger|print\(/);
    expect(src).toContain('.appAccountToken(token)');
  });
});

// ----------------------------------------------------------------------------
// Private API (2026-09-30). The maintained third-party plugin over the same
// VisionKit controller caps the page count by reaching into private classes:
// it looks a private class up by name, exchanges a private method, and reads
// private ivars off gesture recognizers. App Review: "Apps may only use
// public APIs." Nothing in this pipeline would have noticed. Two readings now:
// the sources (here) and the strings of the linked binary (the workflows).
// ----------------------------------------------------------------------------
const PRIVATE_API_MARKERS: Array<[RegExp, string]> = [
  [/NSClassFromString\s*\(/, 'a class looked up by name'],
  [/NSSelectorFromString\s*\(/, 'a selector built from a string'],
  [/method_exchangeImplementations|method_setImplementation|class_replaceMethod/, 'a method implementation swapped'],
  [/class_getInstanceVariable|object_getIvar/, 'an ivar read through the runtime'],
  [/(?:value|setValue)\([^)\n]*forKey(?:Path)?:\s*"_/, 'key-value access to an underscore-prefixed member'],
  [/_InProcess\b/, 'a private in-process class'],
];
const privateApiFindings = (sources: Record<string, string>): string[] => {
  const out: string[] = [];
  for (const [name, src] of Object.entries(sources)) {
    for (const [re, what] of PRIVATE_API_MARKERS) if (re.test(src)) out.push(`${name}: ${what}`);
  }
  return out.sort();
};

describe('no linked source reaches for a private API', () => {
  // The lines that do it in @capgo/capacitor-document-scanner 8.4.6,
  // ios/Sources/DocumentScannerPlugin/DocScanner.swift (read 2026-09-30).
  const PLANTED = [
    'guard let inProcessClass = NSClassFromString("VNDocumentCameraViewController_InProcess") else {',
    'let originalSelector = NSSelectorFromString("documentCameraController:canAddImages:")',
    'method_exchangeImplementations(originalMethod, swizzledMethod)',
    'guard let internalTargets = gestureRecognizer.value(forKey: "_targets") as? [NSObject] else {',
    'let targetIvar = class_getInstanceVariable(targetClass, "_target"),',
  ].join('\n');

  it('the scan finds all six kinds in the planted sample (control)', () => {
    expect(privateApiFindings({ planted: PLANTED })).toEqual([
      'planted: a class looked up by name',
      'planted: a method implementation swapped',
      'planted: a private in-process class',
      'planted: a selector built from a string',
      'planted: an ivar read through the runtime',
      'planted: key-value access to an underscore-prefixed member',
    ]);
  });
  it('each planted line is caught on its own', () => {
    for (const line of PLANTED.split('\n')) expect(privateApiFindings({ planted: line }).length, line).toBeGreaterThan(0);
  });
  it('the app target and the five linked plugins are clean', () => {
    const sources = { ...linkedPluginSources({ raw: true }), [APP_TARGET]: appTargetSources() };
    expect(Object.keys(sources)).toHaveLength(6);
    expect(privateApiFindings(sources)).toEqual([]);
  });

  const stepOf = (file: string, job: string, name: string) => {
    const { load } = createRequire(import.meta.url)('js-yaml') as { load: (s: string) => unknown };
    return (load(ROOT(file)) as Workflow).jobs[job].steps.find((s) => s.name === name);
  };
  it('the pull-request audit reads the binary for private names, after proving the reading on a planted binary', () => {
    const step = stepOf('.github/workflows/ios-audit.yml', 'audit', 'No private API name in the binary');
    expect(step?.run).toBeDefined();
    const run = step!.run!;
    // the control comes first and must be CAUGHT; then the real binary must be clean
    expect(run.indexOf('if ! private_names "$RUNNER_TEMP/planted"')).toBeGreaterThan(-1);
    expect(run.indexOf('if ! private_names "$RUNNER_TEMP/planted"')).toBeLessThan(run.indexOf('if private_names "$bin"'));
    expect(run).toMatch(/if ! private_names "\$RUNNER_TEMP\/planted"[^\n]*; then\s*\n[^\n]*exit 1/);
    expect(run).toMatch(/if private_names "\$bin"[^\n]*; then\s*\n[^\n]*exit 1/);
    for (const name of ['VNDocumentCameraViewController_InProcess', 'documentCameraController:canAddImages:', '_InProcess']) expect(run).toContain(name);
    // and the scanner is really in the binary it read (positive control)
    expect(run).toMatch(/for plugin in DocumentScannerPlugin StoreKitPlugin; do\n\s*grep -q "\$plugin" [^\n]* \|\| \{[^}]*exit 1; \}/);
  });
  it('the archive in ios-testflight.yml takes the same reading before the export', () => {
    const archive = stepOf('.github/workflows/ios-testflight.yml', 'testflight', 'Archive (automatic signing with the API key)');
    expect(archive?.run).toMatch(/for plugin in DocumentScannerPlugin StoreKitPlugin; do\n\s*grep -q "\$plugin" "\$RUNNER_TEMP\/strings\.txt" \|\| \{[^}]*exit 1; \}/);
    expect(archive?.run).toMatch(/if grep -qE '_InProcess\|documentCameraController:canAddImages:' "\$RUNNER_TEMP\/strings\.txt"; then [^\n]*exit 1; fi/);
  });
});

// ----------------------------------------------------------------------------
// A build is not a launch (2026-09-30). The storyboard and the project file
// are edited by hand; a class name the runtime cannot resolve builds cleanly
// and opens a blank app. The audit starts the app in a simulator and reads the
// marker MainViewController writes. Proven red on a storyboard naming a class
// that does not exist (run recorded in WORK-QUEUE.md).
// ----------------------------------------------------------------------------
describe('the pull-request audit launches the app and reads what loaded', () => {
  const { load } = createRequire(import.meta.url)('js-yaml') as { load: (s: string) => unknown };
  const steps = (load(ROOT('.github/workflows/ios-audit.yml')) as Workflow).jobs.audit.steps;
  const smoke = steps.find((s) => (s.name ?? '').startsWith('Launch smoke test'));
  const vc = F('ios/App/App/MainViewController.swift');

  it('runs after the build, on a booted simulator, with the marker switched on through the launch environment', () => {
    expect(smoke?.run).toBeDefined();
    const iBuild = steps.findIndex((s) => s.name === 'Build for the iOS Simulator (unsigned)');
    expect(steps.indexOf(smoke!)).toBeGreaterThan(iBuild);
    const run = smoke!.run!;
    for (const cmd of ['xcrun simctl boot "$udid"', 'xcrun simctl install "$udid" "$app"', 'SIMCTL_CHILD_SA_LAUNCH_SMOKE=1 xcrun simctl launch "$udid" com.scanaction.app']) expect(run).toContain(cmd);
  });
  it('a missing marker fails, and so does a marker lacking any of the seven facts', () => {
    const run = smoke!.run!;
    expect(run).toMatch(/if \[ ! -f "\$marker" \]; then\s*\n[\s\S]*?exit 1\s*\n\s*fi/);
    for (const fact of ['"controller":"MainViewController"', '"ready":"complete"', '"href":"capacitor://localhost', '"native":true', '"scanner":true', '"purchases":true', '"root":true']) {
      expect(run).toContain(`'${fact}'`);
    }
    expect(run).toMatch(/grep -qF "\$want" "\$marker" \|\| \{[^}]*exit 1; \}/);
  });
  it('the marker code is compiled for the simulator only and runs only when asked', () => {
    expect(vc.match(/#if targetEnvironment\(simulator\)/g)).toHaveLength(2);
    expect(vc.match(/#endif/g)).toHaveLength(2);
    expect(vc).toMatch(/environment\["SA_LAUNCH_SMOKE"\] == "1"/);
    // nothing about the marker sits outside the two guarded regions
    const outside = vc.replace(/#if targetEnvironment\(simulator\)[\s\S]*?#endif/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
    expect(outside).not.toMatch(/launch-smoke|evaluateJavaScript|SA_LAUNCH_SMOKE|FileManager/);
    expect(outside).toMatch(/registerPluginInstance\(DocumentScannerPlugin\(\)\)/);
  });
});
