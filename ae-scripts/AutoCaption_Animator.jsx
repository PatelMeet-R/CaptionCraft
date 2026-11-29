// =============================================================================
//  AutoCaption_Animator.jsx
//  Core animation engine — creates one AE text layer per caption line and
//  applies word-by-word colour + pop-in animation via Text Animators.
//
//  INCLUDED BY: AutoCaption_Main.jsx
//  Dependencies: AutoCaption_Style.jsx must be included first.
//  Version: 1.0.0
// =============================================================================


// ─────────────────────────────────────────────────────────────────────────────
//  HELPER: Check if a font is available in AE
// ─────────────────────────────────────────────────────────────────────────────
function isFontAvailable(fontName) {
    try {
        var td = new TextDocument();
        td.font = fontName;
        return true;
    } catch (e) {
        return false;
    }
}


// ─────────────────────────────────────────────────────────────────────────────
//  HELPER: Resolve font with fallback
// ─────────────────────────────────────────────────────────────────────────────
function resolveFont() {
    if (isFontAvailable(STYLE.fontName)) {
        return STYLE.fontName;
    }
    // Try common fallbacks in order
    var fallbacks = [
        STYLE.fontFallback,
        "MontserratRoman-ExtraBold",
        "Montserrat ExtraBold",
        "Anton",
        "BebasNeue-Regular",
        "Impact",
        "Arial-BoldMT",
        "Arial Bold",
    ];
    for (var i = 0; i < fallbacks.length; i++) {
        if (isFontAvailable(fallbacks[i])) {
            $.writeln("[AutoCaption] Font fallback used: " + fallbacks[i]);
            return fallbacks[i];
        }
    }
    $.writeln("[AutoCaption] WARNING: No preferred font found. Using AE default.");
    return "Impact"; // last resort
}


// ─────────────────────────────────────────────────────────────────────────────
//  HELPER: Apply drop shadow effect to a layer
// ─────────────────────────────────────────────────────────────────────────────
function applyDropShadow(layer) {
    if (!STYLE.shadowEnabled) { return; }
    try {
        var fx = layer.property("ADBE Effect Parade");
        var shadow = fx.addProperty("ADBE Drop Shadow");

        // Shadow Color
        shadow.property("ADBE Drop Shadow-0001").setValue(
            [STYLE.shadowColor[0], STYLE.shadowColor[1], STYLE.shadowColor[2], 1]
        );
        // Opacity
        shadow.property("ADBE Drop Shadow-0002").setValue(STYLE.shadowOpacity);
        // Direction / Angle
        shadow.property("ADBE Drop Shadow-0003").setValue(STYLE.shadowAngle);
        // Distance
        shadow.property("ADBE Drop Shadow-0004").setValue(STYLE.shadowDist);
        // Softness
        shadow.property("ADBE Drop Shadow-0005").setValue(STYLE.shadowSoft);
        // Shadow Only = false
        shadow.property("ADBE Drop Shadow-0006").setValue(0);
    } catch (e) {
        $.writeln("[AutoCaption] Drop shadow error: " + e.message);
    }
}


// ─────────────────────────────────────────────────────────────────────────────
//  HELPER: Apply stroke effect to a layer
// ─────────────────────────────────────────────────────────────────────────────
function applyStroke(layer) {
    if (!STYLE.strokeEnabled) { return; }
    try {
        var textProp = layer.property("Source Text");
        var doc = textProp.value;
        doc.applyStroke = true;
        doc.strokeColor = STYLE.strokeColor;
        doc.strokeWidth = STYLE.strokeWidth;
        doc.strokeOverFill = false;
        textProp.setValue(doc);
    } catch (e) {
        $.writeln("[AutoCaption] Stroke error: " + e.message);
    }
}


// ─────────────────────────────────────────────────────────────────────────────
//  HELPER: Set easy-ease on a keyframe
// ─────────────────────────────────────────────────────────────────────────────
function setEasyEase(prop, keyIndex) {
    try {
        prop.setTemporalEaseAtKey(
            keyIndex,
            [new KeyframeEase(0, 66)],
            [new KeyframeEase(0, 66)]
        );
    } catch (e) {
        // ignore — not all properties support temporal ease
    }
}


