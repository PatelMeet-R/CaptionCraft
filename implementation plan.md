# Auto-Caption Script — After Effects Implementation Plan
> **Style Reference:** `Shivam Creations YT` — Word-by-word pop-in captions, bold uppercase font, random vibrant multi-color words, left-aligned with two-line max display, 60fps vertical (9:16) format.

---

## 📸 Style Breakdown (From Reference Videos)

| Property | Value |
|---|---|
| **Layout** | Vertical 9:16 (1080×1920) |
| **Frame Rate** | 60 fps |
| **Caption Zone** | Lower-left, ~Y 78–85% of frame height |
| **Max Lines** | 2 lines visible at a time |
| **Alignment** | Left-aligned |
| **Font** | Bold, condensed sans-serif (e.g., Impact / Montserrat ExtraBold / Anton) |
| **Font Size** | ~90–110px at 1080px wide |
| **Letter Spacing** | Slightly loose (tracking ~20–40) |
| **Text Case** | ALL CAPS |
| **Text Shadow** | Subtle dark drop shadow for readability |
| **Stroke/Outline** | None visible (or very thin dark outline) |

### 🎨 Word Coloring Pattern (Observed)
Each word gets its **own random color** from this palette:
- 🟡 Yellow `#FFD700`
- ⬜ White `#FFFFFF`
- 🟢 Green `#00FF00` / `#39FF14`
- 🔵 Cyan `#00FFFF`
- 🔴 Red `#FF3333`
- 🟣 Magenta/Pink `#FF00FF` / `#FF69B4`
- 🟠 Orange `#FF8C00`

> **Rule:** The **currently spoken word** appears at full brightness. Already-spoken words remain visible (same color, no fade). Next words in the line appear as dim/translucent grey (`rgba(255,255,255,0.3)`).

### 🎬 Animation Style (Word-by-Word)
1. **Entry:** Each word pops in with a **fast scale + opacity** animation (scale 120%→100%, opacity 0→100%) in ~3–5 frames
2. **Highlight:** The active/current word may have a slight **scale pulse** (100%→105%→100%) or brighter color
3. **Line advance:** When line is full (3–5 words), new line pushes up and old top line fades/slides out
4. **Watermark:** "SHIVAM CREATIONS YT" in small mixed-color text centered at ~82% Y — this is a persistent branded overlay

---

## 🛠️ System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    AUTO-CAPTION PIPELINE                        │
│                                                                 │
│  VIDEO FILE  ──►  TRANSCRIPTION  ──►  SRT/JSON TIMESTAMPS       │
│    (.mp4)         (Whisper AI)        (word-level timing)       │
│                                              │                  │
│                                              ▼                  │
│                                    AE SCRIPT (.jsx)             │
│                                    - Reads timestamp JSON        │
│                                    - Creates text layers        │
│                                    - Applies animations         │
│                                    - Applies color logic        │
│                                    - Outputs final comp         │
└─────────────────────────────────────────────────────────────────┘
```

---

## 📁 Project File Structure

```
d:\caption project\
├── implementation plan.md         ← This file
├── style-reference\               ← Reference MP4 videos
│   ├── New Project 4 [4624AC6].mp4
│   ├── New Project 4 [A85839F].mp4
│   ├── New Project 4 [C8BDE11].mp4
│   └── New Project 4 [D142D08].mp4
│
├── tools\
│   ├── transcribe.py              ← Python: Whisper transcription → word-timestamp JSON
│   └── requirements.txt           ← whisper, openai-whisper or faster-whisper
│
├── ae-scripts\
│   ├── AutoCaption_Main.jsx       ← Main After Effects ExtendScript
│   ├── AutoCaption_Style.jsx      ← Style constants (colors, fonts, sizes)
│   ├── AutoCaption_Animator.jsx   ← Keyframe/animation helpers
│   └── AutoCaption_UI.jsx         ← ScriptUI panel (optional GUI)
│
├── input\
│   └── [your video].mp4           ← Drop target video here
│
└── output\
    ├── [video].words.json         ← Word-level timestamps from Whisper
    └── [video]_captioned.aep      ← After Effects project output
