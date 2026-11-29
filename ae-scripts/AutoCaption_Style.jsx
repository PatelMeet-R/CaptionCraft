// =============================================================================
//  AutoCaption_Style.jsx
//  Style constants for the Shivam Creations YT caption look.
//  Edit these values to customise the look without touching the core logic.
//
//  INCLUDED BY: AutoCaption_Main.jsx
//  Version: 1.0.0
// =============================================================================

var STYLE = {

    // ── Typography ────────────────────────────────────────────────────────────
    // Recommended fonts (install before running):
    //   "Montserrat-ExtraBold"  ← best visual match (Google Fonts, free)
    //   "Anton-Regular"         ← very close match  (Google Fonts, free)
    //   "Impact"                ← built-in Windows fallback
    //   "BebasNeue-Regular"     ← condensed, stylish
    fontName:    "Montserrat-ExtraBold",
    fontFallback:"Impact",          // used if fontName is not installed in AE
    fontSize:    100,               // px at 1080 px comp width; scales proportionally
    tracking:    30,                // letter-spacing (AE units = 1/1000 em)
    leading:     115,               // line-height between two caption rows
    allCaps:     true,
    bold:        true,

    // ── Positioning (0.0 – 1.0, relative to comp dimensions) ─────────────────
    posXNorm:    0.05,              // 5 % from left edge
    posYNorm:    0.78,              // 78 % from top  (lower-third zone)
    maxLines:    2,                 // maximum simultaneous visible lines

    // ── Words per line & pause detection ─────────────────────────────────────
    wordsPerLine:    5,             // hard max; fewer if a natural pause is detected
    pauseThreshold:  0.4,           // seconds of silence → force a new line
    lineTailPad:     0.25,          // extra seconds a line stays after last word

    // ── Colour palette (AE normalised [R,G,B], 0.0–1.0) ──────────────────────
    // These are pre-computed; the JSON already has colour_rgb per word.
    // This palette is kept here for the watermark / fallback use.
    palette: [
        [1.000, 0.843, 0.000],   // #FFD700  Yellow
        [1.000, 1.000, 1.000],   // #FFFFFF  White
        [0.224, 1.000, 0.078],   // #39FF14  Neon Green
        [0.000, 1.000, 1.000],   // #00FFFF  Cyan
        [1.000, 0.200, 0.200],   // #FF3333  Red
        [1.000, 0.000, 1.000],   // #FF00FF  Magenta
        [1.000, 0.549, 0.000],   // #FF8C00  Orange
    ],

    // ── Pop-in animation ─────────────────────────────────────────────────────
    popInFrames: 4,                 // duration of scale + opacity reveal (frames)
    popInScale:  120,               // starting scale % (shrinks to 100%)

    // ── Drop shadow ───────────────────────────────────────────────────────────
    shadowEnabled: true,
    shadowAngle:   135,             // degrees
    shadowDist:    4,               // px
    shadowSoft:    10,              // px (blur/softness)
    shadowOpacity: 75,              // %
    shadowColor:   [0, 0, 0],      // black

    // ── Stroke / outline ─────────────────────────────────────────────────────
    strokeEnabled: false,           // set true to add a thin black outline
    strokeWidth:   2,               // px
    strokeColor:   [0, 0, 0],

    // ── Watermark ─────────────────────────────────────────────────────────────
    // Set watermarkText to "" to disable completely.
    watermarkText:    "",           // e.g. "YOUR CHANNEL YT"
    watermarkYNorm:   0.86,        // vertical position (0–1)
    watermarkFontSize: 28,
    watermarkFont:    "Montserrat-Bold",
    watermarkColor:   [1, 1, 1],   // white base; individual letter colours vary

};
