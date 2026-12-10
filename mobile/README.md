# Muallim mobile app

One Expo app for all three roles: Muallim, parent and student. Built with React Native, Expo SDK 58, TypeScript (strict) and Expo Router. Architecture: [../docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) §5–§7.

> Expo changes between SDK releases. Check APIs against the SDK 58 docs before using them (see [AGENTS.md](AGENTS.md)), and add packages with `npx expo install`, never with `npm install <pkg>`, so versions match the SDK.

## Requirements

- Node.js with npm (developed with Node 26 and npm 11)
- The backend running locally for real API calls (see [../backend/README.md](../backend/README.md)). The app starts without it.
- To run on a phone: the **Expo Go** app (SDK 58), with the phone on the same network as this computer

## Setup

```bash
cd mobile
npm install
cp .env.example .env.local   # optional: only needed to point the app at a different API URL
```

## Configuration

Configuration is read from `EXPO_PUBLIC_*` variables, validated in `src/config/env.ts`. Set them in `mobile/.env.local` (git-ignored) or in the shell.

| Variable | Values | Default |
|---|---|---|
| `EXPO_PUBLIC_ENV` | `development`, `preview`, `production` | `development` |
| `EXPO_PUBLIC_API_URL` | Absolute URL ending in `/api/v1` | development only: `http://localhost:8010/api/v1` |

Where the backend URL points depends on where the app runs:

| App runs on | `EXPO_PUBLIC_API_URL` |
|---|---|
| Web, or iOS simulator on this computer | leave unset (uses `localhost:8010`) |
| Android emulator | `http://10.0.2.2:8010/api/v1` |
| Phone with Expo Go | `http://<this computer's LAN IP>:8010/api/v1`. The API container only listens on `127.0.0.1`, so run the backend with `uvicorn ... --host 0.0.0.0 --port 8010` for phone testing |

Rules:

- **`EXPO_PUBLIC_*` values are compiled into the app and anyone can read them.** Never put passwords, keys or other secrets in them. Backend secrets stay on the server.
- In `preview` and `production`, `EXPO_PUBLIC_API_URL` is required and must use `https`. These builds are configured with EAS environment variables in MU-048 (Android and iOS builds with EAS).
- Never commit a machine-specific IP address. `.env`, `.env.*` and `.env.local` are git-ignored; only `.env.example` is committed.
- Read variables only as `process.env.EXPO_PUBLIC_NAME`. Expo does not inline destructured or computed reads.

## Run

```bash
npm start            # Expo dev server: scan the QR code with Expo Go, or press a / i / w
npm run android      # Android emulator or connected device
npm run ios          # iOS simulator (macOS only)
npm run web          # browser
```

On start the app restores the session from SecureStore (`GET /auth/me`). With no stored or valid token it opens the sign-in screen.

## Checks (run before every commit)

```bash
npm test             # Jest + React Native Testing Library
npm run typecheck    # tsc --noEmit (strict)
npm run lint         # expo lint (ESLint, eslint-config-expo)
npm run doctor       # expo-doctor: SDK compatibility and config
npx expo install --check
```

`tsc` checks route links against the typed routes that `npx expo start` generates in `.expo/types` (git-ignored). Start the dev server once after adding or renaming routes.

## Project structure

```
mobile/
├── app.json                 # Expo config (name, scheme, plugins)
├── eslint.config.js
├── .env.example
├── assets/images/           # icons and splash
├── src/
│   ├── app/                 # routes only: every file is a screen
│   │   ├── _layout.tsx      # providers, splash, root error boundary
│   │   ├── index.tsx        # redirects to /login or the role's home
│   │   ├── +not-found.tsx
│   │   ├── (auth)/login.tsx # /login: sign-in form (MU-005)
│   │   ├── change-password.tsx # /change-password; forced for temporary passwords (MU-007)
│   │   ├── muallim/         # /muallim: (tabs) Home · Students · Today · Reports · More;
│   │   │                    #   students/new, students/[studentId] (+ edit, link-parent, login,
│   │   │                    #   progress, progress/new, progress/[entryId] (+ edit), attendance,
│   │   │                    #   homework, homework/new, homework/[homeworkId] (+ edit, review),
│   │   │                    #   mistakes, mistakes/new (?entryId=), mistakes/[mistakeId] (+ edit),
│   │   │                    #   revisions, revisions/new, revisions/[revisionId] (+ edit)),
│   │   │                    #   revisions (due list),
│   │   │                    #   homework (due list), homework/new (several students),
│   │   │                    #   parents (list, new, [parentId], [parentId]/edit), subjects
│   │   ├── parent/          # /parent: (tabs) Home · Progress · Homework · Attendance · Alerts; profile
│   │   └── student/         # /student: (tabs) Home · Lessons · Homework · Mistakes · Revision; profile, history
│   ├── navigation/          # RootNavigator (role guards), RoleStack, RoleTabs, RoleHome, AccountActions, ComingSoon
│   ├── features/            # per-feature data hooks and forms: students/, subjects/, accounts/, children/, progress/, attendance/, today/, homework/, history/, mistakes/, revision/, notifications/, dashboard/, reports/
│   ├── utils/               # dates (YYYY-MM-DD helpers)
│   ├── session/             # Role, Session, SessionProvider/useSession
│   ├── components/ui/       # Screen, AppText, Button, TextField, Card, ChoiceChips, ListRow, StatusChip, EmptyState, ErrorState, LoadingState
│   ├── theme/               # colours, spacing, radii, layout, typography tokens
│   ├── api/                 # createApiClient, getApiClient, ApiError, createQueryClient
│   ├── config/              # EXPO_PUBLIC_* parsing and validation
│   ├── services/            # secureStorage (expo-secure-store wrapper)
│   └── i18n/                # t() and English strings
└── tests/                   # *.test.ts(x) plus setup.ts
```

