# AutoCaption — After Effects Plugin (v4.2.7)

Local AI-powered After Effects ScriptUI panel for generating animated word-by-word captions or plain timed text layers directly above any composition, work area, or batch of cut pre-comp layers — no external `.json` workflow required.

---

## ✨ Features (v4.2.7)

- **One-Click CaptionPro-style Workflow**: Pick Target -> Choose Language & Template -> Click **GENERATE CAPTIONS**.
- **Flexible Targets**: Caption `[Entire Comp]`, `[Work Area Only]`, `[Batch: Selected Layers]` (transcribes continuous comp span once for context, maps words to each cut pre-comp by time, and places captions above each layer), or a single layer.
- **Offline CUDA Whisper AI + Hinglish Dictionary**: Runs `faster-whisper` (`medium` / `tiny` / `base` / `small` / `large-v3`) locally on NVIDIA GPU with live **ETA** progress updates, **Cancel** button that terminates the active Python process by PID, `tools/hinglish_dict.json` replacements, `initial_prompt` hints, and edge punctuation stripping.
- **Languages & Devanagari Font Guard**:
  - **Hinglish (Roman Hindi)**: Accurate Hindi speech recognition converted to clean Romanized Hinglish
  - **Hindi (Devanagari)**: Native Devanagari script with dedicated **Hindi Font** setting + Devanagari glyph check
  - **English** / **Auto Detect**
- **15 Style Templates + Plain Text**:
  1. `Shivam Style (Multi-Color)` — Word-by-word reveal, random multi-color words, steady scale, ALL CAPS, shadow
  2. `Karaoke Highlight` — Crisp white line with bright highlight color & scale pop
  3. `Clean White Pop` — Word-by-word white ALL CAPS scale overshoot
  4. `Bold Yellow Cut` — Alternating yellow/white bold cut captions
  5. `Hormozi Punch (1-Word)` — Single-word elastic bounce pop alternating gold/white
  6. `MrBeast Slam (1-Word)` — Single-word drop slam multi-color
  7. `Podcast Typewriter` — Clean typewriter character reveal
  8. `Cinematic Fade` — Smooth fade-in lower-third
  9. `Kinetic Slide Up` — Word-by-word slide-up + fade
  10. `Neon Cyan Pop` — Word-by-word zoom-in neon cyan
  11. `Sunset Wave` — Phrase fade sequence with wave hop motion
  12. `Documentary Lower-Third` — Slide-left clean lower-third
  13. `Active Scale Spotlight` — Active spoken word pops up while line stays visible
  14. `Minimal Subtitle` — Sentence-case lower-third subtitle
  15. `Plain Text (No Style)` — Raw editable timed text layers (zero animators/effects/colors)
- **8 Display Modes & 22 Animations**:
  - **Modes**: `Reveal Word-by-Word`, `Karaoke Word Highlight`, `Single Word (1 Word)`, `Show Whole Line`, `Active Word Spotlight`, `Typewriter Reveal`, `Progressive Color Fill`, `Phrase Fade Sequence`.
  - **22 Animations**: `Steady`, `Scale Overshoot`, `Slide Up/Down/Left/Right + Fade`, `Smooth Fade In`, `Zoom In`, `Zoom Punch`, `Elastic Bounce Pop`, `Drop Slam`, `Squash & Stretch`, `Horizontal/Vertical Stretch Pop`, `Pop + Tilt Snap`, `Swing Rotation In`, `Whip Skew Snap`, `Tracking Expand/Squeeze`, `Wave Hop Up`, `Rise + Scale In`, `Tilt Slide Up`.
