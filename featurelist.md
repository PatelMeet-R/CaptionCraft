# AutoCaption — Feature Roadmap (`featurelist.md`)

> **Current Version:** **v4.2.7** ([`AutoCaption_Panel.jsx`](ae-scripts/ScriptUI%20Panels/AutoCaption_Panel.jsx) + [`transcribe.py`](tools/transcribe.py) + [`hinglish_dict.json`](tools/hinglish_dict.json))  
> **UI:** 3-Screen ScriptUI Panel (`Captions` | `Edit` | `Settings`)

---

## ✅ Implemented Baseline (v4.2.1 – v4.2.7)

### Core Workflow & Targets
- Comp & Timeline Layer auto-sync (`Sync`) with placement directly **above** target layers
- Target modes: `[Entire Comp]`, `[Work Area Only]`, `[Batch: Selected Layers]` (single continuous audio pass mapped to cut pre-comp ranges), or individual layer
- Automatic audio extraction: direct footage trim, AE Render Queue (`Wavform` / `AIFF`), and nested pre-comp fallback
- `ACAP_CTRL` Master Controller Null layer parenting all generated captions for single-transform moves
- `Clear` captions (preserves guide layer) + `Ctrl+Z` single undo group

### AI Transcription, Hinglish & Process Control
- Offline CUDA Whisper (`faster-whisper`: `tiny`, `base`, `small`, `medium`, `large-v3`) with CPU fallback and Fast Cache
- Live **ETA** readout on progress status + **Cancel** button that terminates the active Python process by PID (`taskkill /F /PID`)
- `tools/hinglish_dict.json` custom replacements + `initial_prompt` hints (`Dict` button + custom `Prompt` field in Settings)
- Dynamic edge punctuation stripping (**Strip Punct**, preserves internal apostrophes like `IT'S`)
- Clear error message when a selected Whisper model is not cached offline

### Styling, Layout & In-Place Editing (`v4.2.4` – `v4.2.5`)
- Languages: **Hinglish (Roman Hindi)**, **Hindi (Devanagari)**, **English**, **Auto Detect**
- **Devanagari Font Check**: Separate **Hindi Font** setting in Settings + Devanagari glyph check & automatic font switch for Hindi
- **15 Style Templates**: `Shivam Style (Multi-Color)`, `Karaoke Highlight`, `Clean White Pop`, `Bold Yellow Cut`, `Hormozi Punch (1-Word)`, `MrBeast Slam (1-Word)`, `Podcast Typewriter`, `Cinematic Fade`, `Kinetic Slide Up`, `Neon Cyan Pop`, `Sunset Wave`, `Documentary Lower-Third`, `Active Scale Spotlight`, `Minimal Subtitle`, `Plain Text (No Style)`
- **8 Display Modes**: `Reveal Word-by-Word`, `Karaoke Word Highlight`, `Single Word (1 Word)`, `Show Whole Line`, `Active Word Spotlight`, `Typewriter Reveal`, `Progressive Color Fill`, `Phrase Fade Sequence`
- **22 Text Animations**: `Steady`, `Scale Overshoot`, `Slide Up/Down/Left/Right + Fade`, `Smooth Fade In`, `Zoom In`, `Zoom Punch`, `Elastic Bounce Pop`, `Drop Slam`, `Squash & Stretch`, `Horizontal/Vertical Stretch Pop`, `Pop + Tilt Snap`, `Swing Rotation In`, `Whip Skew Snap`, `Tracking Expand/Squeeze`, `Wave Hop Up`, `Rise + Scale In`, `Tilt Slide Up`
- **Words & Lines Options**: `Mode`, `Anim`, `Pop %`, `Multi-Clr`, `CAPS`, `Wds`, `Chars`, `Size`, `Nudge` (per-run ms offset), non-rendering `Guide` (`ACAP_SAFE_GUIDE` Reels/Shorts overlay toggle), `Shadow`, `Cache`
- **Multi-Line Stacking (`Lines: 1..3`)**: Stack 1–3 visual rows per caption layer (`\r`) with AE character-accurate animators
- **In-Place Re-style**: `ACAP_META` layer tagging lets **Re-style** update existing `ACAP_*` layers in place (template, size, colors, stroke, shadow, Pos Y, offset/nudge) without deleting/recreating
- **Resolution-Aware Scaling**: Scales font size, stroke, drop shadow, slide offset, and `Pos Y` by `comp.height` (`1920` reference) across `1080x1920`, `1080x1080`, `16:9`, and `4K`
- **Edit Tab**: Select any Timeline `TextLayer` -> **Load** -> edit text (Enter for line breaks) -> **Apply & Regenerate** updates that specific layer

### Settings & Diagnostics (`%APPDATA%\AutoCaption\settings.json`)
- **Defaults**: Caption Engine (`Single Layer (Current)` | `Hybrid (Word Layers + Groups)`), `InPoint Anim` (`Word Start` | `Group Start`), `Pos Y` + `Safe` (`0.78` snap), Default Font, Hindi Font, Size, Word Gap (`s`), Lines (`1..3`), Global Sync Offset (`ms`), Default Lang & Model, Stroke (enable, width, hex + picker), Karaoke Highlight Color, Prompt + `Dict`, Controller Null, No Repeat Color, Strip Punct, Res-Aware Scale
- **Pre-flight Status**: Green/red checks for **Python**, **CUDA GPU**, **Selected Model Cached**, and **Project Saved**

---

## 🗑️ Removed / Intentionally Skipped
- Removed in `v4.2.4`: `Dim` future-word opacity, `Bg Pill` shape boxes, and `Blur to Sharp` animation
- Intentionally skipped: Filler-word deletion, Left/Right text alignment, Drop Shadow defaults section, Watermark generator, and in-panel Model Downloader (covered by Pre-flight Status)

---

## 💡 Suggestions / Future Backlog (`v4.2.6+`)

1. **SRT Import / Export**
   - Export transcribed `.words.json` / timeline captions to standard `.srt` next to the project/video
   - Import any `.srt` file directly into styled After Effects `ACAP_*` layers
2. **Custom Color Palette & Saved User Presets**
   - Editable 7-color multi-color palette in Settings
   - Save custom `Words` + `Lines` + `Template` combinations as named user presets in the `Template` dropdown
3. **Full-Transcript Batch Editor (Optional)**
   - Complement per-layer editing with a bulk view to delete, merge, or split lines across the entire comp at once
