// =============================================================================
//  AutoCaption_UI.jsx  —  Dockable ScriptUI Panel for After Effects
//  ─────────────────────────────────────────────────────────────────────────────
//  Install as a DOCKABLE PANEL (not just a one-shot script):
//    Copy AutoCaption_UI.jsx to:
//      Windows: C:\Program Files\Adobe\Adobe After Effects <version>\Support Files\Scripts\ScriptUI Panels\
//      macOS:   /Applications/Adobe After Effects <version>/Scripts/ScriptUI Panels/
//
//    Then restart AE and open from:
//      Window → AutoCaption_UI.jsx
//
//  DEPENDENCIES:
//    AutoCaption_Style.jsx, AutoCaption_Animator.jsx, json2.js
//    must be in the SAME folder as this file.
//
//  Style Reference: Shivam Creations YT
//  Version: 1.0.0
// =============================================================================

#include "json2.js"
#include "AutoCaption_Style.jsx"
#include "AutoCaption_Animator.jsx"

(function AutoCaptionPanel(thisObj) {

    // ─────────────────────────────────────────────────────────────────────────
    //  BUILD UI
    // ─────────────────────────────────────────────────────────────────────────
    function buildUI(thisObj) {
        var panel = (thisObj instanceof Panel)
            ? thisObj
            : new Window("palette", "AutoCaption v1.0", undefined, { resizeable: true });

        panel.orientation = "column";
        panel.alignChildren = ["fill", "top"];
        panel.spacing = 8;
        panel.margins = 12;

        // ── Header ───────────────────────────────────────────────────────────
        var header = panel.add("statictext", undefined, "AutoCaption v1.0 — Shivam Style");
        header.alignment = ["center", "top"];

        panel.add("panel"); // divider

        // ── JSON File picker ─────────────────────────────────────────────────
        panel.add("statictext", undefined, "Step 1: Select word-timestamp JSON");
        var jsonRow = panel.add("group");
        jsonRow.orientation = "row";
        jsonRow.alignChildren = ["fill", "center"];

        var jsonPathEdit = jsonRow.add("edittext", undefined, "No file selected...");
        jsonPathEdit.preferredSize.width = 200;
        jsonPathEdit.enabled = false;

        var browseBtn = jsonRow.add("button", undefined, "Browse");
        browseBtn.preferredSize.width = 60;

        // ── Font settings ────────────────────────────────────────────────────
        panel.add("panel"); // divider
        panel.add("statictext", undefined, "Step 2: Style Settings");

        var fontRow = panel.add("group");
        fontRow.orientation = "row";
        fontRow.add("statictext", undefined, "Font:");
        var fontEdit = fontRow.add("edittext", undefined, STYLE.fontName);
        fontEdit.preferredSize.width = 170;

        var sizeRow = panel.add("group");
        sizeRow.orientation = "row";
        sizeRow.add("statictext", undefined, "Font Size (px):");
        var sizeEdit = sizeRow.add("edittext", undefined, String(STYLE.fontSize));
        sizeEdit.preferredSize.width = 60;

        var wplRow = panel.add("group");
        wplRow.orientation = "row";
        wplRow.add("statictext", undefined, "Words Per Line:");
        var wplEdit = wplRow.add("edittext", undefined, String(STYLE.wordsPerLine));
        wplEdit.preferredSize.width = 40;

        var pauseRow = panel.add("group");
        pauseRow.orientation = "row";
        pauseRow.add("statictext", undefined, "Pause Threshold (s):");
        var pauseEdit = pauseRow.add("edittext", undefined, String(STYLE.pauseThreshold));
        pauseEdit.preferredSize.width = 40;

        var posXRow = panel.add("group");
        posXRow.orientation = "row";
        posXRow.add("statictext", undefined, "Position X (0–1):");
        var posXEdit = posXRow.add("edittext", undefined, String(STYLE.posXNorm));
        posXEdit.preferredSize.width = 50;

        var posYRow = panel.add("group");
        posYRow.orientation = "row";
        posYRow.add("statictext", undefined, "Position Y (0–1):");
        var posYEdit = posYRow.add("edittext", undefined, String(STYLE.posYNorm));
        posYEdit.preferredSize.width = 50;

        // ── Watermark ────────────────────────────────────────────────────────
        panel.add("panel"); // divider
        var wmRow = panel.add("group");
        wmRow.orientation = "row";
        wmRow.add("statictext", undefined, "Watermark Text:");
        var wmEdit = wmRow.add("edittext", undefined, STYLE.watermarkText);
        wmEdit.preferredSize.width = 150;

        // Shadow toggle
        var shadowCb = panel.add("checkbox", undefined, "Drop Shadow");
        shadowCb.value = STYLE.shadowEnabled;

        // ── Action buttons ───────────────────────────────────────────────────
        panel.add("panel"); // divider
        panel.add("statictext", undefined, "Step 3: Generate");

        var genBtn = panel.add("button", undefined, "GENERATE CAPTIONS");
        genBtn.preferredSize.height = 36;

        var clearBtn = panel.add("button", undefined, "Clear Existing Captions");

        // ── Status ───────────────────────────────────────────────────────────
        var statusText = panel.add("statictext", undefined, "Ready.");
        statusText.alignment = ["center", "bottom"];

        // ─────────────────────────────────────────────────────────────────────
        //  EVENT HANDLERS
        // ─────────────────────────────────────────────────────────────────────
        var selectedFile = null;

        browseBtn.onClick = function () {
            var f = File.openDialog(
                "Select .words.json from transcribe.py",
                "JSON:*.words.json,*.json;All:*.*"
            );
            if (f && f.exists) {
                selectedFile = f;
                jsonPathEdit.text = f.name;
                statusText.text  = "File loaded: " + f.name;
            }
        };

        genBtn.onClick = function () {
            if (!selectedFile || !selectedFile.exists) {
                alert("Please browse and select a .words.json file first.");
                return;
            }

            var comp = app.project.activeItem;
            if (!comp || !(comp instanceof CompItem)) {
                alert("No active composition.\nDouble-click a comp in the Project panel first.");
                return;
            }

            // Apply UI overrides to STYLE
            STYLE.fontName        = fontEdit.text   || STYLE.fontName;
            STYLE.fontSize        = parseInt(sizeEdit.text)  || STYLE.fontSize;
            STYLE.wordsPerLine    = parseInt(wplEdit.text)   || STYLE.wordsPerLine;
            STYLE.pauseThreshold  = parseFloat(pauseEdit.text) || STYLE.pauseThreshold;
            STYLE.posXNorm        = parseFloat(posXEdit.text)  || STYLE.posXNorm;
            STYLE.posYNorm        = parseFloat(posYEdit.text)  || STYLE.posYNorm;
            STYLE.watermarkText   = wmEdit.text;
            STYLE.shadowEnabled   = shadowCb.value;

            statusText.text = "Working...";

            try {
                // Read & parse JSON
                selectedFile.encoding = "UTF-8";
                selectedFile.open("r");
                var content = selectedFile.read();
                selectedFile.close();
                var data = JSON.parse(content);

                if (!data.lines || data.lines.length === 0) {
                    throw new Error("No caption lines found in JSON.");
                }

                var resolvedFont = resolveFont();
                var lines = data.lines;
                var created = 0;

                app.beginUndoGroup("AutoCaption UI Generate");

                for (var li = 0; li < lines.length; li++) {
                    try {
                        createCaptionLine(comp, lines[li], li, resolvedFont);
                        created++;
                    } catch (lineErr) {
                        $.writeln("[AutoCaption UI] Line " + li + " error: " + lineErr.message);
                    }
                }

                try { createWatermark(comp, resolvedFont); } catch (e) {}

                app.endUndoGroup();

                statusText.text = "Done! " + created + " of " + lines.length + " lines created.";
                alert("Success!\n" + created + " caption lines added to: " + comp.name);

            } catch (e) {
                app.endUndoGroup();
                statusText.text = "ERROR — see AE console";
                alert("Error: " + e.message);
            }
        };

        clearBtn.onClick = function () {
            var comp = app.project.activeItem;
            if (!comp || !(comp instanceof CompItem)) {
                alert("No active composition.");
                return;
            }
            var count = 0;
            app.beginUndoGroup("AutoCaption Clear");
            for (var i = comp.layers.length; i >= 1; i--) {
                var n = comp.layers[i].name;
                if (n.indexOf("Cap_") === 0 || n === "WATERMARK") {
                    comp.layers[i].remove();
                    count++;
                }
            }
            app.endUndoGroup();
            statusText.text = "Cleared " + count + " caption layer(s).";
        };

        // ── Layout ────────────────────────────────────────────────────────────
        panel.layout.layout(true);
        panel.layout.resize();
        panel.onResizing = panel.onResize = function () { panel.layout.resize(); };

        return panel;
    }

    // ── Show panel ────────────────────────────────────────────────────────────
    var panel = buildUI(thisObj);
    if (panel instanceof Window) {
        panel.center();
        panel.show();
    } else {
        panel.layout.layout(true);
    }

})(this);
