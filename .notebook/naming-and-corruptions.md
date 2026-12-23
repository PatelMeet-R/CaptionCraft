# JSX Naming, Cache Key & Dialog Regressions
> Corrupted `_`, `*`, and `~` literals break Edit -> Re-style/Clear and cache separation

Entry: `ae-scripts/ScriptUI Panels/AutoCaption_Panel.jsx` (v5.0.1, 5232 lines)

Broken `ACAP_` layer naming (causes `isCaptionTextLayer()` at L2135 to orphan edited layers):
- `createCaptionLayer()` (L1918) — writes `"*"` instead of `"_"` between index and preview
- `createHybridCaptionGroup()` (L2108) — writes `"*W"` / `"*"` instead of `"_W"` / `"_"`
- `applyLayerEditorChanges()` (L4407) — checks `"ACAP"` instead of `"ACAP_"`
- `applyLayerEditorChanges()` (L4444, L4446) — regex misses `_` around `W`; renames edited layer to `ACAP<num><text>` (missing `_`), dropping it from `Re-style`, `Export SRT`, `Clear`
- `addFullLineMotionAnimator()` (L1649) & `applyHybridWordAnimations()` (L2059) — use `"*"` instead of `"_"` in animator names

Cache key separator loss (collision risk):
- `buildCacheKey()` (L4305-4306) — concatenates span/lang/model/hash with `""` instead of `"_"`
- `buildSrtCacheKey()` (L4587) — missing `"_"` separators around hash and `"srt"`

Dictionary key mismatch:
- `loadHinglishDict()` (L714, L727) reads/excludes `_comment`
- `saveHinglishDict()` (L753, L759) writes/excludes `comment` (without leading `_`), altering schema on save

Other corrupted UI/dialog literals:
- `pickSrtSaveFile()` (L1415) — filter `".srt;*.SRT"` missing first `*`
- `openDictManagerDialog()` (L4143) — filter `".json"` missing `*`
- `btnSrtBrowse.onClick` (L4884) — filter `".srt;.SRT"` missing both `*`
- `formatEtaSec()` (L2540, L2543) — returns `"~~"` instead of `"~"`
- `btnRestyle.onClick` (L5109) — alert text says `"ACAP**"` instead of `"ACAP_*"`
- `parseSrtContent()` (L1231) & `loadSrtFilePath()` (L4552) — raw literal U+FEFF BOM in regex instead of `\uFEFF`

Status: **Fixed** on 2026-12-23 (`verify_v427.js`: `passed=114, failed=0`). Remaining minor note: unchecked `.open()` return values in `launchAsyncTranscription()` and `readJsonWordsIfValid()`.

Updated: 2026-12-23
