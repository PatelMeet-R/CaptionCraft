# Reverse Engineering Analysis: Why Capkit Is a Better Caption Extension Than Our Script

**Target Analyzed:** `D:\Download\New folder (2)\Capkit` (**Capkit v1.6.0** — Bundle ID `ai.smallest.pulse.captions`)  
**Comparison Baseline:** `d:\caption project\ae-scripts\ScriptUI Panels\AutoCaption_Panel.jsx` (**AutoCaption v4.3.0**) + `d:\caption project\tools\transcribe.py`

---

## Executive Summary

Capkit (`v1.6.0`) feels more like a modern commercial product (CapCut-level UX inside Adobe) primarily because of its **CEP (Common Extensibility Platform) architecture**, **HTML/Chromium + Node.js runtime**, **pre-rendered visual style system**, **AI post-processing pipeline**, and **cross-host engineering**.

Our script (`AutoCaption_Panel.jsx` + `transcribe.py`) actually beats Capkit in a few technical areas—most notably **100% local/offline GPU transcription**, **Hybrid per-word AE layers**, **In-Place Re-style without rebuilding layers**, and **pre-comp/Render-Queue audio extraction**—but Capkit delivers a noticeably smoother, richer, and more reliable creator experience out of the box.

---

## 1. Architecture: CEP (Chromium + Node.js + ExtendScript) vs. Pure ScriptUI

| Aspect | Capkit (`D:\Download\New folder (2)\Capkit`) | Our Script (`AutoCaption_Panel.jsx`) |
| :--- | :--- | :--- |
| **Platform** | Adobe CEP 7.0 (`CSXS/manifest.xml`) with Chromium UI + Node.js (`--enable-nodejs`, `--mixed-context`) + ExtendScript (`host/index.jsx`) | Standalone ExtendScript / ScriptUI panel (`AEFT` only) |
| **Supported Hosts** | **After Effects (`[16.0,99.9]`) + Premiere Pro (`[13.0,99.9]`)** | **After Effects only** |
| **OS Support** | **Windows + macOS (Intel & Apple Silicon)** | **Windows only** (`cmd.exe`, `wscript`, `taskkill`) |
| **Async Execution** | Native Node `child_process.spawn` + DOM timers/events (non-blocking, zero temp `.vbs`/`.bat` wrappers) | Generates temporary `.vbs` + `.bat` scripts polled via `app.scheduleTask` |
| **UI Engine** | Modern HTML5 + CSS3 (`css/style.css`, dark/light themes, SVG icons, animated WebP, HTML5 `<canvas>`) | Legacy ES3 ScriptUI (`statictext`, `edittext`, `button`, `checkbox`, manual `drawImage` / `onDraw` painting) |

**Why this matters:** ScriptUI in After Effects fights the developer at every turn—tiny layout glitches, limited custom styling, no native animated previews, no rich HTML search lists, and ES3 JS limitations (`host/index.jsx` still obeys ES3 rules for AE/PPro DOM calls, while all UI, networking, binary parsing, and file processing run cleanly in Chromium + Node).

---

## 2. UI, Onboarding, and Visual Style Selection

### Capkit Advantages Observed in `index.html`, `css/style.css`, and `js/main.js`
1. **3-Step Guided Wizard (`Home -> Set up -> Pick a style -> Generate`)**:
   - Instead of showing dozens of controls, dropdowns, checkboxes, and paths simultaneously, Capkit splits the workflow into three focused screens with a progress indicator (`#dashes`) and `Back` / `Next` navigation.
   - Offers a clean up-front choice on launch: **Auto captions** vs. **AI Dub**.
2. **Real Animated Style Preview Cards (`assets/style-previews/*.webp`)**:
   - In `js/main.js` (`loadStylePreviews()`, `_animTile()`), Capkit loads **18 pre-rendered `300x80` animated WebP loops** (`bounce.webp`, `boxed.webp`, `emphasis.webp`, `fontpair.webp`, `gaming.webp`, `hormozi.webp`, `karaoke.webp`, `minimal.webp`, `museum.webp`, `none.webp`, `rise.webp`, `safezone.webp`, `scribble.webp`, `swiss.webp`, `type.webp`, `word.webp`, `wordappear.webp`, `wordfade.webp`), with CSS keyframe animations as fallback.
   - Styles are grouped semantically (`Ready-made`, `Word by word`, `Creator looks`, `Subtitles`) with short descriptions and single-click selection.
   - **Our script** uses three separate plain-text dropdowns (`Template`, `Word Mode`, `Motion`) with zero visual preview of what an animation or template looks like before rendering.
