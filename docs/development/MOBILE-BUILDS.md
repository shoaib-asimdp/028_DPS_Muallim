# Mobile builds (EAS)

How to build the Android and iOS apps with EAS Build (MU-048). Run all commands in `mobile/`. Use EAS CLI through `npx eas-cli@latest`; the examples write it as `eas`.

## 1. Build profiles

| Profile | App name | Store ID | Who installs it | API address |
|---|---|---|---|---|
| `development` | Muallim (Dev) | `org.muallim.app.dev` | developers; runs the code from `npx expo start` | from `mobile/.env.local` at run time |
| `preview` | Muallim (Preview) | `org.muallim.app.preview` | testers (an APK on Android; registered devices on iOS) | EAS environment `preview` |
| `production` | Muallim | `org.muallim.app` | everyone, through Google Play and the App Store | EAS environment `production` |

- The three apps have different IDs, so all of them can be installed on one phone.
- `app.json` holds the shared settings: icon, splash and plugins. `app.config.ts` sets the name and ID for each profile.
- A preview or production build **stops with an error** if `EXPO_PUBLIC_API_URL` is missing, isn't `https`, or doesn't end in `/api/v1`. A wrongly pointed app can't be built.
- `org.muallim.app` is the app's permanent identity in both stores. It cannot change after the first store release. To use another ID, change `BASE_ID` in `app.config.ts` before the first production build.

## 2. One-time set-up

1. **Accounts:**
   - An Expo account (free).
   - For iOS: the Apple Developer Program.
   - For Google Play: a Play Console developer account.
2. **Link the project:**

   ```bash
   cd mobile
   eas login
   eas init
   ```

   `eas init` creates the project on expo.dev. Because the config is dynamic (`app.config.ts`), it may ask you to add the project ID yourself. If so, put the printed `extra.eas.projectId` (and `owner`) into `app.json`. They are not secret, and should be committed.
3. **The API address for each environment.** It isn't secret, but it stays out of the public repository:

   ```bash
   eas env:set --name EXPO_PUBLIC_API_URL --value https://api.example.org/api/v1 --environment preview --visibility plaintext
   eas env:set --name EXPO_PUBLIC_API_URL --value https://api.example.org/api/v1 --environment production --visibility plaintext
   eas env:list --environment production
   ```

   - Preview can point at a staging server if you have one.
   - Never store private backend values here (database password, JWT secret). Everything named `EXPO_PUBLIC_*` ends up inside the app and can be read by anyone who has it.

## 3. Building

```bash
eas build --profile preview --platform android     # APK; open the link or QR code on the phone
eas build --profile preview --platform ios         # needs the Apple account and registered devices
eas device:create                                  # register an iPhone for preview builds (once per device)
eas build --profile development --platform android # development build; then: npx expo start --dev-client
eas build --profile production --platform all      # store builds; build numbers go up automatically
eas submit --platform android                      # upload to Google Play (after the first manual upload)
eas submit --platform ios                          # upload to App Store Connect / TestFlight
```

**Version numbers:**
- The user-facing version is `version` in `app.json` (now `1.0.0`). Raise it for each store release.
- Build numbers (Android `versionCode`, iOS `buildNumber`) are kept by EAS (`appVersionSource: remote`), and production builds increase them automatically.

## 4. Signing credentials

- EAS creates and stores the Android keystore and the iOS certificates and provisioning profiles. Let it do so when the first build asks.
- They are never committed: `*.jks`, `*.p8`, `*.p12`, `*.key` and `*.mobileprovision` are git-ignored.
- After the first Android production build, download a copy of the keystore (`eas credentials` → Android → *Download credentials*). Keep it with the backup key (`DEPLOYMENT.md` §5.1).
- Turn on Play App Signing in the Play Console, so a lost upload key can be replaced.

### 4.1 Push notifications (MU-065)

Phone notifications go through Expo's push service, which needs the app linked to an Expo project and push credentials for each store:

- **Expo project:** `eas init` writes `extra.eas.projectId` into the app config. Without it the app doesn't offer phone notifications.
- **Android:**
  1. Create a Firebase project and add an Android app with the production package name (`org.muallim.app`, plus `.preview` for preview builds).
  2. Upload an FCM V1 service-account key with `eas credentials` → Android → *Push notifications: FCM V1*.
  3. Download `google-services.json` and set `android.googleServicesFile`. Keep it out of the public repository: use an EAS file environment variable.
- **iOS:** let `eas credentials` (or the first build) create the APNs key. It is stored with EAS.
- **Server:** set `PUSH_ENABLED=true` (`DEPLOYMENT.md`). If *Enhanced push security* is turned on in the Expo account, also set `EXPO_PUSH_ACCESS_TOKEN`, which is a secret.
- Push doesn't work in Expo Go on Android: test it with a development or preview build.