- **3-Screen UI (`Captions` | `Edit` | `Settings`)**:
  - **Captions Tab**: Comp/Target picker (`Entire`, `Work Area`, `Batch`, or Layer), Language/Model, Template picker, separated **Words Options** (`Mode`, `Anim` [22 styles], `Pop %`, `Multi-Color`, `CAPS`) and **Lines Options** (`Wds`, `Chars`, `Size`, `Nudge(ms)`, non-rendering `Guide` Reels/Shorts overlay toggle, `Shadow`, `Cache`), plus `ACAP_CTRL` Master Controller Null parenting and **Cancel** + ETA progress bar.
  - **Edit Tab**: Select any Timeline text layer, click **Load** to load its text into the editor, make changes (including Enter line breaks), and click **Apply & Regenerate** to update and re-animate that specific text layer.
  - **Settings Tab**: Persistent defaults (`%APPDATA%\AutoCaption\settings.json`) for **Caption Engine (`Single Layer` | `Hybrid (Word Layers + Groups)`)**, **InPoint Anim (`Word Start` | `Group Start`)**, **Pos Y** + **Safe** (`0.78` snap), **Default Font**, **Hindi Font (Devanagari)**, **Default Size**, **Word Gap (s)**, **Lines (1–3 stacked lines)**, **Sync Offset (ms)**, **Default Lang & Model**, **Stroke** (enable, width, hex + picker), **Karaoke Highlight Color**, **No Repeat Color**, **Strip Punct**, **`ACAP_CTRL` Null**, **Res-Aware Scale** (`comp.height / 1920`), **Custom Prompt + Dict**, plus live **Pre-flight Status** (Python, CUDA, Model cached, Project saved).
- **In-Place Re-style & Resolution Scaling**: Clicking **Re-style** updates existing `ACAP_*` layers in place (template, size, colors, stroke, shadow, Pos Y, offset/nudge, animators) scaled cleanly across `1080x1920`, `1080x1080`, `16:9`, and `4K`; `Ctrl+Z` undoes an entire pass at once.

---

## 📦 Installation

### 1. Python Setup (`3.11+`)

```bash
cd "d:\caption project\tools"
pip install -r requirements.txt
```

Quick check (CUDA + offline `medium` model):

```bash
python -c "import faster_whisper, ctranslate2; print('CUDA:', ctranslate2.get_cuda_device_count())"
```

### 2. Install Panel in After Effects 2024

Right-click [`tools/install_panel.bat`](tools/install_panel.bat) -> **Run as administrator** (copies [`ae-scripts/ScriptUI Panels/AutoCaption_Panel.jsx`](ae-scripts/ScriptUI%20Panels/AutoCaption_Panel.jsx) to `C:\Program Files\Adobe\Adobe After Effects 2024\Support Files\Scripts\ScriptUI Panels\`).

In After Effects:
1. Enable **Edit -> Preferences -> Scripting & Expressions -> Allow Scripts to Write Files and Access Network**
2. Restart After Effects and open **Window -> AutoCaption_Panel**

---

## 🎬 Usage

1. Open your project and select a Composition (or select multiple cut pre-comp layers in your Timeline), then click **Sync** in the panel.
2. Pick **Language** (`Hinglish`, `Hindi`, `English`, or `Auto Detect`) and **Model** (`medium` default) — defaults can be saved in **Settings**.
3. Choose a **Template** (or `Plain Text (No Style)`), and optionally adjust `Anim`, `Nudge`, `Size`, `Guide`, or `Wds`.
4. Click **GENERATE CAPTIONS** — caption text layers (with optional `ACAP_CTRL` controller null) appear directly above your target. Use **Cancel** anytime to stop a running job.
5. Need to fix a word on a specific layer? Select that Text Layer in Timeline -> **Edit** tab -> **Load** -> edit text -> **Apply & Regenerate**. Want a different style? Tweak options and click **Re-style** to update existing `ACAP_*` layers in place.

---

## 📁 Project Files

| File | Purpose |
|---|---|
| `ae-scripts/ScriptUI Panels/AutoCaption_Panel.jsx` | Self-contained AE 2024+ ScriptUI panel (v4.2.7) |
| `tools/transcribe.py` | Local CUDA Whisper transcription + Hinglish converter |
| `tools/hinglish_dict.json` | Editable Hinglish pronunciation replacements & Whisper prompt |
| `tools/install_panel.bat` | One-click Administrator installer for AE 2024 |
| `tools/requirements.txt` | Python + CUDA 12 dependencies |