```

---

## 🔧 Phase 1 — Transcription Engine (Python)

**File:** `tools/transcribe.py`

### Tech Stack
- **Library:** `faster-whisper` (CTranslate2 backend — fastest on CPU/GPU)
- **Model:** `large-v3` for best accuracy; `medium` for speed
- **Output format:** Word-level JSON timestamps

### Output JSON Format
```json
{
  "video": "input.mp4",
  "fps": 60,
  "words": [
    { "word": "WAHA",    "start": 0.82, "end": 1.10, "confidence": 0.98 },
    { "word": "NAWAAB",  "start": 1.12, "end": 1.55, "confidence": 0.97 },
    { "word": "KI",      "start": 1.56, "end": 1.72, "confidence": 0.99 },
    { "word": "BIWIYA",  "start": 1.73, "end": 2.20, "confidence": 0.96 }
  ]
}
```

### CLI Usage
```bash
python tools/transcribe.py --input "input/video.mp4" --model medium --lang hi
```

### Key Implementation Steps
1. Load `faster-whisper` model
2. Transcribe with `word_timestamps=True`
3. Uppercase all words
4. Write JSON with frame numbers: `start_frame = round(start_time * fps)`
5. Handle Hindi/Urdu transliteration (since reference uses Roman-script Hindi)

---

## 🎞️ Phase 2 — After Effects Script (ExtendScript JSX)

### 2a. Script Entry Point — `AutoCaption_Main.jsx`

```javascript
// ============================================================
// AutoCaption_Main.jsx
// Drop into AE: File > Scripts > Run Script File
// ============================================================

#include "AutoCaption_Style.jsx"
#include "AutoCaption_Animator.jsx"

function main() {
    // 1. Show file picker for JSON
    var jsonFile = File.openDialog("Select word-timestamp JSON");
    var wordData = parseJSON(jsonFile);
    
    // 2. Get active comp (or create new)
    var comp = app.project.activeItem;
    
    // 3. Group words into lines (max WORDS_PER_LINE words)
    var lines = groupIntoLines(wordData.words);
    
    // 4. For each line group: create text layer with animation
    for (var i = 0; i < lines.length; i++) {
        createCaptionLine(comp, lines[i]);
    }
    
    alert("Captions applied! Total lines: " + lines.length);
}

main();
```

### 2b. Style Constants — `AutoCaption_Style.jsx`

```javascript
// ============================================================
// AutoCaption_Style.jsx — All visual constants
// ============================================================

var STYLE = {
    // Font
    fontName:       "Montserrat-ExtraBold",  // or "Anton" / "Impact"
    fontSize:       100,                      // px at 1080px wide
    tracking:       30,                       // letter spacing
    leading:        110,                      // line height
    allCaps:        true,

    // Position (normalized 0-1 relative to comp)
    posX:           0.05,   // 5% from left
    posY:           0.80,   // 80% from top
    maxLines:       2,
    wordsPerLine:   5,      // max words before wrapping

    // Colors (word color palette) — [R, G, B] normalized 0-1
    colorPalette: [
        [1.00, 0.84, 0.00],   // Yellow
        [1.00, 1.00, 1.00],   // White
        [0.22, 1.00, 0.08],   // Green
        [0.00, 1.00, 1.00],   // Cyan
        [1.00, 0.20, 0.20],   // Red
        [1.00, 0.00, 1.00],   // Magenta
        [1.00, 0.55, 0.00],   // Orange
    ],
    dimColor:       [0.5, 0.5, 0.5],   // future/unspoken words
    
    // Animation
    popInFrames:    4,        // scale+opacity entry duration
    popInScale:     120,      // start scale %
    
    // Drop Shadow
    shadowAngle:    135,
    shadowDist:     3,
    shadowSoft:     8,
    shadowOpacity:  80,
    
    // Watermark
    watermarkText:  "",       // set to "" to disable, or "YOUR CHANNEL YT"
    watermarkY:     0.86,
};
```

### 2c. Animation Engine — `AutoCaption_Animator.jsx`

```javascript
// ============================================================
// AutoCaption_Animator.jsx
// Core: creates one text layer per LINE, word-by-word reveals
// Strategy: Per-line approach using text animators
// ============================================================

// Each LINE gets its own text layer.
// Words in the line appear one by one using TEXT ANIMATORS:
//   - Range Selector per word
//   - Opacity: 100% at word start time, 0% before
//   - Scale: 120% → 100% (pop-in)
//   - Color: set per-word via character-level animation