Imports use the `@/` alias for `src/`, for example `import { Button } from '@/components/ui'`.

### Navigation and roles

Each role has its own URL prefix, and the root navigator mounts only the signed-in role's area with `Stack.Protected`. Opening another role's URL redirects to the user's own home, and signed-out users only see `/login`. This guard is for user experience only: the backend enforces every permission. `AuthProvider` (`src/auth/`) supplies the session from the signed-in user's role. Tests drive the guard by passing a session to `SessionProvider`.

### API client

`getApiClient()` returns a client for `EXPO_PUBLIC_API_URL`. Pass paths relative to `/api/v1`, for example `getApiClient().get('/health')`.

- It sends and receives JSON, with a 15-second timeout by default.
- It refuses absolute URLs, so requests never leave the API host.
- Every failure is thrown as `ApiError` with these fields:
  - `kind`: `http`, `network`, `timeout` or `invalid_response`
  - `status`, `code`, `message`, `details`, `requestId`
  - `fieldErrors()`, which maps 422 errors to form fields
- Error messages are safe to show to users. Raw response bodies are never shown.
- `accessToken` in the request options sends `Authorization: Bearer …` (MU-005). Screens use `useAuth().request(...)` instead, which adds the token, refreshes once on `401 TOKEN_EXPIRED` (requests that expire together share one refresh) and retries; a failed refresh or any other 401 signs out (MU-006, `src/auth/authSession.ts`).

### Secure storage

`saveSecureItem`, `getSecureItem` and `deleteSecureItem` in `src/services/secureStorage.ts` wrap `expo-secure-store` (iOS Keychain, Android Keystore).

