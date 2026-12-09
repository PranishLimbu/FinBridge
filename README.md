# FinBridge – Agent Banking App (Assessment 2)

FinBridge lets an authorised local agent provide basic banking for a partner bank: customer
lookup, onboarding, cash deposits, cash withdrawals with customer OTP, receipts, a transaction
journal and end-of-day cash reconciliation.

> **Academic prototype.** No real bank, money, identity check or SMS is involved. All people,
> accounts and the partner bank in the demo data are fictional.

```
finbridge/
├── backend/   Firebase setup scripts, Firestore security rules and reference data
└── mobile/    Flutter agent app (Android and web), talks straight to Firebase
```

**The app talks to Firebase directly** (project `finbridge-df94f`). Agents sign in with Firebase
Authentication, and the app reads and writes Cloud Firestore itself. Every phone shares the same
data, with no server to host. The business rules (amount limits, cash float, OTP, KYC) run in
`mobile/lib/api/api_client.dart`. `backend/firestore.rules` re-checks the parts that matter on
Firebase's side: who may read or write what, and that a balance or cash drawer only changes
together with a confirmed transaction of exactly that amount.

### Set up Firebase (once, and again after flushing it)

1. In the Firebase console: **Authentication → Get started → Sign-in method → Email/Password →
   Enable**.
2. Put the service-account key at `backend/serviceAccountKey.json` and run:
   ```bash
   cd backend
   npm install
   npm run firebase:setup             # rules + demo logins + demo data + address lists
   npm run firebase:setup -- --reset  # DELETES all FinBridge data first, then the same
   npm run firebase:setup -- --reference-only  # only rules + master data (address lists,
                                               # occupations); customers and balances untouched
   ```
   Master data lives in `backend/reference-data/` (`districts.csv`, `local_bodies.tsv`,
   `occupations.csv`). After editing a file, run the `--reference-only` command again.
3. Run the app (section 1). No backend server is needed.

---

## Working with git (important)

Never commit directly on `main`. Keep `main` clean so the history can be traced later if needed.

1. Start from an up-to-date main: `git checkout main` then `git pull`.
2. Create your own branch: `git checkout -b <your-name>/<short-description>`.
3. Commit and push only on that branch.
4. Merge into `main` through a pull request, not by committing on `main`.

This applies to AI tools too: if you are on `main`, create a branch before making any commit.

---

### Demo logins (PIN `123456` for all)

| ID | Role | Notes |
|---|---|---|
| `AGT-98412` | Agent – Sita Sharma | Main demo agent |
| `AGT-77020` | Agent – Ramesh Adhikari | Second agent |
| `SUP-001` | Supervisor – Pratima Karki | Approves KYC and float requests, unlocks agents |

Demo customers: Hari Bahadur Thapa (mobile `9851012347`), Sunita Tamang (`9841234567`),
Bikash Shrestha (`9803456789`), Maya Kumari Gurung (`9812345670`, low balance).

## 1. Run the Flutter app

Needs **Flutter 3.50.1 (stable)**. Everyone on the team, and any AI tool that runs the app, must use
this same version.

**Rules for people and AI tools (important):**
- Before running or building the app, check `flutter --version`. If it is not 3.50.1, switch with
  `flutter downgrade` or `flutter upgrade`, or install 3.50.1, and do not continue on another version.
- Different Flutter versions rewrite `mobile/pubspec.lock` differently, which causes merge conflicts.
- Do **not** commit `mobile/pubspec.lock` unless you changed dependencies in `mobile/pubspec.yaml`.
  Before committing, run `git restore mobile/pubspec.lock`.
- If `git pull` complains about `pubspec.lock`, run `git restore mobile/pubspec.lock` and pull again.

```bash
cd mobile
flutter pub get
flutter test                                 # unit tests for money formatting
flutter run                                  # Android phone or emulator
flutter run -d web-server --web-port 8080    # browser, http://localhost:8080
flutter build apk                            # APK to install on any phone
```

The Firebase settings are in `mobile/lib/firebase_options.dart`, so there is no server address
to set. Any phone with internet access, on any network, uses the same Firebase data.

## 2. Try the main flows

1. Log in as `AGT-98412` / `123456`.
2. **Deposit:** Counter → Cash deposit → search `9851012347` → enter 5000 → review → confirm →
   receipt. The cash drawer goes up by Rs 5,000.
3. **Withdrawal:** Counter → Cash withdrawal → Hari → 2000 → *Send OTP*. The demo shows the OTP
   on screen because there is no SMS gateway. Enter it → receipt. Try a wrong OTP three times to
   see the cancellation.
4. **Onboarding:** Customers → New customer → fill the four steps → submit. The account stays
   *pending* until a supervisor approves it: log out, log in as `SUP-001` / `123456`, open the
   application and press **Approve**.
5. **End of day:** Terminal → End-of-day cash count → enter a different amount to see a mismatch.

---

## Rules and where they are enforced

Amounts are in rupees on screen and whole paisa in the database.

| Rule | Value | Enforced in |
|---|---|---|
| Amount per transaction | Rs 100 – Rs 25,000 | App and Firestore rules |
| Withdrawal fee / deposit fee | Rs 10 / free (illustrative) | App |
| Cash drawer | Can't exceed the Rs 1,00,000 limit or drop below the Rs 10,000 reserve | App |
| Balance and cash drawer | Change only together with a confirmed transaction of exactly that amount | Firestore rules |
| OTP | 6 digits, 5-minute expiry, 3 attempts, stored only as a hash | App |
| Duplicates | Same `idempotencyKey` returns the original transaction | App; key document protected by rules |
| Session | The app logs out after 5 minutes without a touch | App |

## Known limitations (prototype)

- SMS, OTP delivery, receipt printing and document photos are simulated.
- The OTP is checked in the app, not on a server, and is shown on screen for the demo.
- Any signed-in agent can read customer records; a live service would restrict this.
- No connection to a real core banking system; balances live in Firestore.
- BS and AD dates of birth are entered separately (no automatic calendar conversion yet).
- The supervisor screen covers KYC, float requests and unlocking agents only; there is no separate supervisor portal.

_Last updated: December 2026._
