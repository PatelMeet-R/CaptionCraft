# UI & Modular Boundaries Audit
> Key findings from `modular-design-principles` + `frontend-blueprint` pass

Entry: `ae-scripts/ScriptUI Panels/AutoCaption_Panel.jsx` (L2752-L5232)

UI bugs & polish:
- `addStatusLine()` (L3009) sets `lbl.dot`, `setLabelTone()` (L3877) reads `lbl.__dot` -> pre-flight dots never colorize
- `THEME.faint` (`#797E88`) is `4.00:1` on `THEME.card` (`#1E2025`) — below WCAG AA `4.5:1` for 8pt hints
- `btnGenerate` + `btnApply` (L3307-3314) are both `primary` amber simultaneously; should highlight only active step
- `btnRestyle` / `btnClear` helpTips (L3325, L3329) still say `ACAP*` instead of `ACAP_*`
- `srcPageSrt` top row (L3189-3209) packs path input + 4 buttons on one narrow dock row
- `loadSystemFonts()` (L2836) + Settings font dropdowns (L3434, L3439) populate eagerly at startup
- `DEFAULT_POS_Y = 0.90` (L524) conflicts with Safe button `0.78`

Modular boundaries:
- `buildUI()` (L2827-5232) mixes UI construction with cache/SRT/editor domain logic (`buildCacheKey`, `stageGeneratedSrt`, `applyCaptionsToComp`, `applyLayerEditorChanges`)
- Duplicate logic across Python/JSX: `_apply_dict_word()` vs `applyDictToWords()`, `strip_edge_punctuation()` vs `stripEdgePunctuation()`, `group_into_lines()` vs `groupLines()`
- Unscoped `$.global.__AC_*` globals (L2532, L2546, L2629, L4908, L5213) and fixed temp IPC filenames (L2574-2581)
- Unchecked `.open()` calls in `launchAsyncTranscription()` (L2592, L2607, L2613, L2675) and `readJsonWordsIfValid()` (L4313)

Status (2026-12-23): **UI fixes + `#EB2344` dark theme + `$.global.__AC` + strict `.open()` checks + `job_id` guard + lazy font dropdowns applied** (`verify_v427.js`: `passed=114, failed=0`). Remaining architectural backlog: duplicate normalization helpers across Python/JSX and extracting domain logic out of `buildUI()`.

Updated: 2026-12-23
