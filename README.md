# Ilm Safar

A 3D knowledge-runner for Pakistani competitive exams. Each MCQ is a row of glowing answer gates rushing toward you. Steer into the right one. When you miss, time freezes and an **Insight card** explains *why*. Every missed question comes back through spaced repetition until you've learned it.

Live now (138 questions, each with an explanation):

- **PMS** and **CSS** compulsory subjects: Pakistan Affairs, Current Affairs, Islamic Studies, General & Everyday Science, English.
- **MDCAT**: Biology, Chemistry, Physics, English, Logical Reasoning.
- **ECAT**: Mathematics, Physics, Chemistry, English.
- **PPSC / FPSC / NTS Job Tests**: World GK, Pakistan Affairs, Current Affairs, Who's Who, Islamic Studies, Everyday Science, Basic Maths & Reasoning, Computer Basics, English, Urdu (Nastaliq, right-to-left).

## Play

```bash
npm install
npm run dev        # http://localhost:5200
```

Controls: ← → / A D to steer · 1–4 jump to a lane · hold Space (or the Focus button) to slow time · Enter to continue. On a phone, tap a lane or the answer strip.

## Game systems

- **Screens**: pick an exam, then a game (Run, Mock Paper, Match Up, Tug of War, Climb K2), then its variant. The Daily Gauntlet and the leaderboards stay on the exam screen. The Run screen also holds Mixed Sprint, Revision Run and the subject runs.

- **Gates**: reading time scales with question length. Correct answers build a combo, which raises speed and score.
- **Focus**: slows time while you think. Refill it by collecting gold knowledge orbs on the track.
- **Insight freeze**: on a wrong answer you see your choice, the right answer, the reasoning and a memory hook.
- **Spaced repetition**: Leitner boxes (0, 1, 3, 7, 16, 35 days). Runs serve due questions first, then new ones. **Revision Run** plays only due questions.
- **Daily Gauntlet**: the same 10 questions for everyone that day (the day follows Pakistan time), with a streak and a leaderboard.
- **Game modes**, each with a personal best per exam and a **leaderboard** (see below):
  - ⚡ **Blitz**: 60 seconds, no hearts and no freeze. Right +2 s, wrong −5 s and the answer flashes up; explanations wait for the results.
  - 🔥 **Survival**: one heart, endless questions, faster and with less reading time on every streak.
  - ⚖️ **Fact or Fake**: each question with one claimed answer and two lanes, Fact or Fake. Misses go into revision; right calls don't count towards mastery or the shared stats, since a 50/50 guess proves less.
  - 👾 **Boss Battle**: a Guardian with 8 HP above the tunnel. Right answers fire at it, wrong ones let it hit you; at half HP it turns red and gives you less time to read. Its face shows how it feels: calm and blinking, hurt when hit, smug when you miss, angry from half HP, knocked out at the end.
- **Study games** (2D, no 3D graphics needed), each with three variants and personal bests. Answers feed spaced repetition, except Memory, which tests memory rather than knowledge:
  - 📝 **Mock Paper**: a timed paper in exam format (short papers: CSS/PMS 40 questions in 40 min, job tests 50 in 45, MDCAT 60 in 63, ECAT 50 in 50). Nothing is marked until you submit, as in the real exam; you can skip, flag, jump around with the question grid, and it submits itself when time runs out. About 40% of each paper is past-paper style questions and the rest comes from the subject banks. *Full length* (1, 2 or 3 hours at 72 seconds a question, so 100 questions in 2 hours; a smaller bank keeps the pace and shortens the clock), *Short paper*, *Half paper* or *Past-paper set* (past-paper style only). A paper in progress is saved after every answer, so leaving or closing the app doesn't lose it: *Resume* picks it up, and the clock keeps running meanwhile, as in a real exam. If time ran out while you were away, opening it marks what you answered. Encouragement that gives no answers away: a filling progress bar, milestone messages at 25/50/75/100% with confetti at halfway and the end, and an *On pace* streak glow for answering within the paper's pace. Results show a score ring and the full review.
  - 🧩 **Match Up**: link questions to answers. *Classic* (one board of 6 against the clock), *Rush* (as many boards of 4 as you can in 90 s), *Memory* (12 face-down cards; flip two to find question–answer pairs).
  - 🪢 **Tug of War** against Ustad Bot (Easy, Medium or Hard). The first right answer pulls the rope one step; a wrong one hands the question to Ustad. *Single* (to 4 steps), *Best of 3* (rounds to 3 steps), *Sudden death* (play on until your first wrong answer). Ustad takes longer on long questions, like a person.
  - 🏔️ **Climb K2**: 12 questions, easiest first by how other players did, from 3,000 m to the 8,611 m summit. A wrong answer ends the climb, but you keep the height of your last right answer; Base Camp and Camp 3 give +30 XP each. *Classic* (50:50, Hint and Swap lifelines, 45 s a question), *Alpine style* (no lifelines), *Speed climb* (15 s a question).
