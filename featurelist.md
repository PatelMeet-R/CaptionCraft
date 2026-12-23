# AutoCaption — Feature Roadmap (`featurelist.md`)

> **Current Version:** **v5.0.1** ([`AutoCaption_Panel.jsx`](ae-scripts/ScriptUI%20Panels/AutoCaption_Panel.jsx) + [`transcribe.py`](tools/transcribe.py) + [`hinglish_dict.json`](tools/hinglish_dict.json))  
> **UI:** 3-Screen Dark Studio ScriptUI Panel (`Captions` | `Edit Text` | `Settings`) with `#EB2344` accent

---

## ✅ Implemented Baseline (v4.2.1 – v5.0.1)

### Core Two-Step Workflow & Targets
- **Split 2-step flow**: `GENERATE SRT` (transcribe / load cache into editable SRT without touching timeline) → `APPLY TO COMP` (build AE layers with active `#EB2344` CTA switching between steps)
- **2 Source modes** inside Card `1. SOURCE`: `[1. Layer / Speech]` (Comp, Layer, Sync, Language, Model) & `[2. Import SRT]` (Browse, Load, Clear, Sync, **`Cues...` Visual Cue List Editor**, Anchor, Cue Mode, Dict toggle)
- **Visual Cue List Editor** (`Cues...` between `GENERATE SRT` & `APPLY TO COMP`): searchable 3-column cue table, edit text/timing, **Split** at word midpoint, **Merge Next**, **Delete**, **click-to-jump playhead** (`comp.time`), direct `Export SRT`, and bidirectional sync back to raw SRT
- **`.ffx` Custom Preset Auto-Loader** (`FFX` row in `2. STYLE`): auto-scans `presets/` for `*.ffx` files (`Scan` / `Folder` buttons) and applies the selected preset at each caption/word layer's `inPoint` (preserving `comp.time`)
- **Portable Settings Paths** (`Settings -> Engine -> PATHS`): configurable `python.exe` (with `Auto` detect + Browse), `transcribe.py`, and `presets/` folder persisted in `settings.json` (no hardcoded code edits required on another Windows PC)
- **Export SRT** to browsed path (UTF-8 without BOM, LF newlines, sequential indices, works for both Single & Hybrid modes)
- Target modes: `[Entire Comp]`, `[Work Area Only]`, `[Batch: Selected Layers]`, or individual layer
- Automatic audio extraction: direct footage trim, AE Render Queue (`WAV` / `AIFF`), and nested pre-comp fallback
- `Clear` captions (preserves `ACAP_SAFE_GUIDE`) + `Ctrl+Z` per-block undo groups

### AI Transcription, Hinglish & Process Control
- Offline CUDA Whisper (`faster-whisper`: `tiny`, `base`, `small`, `medium`, `large-v3`) with CPU fallback and Fast Cache
- Live **ETA** readout + **Cancel** button (terminates Python PID cleanly; no unintended CPU fallback after cancel)
- Atomic `.tmp` → `os.replace()` transcript output writes
- `tools/hinglish_dict.json` custom replacements + `initial_prompt` hints + in-panel **Quick Fix** & searchable **Dict Manager** (with `.bak` backup and strict JSON parsing)
- English Latin replacement support alongside Hinglish

### Styling, Presets, Palette & Editing
- Languages: **Hinglish (Roman Hindi)**, **Hindi (Devanagari)**, **English**, **Auto Detect** + Devanagari font guard
- **15 Style Templates**, **8 Display Modes**, and **22 Text Animations**
- **Editable Motion Keyframe System & 7-Color Palette** (`settings.json`):
  - **Motion Keyframe Editor** (`Edit...` beside `Motion` on `Captions`): replaces the old Template setup dialog. Customize any built-in motion (`motionOverrides` + `Reset Built-in`) or create/rename/delete custom motions (`customMotions`):
    - **Frame timing**: `Start(f)` offset relative to word reveal (supports negative pre-reveal frames like `-5`), `Dur(f)` duration in frames, and `Ease` (`Easy Ease` | `Linear` | `Hold`)
    - **Per-word keyframes**: `Opacity` (`Start % -> End %` + `Fade`), `Position X/Y`, `Scale X/Y`, `Rotation`, `Skew`, and `Tracking` (works in both Single Layer & Hybrid modes)
    - **Live Preview**: in-panel `onDraw` frame-curve graph (with `#EB2344` `0f` word-reveal marker) + one-click **`Preview on Comp`** (`ACAP_PREVIEW` at `comp.time`, auto-removed on Close)
  - **Editable 7-color Multi-Color Palette** in `Settings -> Text & Color` (7 clickable color pickers + `Reset`)
- **Quick Wins**: Character Panel Reset (`horizontalScale`, `verticalScale`, `tracking`, `baselineShift`, `fauxBold`, `fauxItalic`, `allCaps`, `smallCaps`, `autoLeading`), Auto Width-Fit (`comp.width * 0.92` + `_rectFitCache`), and opt-in **Smooth Timing** (`LEAD_IN` 80ms, `MIN_DUR` 300ms, `MAX_GAP_FILL` 600ms)
- **Single Layer** & **Hybrid (Word Layers + `ACAP_GRP_*` Groups)** engines with In-Place **Re-style** and non-cumulative `Nudge` / `Sync Offset`
- **Multi-Line Stacking (`Lines: 1..3`)** + **Resolution-Aware Scaling** (`comp.height / 1920`)
- **Edit Text Tab**: per-layer text edit + **Text Color** override (preset dropdown, hex input, AE color picker)
- **Settings Tab**: persistent `%APPDATA%\AutoCaption\settings.json`, lazy-loaded font dropdowns, colorized Pre-flight status dots (`Python`, `CUDA GPU`, `Model`, `Project`)

---

## 🗑️ Removed / Intentionally Skipped
- Removed in `v4.2.4`: `Dim` future-word opacity, `Bg Pill` shape boxes, `Blur to Sharp` animation, and unused `ACAP_CTRL` null
- Intentionally skipped: Filler-word deletion, Left/Right text alignment, Drop Shadow defaults section, Watermark generator, and in-panel Model Downloader

---

## 🚀 Planned Roadmap (v4.3.1+)
- All planned v4.3.1 roadmap items implemented! See **Implemented Baseline** above.