- Values stay on the device (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`).
- Keys may contain only letters, digits, `.`, `-` and `_`.
- Failures throw `SecureStorageError`, which never contains the stored value.
- There is no fallback to AsyncStorage, and passwords are never stored.
- SecureStore is not available on web.

### Design system

Tokens are in `src/theme`, and all colours are from ARCHITECTURE §6.1. Text and background pairs are tested for WCAG AA contrast (4.5:1). Use the `ui` components and tokens instead of raw values, and put every user-facing string through `t()` (`src/i18n`).

v1 is English with a light theme. Arabic content (surah names, Arabic remarks) goes through `ArabicText`: Noto Naskh Arabic with full harakat, right-to-left when the text starts in Arabic, line height 1.8×. The font loads in the root layout; if it fails, text falls back to the system font.

## Known limitations

- **Temporary passwords (MU-007):** a user with `must_change_password` only reaches `/change-password` (or can sign out) until the change succeeds. The server then ends every other session and returns a new token pair for this device.
- **Sign-in (MU-005, MU-006):** tokens are stored only in SecureStore (`muallim.access_token`, `muallim.refresh_token`). *Change password*, *Sign out* and *Sign out on all devices* are on the Muallim's More tab and on the parent and student Profile (header button). Sign-out clears the device even when the server can't be reached.
- **Server data (MU-051):** screens load data with TanStack Query hooks in `src/features/*/api.ts`, which call `useAuth().request` (token added, refreshed once when expired). `AuthProvider` owns the query cache and empties it on sign-in, sign-out and when a session ends, so one user never sees another's data.
- **Family accounts (MU-052):** temporary passwords from the server are shown once in `TemporaryPasswordPanel`. They are kept only in that screen's state: never cached, stored or put in a URL. Text is selectable; there is no copy or share button (no clipboard library yet).
- **Parent's children (MU-052):** the children come from sign-in; pull down on the parent Home to fetch newly linked ones. The chosen child is remembered per parent on the device.
- **Reports (MU-060):** the Muallim's Reports tab is the class report. Each student has a row of figures and *Needs attention* with the reason in words: attendance under 80%, homework or revision under 60%, or no lessons. A row opens that student's progress report. The same report opens from the student page, from the parent's Home (chosen child) and from the student's Home. The period can be this month, last month or the last 3 months.
- **Home dashboards (MU-059):** each role's Home tab shows tiles that open their screens, with what needs attention in words ("2 overdue"). The Muallim also sees recent work; parents see the chosen child, students themself. Any saved change marks dashboards stale, and coming back to Home refetches stale data.
- **Notifications (MU-058):** parents have an Alerts tab with the unread count beside its label. Students have an *Alerts (n)* button in the header that opens their list. Unread items say *New*, with *Mark all as read*. Tapping one marks it read and opens the related screen; for parents it switches to that child first. The count refreshes every minute and after reading. The tab bar has no icons, so the count is drawn in the label rather than with `tabBarBadge`.
- **Revision (MU-057):** from a student's screen the Muallim schedules one revision (day, subject, portion) or uses *Spread pages over days* to split a page range evenly over 1–14 days, with a preview. The revision screen records the result (done with day, rating and remarks; missed; cancelled), reschedules (the original is kept as missed or cancelled and both show *Moved to* / *Moved from*), edits pending revision and shows the history. *Revision due* in More lists overdue and today's revision across the class. Parents open *Revision schedule* from Home; students use their Revision tab. Both see **Upcoming** by date (overdue stated in words) and **Recent results**.
- **Mistakes (MU-056):** the Muallim records a mistake from a student's screen or from a lesson (*Record a mistake from this lesson*, linked and prefilled). It has a kind, how serious it is, a description and an optional location. The mistake screen has *Add check* (not corrected, improving or corrected), the check history, Edit, Void and the change history. Parents open *Mistakes to work on* from Home; students use their Mistakes tab. Both see **To work on** and **Corrected**, with checks on request.
- **Homework (MU-055):** the Muallim assigns homework from a student's screen, or to several students at once from *Homework due* (under More), which lists overdue and due-today homework across the class. Each item has Review (completed, incomplete or excused, with date, rating and remarks), Edit, Void and its history. Parents (selected child) and students see **To do**, earliest due first with *Overdue* or *Due today* in words, and **Done** with the review. `useLeave` (`src/navigation`) goes back, or to a sensible screen when opened directly.
- **Today and attendance (MU-054):** the Today tab works on one date (today by default; earlier days can be chosen, future ones can't). *Attendance* lists the class with Present, Absent, Late and Excused, *All present*, and one Save for everyone. *Lessons* takes a shared subject, lesson type and measure, then a portion and rating per student; empty rows are skipped and students marked absent or excused are left out. Errors show on the student they belong to. Attendance by month (a calendar with a letter and colour per day, counts and rate) is on the parent's Attendance tab and behind *View attendance by month* on a student's screen.
- **Lesson progress (MU-053):** the Muallim records lessons from a student's screen. The portion is measured by ayahs (surah picker by number, English or Arabic name), pages, book lesson or a description, chosen by default from the subject's kind. Entries are corrected or voided from their own screen, which shows the history. Parents see the selected child's lessons on Progress. Students see per-subject progress and the latest lessons on Lessons, with History grouped by month.
- **Offline Today (MU-064):** with no connection the Today screen uses the class list, subjects and surahs saved on the phone. Saves go to an outbox and are sent in order when the connection returns (also when the app opens, and with *Send now*). The Today screen shows what's waiting, and any save the server refused with its reason and *Discard*. The app opens offline as the last account. Sign-out warns about unsent saves and deletes them, with everything else kept for offline use. Tests replace NetInfo with `tests/netInfoMock.ts` (`setConnected`). Other screens still need a connection.
- **Privacy policy (MU-063):** *Privacy policy* on the sign-in screen and in each account section opens `<API server>/privacy` in the browser (`privacyPolicyUrl` in `src/config`). The page is served by Caddy in production. In development it doesn't exist, because the dev API runs without Caddy.
- **Tabs (MU-051):** tab labels only; no icon set is installed yet.
- **Dates:** entered as `YYYY-MM-DD` text (no date-picker library yet) and shown as `1 Mar 2026`.
- **Device testing:** this foundation was checked with unit and component tests, `expo export` bundles for Android and iOS, and a web dev-server run. It has not been run on a physical device, emulator or simulator.
- **Builds (MU-048):** `eas.json` has `development`, `preview` and `production` profiles. `app.config.ts` gives each its own name and ID (`org.muallim.app`, `.preview`, `.dev`), and stops a preview or production build whose API address is missing or not `https`. The guide to building, installing and submitting is [docs/development/MOBILE-BUILDS.md](../docs/development/MOBILE-BUILDS.md). No cloud build has run yet.
- **Web:** web works for quick checks, but it is not a supported target. Secure storage is unavailable there.