function createCaptionLine(comp, lineGroup) {
    var fullText = lineGroup.words.map(function(w) { return w.word; }).join(" ");
    var layer = comp.layers.addText(fullText);
    
    // Position
    var xPos = STYLE.posX * comp.width;
    var yPos = STYLE.posY * comp.height;
    layer.property("Position").setValue([xPos, yPos]);
    
    // Set in/out points for the whole line
    layer.inPoint  = lineGroup.lineStart;
    layer.outPoint = lineGroup.lineEnd;
    
    // Apply text properties
    var textProp = layer.property("Source Text");
    var textDoc = textProp.value;
    textDoc.font = STYLE.fontName;
    textDoc.fontSize = STYLE.fontSize;
    textDoc.tracking = STYLE.tracking;
    textDoc.allCaps = STYLE.allCaps;
    textDoc.applyFill = true;
    textDoc.fillColor = [1,1,1]; // base white, overridden per-word
    textProp.setValue(textDoc);
    
    // Add drop shadow effect
    applyDropShadow(layer);
    
    // Per-word color + pop-in animation using Text Animators
    applyWordAnimations(layer, lineGroup.words, comp.frameRate);
}

function applyWordAnimations(layer, words, fps) {
    var textAnimators = layer.property("ADBE Text Properties")
                             .property("ADBE Text Animators");
    
    var charOffset = 0;
    for (var i = 0; i < words.length; i++) {
        var w = words[i];
        var wordLen = w.word.length;
        
        // ── ANIMATOR: Word Color ──
        var colorAnim = textAnimators.addProperty("ADBE Text Animator");
        colorAnim.name = "Color_" + i;
        var colorSelector = colorAnim.property("ADBE Text Selectors")
                                     .addProperty("ADBE Text Selector");
        colorSelector.property("ADBE Text Percent Start").setValue(
            (charOffset / getTotalChars(words)) * 100
        );
        colorSelector.property("ADBE Text Percent End").setValue(
            ((charOffset + wordLen) / getTotalChars(words)) * 100
        );
        var fillProp = colorAnim.property("ADBE Text Animator Properties")
                                .addProperty("ADBE Text Fill Color");
        fillProp.setValue(w.color_rgb); // [R, G, B] from JSON
        
        // ── ANIMATOR: Pop-in Scale + Opacity ──
        var popAnim = textAnimators.addProperty("ADBE Text Animator");
        popAnim.name = "PopIn_" + i;
        var popSelector = popAnim.property("ADBE Text Selectors")
                                  .addProperty("ADBE Text Selector");
        // Before this word's start: fully offset (invisible state)
        // At this word's start: opacity=100, scale=120%→100%
        var popProps = popAnim.property("ADBE Text Animator Properties");
        
        var scaleProp = popProps.addProperty("ADBE Text Scale");
        scaleProp.setValueAtTime(w.start, [STYLE.popInScale, STYLE.popInScale]);
        scaleProp.setValueAtTime(w.start + STYLE.popInFrames/fps, [100, 100]);
        
        var opacProp = popProps.addProperty("ADBE Text Opacity");
        opacProp.setValueAtTime(w.start - 1/fps, 100); // fully transparent offset
        opacProp.setValueAtTime(w.start, 0);            // 0 offset = fully visible
        
        charOffset += wordLen + 1; // +1 for space
    }
}
```

---

## 🎨 Phase 3 — Color Assignment Logic

The color for each word is **randomly assigned** from the palette, with these rules:

```python
# Python side — assign colors before writing JSON
import random

PALETTE_HEX = [
    "#FFD700",  # Yellow
    "#FFFFFF",  # White
    "#39FF14",  # Green
    "#00FFFF",  # Cyan
    "#FF3333",  # Red
    "#FF00FF",  # Magenta
    "#FF8C00",  # Orange
]

def hex_to_rgb_normalized(h):
    h = h.lstrip("#")
    r, g, b = int(h[0:2],16), int(h[2:4],16), int(h[4:6],16)
    return [r/255, g/255, b/255]

PALETTE_RGB = [hex_to_rgb_normalized(h) for h in PALETTE_HEX]

