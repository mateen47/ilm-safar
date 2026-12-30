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

All questions are JSON in `public/content/` (`manifest.json` plus `packs/*.json`). Nothing is hard-coded in the game.

1. Edit or add a pack and bump `version` in `manifest.json`.
2. Run `npm run validate` to check ids, answer indexes and duplicate options.
3. Host the `content/` folder anywhere static (GitHub Pages, a CDN). Then set its URL in **Settings → Content updates**, or at build time with `VITE_CONTENT_URL=https://…/content/ npm run build`.

On every launch the game fetches the newest manifest and caches it for offline play. Corrections and new current affairs reach every player without an app update. Each pack has a `reviewed` date, which is shown to players. Re-check Current Affairs facts before each exam cycle.

## Roadmap

- **More exams**: ECAT (Physics, Chemistry, Maths) and NTS/PPSC GK. Grow MDCAT towards the full PMDC syllabus. Also numeric questions where the gates hold computed values.
- **Concept scenes**: short interactive 3D models shown in the Insight card (cell organelles, projectile motion, a map of 1947 boundaries).
- **Essay practice** (needs a backend and an AI model): a timed outline builder (thesis, arguments, counter-arguments, conclusion), then rubric feedback in the style of the CSS/PMS examiner reports. Covers structure, argument, evidence, language and relevance.
- **Interview practice** (needs a backend):
  - an AI board that asks follow-up questions like a PPSC/FPSC panel;
  - **Meetups**: matching students with similar exam and subject goals for peer mock interviews and study circles. This needs accounts, matching, scheduling, reporting and moderation, and safety controls such as no public personal contact details.
- **Accounts and cloud sync** so progress follows the student across devices, plus leaderboards for the Daily Gauntlet.
- **Android build** with Capacitor, the same setup as the other games in `projects/`.