3. **Zero-Config Bundled Fonts (`js/caption-fonts.js`, `fonts/captions/*.ttf`)**:
   - Ships open-licensed SIL OFL fonts (`Gloock-Regular.ttf`, `GochiHand-Regular.ttf`, `CabinSketch-Bold.ttf`, `FrederickatheGreat-Regular.ttf`) inside the package and silently installs them per-user (`%LOCALAPPDATA%\Microsoft\Windows\Fonts` + `HKCU` registry on Windows; `~/Library/Fonts` on macOS) without admin rights.
   - **Our script** falls back through system font candidates (`Montserrat-ExtraBold`, `Anton-Regular`, etc.); if a user doesn't have those fonts installed, styles fall back to generic `Arial-BoldMT`.
4. **Universal OpenType Font Scanner (`js/font-scanner.js`)**:
   - Parses binary SFNT `name` tables (`.ttf`, `.otf`, `.ttc`, `.otc`) directly via Node `fs.readFileSync` to read exact PostScript names—working across **all AE versions**, whereas our `loadSystemFonts()` relies on `app.fonts.allFonts` (AE 2022+ only).
5. **Curated Presets & Portable Saved Looks (`BUILTIN_PRESETS`, `~/.capkit_style_presets.json`)**:
   - Includes 8 creator presets (`Beast Mode`, `Big Yellow`, `Clean Creator`, `Hype Slide`, `Whisper`, `Editorial Split`, `Serif Intro`, `Subtitle Pro`) and lets users save/delete custom snapshots in `~`, surviving extension updates and shared across AE and Premiere Pro.
6. **Pre-Timeline Interactive Transcript Workflow**:
   - After transcription and **before** creating timeline layers, Step 2 displays the full timed transcript (`renderTranscriptWords()`):
     - **Click-to-seek (`initTranscriptSeek`, `setPlayhead`)**: Clicking any caption line jumps the AE/Premiere playhead directly to that timestamp.
     - **Live search filter (`initTranscriptSearch`)**: Instant case-insensitive transcript filtering.
     - **Inline editing (`toggleTranscriptEdit`, `contentEditable`)**: Edit caption text right inside the panel before placing layers.
     - **Instant SRT / VTT Export (`exportSubtitles`)**: Export subtitle files directly from the transcript (with a toggle for Original vs. Translated text).
   - **Our script** immediately builds AE layers on completion and only allows text editing afterwards by selecting timeline layers on the **Edit Text** tab.

---

## 3. Superior After Effects Rendering & Animation Tricks (`host/index.jsx`)

Inspecting `_placeCaptionsAE()` (`host/index.jsx#L3268-L4813`) reveals several smart rendering details our script currently lacks:

1. **Neutralizing Dirty Character Panel State (`_ckResetCharStyle`, `#L169-L174`)**:
   - AE's `comp.layers.addText()` inherits whatever Horizontal Scale (e.g., 150%), Tracking, Faux Italic, Baseline Shift, or Fixed Leading the editor used in an unrelated project. Capkit explicitly resets `horizontalScale = 1`, `verticalScale = 1`, `tracking = 0`, `baselineShift = 0`, `fauxBold = false`, `autoLeading = true`, etc. on every generated `TextDocument`.
   - **Our script** does not reset inherited Character Panel properties (`horizontalScale`, `verticalScale`, `fauxBold`, `autoLeading`, `baselineShift`), meaning prior AE session settings can silently distort captions.
2. **Automatic Width Fitting + Bounds Cache (`_fitTextToWidth`, `rectCache`)**:
   - Measures `layer.sourceRectAtTime(tIn, false)` and proportionally shrinks `fontSize` if text exceeds `comp.width * 0.92`, preventing captions from clipping off vertical/square frames.
   - Caches `{ rect, fitSize }` keyed by `capText + '|' + fontSize` so identical captions reuse bounds without re-triggering AE's text layout engine.
   - Anchors each layer cleanly to its visual bounding center (`rect.left + rect.width / 2`, `rect.top + rect.height / 2`) so position and scale-overshoot pops always pivot around the true center of the text.