- **Past-paper style packs** (`pp-civil` for CSS/PMS, `pp-jobs`, `pp-mdcat`, `pp-ecat`, about 60 each): new questions on topics these papers test again and again. They are original questions in the same style, **not** copies of real papers, so they never carry a year. Real past papers can be added later as their own packs, but only from official sources (FPSC, PPSC, PMDC, UET) and with every answer checked.
- **No bank sizes on screen**: exam cards show your mastery instead of how many questions there are. Bring counts back once banks are large ("500+ questions").
- **Ranks** follow your exam: civil service (Aspirant up to Chief Secretary) for PMS and CSS, medical (Pre-Med Student up to Consultant) for MDCAT, engineering (Pre-Eng Student up to Chief Engineer) for ECAT.
- **Readable gates**: answer signs scale with distance, so you can read them from the moment they appear. They settle onto their gates as they arrive.
- **Mastery rings** for each subject.

## Atlas (maps and world organisations)

A separate section on the home screen for geography questions: countries, capitals, Pakistan's provinces and cities, and blocs.

- **Maps:** Pakistan, South Asia, Middle East, Asia, Africa, Europe, Americas, Oceania and the whole world. Drag to pan, pinch or use + − to zoom. Countries too small to tap get a round target.
- **Games:** Explore (tap a place to learn its name, capital and blocs), Place it (drag the name onto the map), Find it (tap against a 12-second clock), Capitals, and Pin the city (Pakistan; scored by distance in km).
- **Organisations:** SAARC, ECO, SCO, OIC, GCC, ASEAN, D-8, BRICS, Arab League, OPEC, EU, NATO and G7. Each has a map of its members, key facts, a member tour, and Build the bloc (tap every member from memory). There is also a mixed organisations quiz.
- **Rivers, passes and flags:** 12 rivers of Pakistan (Indus Waters Treaty notes), 15 mountain passes (Khyber, Khunjerab, Bolan and others), 34 world rivers, and the flags of all 194 countries. Each has Explore, Find it (tap it on the map) and Name it (which one is lit up?); flags have Name the flag and Find the flag, by region.
- **Organisation history:** a year-by-year timeline for 12 organisations (founders, who joined, who left, e.g. Brexit or Qatar leaving OPEC) with play/slider controls and a "who joined when?" quiz. OIC has no timeline yet.
- **History and wars:** 15 events (Partition, 1948, 1965, 1971, Kargil, both world wars, Korea, SEATO and CENTO, NATO and the Warsaw Pact, the Soviet–Afghan War, Iran–Iraq, the Gulf War, the Soviet break-up, the Year of Africa) with countries coloured by side, key facts, a Pick the side game and a mixed quiz. Drawn on today's borders. Data in `public/atlas/history.json`.
- **Islamic history:** 30 events in five eras (the life of the Prophet ﷺ, the Rashidun caliphs, the Umayyads and Abbasids, Islam in South Asia, later empires). Each shows its places as markers, journeys as routes (the Hijrah, Abyssinia, Tabuk, Muhammad bin Qasim's march) and territory as coloured countries, with key facts and ◀ ▶ to step through in order. There is a Places game (37 places: Find it, Name it) and a mixed quiz. Data in `public/atlas/islam.json`; place coordinates are projected by the build script.
- Missed places come back sooner: each place has a small memory box in `localStorage` (`ilm.atlas.v1`). XP counts towards the same rank.

**Data:** `public/atlas/world.json` and `pakistan.json` are built from [Natural Earth](https://www.naturalearthdata.com/) (public domain) by `scripts/atlas/build-maps.mjs`. The world map uses Natural Earth's Pakistan point of view. Indian Illegally Occupied Jammu & Kashmir is shown hatched as disputed territory, as on Pakistan's official map. To rebuild, download the Natural Earth 10m files (admin-0 Pakistan view, admin-1, populated places) and run `npm i mapshaper` then `node scripts/atlas/build-maps.mjs public/atlas <dir>`. Rivers come from Natural Earth's river centrelines; some smaller Pakistani rivers and the pass locations are drawn by hand in the build script. Flags are from [flag-icons](https://github.com/lipis/flag-icons) (MIT, `public/atlas/flags/LICENSE.txt`). Bloc membership and timelines are in `public/atlas/blocs.json`; review it when a country joins or leaves.

## Constitution of Pakistan

A section of its own (📜 on the home screen), in `src/constitution/constitution.ts`:

- **History graph**: 32 events from the Government of India Act 1935 to the Twenty-seventh Amendment (2025), drawn like a GitHub commit graph. Constitutions are releases (v1956, v1962, v1973), martial-law periods are red side branches that fork off main and merge back, and main is dashed while the Constitution was suspended. Tap an event to see its diff: what it added (+), removed (−) and changed (~), with facts and links to the Articles it touched.
- **Browse the 1973 Constitution**: Parts and Chapters as folders, 96 key Articles as files, each summarised in plain words, with a search box, the amendment that added it, and its history.
- **Games**: a Constitution quiz (years, which change brought in or removed something, what was in force in a given year, Articles), an Articles quiz, and Put them in order. Misses come back sooner.
- **Exam pack**: `constitution` (45 questions) is part of PMS, CSS and the job tests.

Data: `public/atlas/constitution.json`, built by `python3 scripts/constitution/build-data.py`. The pack is built by `scripts/constitution/build-pack.py`. Summaries are for study, not the legal text; recent amendments should be checked against the official text.

## Pictures in the history sections

History and wars, Islamic history and the Constitution graph show a captioned picture above the map for 61 events (tap to enlarge). They are in `public/atlas/img/` with captions and credits in `public/atlas/images.json`.

- All are freely licensed files from Wikimedia Commons (public domain, CC0, CC BY, CC BY-SA, GFDL or GODL-India). Each picture shows its author, licence and a link to its Commons page.
- Islamic history uses photos of places, buildings and manuscripts only, never pictures of people.
- Photos that told the Indo-Pakistan wars from one side were left out, so the 1948, 1965 and 1971 wars have no picture.
- To rebuild: `scripts/images/fetch.py` finds each article's lead image and keeps only free licences, `sheet.py` makes a contact sheet to check them by eye, and `build.py` writes the WebP files and captions.

## Keeping content up to date

All questions are JSON in `public/content/` (`manifest.json` plus `packs/*.json`). The game is published to GitHub Pages, and each copy of the game checks the hosted `manifest.json` on launch. When its version is higher, the game downloads the new packs and caches them for offline play. Students never need an app update.

### Automatic pipeline (GitHub Actions)

| Workflow | When | What it does |
|---|---|---|
| **Deploy to GitHub Pages** | every push to `master` | validates content, builds the game, publishes it with the packs |
| **Weekly current affairs** | Mondays 08:00 PKT, or run by hand | reads the week's headlines from the feeds in `scripts/news-sources.json` (Dawn, APP, The News, Tribune, Business Recorder), drafts original MCQs grounded in those items with a source link on each, and opens a **pull request** |
| **Grow question bank** | run by hand (Actions → Grow question bank) | walks the topics in `scripts/syllabus.json` for a subject and drafts N questions per topic, then opens a **pull request** |

Nothing reaches students until someone reviews and merges the PR. Check each answer (open the source link for current affairs) and delete weak questions. Merging deploys automatically.

One-time setup: add the API key as a repository secret.

```bash
gh secret set ANTHROPIC_API_KEY --repo <owner>/ilm-safar
```

### Running locally

```bash
export ANTHROPIC_API_KEY=...                     # needed for drafting only
npm run news -- --dry                            # preview this week's current-affairs drafts
npm run bank -- --pack mdcat-biology --per-topic 10
npm run bank -- --pack pak-affairs --topics "Kashmir,1973"
npm run validate                                 # always run before committing
```

Every draft is checked before it is saved: it needs exactly one correct answer, four distinct options and an explanation, it must not duplicate an existing question, and current-affairs questions must cite a link that was in the week's feeds. To add a subject or topic, edit `scripts/syllabus.json`. To add a news source, edit `scripts/news-sources.json`.

## Player reports and stats (Cloudflare Worker)

`worker/` is a small API on Cloudflare's free plan (Workers + D1 database):

- **⚑ Report a problem**: on every explanation card and in the results review. Players pick a reason (wrong answer, out of date, confusing, typo) and can add a note.
- **"71% of players got this right"**: anonymous answer counts, shown once 10+ players have answered a question.
- **🏆 Leaderboards**: one per exam and game mode (Blitz, Survival, Fact or Fake, Boss Battle), *This week* (resets Monday, Pakistan time) and *All time*. Opt-in: after a game-mode run the results card offers to join with a nickname; nothing is sent before that. Each player is a random id made on the device, so there are no accounts. The server keeps each player's best per board.
  - **Daily Gauntlet board**: *Today*, *Yesterday* and *This week* (the sum of each day's score). Everyone gets the same questions, and only the first run of the day counts. A run started before midnight still counts for the day it began. Questions can differ for a player whose app hasn't loaded a content update made that day.
  - **Cheating**: scores are checked against what a run can produce (at most 300 per right answer plus orbs, and a cap on questions per mode), but a determined cheater can still post a plausible fake score. `npm run scores -- css blitz` lists a board with player ids, and `npm run scores -- --ban <id>` hides a player everywhere.
  - **Names**: 3–16 letters (Urdu too), no phone numbers, and a blocklist of English and Urdu/Punjabi insults that also catches look-alikes ("b1tch", "ch0tiya"). Extend `BLOCKED` in `worker/src/index.ts` as needed.
  - **Removal**: *Settings → Leaderboards* has Rename and *Remove me from leaderboards*, which deletes the player's rows.
- No accounts. Apart from the opt-in nickname, no personal data. Abuse limits use a salted, daily-changing hash of the IP.

If `VITE_API_URL` isn't set, the game hides these features and works as before.

Live at `https://ilm-safar-api.mateen47.workers.dev`. To redeploy after changing `worker/src`: `cd worker && npm run deploy`.

**Setting it up from scratch** (needs a free Cloudflare account):

```bash
cd worker && npm install
npx wrangler login                       # opens the browser
npx wrangler d1 create ilm-safar         # paste the printed database_id into wrangler.jsonc
npm run db:remote                        # create the tables
npx wrangler secret put ADMIN_TOKEN      # any long random string; keep it for triage
npx wrangler secret put SALT             # another random string
npm run deploy                           # prints https://ilm-safar-api.<you>.workers.dev
gh variable set API_URL --repo mateen47/ilm-safar --body https://ilm-safar-api.<you>.workers.dev
```

The next Pages deploy builds the game with the API turned on.

**Review reports:**

```bash
npm run reports                          # reads the token saved in ~/.config/ilm-safar/admin.env
npm run reports -- --fixed 12 13         # after correcting the pack
npm run reports -- --dismiss 14
```

**Local development:** `cd worker && npm run db:local && npm run dev` starts the API on port 8799. `.env.development` points the dev game at it.

## Current affairs without AI: Who's Who

`scripts/facts/offices.json` lists about 40 offices: Pakistan's federal, provincial and military posts, plus world leaders and heads of international bodies. Every Monday the **Weekly Who's Who** workflow reads each office's Wikipedia infobox ("Incumbent: …"), all in one request. It rebuilds the `whos-who` pack from templates ("Who is the current…?" / "X currently serves as:"), and when anyone changed it opens a pull request listing old → new with links. Free, with no API key.

- Offices whose page can't be read (vacant, unusual layout, mid-edit) are skipped and listed in the PR, never guessed.
- To add an office: add a line to `offices.json` with the exact Wikipedia page title, then `npm run facts`.
- `npm run facts -- --dry` shows what would change without writing.

The AI-drafted news questions (`Weekly current affairs (AI)`, `Grow question bank`) are switched off until the repo variable `AI_QUESTIONS` is `true` (`gh variable set AI_QUESTIONS --repo mateen47/ilm-safar --body true`) and a valid `ANTHROPIC_API_KEY` secret is set.

## Android app

```bash
npm run android:build       # → ilm-safar-debug.apk in the project folder
```

Needs JDK 21 and the Android SDK (both come with Android Studio). The script builds the game with the live content and API addresses, syncs it into `android/` (Capacitor) and runs Gradle. The app reads new questions from GitHub Pages like the website does. The Android back button closes dialogs and steps back through screens.

Install on a phone: copy the APK across and open it (allow "install unknown apps"), or `adb install -r ilm-safar-debug.apk`.

Icon and splash: `npm run icon` redraws `assets/`, then run `npx capacitor-assets generate --android --assetPath assets`.

### Play Store release

**Status:** the upload key exists (`~/.config/ilm-safar/upload.jks`, SHA-256 `23:F4:7A:98:66:B9:87:BB:A8:58:09:6F:83:4F:C4:07:B9:71:87:6B:49:48:C2:35:96:69:A2:36:BE:AF:4D:29`) with a random password kept only in `keystore.properties`. The listing text, icon, feature graphic and screenshots are in `store/` (see `store/listing.md`).

**One time: create your upload key.** Run this yourself; it asks for a password, so pick a strong one and keep it in your password manager. `keytool` comes with the JDK (here `~/tools/jdk-21/bin/keytool` if it is not on your PATH):

```bash
mkdir -p ~/.config/ilm-safar && chmod 700 ~/.config/ilm-safar
keytool -genkeypair -keystore ~/.config/ilm-safar/upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

Then create `~/.config/ilm-safar/keystore.properties` (`chmod 600` it) with:

```
storeFile=/home/YOU/.config/ilm-safar/upload.jks
storePassword=...
keyAlias=upload
keyPassword=...
```

Back up `upload.jks` and the password somewhere safe (not in this repo). Enrol in **Play App Signing** when you create the app, so Google holds the real signing key and a lost upload key can be reset.

**Each release:**

1. Bump `version` in `package.json` (e.g. `1.0.0` → `1.0.1`). `versionCode` is derived from it (`1.0.1` → `10001`), and Play rejects a code it has already seen.
2. `npm run android:release` → `ilm-safar-release.aab`.
3. Upload it in Play Console. Use **Closed testing** first: new personal developer accounts need 12+ testers for 14 days before Production.

Privacy policy URL for the listing: https://mateen47.github.io/ilm-safar/privacy.html. Data safety form:
- **Collected, not linked to the user, for app functionality:** "App activity" (answers, as anonymous counts) and "App info → Other / App feedback" (question reports with an optional note).
- **Collected for leaderboards:** "Personal info → User IDs" (the random player id) and "App activity → Other user-generated content" (the nickname) plus "App activity → Other actions" (scores). Mark these **optional** (the player chooses to join), used for app functionality, and **deletable in the app** (Settings → Leaderboards → Remove me).
- No data shared with third parties; data encrypted in transit.

## Roadmap

- **More exams**: province-specific GK for job tests. Grow ECAT and MDCAT towards the full syllabus. Also numeric questions where the gates hold computed values.
- **Concept scenes**: short interactive 3D models shown in the Insight card (cell organelles, projectile motion, a map of 1947 boundaries).
- **Essay practice** (needs a backend and an AI model): a timed outline builder (thesis, arguments, counter-arguments, conclusion), then rubric feedback in the style of the CSS/PMS examiner reports. Covers structure, argument, evidence, language and relevance.
- **Interview practice** (needs a backend):
  - an AI board that asks follow-up questions like a PPSC/FPSC panel;
  - **Meetups**: matching students with similar exam and subject goals for peer mock interviews and study circles. This needs accounts, matching, scheduling, reporting and moderation, and safety controls such as no public personal contact details.
- **Accounts and cloud sync** so progress follows the student across devices.