## 5. Checking a preview build on a phone

Before the first store release, install the preview build on one Android phone and one iPhone, pointed at the real server. Then go through:

1. Sign in as the Muallim, a parent and a student, and change a first-time password.
2. **Muallim:**
   - add a student and link a parent;
   - record a lesson, attendance, homework, a mistake and its correction;
   - check revision and notifications;
   - open a student report and the class report.
3. **Parent and student:**
   - Home, the child's lessons, homework, mistakes and report;
   - nothing of another child is visible.
4. **Offline and errors:**
   - On the Today screen, turn on aeroplane mode, mark attendance and record a lesson: both say *saved on this phone*, and *Waiting to send* lists them. Close the app and open it again: you're still signed in, and they're still waiting. Turn aeroplane mode off: they're sent once, so check the student's lessons for duplicates.
   - Turn on aeroplane mode: you see an error with *Try again*.
   - Turn it off: *Try again* works.
5. **Notifications (MU-065), with `PUSH_ENABLED=true`:**
   - As a parent, *Profile → Turn on phone notifications*, and allow.
   - As the Muallim, assign that child homework: the parent's phone shows "Homework for <child>". Tapping it opens Alerts.
   - The parent marks it as seen; the Muallim's homework view shows who and when.
   - Sign out as the parent, assign more homework, and check nothing arrives.
6. **Reports as PDF (MU-066):** on a student report and the class report, tap *Share as PDF*. Save it to Files, open it, and check the figures match the screen and Arabic names read correctly. Print one page if a printer is available.
7. **Urdu and dark (MU-067):**
   - In the account section, choose Urdu. The text changes at once. Close and reopen the app: the layout is right to left (tabs, rows and back arrows mirrored), and nothing is clipped at the largest text size.
   - Choose Dark, then switch the phone between light and dark with *Phone setting*: every screen, the tab bar and the status bar stay readable.
   - Ask a native Urdu speaker to read the main screens before release.
8. **Quran reader (MU-068):**
   - Record a lesson with *Choose in the Quran*: it opens after the last lesson. Tap two ayahs, use them, and save.
   - Check the Uthmani text and its marks render cleanly in the Amiri Quran font, in light and dark, and scroll through a long surah (Al-Baqarah) smoothly.
   - As a parent, open that lesson in the Quran.
9. **Online class (MU-069):**
   - As the Muallim, save a real Zoom link on one student and a Meet link on another, then send an invitation.
   - On the student's phone, the push arrives and *Join class* opens Zoom or Meet. The Muallim sees "Joined at".
   - Another student's phone shows nothing. Ending the invitation removes the button.
10. **Books (MU-070):**
    - As the Muallim, add a Qaida PDF from the phone and another book from a link (More → Books), both for the Noorani Qaida subject.
    - Record a Qaida lesson: it starts in the book's pages. *Choose in the book*, tap two pages, use them, and save. Check pages read sharply and scroll smoothly.
    - As a parent, open that lesson in the book. Archive the book: it leaves new lessons, the old lesson still opens it.
11. Sign out on one phone, and check the app opens at the sign-in screen.

Record the result in `docs/development/TESTING-STRATEGY.md` (MU-048). This check also closes risk R6 in `SECURITY-REVIEW.md`.

## 6. Store listings

- **Privacy policy URL:** `https://<DOMAIN>/privacy`, served by the API server (`DEPLOYMENT.md` §3). The app links to it from the sign-in screen and each account section.
- The answers for App Store *App Privacy* and Google Play *Data safety*, the age rating, the category, and the review accounts are in `docs/product/STORE-PRIVACY.md`.

## 7. Icons

The icon, Android adaptive icon (foreground, background, monochrome), splash and favicon are drawn by `mobile/scripts/make_icons.py`: an open book with a bookmark, in the app's teal and amber. To change them, edit the script and run `python3 scripts/make_icons.py assets/images`; it needs ImageMagick.

## 8. Verification record

**2026-12-10, on a development machine, without an Expo account:**
- `npx expo config` gives the right name and ID for each profile. Preview and production builds stop without an `https` address ending in `/api/v1`.
- `expo-doctor`: 20/20 checks passed.
- A native project generated with `expo prebuild` in a throwaway copy showed:
  - the production ID on both platforms;
  - `ITSAppUsesNonExemptEncryption` set to false, and no arbitrary HTTP loads on iOS;
  - plain HTTP allowed only in Android debug builds;
  - Android permissions INTERNET and VIBRATE only (storage and drawing over other apps removed).
- The production JavaScript bundle contains the API address, and none of the backend's private values.
- **Not done yet:** the cloud builds, installing them on phones, and the phone check in §5. They need the owner's Expo and Apple accounts and the production server.
