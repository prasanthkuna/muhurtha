# Bilingual reading rollout

## What changes for a reader

The first page is a continuous consultation. The writer plans 8–12 natal chapters for each eligible chart. The number and order follow the chart. A reader can return to a chapter in the same browser session, open the twelve-house reference, or select a passage in Ask. Only a chapter identifier travels in the URL. A reader can edit the question before sending it.

| Screen | Primary content | Repetition removed |
| --- | --- | --- |
| Reading | Personal interpretation, chapter index and calculated chart | Daily actions, timing and duplicate remedy sections |
| Life map | Mahadasha, Antardasha, transitions and timeline | Current story repeated inside the open timeline and generic area promises |
| Today | One interpretation and a practical suggestion above the existing timing panel | Competing daily cards, repeated clock windows and week summaries |
| Calendar | Purpose search, date factors, saved plans and selected-date timing | Reused daily narrative and month summaries that restated the grid |
| Bond | Relationship dynamics and a separate expandable timing table | Empty share prompts and secondary headlines |
| Ask and Share | The selected reading, the live period and the same daily selection | Legacy headlines when current content is available |
| Traditions | Traditional practices and context | Per-item repeated guidance |

## Data and publication

The existing V7 queue writes the consultation during the decode step for exact adult charts in English or Telugu without a birth-data conflict. The writer uses the computed placements, rulers, aspects, cycles and yoga qualifications. Chapters are composed in the selected language. The first model call creates an outline. Three or four parallel calls write groups of chapters. Up to two individual chapter repairs can follow. The shared transport may retry calls. Monitor actual cost and wall time in the existing generation logs before expanding usage.

A failed consultation leaves the saved reading in place. Structural checks cover chapter order, assigned evidence identifiers, minimum length, script and repeated sentences. They cannot establish that every interpretation is sound or detect every paraphrase. The application calculates house data separately from the prose. The legacy path remains available for earlier records, imprecise inputs and other supported languages. Existing child guards still apply.

Deploy the compatible PWA first, then the muhurtha-api function. No migration is needed. Existing readings keep their current format until regenerated. An ordinary PWA deployment alone cannot generate a book. Avoid a bulk regeneration until both languages have been reviewed on a staging chart. Roll back the writer before reverting the PWA. Keep the compatible reader for records that already have a book.

## Acceptance checks

- Run the Reading checks workflow. It mounts a synthetic reading page only in the disposable CI checkout. It does not need production credentials or model calls.
- On staging, generate both languages for an exact adult birth. Compare the opening argument, house ownership, sign conditions, conditional yogas and the change between the current and next subperiod. Confirm a shared sign has not been treated as proof of degree proximity.
- Repeat with an uncertain time and a child profile. Check that the exact adult consultation is absent.
- Check Today against Share and Ask on a three-day Moon transit. Change months and open the selected date in the timing screen. Both saved calendars use the same 06:00 IST sampling convention. This daily convention is separate from event-specific timing.
- Verify an incomplete model response and a concurrent save leave the prior content available. Inspect queue retries and costs before deciding whether to refresh old readings.
