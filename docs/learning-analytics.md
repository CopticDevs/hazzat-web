# Website Learning Insights

The website calls the existing optional analytics tag. Keep the same event definitions for future app clients.
No extra cookies, persistent identifiers, navigation query, lyrics, URLs, private selection coordinates or
chanter names are added by the Learn event payloads. Catalog identifiers are for published content.
All reporting is best effort. Closing a browser abruptly can lose an unsent batch.

## Reports

* Reader Insights summarizes distinct users pressing Play, practice page titles, and opens followed by Play.
  Search & Content Insights holds the two search tables and the missing-language reader table.
* Learning Insights retains the historical button-based trends. One page title can represent several
  lessons, and a localized title can split a hymn across rows.
* Learning Insights · Practice groups actual practice by notation, speed, language, recording, chanter,
  repeat mode and hymn. Filter to dates after rollout. Divide total practice seconds by 60 and by the
  distinct users of learn_practice for average minutes per practicing user. Never sum distinct users
  across rows. Use the event table for engagement thresholds and the loop table for repeat restarts.
* For content planning, filter hymn_view by learn_availability. Rank none by readers for new lessons
  and other_languages for language gaps. Available means discovery has a compatible offer, even if
  a later playback request fails. Service-wide reading remains a single service_view.
* For adoption, use an ordered GA4 funnel from hymn_view with available lessons through learn_impression,
  learn_open, learn_start and learn_engaged. An impression can precede content loading, so use it as
  the first step for visibility analysis. Direct and catalog visitors can start at learn_open.
  For retention, cohort users by first learn_start and count learn_start on later days.
  Resuming, looping and pressing Play repeatedly in one recording visit do not represent return visits.

## Event definitions

| Event | Meaning |
| --- | --- |
| learn_impression | Eligible Learn link intersects the reader format bar viewport once per reader format visit, where supported |
| learn_open | The loaded Learn route resolves a playable selection, including the initial notation |
| learn_play | Play button press, including resume |
| learn_start | First measured forward audio progress |
| learn_practice | Incremental practice_seconds and covered_seconds since last flush |
| learn_engaged, learn_two_minutes | First 30 and 120 elapsed practice seconds respectively |
| learn_covered_90 | At least 90% of recording duration heard across distinct intervals |
| learn_complete | Media ended without a loop, including after a seek |
| learn_view, learn_switch, learn_rate | Notation selection, accepted recording switch, speed change |
| learn_jump, learn_repeat, learn_loop | Jump selection, repeat selection, automatic loop restart |
| learn_error | Unavailable content, unresolved link, media or notation error |

Practice and milestones are per loaded recording in a mounted hymn player. Returning to the same take in
that player retains progress. Reloading or mounting a different hymn starts a new visit. Playback progress
divided by the actual speed estimates elapsed practice. Pauses, buffering and seeks contribute no time.
Overlapping media intervals add only previously unheard seconds to coverage. Repeats add practice time.
Flush after roughly 30 seconds of accumulated practice, on interruption, attribution change, page hide or
teardown. A milestone can span multiple batches. Attribute its event to the context at crossing.

## GA4 configuration

Register the following event dimensions on the website property.

| Parameters | Purpose |
| --- | --- |
| season_id, service_id, hymn_id | Catalog placement |
| learn_availability | available, other_languages or none |
| learn_entry | hymn or service reader format bar, catalog, or direct including unattributed links |
| learn_lesson, learn_recording, chanter_id | Readable slugs with ID fallback and catalog chanter key |
| sung_language, nav_language, learn_notation | Recording language, interface language and active notation |
| practice_mode, learn_section, playback_speed | continuous, named or custom practice, published spot ID when applicable, speed multiplier |

Register practice_seconds and covered_seconds as event metrics measured in seconds. Keep lesson_id and
recording_id for stable joins. Keep the existing view, speed, kind, reason and hymn_count parameters.
The dashboard filter for learn_practice uses contains. Reserve this substring for duration batches only.

## Verification before production

Run the reader analytics and Learn suites with a stub tag. On PPE with test traffic isolated, verify the
following in DebugView before promotion.

1. Open an eligible hymn, scroll the Learn link into view and open it. Confirm one impression and the
   default notation. Verify a disabled language gives other_languages without an impression.
2. Play, pause, resume and seek near the end. Verify one start and no 90% milestone from skipping.
3. Repeat 15 seconds four times at half speed. Expect about 120 practice seconds and 15 distinct seconds.
4. Change notation and switch chanters. Confirm each batch belongs to the correct recording and view.
5. Repeat with tracking blocked. Playback, navigation and practice controls should remain usable.

## Learning Diagnostics

Use dates after the website rollout. Earlier learn_error events cannot supply the new fields.
Start with the daily trend and error rates by hymn, notation, browser and device. Then inspect
incident and recovery counts by category, failure, impact, hymn, media code, notation group and
recording revision. A high rate on a small number of views warrants checking the counts first.

| Event | GA4 event metrics |
| --- | --- |
| learn_exposure | learn_views = 1 and learn_affected_views = 0 for each recording and notation view or failed opening |
| learn_error | learn_incidents = 1 and learn_affected_views = 1 on the first incident in the view, 0 thereafter |
| learn_recovered | learn_recoveries = 1 with the original incident dimensions |

Calculate Learn error rate pct as 100 × sum(learn_affected_views) / sum(learn_views).
Leave it undefined when there are no views. Changing recording or notation starts a new view.
Pausing, seeking and speed changes do not. Keep healthy views in the denominator by avoiding
filters on error-only dimensions when calculating rates. Use incident counts for those breakdowns.

* reason groups media, notation, unavailable and link incidents. learn_failure identifies the
  specific failure. learn_impact distinguishes playback_blocked, laser_affected and score_unavailable.
* media_error_code uses the browser media code when present (1 aborted, 2 network, 3 decode,
  4 unsupported source). A rejected Play request can have no media code.
* learn_group and learn_glyph identify a score location when verified against published notation.
  recording_id and sync_revision_id identify the published recording and timing data when available.
  Raw exception messages and renderer warnings are excluded.
* Duplicate signals for the same pending interruption count once. Separate unresolved groups can
  produce several incidents in one affected view. Recovery requires observed playback progress
  after a media failure or successful load retry, or a clean score render after a notation issue.
  Choosing another recording after a broken link does not establish recovery. Closing the page
  can leave recovery unobserved. Recoveries can also fall in a later reporting period.

### Diagnostic checks

Use isolated test analytics on PPE. Check that a rejected Play followed by a media error counts
once, seeking alone does not recover it, and resumed playback does. Retry a failed recording load
and verify the recording identity on recovery. Simulate two unresolved score groups and check
for two incidents, one affected view and no lyrics or raw error messages in the event fields.
