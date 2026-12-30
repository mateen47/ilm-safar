# Ilm Safar

A 3D knowledge-runner for Pakistani competitive exams. Each MCQ is a row of glowing answer gates rushing toward you. Steer into the right one. When you miss, time freezes and an **Insight card** explains *why*. Every missed question comes back through spaced repetition until you've learned it.

Live now (138 questions, each with an explanation):

- **PMS** and **CSS** compulsory subjects: Pakistan Affairs, Current Affairs, Islamic Studies, General & Everyday Science, English.
- **MDCAT**: Biology, Chemistry, Physics, English, Logical Reasoning.

## Play

```bash
npm install
npm run dev        # http://localhost:5200
```

Controls: ← → / A D to steer · 1–4 jump to a lane · hold Space (or the Focus button) to slow time · Enter to continue. On a phone, tap a lane or the answer strip.

## Game systems

- **Gates**: reading time scales with question length. Correct answers build a combo, which raises speed and score.
- **Focus**: slows time while you think. Refill it by collecting gold knowledge orbs on the track.
- **Insight freeze**: on a wrong answer you see your choice, the right answer, the reasoning and a memory hook.
- **Spaced repetition**: Leitner boxes (0, 1, 3, 7, 16, 35 days). Runs serve due questions first, then new ones. **Revision Run** plays only due questions.
- **Daily Gauntlet**: the same 10 questions for everyone that day, with a streak.
- **Ranks** follow your exam: civil service (Aspirant up to Chief Secretary) for PMS and CSS, medical (Pre-Med Student up to Consultant) for MDCAT.
- **Readable gates**: answer signs scale with distance, so you can read them from the moment they appear. They settle onto their gates as they arrive.
- **Mastery rings** for each subject.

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

## Roadmap

- **More exams**: ECAT (Physics, Chemistry, Maths) and NTS/PPSC GK. Grow MDCAT towards the full PMDC syllabus. Also numeric questions where the gates hold computed values.
- **Concept scenes**: short interactive 3D models shown in the Insight card (cell organelles, projectile motion, a map of 1947 boundaries).
- **Essay practice** (needs a backend and an AI model): a timed outline builder (thesis, arguments, counter-arguments, conclusion), then rubric feedback in the style of the CSS/PMS examiner reports. Covers structure, argument, evidence, language and relevance.
- **Interview practice** (needs a backend):
  - an AI board that asks follow-up questions like a PPSC/FPSC panel;
  - **Meetups**: matching students with similar exam and subject goals for peer mock interviews and study circles. This needs accounts, matching, scheduling, reporting and moderation, and safety controls such as no public personal contact details.
- **Accounts and cloud sync** so progress follows the student across devices, plus leaderboards for the Daily Gauntlet.
- **Android build** with Capacitor, the same setup as the other games in `projects/`.
