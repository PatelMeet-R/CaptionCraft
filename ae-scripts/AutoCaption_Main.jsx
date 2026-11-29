// =============================================================================
//  AutoCaption_Main.jsx
//  ─────────────────────────────────────────────────────────────────────────────
//  ENTRY POINT for the AutoCaption After Effects script.
//
//  HOW TO RUN:
//    After Effects → File → Scripts → Run Script File → AutoCaption_Main.jsx
//
//  WHAT IT DOES:
//    1. Asks you to select the .words.json produced by transcribe.py
//    2. Reads the word-level timing, colours and line groups
//    3. Creates one text layer per caption line in the active composition
//    4. Applies word-by-word pop-in animation (colour + scale + opacity)
//    5. Optionally adds a watermark layer
//
//  REQUIREMENTS:
//    • The three companion files must be in the SAME folder as this script:
//        AutoCaption_Style.jsx
//        AutoCaption_Animator.jsx
//        json2.js
//    • A composition must be open and active in AE before running.
//
//  Style Reference: Shivam Creations YT
//  Version: 1.0.0
// =============================================================================


// ── Include companions ────────────────────────────────────────────────────────
// ExtendScript resolves #include relative to THIS file's location.
#include "json2.js"
#include "AutoCaption_Style.jsx"
#include "AutoCaption_Animator.jsx"


// ─────────────────────────────────────────────────────────────────────────────
//  UTILITY: Read and parse a JSON file
// ─────────────────────────────────────────────────────────────────────────────
function readJSON(fileObj) {
    if (!fileObj || !fileObj.exists) {
        throw new Error("JSON file not found: " + (fileObj ? fileObj.fsName : "null"));
    }
    fileObj.encoding = "UTF-8";
    fileObj.open("r");
    var content = fileObj.read();
    fileObj.close();

    if (!content || content.length === 0) {
        throw new Error("JSON file is empty: " + fileObj.fsName);
    }

    return JSON.parse(content);
}


// ─────────────────────────────────────────────────────────────────────────────
//  UTILITY: Validate the JSON data structure
// ─────────────────────────────────────────────────────────────────────────────
function validateData(data) {
    if (!data.lines || data.lines.length === 0) {
        throw new Error(
            "No caption lines found in JSON.\n" +
            "Re-run transcribe.py and make sure the video has audible speech."
        );
    }
    if (!data.fps || data.fps <= 0) {
        data.fps = 60; // safe default
    }
    return true;
}


// ─────────────────────────────────────────────────────────────────────────────
//  UTILITY: Validate the active composition
// ─────────────────────────────────────────────────────────────────────────────
function getActiveComp() {
    var item = app.project.activeItem;
    if (!item || !(item instanceof CompItem)) {
        throw new Error(
            "No composition is active.\n\n" +
            "Please open (double-click) a composition in AE, then run this script again."
        );
    }
    return item;
}


// ─────────────────────────────────────────────────────────────────────────────
//  UTILITY: Remove any existing AutoCaption layers (for re-runs)
// ─────────────────────────────────────────────────────────────────────────────
function clearExistingCaptions(comp) {
    var removed = 0;
    for (var i = comp.layers.length; i >= 1; i--) {
        var lyr = comp.layers[i];
        var name = lyr.name;
        if (name.indexOf("Cap_") === 0 || name === "WATERMARK") {
            lyr.remove();
            removed++;
        }
    }
    return removed;
}


// ─────────────────────────────────────────────────────────────────────────────
//  MAIN FUNCTION
// ─────────────────────────────────────────────────────────────────────────────
function main() {

    // ── 1. Select JSON file ───────────────────────────────────────────────────
    var jsonFile = File.openDialog(
        "Select the .words.json file produced by transcribe.py",
        "JSON Files:*.words.json,*.json;All Files:*.*"
    );

    if (!jsonFile) {
        // User cancelled
        return;
    }

    // ── 2. Parse JSON ─────────────────────────────────────────────────────────
    var data;
    try {
        data = readJSON(jsonFile);
        validateData(data);
    } catch (e) {
        alert("ERROR reading JSON:\n\n" + e.message);
        return;
    }

    // ── 3. Get active comp ────────────────────────────────────────────────────
    var comp;
    try {
        comp = getActiveComp();
    } catch (e) {
        alert(e.message);
        return;
    }

    // ── 4. Ask user whether to clear previous captions ────────────────────────
    var existingCount = 0;
    for (var i = 1; i <= comp.layers.length; i++) {
        var n = comp.layers[i].name;
        if (n.indexOf("Cap_") === 0 || n === "WATERMARK") { existingCount++; }
    }

    if (existingCount > 0) {
        var clearChoice = confirm(
            existingCount + " existing AutoCaption layer(s) found.\n\n" +
            "Click OK to REMOVE them before adding new captions.\n" +
            "Click Cancel to ADD on top (may create duplicates)."
        );
        if (clearChoice) {
            app.beginUndoGroup("AutoCaption — Clear");
            var removed = clearExistingCaptions(comp);
            app.endUndoGroup();
            $.writeln("[AutoCaption] Removed " + removed + " existing layers.");
        }
    }

    // ── 5. Resolve font ───────────────────────────────────────────────────────
    var resolvedFont = resolveFont();
    $.writeln("[AutoCaption] Using font: " + resolvedFont);

    // ── 6. Create caption layers ──────────────────────────────────────────────
    var lines    = data.lines;
    var total    = lines.length;
    var created  = 0;
    var errors   = 0;

    app.beginUndoGroup("AutoCaption — Generate");

    for (var li = 0; li < total; li++) {
        try {
            createCaptionLine(comp, lines[li], li, resolvedFont);
            created++;
        } catch (e) {
            errors++;
            $.writeln("[AutoCaption] Error on line " + li + ": " + e.message);
        }
    }

    // ── 7. Watermark ──────────────────────────────────────────────────────────
    try {
        createWatermark(comp, resolvedFont);
    } catch (e) {
        $.writeln("[AutoCaption] Watermark error: " + e.message);
    }

    app.endUndoGroup();

    // ── 8. Summary ────────────────────────────────────────────────────────────
    var summary =
        "AutoCaption Complete!\n\n" +
        "Video     : " + data.video + "\n" +
        "Language  : " + (data.language || "auto") + "\n" +
        "FPS       : " + data.fps + "\n" +
        "Words     : " + data.total_words + "\n" +
        "Lines     : " + created + " / " + total + "\n" +
        "Font used : " + resolvedFont + "\n" +
        (errors > 0 ? "\nWARNING: " + errors + " line(s) had errors (see AE console)." : "") +
        "\n\nPress CTRL+Z to undo all changes.";

    alert(summary);
    $.writeln("[AutoCaption] Done. Created " + created + " layers.");
}


// ─────────────────────────────────────────────────────────────────────────────
//  RUN
// ─────────────────────────────────────────────────────────────────────────────
main();