def assign_word_colors(words):
    last_color_idx = -1
    for word in words:
        available = [i for i in range(len(PALETTE_HEX)) if i != last_color_idx]
        idx = random.choice(available)
        word["color_hex"] = PALETTE_HEX[idx]
        word["color_rgb"] = PALETTE_RGB[idx]
        last_color_idx = idx
    return words
```

**Rules:**
- No two adjacent words share the same color
- Short connector words (KI, SE, AUR, KO) can use White or any color
- Color persists for the whole duration the word is visible

---

## 🖥️ Phase 4 — ScriptUI Panel (Optional GUI)

**File:** `ae-scripts/AutoCaption_UI.jsx`

A dockable AE panel with:

```
┌─────────────────────────────┐
│   🎬 AUTO CAPTION v1.0      │
├─────────────────────────────┤
│ JSON File: [Browse...]      │
│ Font:      [Montserrat ▼]   │
│ Font Size: [100    ]        │
│ Max Words/Line: [5  ]       │
│ Watermark: [____________]   │
├─────────────────────────────┤
│ [ ▶ GENERATE CAPTIONS ]     │
│ [ CLEAR ALL CAPTIONS ]      │
└─────────────────────────────┘
```

---

## 📋 Phase 5 — Line Grouping Algorithm

Lines are grouped by:
1. **Word count limit** — max `WORDS_PER_LINE` (5) words per line
2. **Natural pause detection** — if gap between words > 0.4s → force new line
3. **Line duration** — a line stays visible from `first_word.start` to `last_word.end + 0.2s`
4. **Line overflow** — when 2 lines are full and new words arrive, top line exits (fade/slide up), bottom line becomes top, new line enters at bottom

```python
def group_into_lines(words, words_per_line=5, pause_threshold=0.4):
    lines = []
    current_line = []
    
    for i, word in enumerate(words):
        gap = word["start"] - words[i-1]["end"] if i > 0 else 0
        if len(current_line) >= words_per_line or (current_line and gap > pause_threshold):
            lines.append({
                "words": current_line,
                "lineStart": current_line[0]["start"],
                "lineEnd": current_line[-1]["end"] + 0.2
            })
            current_line = []
        current_line.append(word)
    
    if current_line:
        lines.append({
            "words": current_line,
            "lineStart": current_line[0]["start"],
            "lineEnd": current_line[-1]["end"] + 0.2
        })
    
    return lines
```

---

## ⚡ Phase 6 — Whisper Integration Detail

```python
# tools/transcribe.py

from faster_whisper import WhisperModel
import json, sys, os, random
import cv2

PALETTE_HEX = ["#FFD700","#FFFFFF","#39FF14","#00FFFF","#FF3333","#FF00FF","#FF8C00"]

def hex_to_rgb(h):
    h = h.lstrip("#")
    return [int(h[0:2],16)/255, int(h[2:4],16)/255, int(h[4:6],16)/255]

PALETTE_RGB = [hex_to_rgb(h) for h in PALETTE_HEX]

def assign_word_colors(words):
    last = -1
    for w in words:
        opts = [i for i in range(len(PALETTE_HEX)) if i != last]
        idx = random.choice(opts)
        w["color_hex"] = PALETTE_HEX[idx]
        w["color_rgb"] = PALETTE_RGB[idx]
        last = idx
    return words

def group_into_lines(words, wpl=5, pause=0.4):
    lines, cur = [], []
    for i, word in enumerate(words):
        gap = word["start"] - words[i-1]["end"] if i > 0 else 0
        if len(cur) >= wpl or (cur and gap > pause):
            lines.append({"words": cur, "lineStart": cur[0]["start"], "lineEnd": cur[-1]["end"]+0.2})
            cur = []
        cur.append(word)
    if cur:
        lines.append({"words": cur, "lineStart": cur[0]["start"], "lineEnd": cur[-1]["end"]+0.2})
    return lines