// ─────────────────────────────────────────────────────────────────────────────
//  CORE: Apply per-word colour + pop-in animations using AE Text Animators
// ─────────────────────────────────────────────────────────────────────────────
function applyWordAnimations(layer, words, fps) {
    var textAnimators = layer.property("ADBE Text Properties")
                             .property("ADBE Text Animators");

    // Compute total character count (words + spaces between)
    var totalChars = 0;
    for (var i = 0; i < words.length; i++) {
        totalChars += words[i].word.length;
        if (i < words.length - 1) { totalChars += 1; } // space
    }

    var charOffset = 0;

    for (var wi = 0; wi < words.length; wi++) {
        var w    = words[wi];
        var wLen = w.word.length;

        // Percentage position within the full line string
        var pctStart = (charOffset / totalChars) * 100;
        var pctEnd   = ((charOffset + wLen) / totalChars) * 100;

        // Guard against floating-point edge cases
        pctEnd = Math.min(pctEnd, 100);

        // ── 1. COLOUR ANIMATOR ──────────────────────────────────────────────
        var ca = textAnimators.addProperty("ADBE Text Animator");
        ca.name = "Clr_" + wi + "_" + w.word;

        var cs = ca.property("ADBE Text Selectors")
                   .addProperty("ADBE Text Selector");
        cs.property("ADBE Text Percent Start").setValue(pctStart);
        cs.property("ADBE Text Percent End").setValue(pctEnd);

        // Apply colour
        var colorRGB = w.color_rgb;          // [R, G, B] from JSON (0–1)
        ca.property("ADBE Text Animator Properties")
          .addProperty("ADBE Text Fill Color")
          .setValue(colorRGB);

        // ── 2. OPACITY REVEAL ANIMATOR ──────────────────────────────────────
        //  Before this word's start time → opacity offset = 100 (fully hidden)
        //  At start time                 → opacity offset = 0  (fully visible)
        var oa = textAnimators.addProperty("ADBE Text Animator");
        oa.name = "Opc_" + wi + "_" + w.word;

        var os = oa.property("ADBE Text Selectors")
                   .addProperty("ADBE Text Selector");
        os.property("ADBE Text Percent Start").setValue(pctStart);
        os.property("ADBE Text Percent End").setValue(pctEnd);

        var opacAnimProp = oa.property("ADBE Text Animator Properties")
                             .addProperty("ADBE Text Opacity");

        // 1 frame before word → invisible
        var tBefore = Math.max(0, w.start - (1 / fps));
        opacAnimProp.setValueAtTime(tBefore, 100);  // 100 = reduces visible opacity by 100%
        opacAnimProp.setValueAtTime(w.start,  0);   // 0   = no reduction → fully visible

        setEasyEase(opacAnimProp, 1);
        setEasyEase(opacAnimProp, 2);

        // ── 3. POP-IN SCALE ANIMATOR ─────────────────────────────────────────
        var sa = textAnimators.addProperty("ADBE Text Animator");
        sa.name = "Scl_" + wi + "_" + w.word;

        var ss = sa.property("ADBE Text Selectors")
                   .addProperty("ADBE Text Selector");
        ss.property("ADBE Text Percent Start").setValue(pctStart);
        ss.property("ADBE Text Percent End").setValue(pctEnd);

        var scaleAnimProp = sa.property("ADBE Text Animator Properties")
                              .addProperty("ADBE Text Scale");

        var popEnd = w.start + (STYLE.popInFrames / fps);

        scaleAnimProp.setValueAtTime(w.start,  [STYLE.popInScale, STYLE.popInScale]);
        scaleAnimProp.setValueAtTime(popEnd,   [100, 100]);

        setEasyEase(scaleAnimProp, 1);
        setEasyEase(scaleAnimProp, 2);

        // Advance character offset (word + space)
        charOffset += wLen + (wi < words.length - 1 ? 1 : 0);
    }
}


