# Learn on the website

Append `/learn` to a hymn or service URL. The service view lists hymns in service order. Select a title to expand its score and stop the previous recording. Collapse the open hymn to pause and return to the list. The page scrolls as a whole in both service and individual hymn views. The path identifies the view, variation and recording. A service link can also identify the hymn. No playback position is saved or shared.

The hymn title and controls below the hymn format links stay together at the top as you scroll through the score. Use **Format** below the title to switch between Text, Hazzat and Vertical Hazzat without changing the recording or playback position. In Text, **Show translations** appears when you have multiple languages enabled. **Audio** lists the available recordings by variation or shows the track information when there is only one recording.

During playback or while paused, Tab to the score. Use the left and right arrows to browse timed syllables or Hazzat groups without moving the audio. Right moves forward for Coptic and English. Left moves forward for Arabic. Press Enter to seek to the highlighted unit or Escape to follow the laser again. Tab leaves the score without seeking.

Choose **Practice section → Select a part of the hymn** to pause and select two Hazzat groups or text syllables. Both endpoints are included. Select the same unit twice to loop it alone. A third tap begins a new selection. With the score focused, use the left and right arrows and Enter to choose each endpoint. **Repeat selection** starts playback. **Cancel** or Escape leaves the playback position unchanged.

The normal v6 provider reads the optional learning index only when a service advertises learning. Sessions and playback documents are loaded on entering Learn. The release controls order, title, chanter, eligible recordings and allowed formats. The client also checks placement bindings, playback digest, audio identity and sung-language source hashes. The audio streams from the immutable public asset path. A missing index leaves the ordinary formats available.

The shared engine is pinned under [vendor/learning](../vendor/learning/README.md). The website supplies the UI, language preferences, v6 data adapter and score tokenizer. Keep the tokenizer aligned with Learning Studio when adding glyphs. The shared clock owns pending seeks. A view change replaces only the renderer. A recording change uses the shared mapping or offers a common passage.

## Verification

Run `npm run lint`, `npm run build`, `npm run test-tooling` and `npm test -- --runInBand`. Use a separate local content origin with the existing `REACT_APP_HAZZAT_CONTENT_BASE_URL` setting for unpublished examples. Serve byte ranges for M4A, allow the local origin and use localhost or HTTPS for Web Crypto. Never add media or unpublished content to this repository.

- Check a service with multiple eligible hymns. Open the second and verify the first stops and collapses. Confirm that only one score is mounted and that the footer clears the dock.
- Disable the sung language. Confirm that unavailable recordings and empty Learn menus disappear.
- Switch notation while playing and during an uncovered passage. Verify that Text can resume tracking without restarting audio.
- Try two chanters on shared and missing passages. Test both choices in the missing passage prompt.
- Check the speed, manual and automatic jump spots, named and custom loops, stacked notes, wrap fades and resuming follow after a manual scroll.
- Check narrow and wide text translations, dark mode, Arabic numerals and left-to-right controls and seeking in every language, and playback after a paused seek on iPhone Safari.

## Learn catalog

Open **Learn** from the site menu or visit `/Learn`. Browse by season and service, or search for a hymn title in English or Arabic. Counts represent distinct learning sessions available in your selected content languages. A session can include several recordings. Search shows each hymn once. Select its name or arrow to open the first matching service in catalog order, or use the smaller links below to open another occurrence. Use Settings on the catalog to change content languages.

The catalog reads the learning index and service metadata for a single v6 release. It skips services without eligible recordings and shows a retry option for incomplete loads. Opening a hymn uses the normal Learn reader URL. Browser Back and the reader breadcrumbs return to the catalog or search results.
