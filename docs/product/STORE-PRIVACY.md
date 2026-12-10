# Store privacy details

Answers for the privacy sections of the App Store and Google Play listings (MU-063). They describe what the app does today; recheck them whenever a feature changes what is stored or sent. The stores' forms change from time to time: if a question doesn't match, go by what the data actually is, as described here and on the policy page.

**Privacy policy URL** (both stores): `https://<DOMAIN>/privacy`. The same server as the API serves it from `deploy/site/privacy.html`, filling in `OPERATOR_NAME` and `PRIVACY_CONTACT` from `deploy/.env.prod`. The app links to it from the sign-in screen and from every account section.

> The policy text is a draft written from what the app stores. It is not legal advice. Read it before launch, and have it checked if the classes fall under a specific law, such as GDPR (UK/EU) or COPPA (USA).

## 1. What the app stores and sends

| Data | Who provides it | Purpose | Leaves the phone? | Optional? |
|---|---|---|---|---|
| Full name | The Muallim, for every account and student | App functionality | Yes, to the server | No |
| Login ID | The Muallim | App functionality (sign-in) | Yes | No |
| Phone number | The Muallim | App functionality (contact) | Yes | Yes |
| Password | The person | Sign-in (stored hashed) | Yes, over HTTPS | No |
| Learning record: lessons, attendance, homework, mistakes, revision, remarks, private notes | The Muallim | App functionality | Yes | No |
| Notifications | The server | App functionality | Shown on the phone | — |
| Online class link, invitations and when joined (MU-069) | The Muallim (link); the app (joined) | App functionality | Yes, to the server; tapping *Join class* opens Zoom or Google Meet | Yes |
| Push token and platform (MU-065) | The phone, when a parent or student turns on phone notifications | App functionality (notifications) | Yes, to the server; push text goes through Expo and Apple or Google | Yes |
| IP address and device type in server logs | Every request | Security, fixing faults | Kept on the server only; rotated by size | — |

What the app does **not** have: advertising, analytics, crash reporting, tracking, location, contacts, photos, camera, microphone or payments. Tapping *Join class* opens Zoom or Google Meet, which then work under their own policies; the app sends them nothing itself. The only outside service the app uses is push delivery (Expo, Apple and Google), used only when a person turns phone notifications on and the server has push turned on. A push carries the alert's short title (a child's name and what happened) and ids, never details, remarks or notes.

## 2. App Store: App Privacy

- **Data used to track you:** none. Tracking: **No.**
- **Data linked to you** (all for **App Functionality**, none for other purposes):
  - Contact Info: **Name**; **Phone Number** (optional).
  - Identifiers: **User ID** (the login ID); **Device ID** (the push token, only when phone notifications are on).
  - User Content: **Other User Content** (the learning record and remarks).
- **Data not linked to you:** none.
- **Category:** Education. Do **not** choose the Kids category: it needs a parental gate before links leave the app, and the privacy link opens the browser.
- **Age rating:** 4+. There's no objectionable content and no user-to-user chat; records are written only by the Muallim.
- **Encryption:** the build already declares standard encryption only (`ITSAppUsesNonExemptEncryption = false`).
- **Sign-in for review:** App Review needs a working account. Create a demo Muallim account on the server, plus a demo parent or student, with made-up students only, and give the login IDs and passwords in *App Review Information*. Never use a real child's account.
- **Account deletion (guideline 5.1.1(v)):**
  - Apple asks apps that *support account creation* to offer deletion in the app.
  - In Muallim, people can't create accounts themselves. The Muallim creates them and can switch them off. Full deletion is a request to the Muallim (policy, *Your choices and requests*).
  - Explain this in the review notes. If App Review still insists, the follow-up is an in-app *Request deletion* action.

## 3. Google Play: Data safety

- **Does the app collect or share user data?** Collects: **Yes.** Shares: **No.** Service providers (hosting, backup storage, push delivery through Expo) don't count as sharing.
- **Is all data encrypted in transit?** **Yes** (HTTPS only; release builds refuse plain HTTP).
- **Can users ask for their data to be deleted?** **Yes**, through the Muallim. If the form asks for a link, use `https://<DOMAIN>/privacy#requests`.
- **Data types collected**, all for **App functionality**, processed but not shared:

  | Section | Data type | Required or optional |
  |---|---|---|
  | Personal info | Name | Required |
  | Personal info | Phone number | Optional |
  | Personal info | User IDs | Required |
  | Device or other IDs | Device or other IDs (push token) | Optional |
  | App activity | Other user-generated content | Required |

- **IP addresses in server logs:** they are kept only for security, for a few weeks. Check Google's current guidance on whether they need declaring. If unsure, declaring them under *Device or other IDs* (security, not shared) is the cautious choice.
- **Target audience and content:**
  - Most students are children, so the target audience probably includes ages under 13. That puts the app under Google Play's **Families policy**, which the app already meets on the main points: no ads, no analytics SDKs, a privacy policy, and data limited to what the app needs.
  - Choosing only adult ages (the Muallim and parents) avoids the Families policy, but must match how the app is really used. This is the owner's decision.
- **Category:** Education. Content rating: complete the questionnaire; expect *Everyone*.
- **App access:** give Google the same demo accounts as Apple.

## 4. Before each store release

- [ ] The policy page shows the right operator name and contact: `curl https://<DOMAIN>/privacy`.
- [ ] The *Last updated* date in `deploy/site/privacy.html` is changed if the text changed.
- [ ] These answers still match the app: no new data, SDK or permission.
- [ ] The demo review accounts still work.