// ─────────────────────────────────────────────────────────────────────────────
//  MAIN: Create one AE text layer for a single caption line
// ─────────────────────────────────────────────────────────────────────────────
function createCaptionLine(comp, lineData, lineIndex, resolvedFont) {

    // ── Build full line text ───────────────────────────────────────────────────
    var words    = lineData.words;
    var fullText = "";
    for (var i = 0; i < words.length; i++) {
        if (i > 0) { fullText += " "; }
        fullText += words[i].word;
    }

    // ── Add text layer ────────────────────────────────────────────────────────
    var layer = comp.layers.addText(fullText);
    layer.name = "Cap_" + (lineIndex < 10 ? "0" : "") + lineIndex + "_" + fullText.substring(0, 20);
    layer.label = 4; // blue label to distinguish caption layers

    // ── Set in/out points ─────────────────────────────────────────────────────
    layer.inPoint  = lineData.lineStart;
    layer.outPoint = lineData.lineEnd;

    // ── Position ──────────────────────────────────────────────────────────────
    var xPos = STYLE.posXNorm * comp.width;
    var yPos = STYLE.posYNorm * comp.height;

    // Offset each of the two possible lines vertically
    // Line 0 = bottom line, Line 1 = top line (above)
    // The script shows max 2 simultaneous lines. Within a line group we only
    // need the single Y position; the stacking is handled by inPoint/outPoint.
    // However, we keep leading room for the second visible row:
    // (this is handled by the user's composition layout — both rows at posY and posY-leading)

    var transform = layer.property("ADBE Transform Group");
    transform.property("ADBE Position").setValue([xPos, yPos]);

    // ── Text Document settings ────────────────────────────────────────────────
    var textProp = layer.property("ADBE Text Properties")
                        .property("ADBE Text Document");
    var doc = textProp.value;

    doc.font         = resolvedFont;
    doc.fontSize     = STYLE.fontSize;
    doc.tracking     = STYLE.tracking;
    doc.leading      = STYLE.leading;
    doc.allCaps      = STYLE.allCaps;
    doc.applyFill    = true;
    doc.fillColor    = [1, 1, 1];     // base white — overridden per word by animators
    doc.justification = ParagraphJustification.LEFT_JUSTIFY;

    textProp.setValue(doc);

    // ── Effects ───────────────────────────────────────────────────────────────
    applyDropShadow(layer);
    applyStroke(layer);

    // ── Per-word colour + animation ───────────────────────────────────────────
    applyWordAnimations(layer, words, comp.frameRate);

    return layer;
}


// ─────────────────────────────────────────────────────────────────────────────
//  CREATE WATERMARK LAYER  (optional — set STYLE.watermarkText = "" to disable)
// ─────────────────────────────────────────────────────────────────────────────
function createWatermark(comp, resolvedFont) {
    if (!STYLE.watermarkText || STYLE.watermarkText === "") { return; }

    var layer = comp.layers.addText(STYLE.watermarkText);
    layer.name = "WATERMARK";
    layer.label = 8; // orange label

    // Span entire comp duration
    layer.inPoint  = 0;
    layer.outPoint = comp.duration;

    // Position: centred horizontally
    var xPos = comp.width / 2;
    var yPos = STYLE.watermarkYNorm * comp.height;
    layer.property("ADBE Transform Group")
         .property("ADBE Position")
         .setValue([xPos, yPos]);

    // Text style
    var textProp = layer.property("ADBE Text Properties")
                        .property("ADBE Text Document");
    var doc = textProp.value;
    doc.font         = resolvedFont;
    doc.fontSize     = STYLE.watermarkFontSize;
    doc.tracking     = 50;
    doc.applyFill    = true;
    doc.fillColor    = STYLE.watermarkColor;
    doc.justification = ParagraphJustification.CENTER_JUSTIFY;
    textProp.setValue(doc);

    // Slight transparency
    layer.property("ADBE Transform Group")
         .property("ADBE Opacity")
         .setValue(70);

    // Add colourful word animators across the watermark text
    var wChars   = STYLE.watermarkText.length;
    var animators = layer.property("ADBE Text Properties")
                         .property("ADBE Text Animators");

    for (var ci = 0; ci < wChars; ci++) {
        var pct = (ci / wChars) * 100;
        var pctE = ((ci + 1) / wChars) * 100;
        var colorIdx = ci % STYLE.palette.length;

        var ca = animators.addProperty("ADBE Text Animator");
        var cs = ca.property("ADBE Text Selectors")
                   .addProperty("ADBE Text Selector");
        cs.property("ADBE Text Percent Start").setValue(pct);
        cs.property("ADBE Text Percent End").setValue(pctE);
        ca.property("ADBE Text Animator Properties")
          .addProperty("ADBE Text Fill Color")
          .setValue(STYLE.palette[colorIdx]);
    }
}