3. **Real Color Emoji Rendering in After Effects (`js/ai-emoji.js`, `_addEmojiLayer`)**:
   - After Effects cannot render color emoji fonts (`Apple Color Emoji` `sbix` or `Segoe UI Emoji` `COLR/CPAL`) inside text layers—they turn invisible or render as tofu boxes (`□`).
   - Capkit solves this cleanly:
     1. LLM (`AIEmoji`) picks at most 1 contextual emoji per caption (never repeating adjacent glyphs, stripping ASCII/prose).
     2. Chromium renders each unique emoji to a transparent `256x256` PNG on an HTML5 `<canvas>` and caches it content-addressed by Unicode code point in `~/.capkit/emoji/emoji-<codepoints>.png`.
     3. ExtendScript imports each unique PNG once (`footageCache`), places it beside the text layer with a matching scale pop, and shifts the text X position by `(emojiSize + emojiGap) / 2` so text + emoji remain visually centered as one unit—without shifting per-word character range indices!
4. **Richer Visual Styles & Layered Effects**:
   - **Two-Layer Semantic Looks (`_placeTwoLineCaption`)**: `Emphasis` and `Font Pair` build **two independent TextLayers per caption** (a smaller intro line e.g. `0.55x` in `Georgia Italic` / custom pair font + color, stacked cleanly over a larger `1.05x` payoff line) split at the meaning boundary.
   - **Word-Timed Character Sweeps (`_wordTimedReveal`)**: Instead of just instant word pop or percent sweeps, styles like `Blur Rise` (`rise`), `Slide Up` (`word`), `Word Fade` (`wordfade`), and `Flip Up` (`flipup`) sweep an index range selector across each spoken word's exact audio window with soft smoothness and speech-synced ramps.
   - **Hand-Drawn Boil (`_handBoil`)**: `Wiggle Write` combines speech-timed reveal with a `Wiggly Selector` (`Temporal Phase` stepped on `HOLD` keyframes 8 times/sec) so letters jitter on twos like hand-drawn frame animation.
   - **Dynamic Backing Pill (`_addCaptionBacking`)**: `With Background` (`boxed`) creates a rounded-corner vector shape (`ADBE Vector Shape - Rect`) dynamically sized to each caption's measured `sourceRectAtTime()` bounds + padding and synced to the text's fade envelope.
   - **Native Effects (`_blurIn`, `_linearWipe`, `neon`, `gaming`)**: Supports animated Gaussian Blur resolves, feathered Linear Wipe transitions, breathing `ADBE Glow` (`neon`), and heavy impact rotation micro-shake (`gaming`).
   - **Per-Character Mixed Font Styling**: For `Chalk Lines` (`safezone`), uses AE 24+ `doc.characterRange(0, cut)` so line 1 and line 2 use two distinct fonts and sizes on the same layer.
   - **`.ffx` Preset Auto-Discovery (`loadFfxPresets`)**: Automatically scans `presets/*.ffx` (with optional `presets/<name>.webp` previews) and lets users drop in custom After Effects animation presets.

---

## 4. AI Capabilities Beyond Transcription

Capkit pairs its STT engine (Smallest AI `pulse` / `pulse-pro`) with an LLM pipeline (`openai/gpt-oss-120b` with `gpt-oss-20b` fallback) built around **strict 1:1 timestamp preservation**:

1. **Smart Line Grouping (`js/ai-linebreak.js`)**:
   - Instead of cutting strictly every `N` words (e.g., splitting `"not your / hero."`), `Smart` mode asks the LLM for natural phrase/clause line breaks while preserving original word objects and timestamps verbatim (with deterministic sentence/clause + max-length safety nets).
2. **AI Hinglish Romanization (`js/llm-cleanup.js` + `js/transliterate.js`)**:
   - Sends Devanagari STT words in batches of 50 requiring a JSON array of the exact same length (`length in === length out`), naturally converting borrowed English words (`माइंड -> mind`, `ऑफिस -> office`) and conversational Hindi (`मैं -> main`, `नहीं -> nahi`) **without manual dictionary maintenance**.
   - Offline fallback (`transliterate.js`) includes Nukta consonant modifiers (`ज़ -> z`, `फ़ -> f`), `y`/`w` vowel-glide insertion (`लिए -> liye`), anusvara handling, and final schwa deletion (`कर -> kar`).