def transcribe(video_path, model_size="medium", language="hi"):
    model = WhisperModel(model_size, device="auto", compute_type="int8")
    
    segments, info = model.transcribe(
        video_path,
        language=language,
        word_timestamps=True,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 300}
    )
    
    words = []
    for seg in segments:
        for w in seg.words:
            words.append({
                "word":  w.word.strip().upper(),
                "start": round(w.start, 3),
                "end":   round(w.end, 3),
                "confidence": round(w.probability, 3)
            })
    
    words = assign_word_colors(words)
    lines = group_into_lines(words)
    
    cap = cv2.VideoCapture(video_path)
    fps = cap.get(cv2.CAP_PROP_FPS)
    cap.release()
    
    output = {
        "video": os.path.basename(video_path),
        "fps": fps,
        "language": info.language,
        "lines": lines,
        "words": words
    }
    
    out_path = video_path.replace(".mp4", ".words.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)
    
    print(f"Saved: {out_path} ({len(words)} words, {len(lines)} lines)")
    return out_path

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--model", default="medium")
    parser.add_argument("--lang", default="hi")
    args = parser.parse_args()
    transcribe(args.input, args.model, args.lang)
```

---

## 🔄 Complete Workflow

```
INPUT VIDEO (.mp4)
      │
      ▼
transcribe.py (faster-whisper)
      │
      ▼
.words.json (word timestamps + colors + line groups)
      │
      ▼
Copy JSON to AE project folder
      │
      ▼
Open After Effects → open target composition
      │
      ▼
Run AutoCaption_Main.jsx (File > Scripts > Run Script File)
      │
      ▼
Browse to .words.json
      │
      ▼
Script processes words → creates text layers per line
      │
      ▼
Keyframes applied: pop-in animation + colors + drop shadow
      │
      ▼
Preview in AE (RAM Preview at 60fps)
      │
      ▼
Render / Export
```

---

## 📦 Dependencies & Setup

### Python
```bash
pip install faster-whisper opencv-python
# For GPU acceleration (optional):
pip install faster-whisper[cuda]
```

### After Effects Requirements
- After Effects CC 2019+ (ExtendScript support)
- Font installed: **Montserrat ExtraBold** or **Anton** (Google Fonts, free)
- Working composition: 1080×1920, 60fps

### Recommended Fonts
| Font | Style Match | Download |
|------|------------|----------|
| **Montserrat ExtraBold** | Best match | Google Fonts |
| **Anton** | Very close | Google Fonts |
| **Impact** | Close | Built-in Windows |
| **Bebas Neue** | Condensed bold | Google Fonts |

---

## 🗓️ Build Phases & Timeline

| Phase | Task | Files | Priority |
|---|---|---|---|
| **1** | Python transcription script | `tools/transcribe.py` | Critical |
| **2** | Style constants JSX | `ae-scripts/AutoCaption_Style.jsx` | Critical |
| **3** | Main AE script | `ae-scripts/AutoCaption_Main.jsx` | Critical |
| **4** | Animation engine | `ae-scripts/AutoCaption_Animator.jsx` | Critical |
| **5** | Line grouping logic | Built into Python | Important |
| **6** | Color assignment | Built into Python | Important |
| **7** | ScriptUI panel (GUI) | `ae-scripts/AutoCaption_UI.jsx` | Optional |
| **8** | Watermark layer | Built into Main script | Optional |
| **9** | Testing & tuning | All scripts | Critical |

---

## Known Challenges & Solutions

| Challenge | Solution |
|---|---|
| AE ExtendScript has no native JSON parser | Include `json2.js` polyfill |
| Per-character color via Text Animators is complex | One animator per word with Range Selectors by char offset |
| Whisper may mis-time very fast speech | Use `vad_filter=True` and post-process gaps |
| Font may not be installed in AE | Fallback to `Impact` if chosen font missing |
| Line overflow (3+ lines active) | Limit to 2 visible lines; set outPoint of top line to new line's inPoint |
| Hindi transliteration variations | Pre-process with manual dict or uppercase as-is |

---

## Success Criteria

- [ ] Each word appears exactly when spoken (< 1 frame offset)
- [ ] Words pop in with scale animation (120% → 100%, ~4 frames)
- [ ] Each word has a unique color from the 7-color palette
- [ ] No two adjacent words share the same color
- [ ] Maximum 2 lines visible simultaneously
- [ ] Left-aligned, bold, all-caps, with drop shadow
- [ ] Watermark persists throughout (optional)
- [ ] Script runs in AE without crashing on 1–5 min videos
- [ ] Outputs fully keyframed AE composition ready for render

---

*Generated: 2026-11-26 | Shivam Creations YT Style Reference Analysis*
