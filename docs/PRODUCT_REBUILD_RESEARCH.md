# Typkira product rebuild notes

Reviewed 22 December 2026.

## Interaction patterns applied

- Keep short practice and test entry points easy to find. 10FastFingers separates a one-minute test from custom-duration practice, while TypingClub pairs a guided path with performance history. Typkira keeps the requested exam passage choice in front of the run and hides the large unverified preset catalog behind an optional disclosure.
- Use a focused full-viewport game route with an explicit exit and native fullscreen control. The game code remains part of the Vite build, so the shell can own progress, offline caching, settings, and account sync.
- Preserve local results during connection loss. Saved exam profiles and passage text support offline practice; a timed exam attempt still needs the server and only server-validated test results enter an exam leaderboard.
- Keep private analytics private. Aegis Orbit session detail syncs to the signed-in user's account. The public leaderboard continues to use opt-in exam test results rather than browser-reported game analytics.

Product references: [10FastFingers test modes](https://10fastfingers.com/typing-test) and [TypingClub lessons and progress](https://www.typingclub.com/).

## Exam-rule review

- [SSC CHSL 2026 official notice](https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_adv_chsle_2026.pdf) is the source for the current cycle. Review each post, language, test duration, speed measure, error formula, and input restriction against this notice before publication.
- The [SSC CHSL 2025 official notice](https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/Notice_of_adv_chsl_2025.pdf?mode=light#page=19) describes English 35 WPM and Hindi 30 WPM for LDC/JSA in a 10-minute typing test, plus separate DEO tests. Those values belong to that 2025 notice and must not be copied into a 2026 profile without checking the 2026 source.
- The [CPCT rule book](https://cpct.mp.gov.in/per/g01/pub/1172/ASM/WebPortal/1/Hindi/PDF/CPCT_Rule_book_7_Years_Validity.pdf#page=8) includes MCQ and both English and Hindi typing sections. The app's current exam attempt is one typing passage, so CPCT cannot be represented as a complete simulated exam by that flow.

Exam notices do not provide a dependable machine-readable feed that can safely rewrite live scoring rules. The site can check sources and surface updates, but a reviewer must approve a new version before it becomes the active ruleset. This prevents an automated source parse from silently changing a user's test configuration.

## Release checks

Use the profile's pinned rule version and passage for every online attempt. Keep the top ten leaderboard limited to valid, qualified, timed test runs. Show a signed-in user's private rank beneath that list. Mark saved offline attempts as practice, sync their typing metrics when the device reconnects, and keep them out of exam rankings.

The existing exam model still supports one typing passage per attempt. CPCT's full multi-section flow and complete source review for every catalogue template remain separate work.