3. **AI Emphasis Splitting (`js/ai-emphasis.js`)**:
   - Decides how many words belong in the small intro line vs. the bold payoff line (`"completely | change your life"`), with a stopword-aware heuristic offline fallback.
4. **33-Language AI Translation (`js/ai-translate.js`)**:
   - Translates captions in place while preserving timeline `startTime`/`endTime`, saving `textOriginal` / `wordsOriginal` so switching back to the source language is lossless, and marking `wordsEstimated = true` so per-word effects gracefully fall back when word counts change.
5. **End-to-End AI Dubbing (`js/ai-dub.js`, `placeDubbedAudio()`)**:
   - Synthesizes speech per caption via TTS (`lightning_v3.1_pro` across 31 languages with previewable voices), speeds up long clips up to `2x` (`atempo`) + pads silence gaps via FFmpeg to stay timeline-locked, imports the dubbed WAV onto the AE/Premiere timeline, and optionally mutes the original voice layers/tracks.
6. **Smart Caption Timing Smoothing (`CAPTION_TIMING`, `applyCaptionTiming()`)**:
   - Applies `LEAD_IN` (`80ms` early start so captions never feel late), `TAIL_PAD` (`150ms` after word end), `MAX_GAP_FILL` (`<= 600ms` silences bridged so captions don't flicker between phrases), and `MIN_DUR` (`300ms` visibility floor).
7. **Text Post-Transforms & Profanity Censoring**:
   - Built-in non-destructive `As spoken / ALL CAPS / lowercase`, `Keep / Hide` punctuation, and `Censor swearing` toggles applied before timeline placement.

---

## 5. Production Audio & Deployment Engineering

1. **Self-Contained Multi-Arch FFmpeg (`ffmpeg-bin/`)**:
   - Bundles `ffmpeg` for `win32-x64`, `darwin-arm64`, and `darwin-x64` inside the extension—zero Python environment, `pip install`, or PATH setup needed by the end user.
   - Includes macOS Gatekeeper quarantine stripping (`xattr` + ad-hoc `codesign`) and Windows Defender quarantine/truncation diagnostics (`checkFfmpeg()`).
2. **Robust Audio Extraction (`js/audio-processor.js`)**:
   - Automatically retries failed/quirky containers with lenient FFmpeg decode flags (`-err_detect ignore_err -fflags +discardcorrupt+genpts`).
   - For multi-clip full comps/sequences (`extractSequenceAudioToFile`), decodes each clip independently into raw PCM buffers and mixes them at exact timeline byte offsets (clipping overlaps and zero-padding silences)—avoiding Windows `ENAMETOOLONG` limits and silent b-roll/still-image crashes (`_ckIsSilentMedia`).
   - Pipes WAV bytes directly into `curl` `stdin` (`--data-binary @-`) to avoid Windows non-ASCII command-line mangling.
3. **Premiere Pro Mixdown + Native Animated Captions (`host/index.jsx`)**:
   - Uses `seq.exportAsMediaDirect` with `assets/WAV_Mono_16bit_16kHz.epr` in Premiere Pro so nested sequences, proxies, and speed ramps transcribe accurately, and drives bundled `.mogrt` Essential Graphics templates (`Capkit Caption.mogrt`, `Capkit Caption Pair.mogrt`) with keyframed transforms and JSON Capsule run-length patching (`_ppFullRun`).
4. **Cross-Environment ExtendScript Hardening**:
   - Private `_ckStringify` (`host/index.jsx#L75-L113`) ignores `Object.prototype.toJSON` shims injected by other installed AE scripts/panels.
   - Host-authoritative temp directory discovery (`getTempDir()` + `_ckResolveFile()`) prevents Node vs. ExtendScript path mismatches on Windows OneDrive-redirected or Unicode usernames.
   - Built-in OTA updater (`js/updater.js`) + `PlayerDebugMode` handling + telemetry.

---

## 6. Where Our Script Still Beats Capkit (Do Not Lose These!)

Despite Capkit's UX and feature polish, our script has **major architectural strengths** that Capkit lacks:

| Advantage in Our Script (`AutoCaption_Panel.jsx` + `transcribe.py`) | Why It Matters |
| :--- | :--- |
| **100% Local, Offline & Free GPU Transcription** | Uses local `faster-whisper` on CUDA (`tiny` to `large-v3`). Zero subscription, zero sign-in gate, zero rate limits (`429`), full privacy (no audio leaves the machine), and no proxy dependency. |
| **Hybrid Per-Word AE Layers** | Generates independent parented TextLayers per word (`ACAP_G01_W01_...` under `ACAP_GRP_01`) with distinct group label colors, letting motion designers manually shift or tweak individual words on the AE timeline. Capkit only builds single phrase layers (or 2-line pairs for `emphasis`/`fontpair`). |
| **True In-Place Re-style & Non-Cumulative Nudge** | Changes Template, Font, Size, Pos Y, Sync/Nudge, Word Mode, or any of the 22 Animations **directly on existing AE layers** without deleting/recreating them—preserving raw audio timing metadata (`ACAP_META`). Capkit forces "Start over / Add to Timeline" creating duplicate layers. |
| **Multi-Color Word Cycling + Per-Layer Edit Color** | Supports 7-color `PALETTE` cycling (`Multi-Color`, `No Repeat Color`) plus changing color per caption/word layer on the **Edit Text** tab. Capkit only has 1 base text color + 1 karaoke/hormozi highlight color. |
| **Nested Pre-Comp & Render-Queue Audio Fallback** | Resolves audio nested inside pre-comps (`findNestedCompMedia`) and falls back to AE Render Queue solo WAV export (`exportCompAudioWav`) for time-remapped/pre-rendered comps. Capkit's `_getClipInfoAE` skips any layer lacking a direct `layer.source.file`. |
| **Local Transcript Cache & Custom Hinglish Dictionary UI** | Caches `.words.json` locally and gives creators an in-panel **Quick Fix** + searchable **Dict Manager** (`hinglish_dict.json`) for deterministic brand/name spellings even offline. |
| **AE Safe-Zone Guide + Work Area Scope** | Built-in non-rendering `ACAP_SAFE_GUIDE` Reels/Shorts overlay and Work Area targeting; Capkit only offers Selected Clip vs. Whole Comp. |

---

## 7. High-Impact Improvements We Can Port Into Our Script

If we want our script to match Capkit's polish while keeping local GPU + Hybrid + In-Place Re-style advantages:

1. **Quick ExtendScript Quality Wins (Easy to add directly in `AutoCaption_Panel.jsx`)**:
   - **Character Panel Reset (`_ckResetCharStyle`)**: Reset `horizontalScale`, `verticalScale`, `tracking`, `baselineShift`, `fauxBold`, `fauxItalic`, and `autoLeading` before styling layers.
   - **Width Auto-Fit (`_fitTextToWidth`) + `rectCache`**: Automatically shrink overly wide lines to fit `comp.width * 0.92` and cache measured bounds.
   - **Timing Smoothing (`LEAD_IN`, `TAIL_PAD`, `MAX_GAP_FILL`, `MIN_DUR`)**: Pre-open captions ~80ms early and bridge short (<0.5–0.6s) silent gaps so captions don't blink between phrases.
   - **Two-Layer Editorial / Font-Pair Mode**: Add a dual-layer mode (small serif/italic intro line stacked cleanly over bold payoff line) inside `generateForTargets`.
   - **Wiggle / Boil & Backing Pill Option**: Re-introduce clean per-group backing rectangle (measured accurately after text scaling) and optional `Wiggly Selector` boil preset.
   - **Universal `Object.prototype.toJSON` Safety**: Make `JSON_AC.stringify` ignore `toJSON` / non-own properties completely so third-party AE panels can never break metadata serialization.
2. **Medium-Term Upgrade (Optional CEP UI Shell)**:
   - Wrapping `transcribe.py` + our ExtendScript engine in a **CEP extension** (instead of ScriptUI) would unlock:
     - Animated style preview cards,
     - Pre-timeline searchable & clickable transcript editing (`setPlayhead`) + SRT/VTT export,
     - Canvas-rendered color PNG emojis imported cleanly into AE,
     - Node binary SFNT font scanning for older AE versions + bundled OFL font installation.
