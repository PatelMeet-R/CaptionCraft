# AutoCaption — After Effects Plugin (v4.0)

Local AI-powered After Effects ScriptUI panel for generating animated word-by-word captions or plain timed text layers directly above any composition or layer — no external `.json` workflow required.

---

## ✨ Features (v4.0)

- **One-Click CaptionPro-style Workflow**: Pick Comp & Target Layer -> Choose Language & Template -> Click **GENERATE CAPTIONS**.
- **Works With Pre-Comps, Video/Audio Layers, or Full Comps**: Automatically reads direct layer media or exports AE audio (`Wavform` / `AIFF`) cleanly for nested pre-comps, placing caption layers directly **above** the selected comp layer.
- **Offline CUDA Whisper AI**: Runs `faster-whisper` (`medium` / `tiny` / `base` / `small` / `large-v3`) locally on NVIDIA GPU with automatic CPU fallback and live progress updates in AE.
- **Languages**:
  - **Hinglish (Roman Hindi)**: Accurate Hindi speech recognition converted to clean Romanized Hinglish (e.g. `MANDIRA SUNO...`, `KYA RISHTA HAI HAMARA?`)
  - **Hindi (Devanagari)**: Native Devanagari script
  - **English** / **Auto Detect**
- **Multiple Style Templates + Plain Text**:
  1. `Shivam Style (Multi-Color)` — Word-by-word reveal, random multi-color words, steady font scale (no pop), ALL CAPS, shadow
  2. `Karaoke Highlight` — Crisp white line with bright yellow word highlight & pop
  3. `Clean White Pop` — Word-by-word white ALL CAPS pop-in
  4. `Bold Yellow Cut` — Alternating yellow/white bold cut captions
  5. `Minimal Subtitle` — Sentence-case lower-third subtitle
  6. `Plain Text (No Style)` — Raw editable timed text layers (zero animators/effects/colors)
- **2-Screen UI (`Captions` | `Settings`)**:
  - **Captions Tab**: Comp/Layer picker, Language/Model, Template & Font picker, separated **Words Options** (`Mode`, `Pop %`, `Multi-Color`, `ALL CAPS`) and **Lines Options** (`Wds`, `Chars`, `Gap(s)`, `Size`, `Pos Y`, `Shadow`), plus Generate/Re-style/Clear.
  - **Settings Tab**: Persistent defaults (`%APPDATA%\AutoCaption\settings.json`) for **Default Font**, **Default Size**, and **Karaoke Highlight Color** (preset list, hex input, or color picker).
- **Instant Re-style & Undo**: Tweak template/font/words/lines and click **Re-style** without re-transcribing; `Ctrl+Z` undoes an entire caption pass at once.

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

1. Open your project and select a Composition (or select a layer in your Timeline), then click **Sync** in the panel.
2. Pick **Language** (`Hinglish`, `Hindi`, `English`, or `Auto Detect`) and **Model** (`medium` default).
3. Choose a **Template** (or `Plain Text (No Style)`), pick a **Font**, and optionally adjust `Size`, `Pos Y`, `Wds/Line`.
4. Click **GENERATE CAPTIONS** — caption text layers appear directly above your selected layer.
5. Want a different look? Change Template/Font and click **Re-style** (uses Fast Cache, no re-transcription).

---

## 📁 Project Files

| File | Purpose |
|---|---|
| `ae-scripts/ScriptUI Panels/AutoCaption_Panel.jsx` | Self-contained AE 2024+ ScriptUI panel (v4.0) |
| `tools/transcribe.py` | Local CUDA Whisper transcription + Hinglish converter |
| `tools/install_panel.bat` | One-click Administrator installer for AE 2024 |
| `tools/requirements.txt` | Python + CUDA 12 dependencies |
