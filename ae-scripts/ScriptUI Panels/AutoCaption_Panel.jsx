// =============================================================================
//  AutoCaption_Panel.jsx  v4.2  (2-Screen UI: Captions + Settings)
//  Dockable ScriptUI Panel for After Effects 2024+
// =============================================================================

(function AutoCaptionPanel(thisObj) {

var VERSION       = "4.2";
var PYTHON_EXE   = "C:\\Users\\Asus\\AppData\\Local\\Programs\\Python\\Python311\\python.exe";
var TRANSCRIBE_PY = "d:\\caption project\\tools\\transcribe.py";

// -----------------------------------------------------------------------------
//  ES3 HELPERS (ExtendScript has no String.trim, Array.indexOf, Array.isArray)
// -----------------------------------------------------------------------------
function isArr(v) {
    return Object.prototype.toString.apply(v) === "[object Array]";
}

function trimStr(s) {
    return String(s || "").replace(/^\s+|\s+$/g, "");
}

function arrContains(arr, val) {
    for (var i = 0; i < arr.length; i++) {
        if (arr[i] === val) { return true; }
    }
    return false;
}

function sanitizeFileKey(s) {
    return String(s || "clip").replace(/[^a-zA-Z0-9_\-]/g, "_").substring(0, 48);
}

function getWorkDir() {
    var base = new Folder(Folder.temp.fsName + "\\AutoCaptionCache");
    if (!base.exists) { base.create(); }
    return base.fsName;
}

// -----------------------------------------------------------------------------
//  JSON PARSER + STRINGIFIER (ES3 / ExtendScript safe, strips UTF-8 BOM)
// -----------------------------------------------------------------------------
var JSON_AC = (function () {
    function quote(s) {
        var str = String(s), out = "", i, ch, code, hex;
        for (i = 0; i < str.length; i++) {
            ch = str.charAt(i);
            code = str.charCodeAt(i);
            if      (ch === '"')  { out += '\\"'; }
            else if (ch === '\\') { out += '\\\\'; }
            else if (ch === '\b') { out += '\\b'; }
            else if (ch === '\t') { out += '\\t'; }
            else if (ch === '\n') { out += '\\n'; }
            else if (ch === '\f') { out += '\\f'; }
            else if (ch === '\r') { out += '\\r'; }
            else if (code < 32) {
                hex = code.toString(16);
                while (hex.length < 4) { hex = "0" + hex; }
                out += "\\u" + hex;
            } else {
                out += ch;
            }
        }
        return '"' + out + '"';
    }

    function stringify(val) {
        if (val === null || val === undefined) { return "null"; }
        var t = typeof val;
        if (t === "string")  { return quote(val); }
        if (t === "number")  { return isFinite(val) ? String(val) : "null"; }
        if (t === "boolean") { return val ? "true" : "false"; }
        var parts = [], i, k;
        if (isArr(val)) {
            for (i = 0; i < val.length; i++) { parts.push(stringify(val[i])); }
            return "[" + parts.join(",") + "]";
        }
        for (k in val) {
            if (Object.prototype.hasOwnProperty.call(val, k) && val[k] !== undefined && typeof val[k] !== "function") {
                parts.push(quote(k) + ":" + stringify(val[k]));
            }
        }
        return "{" + parts.join(",") + "}";
    }

    function parse(raw) {
        var src = String(raw || "");
        if (src.length > 0 && src.charCodeAt(0) === 0xFEFF) { src = src.substring(1); }
        var pos = 0;

        function ws() {
            while (pos < src.length) {
                var c = src.charCodeAt(pos);
                if (c === 32 || c === 9 || c === 10 || c === 13) { pos++; } else { break; }
            }
        }
        function parseVal() {
            ws();
            if (pos >= src.length) { throw new Error("Unexpected end of JSON"); }
            var c = src.charAt(pos);
            if (c === '"') { return parseStr(); }
            if (c === '[') { return parseArr(); }
            if (c === '{') { return parseObj(); }
            if (c === 't') { pos += 4; return true; }
            if (c === 'f') { pos += 5; return false; }
            if (c === 'n') { pos += 4; return null; }
            return parseNum();
        }
        function parseStr() {
            pos++;
            var out = "";
            while (pos < src.length) {
                var ch = src.charAt(pos);
                if (ch === '"') { pos++; return out; }
                if (ch === '\\') {
                    pos++;
                    var e = src.charAt(pos); pos++;
                    if      (e === '"')  { out += '"'; }
                    else if (e === '\\') { out += '\\'; }
                    else if (e === '/')  { out += '/'; }
                    else if (e === 'n')  { out += '\n'; }
                    else if (e === 'r')  { out += '\r'; }
                    else if (e === 't')  { out += '\t'; }
                    else if (e === 'b')  { out += '\b'; }
                    else if (e === 'f')  { out += '\f'; }
                    else if (e === 'u')  {
                        out += String.fromCharCode(parseInt(src.substring(pos, pos + 4), 16));
                        pos += 4;
                    } else { out += e; }
                } else {
                    out += ch;
                    pos++;
                }
            }
            return out;
        }
        function parseArr() {
            pos++;
            var a = [];
            ws();
            if (src.charAt(pos) === ']') { pos++; return a; }
            while (pos < src.length) {
                a.push(parseVal());
                ws();
                if (src.charAt(pos) === ',') { pos++; } else { break; }
            }
            if (src.charAt(pos) === ']') { pos++; }
            return a;
        }
        function parseObj() {
            pos++;
            var o = {};
            ws();
            if (src.charAt(pos) === '}') { pos++; return o; }
            while (pos < src.length) {
                ws();
                var k = parseStr();
                ws();
                if (src.charAt(pos) === ':') { pos++; }
                o[k] = parseVal();
                ws();
                if (src.charAt(pos) === ',') { pos++; } else { break; }
            }
            if (src.charAt(pos) === '}') { pos++; }
            return o;
        }
        function parseNum() {
            var s = pos;
            if (src.charAt(pos) === '-') { pos++; }
            while (pos < src.length && src.charAt(pos) >= '0' && src.charAt(pos) <= '9') { pos++; }
            if (src.charAt(pos) === '.') {
                pos++;
                while (pos < src.length && src.charAt(pos) >= '0' && src.charAt(pos) <= '9') { pos++; }
            }
            if (src.charAt(pos) === 'e' || src.charAt(pos) === 'E') {
                pos++;
                if (src.charAt(pos) === '+' || src.charAt(pos) === '-') { pos++; }
                while (pos < src.length && src.charAt(pos) >= '0' && src.charAt(pos) <= '9') { pos++; }
            }
            return parseFloat(src.substring(s, pos));
        }
        return parseVal();
    }

    return { parse: parse, stringify: stringify };
}());

// -----------------------------------------------------------------------------
//  STYLE TEMPLATES
// -----------------------------------------------------------------------------
var PALETTE = [
    [1.000, 0.843, 0.000], // Yellow
    [1.000, 1.000, 1.000], // White
    [0.224, 1.000, 0.078], // Neon Green
    [0.000, 1.000, 1.000], // Cyan
    [1.000, 0.250, 0.250], // Red
    [1.000, 0.000, 1.000], // Magenta
    [1.000, 0.549, 0.000]  // Orange
];

var STYLE_KEYS = [
    "Shivam Style (Multi-Color)",
    "Karaoke Highlight",
    "Clean White Pop",
    "Bold Yellow Cut",
    "Minimal Subtitle",
    "Plain Text (No Style)"
];

var WORD_DISPLAY_MODES = [
    { label: "Reveal Word-by-Word",    id: "word_reveal" },
    { label: "Karaoke Word Highlight", id: "karaoke"     },
    { label: "Single Word (1 Word)",   id: "single_word" },
    { label: "Show Whole Line",        id: "full_line"   }
];

var STYLES = {
    "Shivam Style (Multi-Color)": {
        desc: "Word-by-word reveal, random multi-color words, steady scale (no pop), ALL CAPS, shadow.",
        fontCandidates: ["Montserrat-ExtraBold", "Anton-Regular", "Impact", "Arial-BoldMT"],
        size: 85, posY: 0.78, wpl: 4, maxChars: 24, pause: 0.4,
        wordMode: "word_reveal", multiColor: true, popF: 0, popS: 100,
        caps: true, shadow: true, stroke: false,
        baseColor: [1, 1, 1], hiColor: [1, 0.84, 0], plain: false
    },
    "Karaoke Highlight": {
        desc: "Full line white, spoken word highlights bright yellow with subtle pop.",
        fontCandidates: ["Montserrat-ExtraBold", "Poppins-Bold", "Arial-BoldMT", "Impact"],
        size: 90, posY: 0.78, wpl: 5, maxChars: 28, pause: 0.4,
        wordMode: "karaoke", multiColor: false, popF: 3, popS: 112,
        caps: true, shadow: true, stroke: false,
        baseColor: [1, 1, 1], hiColor: [1, 0.84, 0], plain: false
    },
    "Clean White Pop": {
        desc: "Crisp white ALL CAPS words popping in word-by-word with drop shadow.",
        fontCandidates: ["Montserrat-Bold", "Roboto-Bold", "Arial-BoldMT", "Impact"],
        size: 90, posY: 0.78, wpl: 5, maxChars: 28, pause: 0.4,
        wordMode: "word_reveal", multiColor: false, popF: 3, popS: 115,
        caps: true, shadow: true, stroke: false,
        baseColor: [1, 1, 1], hiColor: [1, 1, 1], plain: false
    },
    "Bold Yellow Cut": {
        desc: "Alternating yellow/white bold lines, instant cue cut (no per-word animation).",
        fontCandidates: ["Anton-Regular", "Impact", "BebasNeue-Regular", "Arial-BoldMT"],
        size: 94, posY: 0.78, wpl: 5, maxChars: 28, pause: 0.45,
        wordMode: "full_line", multiColor: false, lineAlt: true, popF: 0, popS: 100,
        caps: true, shadow: true, stroke: false,
        baseColor: [1, 0.88, 0], hiColor: [1, 1, 1], plain: false
    },
    "Minimal Subtitle": {
        desc: "Clean sentence-case lower-third subtitle lines with soft shadow.",
        fontCandidates: ["Arial-BoldMT", "Roboto-Bold", "Helvetica-Bold", "SegoeUI-Semibold"],
        size: 68, posY: 0.86, wpl: 7, maxChars: 40, pause: 0.5,
        wordMode: "full_line", multiColor: false, popF: 0, popS: 100,
        caps: false, shadow: true, stroke: false,
        baseColor: [1, 1, 1], hiColor: [1, 1, 1], plain: false
    },
    "Plain Text (No Style)": {
        desc: "Raw AE text layers only - zero animations, zero shadow, zero styling.",
        fontCandidates: ["Arial-BoldMT", "ArialMT", "Impact"],
        size: 80, posY: 0.78, wpl: 6, maxChars: 36, pause: 0.5,
        wordMode: "full_line", multiColor: false, popF: 0, popS: 100,
        caps: false, shadow: false, stroke: false,
        baseColor: [1, 1, 1], hiColor: [1, 1, 1], plain: true
    }
};

var LANGUAGES = [
    { label: "Hinglish (Roman Hindi)", code: "hinglish" },
    { label: "Hindi (Devanagari)",     code: "hi"       },
    { label: "English",                code: "en"       },
    { label: "Auto Detect",            code: "auto"     }
];

// -----------------------------------------------------------------------------
//  FONT SYSTEM (handles AE 2024+ app.fonts.allFonts 2D FontObject[][] array)
// -----------------------------------------------------------------------------
var FALLBACK_FONT_NAMES = [
    "Montserrat-ExtraBold", "Montserrat-Bold", "Anton-Regular", "Impact",
    "BebasNeue-Regular", "Poppins-Bold", "Roboto-Black", "Arial-BoldMT", "ArialMT"
];

function extractFontEntry(fontObj) {
    if (!fontObj || typeof fontObj === "string") { return null; }
    var ps = "", fam = "", sty = "";
    try { if (typeof fontObj.postScriptName === "string") { ps  = fontObj.postScriptName; } } catch (e) {}
    try { if (typeof fontObj.familyName     === "string") { fam = fontObj.familyName;     } } catch (e) {}
    try { if (typeof fontObj.styleName      === "string") { sty = fontObj.styleName;      } } catch (e) {}
    if (!fam) { try { if (typeof fontObj.family === "string") { fam = fontObj.family; } } catch (e) {} }
    if (!sty) { try { if (typeof fontObj.style  === "string") { sty = fontObj.style;  } } catch (e) {} }
    if (!ps)  { try { if (typeof fontObj.name   === "string") { ps  = fontObj.name;   } } catch (e) {} }

    ps  = trimStr(ps);
    fam = trimStr(fam);
    sty = trimStr(sty);
    if (ps === "undefined" || ps === "null")   { ps = ""; }
    if (fam === "undefined" || fam === "null") { fam = ""; }
    if (sty === "undefined" || sty === "null") { sty = ""; }
    if (!ps && !fam) { return null; }

    var label = fam ? (sty ? (fam + " - " + sty) : fam) : ps;
    return { label: label, psName: ps || fam, fontObj: fontObj };
}

function loadSystemFonts() {
    var entries = [], seen = {};
    function pushEntry(entry) {
        if (!entry) { return; }
        var key = entry.label + "|" + entry.psName;
        if (!seen[key] && !seen[entry.psName]) {
            seen[key] = true;
            seen[entry.psName] = true;
            entries.push(entry);
        }
    }

    try {
        if (app.fonts && app.fonts.allFonts) {
            var all = app.fonts.allFonts;
            for (var i = 0; i < all.length; i++) {
                var item = all[i];
                if (!item) { continue; }
                // AE 2024+ groups fonts in family sub-arrays: FontObject[][]
                if (isArr(item) || (typeof item.length === "number" && typeof item !== "string" && !item.postScriptName)) {
                    for (var j = 0; j < item.length; j++) {
                        pushEntry(extractFontEntry(item[j]));
                    }
                } else {
                    pushEntry(extractFontEntry(item));
                }
            }
        }
    } catch (e) {}

    if (entries.length === 0) {
        for (var k = 0; k < FALLBACK_FONT_NAMES.length; k++) {
            pushEntry({ label: FALLBACK_FONT_NAMES[k], psName: FALLBACK_FONT_NAMES[k], fontObj: null });
        }
    }

    entries.sort(function (a, b) {
        var al = a.label.toLowerCase();
        var bl = b.label.toLowerCase();
        return al < bl ? -1 : (al > bl ? 1 : 0);
    });
    return entries;
}

function findBestFontIndex(entries, candidates) {
    if (!entries || entries.length === 0) { return 0; }
    var i, c, lowC;
    if (candidates) {
        // Exact PostScript match first
        for (c = 0; c < candidates.length; c++) {
            for (i = 0; i < entries.length; i++) {
                if (entries[i].psName === candidates[c]) { return i; }
            }
        }
        // Loose match (handles spaces vs hyphens like Montserrat ExtraBold)
        for (c = 0; c < candidates.length; c++) {
            lowC = candidates[c].toLowerCase().replace(/[\s\-_]/g, "");
            for (i = 0; i < entries.length; i++) {
                var lowL = entries[i].label.toLowerCase().replace(/[\s\-_]/g, "");
                var lowP = entries[i].psName.toLowerCase().replace(/[\s\-_]/g, "");
                if (lowP.indexOf(lowC) !== -1 || lowL.indexOf(lowC) !== -1) { return i; }
            }
        }
    }
    return 0;
}

// -----------------------------------------------------------------------------
//  USER SETTINGS (Persistent defaults for font, size, karaoke highlight color)
// -----------------------------------------------------------------------------
var KARAOKE_COLOR_PRESETS = [
    { label: "Gold Yellow (#FFD700)", hex: "#FFD700" },
    { label: "Cyan (#00FFFF)",        hex: "#00FFFF" },
    { label: "Neon Green (#39FF14)",  hex: "#39FF14" },
    { label: "Orange (#FF8C00)",      hex: "#FF8C00" },
    { label: "Magenta (#FF00FF)",     hex: "#FF00FF" },
    { label: "Red (#FF3333)",         hex: "#FF3333" },
    { label: "White (#FFFFFF)",       hex: "#FFFFFF" },
    { label: "Custom Hex",            hex: ""        }
];

function getDefaultUserSettings() {
    return {
        defaultFontPs:  "",
        defaultSize:    85,
        karaokeHex:     "#FFD700"
    };
}

function normalizeHexColor(hex, fallback) {
    var clean = trimStr(hex).replace(/^#/, "").toUpperCase();
    if (/^[0-9A-F]{6}$/.test(clean)) { return "#" + clean; }
    return fallback || "#FFD700";
}

function hexToRgbNorm(hex) {
    var h = normalizeHexColor(hex, "#FFD700").substring(1);
    return [
        parseInt(h.substring(0, 2), 16) / 255,
        parseInt(h.substring(2, 4), 16) / 255,
        parseInt(h.substring(4, 6), 16) / 255
    ];
}

function intColorToHex(colorInt) {
    var hex = (colorInt & 0xFFFFFF).toString(16).toUpperCase();
    while (hex.length < 6) { hex = "0" + hex; }
    return "#" + hex;
}

function getSettingsFile() {
    var dir = new Folder(Folder.userData.fsName + "\\AutoCaption");
    if (!dir.exists) { try { dir.create(); } catch (e) {} }
    return new File(dir.fsName + "\\settings.json");
}

function loadUserSettings() {
    var def = getDefaultUserSettings();
    try {
        var f = getSettingsFile();
        if (f.exists && f.open("r")) {
            var raw = f.read();
            f.close();
            var parsed = JSON_AC.parse(raw);
            if (parsed) {
                if (typeof parsed.defaultFontPs === "string") { def.defaultFontPs = trimStr(parsed.defaultFontPs); }
                if (!isNaN(Number(parsed.defaultSize)) && Number(parsed.defaultSize) >= 0) {
                    def.defaultSize = Number(parsed.defaultSize);
                }
                if (typeof parsed.karaokeHex === "string") {
                    def.karaokeHex = normalizeHexColor(parsed.karaokeHex, "#FFD700");
                }
            }
        }
    } catch (e) {}
    return def;
}

function saveUserSettings(settingsObj) {
    try {
        var f = getSettingsFile();
        f.encoding = "UTF-8";
        if (f.open("w")) {
            f.write(JSON_AC.stringify(settingsObj));
            f.close();
            return true;
        }
    } catch (e) {}
    return false;
}

// -----------------------------------------------------------------------------
//  AUDIO RESOLUTION & AE EXPORT (Pre-Comps, Footage Layers, Entire Comp)
// -----------------------------------------------------------------------------
var MEDIA_EXT_RE = /\.(mp4|mov|avi|mkv|mxf|wmv|m4v|flv|webm|wav|mp3|m4a|aac|flac|ogg|aif|aiff)$/i;

function layerHasActiveAudio(lyr) {
    try { return Boolean(lyr && lyr.hasAudio && lyr.audioEnabled); } catch (e) { return false; }
}

function findDirectFootageMedia(lyr) {
    try {
        if (lyr instanceof AVLayer && lyr.source && !(lyr.source instanceof CompItem) && lyr.source.file) {
            var fp = lyr.source.file.fsName;
            if (MEDIA_EXT_RE.test(fp) && new File(fp).exists) {
                return fp;
            }
        }
    } catch (e) {}
    return "";
}

function findNestedCompMedia(comp, timeOffsetAcc) {
    var offset = timeOffsetAcc || 0;
    for (var i = 1; i <= comp.layers.length; i++) {
        try {
            var lyr = comp.layers[i];
            if (!layerHasActiveAudio(lyr)) { continue; }
            var direct = findDirectFootageMedia(lyr);
            if (direct) {
                return { path: direct, layer: lyr, offset: offset };
            }
            if (lyr.source instanceof CompItem) {
                var inner = findNestedCompMedia(lyr.source, offset + lyr.startTime);
                if (inner) { return inner; }
            }
        } catch (e) {}
    }
    return null;
}

function findAudioOutputTemplate(om) {
    var tpls = [];
    try { tpls = om.templates; } catch (e) { return ""; }
    var preferred = ["Wavform", "WAV", "AIFF 48kHz", "AIFF"];
    var i, p;
    for (p = 0; p < preferred.length; p++) {
        for (i = 0; i < tpls.length; i++) {
            if (tpls[i] === preferred[p]) { return tpls[i]; }
        }
    }
    for (i = 0; i < tpls.length; i++) {
        if (/wav|aiff|audio/i.test(tpls[i])) { return tpls[i]; }
    }
    return "";
}

function exportCompAudioWav(comp, targetLayer, startTime, endTime, outWavPath) {
    var rq = app.project.renderQueue;
    var prevRenderFlags = [];
    var prevSoloFlags = [];
    var prevWorkStart = comp.workAreaStart;
    var prevWorkDur = comp.workAreaDuration;
    var rqItem = null;
    var soloApplied = false;
    var dur = Math.max(0.1, endTime - startTime);

    try {
        for (var q = 1; q <= rq.numItems; q++) {
            var item = rq.item(q);
            prevRenderFlags.push(item.render);
            if (item.status === RQItemStatus.QUEUED) { item.render = false; }
        }

        if (targetLayer && layerHasActiveAudio(targetLayer)) {
            for (var l = 1; l <= comp.layers.length; l++) {
                var lyr = comp.layers[l];
                prevSoloFlags.push(lyr.solo);
                try { if (!lyr.locked) { lyr.solo = (lyr === targetLayer); } } catch (e) {}
            }
            soloApplied = true;
        }

        comp.workAreaStart = Math.max(0, startTime);
        comp.workAreaDuration = Math.min(dur, comp.duration - comp.workAreaStart);

        rqItem = rq.items.add(comp);
        try { rqItem.setSettings({ "Time Span": "Work Area Only" }); } catch (e) {}
        try {
            rqItem.timeSpanStart = comp.workAreaStart;
            rqItem.timeSpanDuration = comp.workAreaDuration;
        } catch (e) {}

        var om = rqItem.outputModule(1);
        var tplName = findAudioOutputTemplate(om);
        if (!tplName) {
            return { ok: false, err: "No WAV/AIFF Output Module template found in AE." };
        }
        om.applyTemplate(tplName);

        var ext = /aif/i.test(tplName) ? ".aif" : ".wav";
        var finalPath = outWavPath.replace(/\.[^\.]+$/, ext);
        var outFile = new File(finalPath);
        if (outFile.exists) { try { outFile.remove(); } catch (e) {} }
        om.file = outFile;

        rq.render();

        if (!outFile.exists || outFile.length < 100) {
            return { ok: false, err: "AE audio export produced an empty file." };
        }
        return { ok: true, path: outFile.fsName };
    } catch (e) {
        return { ok: false, err: "Audio export error: " + e.message };
    } finally {
        if (rqItem) { try { rqItem.remove(); } catch (e) {} }
        if (soloApplied) {
            for (var l2 = 1; l2 <= comp.layers.length && l2 <= prevSoloFlags.length; l2++) {
                try { if (!comp.layers[l2].locked) { comp.layers[l2].solo = prevSoloFlags[l2 - 1]; } } catch (e) {}
            }
        }
        try {
            comp.workAreaStart = prevWorkStart;
            comp.workAreaDuration = prevWorkDur;
        } catch (e) {}
        for (var q2 = 1; q2 <= rq.numItems && q2 <= prevRenderFlags.length; q2++) {
            try {
                if (rq.item(q2).status === RQItemStatus.QUEUED) { rq.item(q2).render = prevRenderFlags[q2 - 1]; }
            } catch (e) {}
        }
    }
}

function resolveAudioJobInput(comp, targetLayer, workDir) {
    var tlStart = 0;
    var tlEnd = comp.duration;
    if (targetLayer) {
        tlStart = Math.max(0, targetLayer.inPoint);
        tlEnd   = Math.min(comp.duration, targetLayer.outPoint);
        if (tlEnd <= tlStart) { tlStart = 0; tlEnd = comp.duration; }
    }

    // Tier A: Direct un-stretched, un-remapped AV footage layer
    if (targetLayer && layerHasActiveAudio(targetLayer)) {
        var directPath = findDirectFootageMedia(targetLayer);
        var unstretched = false;
        try { unstretched = (Math.abs(targetLayer.stretch - 100) < 0.05) && !targetLayer.timeRemapEnabled; } catch (e) {}
        if (directPath && unstretched) {
            var trimStart = Math.max(0, tlStart - targetLayer.startTime);
            var trimDur   = Math.max(0.1, tlEnd - tlStart);
            return { ok: true, inputPath: directPath, trimStart: trimStart, trimDur: trimDur, offset: tlStart, modeLabel: "Direct layer media" };
        }
    }

    // Tier B: Universal AE WAV audio render (handles Pre-Comps, nested edits, Comp Mix)
    var wavPath = workDir + "\\ac_audio_" + sanitizeFileKey(comp.name) + ".wav";
    var exported = exportCompAudioWav(comp, targetLayer, tlStart, tlEnd, wavPath);
    if (exported.ok) {
        return { ok: true, inputPath: exported.path, trimStart: 0, trimDur: 0, offset: tlStart, modeLabel: "AE Comp/Layer Audio" };
    }

    // Tier C: Recursive footage fallback inside nested pre-comp
    var nestedComp = (targetLayer && targetLayer.source instanceof CompItem) ? targetLayer.source : comp;
    var nested = findNestedCompMedia(nestedComp, targetLayer ? targetLayer.startTime : 0);
    if (nested) {
        var nTrimStart = Math.max(0, tlStart - nested.offset);
        var nTrimDur   = Math.max(0.1, tlEnd - tlStart);
        return { ok: true, inputPath: nested.path, trimStart: nTrimStart, trimDur: nTrimDur, offset: tlStart, modeLabel: "Nested footage fallback" };
    }

    return { ok: false, err: exported.err || "No audio source found in selected comp/layer." };
}

// -----------------------------------------------------------------------------
//  WORDS ENGINE (normalization, casing, per-word color & timing animators)
// -----------------------------------------------------------------------------
function prepareWords(rawWords, wordOpts) {
    var out = [];
    var lastIdx = -1;
    for (var i = 0; i < rawWords.length; i++) {
        var w = rawWords[i];
        if (!w || w.word === undefined || w.word === null) { continue; }
        var txt = trimStr(w.word);
        if (!txt) { continue; }
        if (wordOpts.caps) { txt = txt.toUpperCase(); }

        var colRgb = (isArr(w.color_rgb) && w.color_rgb.length === 3) ? w.color_rgb : null;
        if (!colRgb) {
            var pick = (i + 1) % PALETTE.length;
            if (pick === lastIdx) { pick = (pick + 1) % PALETTE.length; }
            colRgb = PALETTE[pick];
            lastIdx = pick;
        }
        var t0 = Number(w.start);
        var t1 = Math.max(t0 + 0.05, Number(w.end));
        out.push({ word: txt, start: t0, end: t1, color_rgb: colRgb });
    }
    return out;
}

// -----------------------------------------------------------------------------
//  LINES ENGINE (single-word split vs multi-word phrase grouping)
// -----------------------------------------------------------------------------
function groupLines(words, lineOpts, singleWordMode) {
    var lines = [];
    if (singleWordMode) {
        for (var s = 0; s < words.length; s++) {
            var sw = words[s];
            var endT = sw.end + 0.08;
            if (s + 1 < words.length && endT > words[s + 1].start) {
                endT = Math.max(sw.start + 0.05, words[s + 1].start - 0.01);
            }
            lines.push({ words: [sw], start: sw.start, end: endT });
        }
        return lines;
    }

    var cur = [], ls = 0, curChars = 0;
    var maxW = Math.max(1, lineOpts.wpl || 4);
    var maxC = Math.max(8, lineOpts.maxChars || 24);
    var gapLim = isNaN(lineOpts.pause) ? 0.4 : lineOpts.pause;

    for (var i = 0; i < words.length; i++) {
        var w = words[i];
        if (cur.length === 0) { ls = w.start; curChars = 0; }
        cur.push(w);
        curChars += (cur.length > 1 ? 1 : 0) + w.word.length;

        var nextLen = (i + 1 < words.length) ? words[i + 1].word.length : 0;
        var nextGap = (i + 1 < words.length) ? (words[i + 1].start - w.end) : 999;
        var wouldOverflow = (nextLen > 0) && (cur.length >= 2) && (curChars + 1 + nextLen > maxC);

        if (cur.length >= maxW || nextGap > gapLim || wouldOverflow) {
            lines.push({ words: cur.slice(), start: ls, end: w.end + 0.12 });
            cur = [];
            curChars = 0;
        }
    }
    if (cur.length > 0) {
        lines.push({ words: cur, start: cur[0].start, end: cur[cur.length - 1].end + 0.15 });
    }
    for (var j = 0; j < lines.length - 1; j++) {
        if (lines[j].end > lines[j + 1].start) {
            lines[j].end = Math.max(lines[j].start + 0.05, lines[j + 1].start - 0.01);
        }
    }
    return lines;
}

function setWordAnchorGrouping(layer) {
    try {
        var moreOpts = layer.property("ADBE Text Properties").property("ADBE Text More Options");
        if (moreOpts) {
            moreOpts.property("ADBE Text Anchor Point Option").setValue(2); // 2 = Word
        }
    } catch (e) {}
}

function setEasyEase(prop, keyIdx) {
    try {
        var e = new KeyframeEase(0, 66);
        var val = prop.keyValue(keyIdx);
        var easeArr = [e];
        if (isArr(val)) {
            easeArr = [];
            for (var k = 0; k < val.length; k++) { easeArr.push(e); }
        }
        prop.setTemporalEaseAtKey(keyIdx, easeArr, easeArr);
    } catch (err) {}
}

function addIndexSelector(animator, charStart, charEnd) {
    var sel = animator.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
    var adv = sel.property("ADBE Text Range Advanced");
    try { adv.property("ADBE Text Based On").setValue(1); } catch (e) {}   // 1 = Characters (incl spaces)
    adv.property("ADBE Text Range Units").setValue(2);                      // 2 = Index
    sel.property("ADBE Text Index Start").setValue(charStart);
    sel.property("ADBE Text Index End").setValue(charEnd);
    return sel;
}

function addWordColorAnimators(anims, lineWords) {
    var charPos = 0;
    for (var wi = 0; wi < lineWords.length; wi++) {
        var w = lineWords[wi];
        var c0 = charPos;
        var c1 = charPos + w.word.length;
        var ca = anims.addProperty("ADBE Text Animator");
        ca.name = "Clr_" + wi;
        addIndexSelector(ca, c0, c1);
        ca.property("ADBE Text Animator Properties").addProperty("ADBE Text Fill Color").setValue(w.color_rgb);
        charPos = c1 + 1;
    }
}

function addKaraokeAnimator(anims, lineWords, wordOpts) {
    var ka = anims.addProperty("ADBE Text Animator");
    ka.name = "KaraokeHighlight";
    var kSel = addIndexSelector(ka, 0, lineWords[0].word.length);
    var kStart = kSel.property("ADBE Text Index Start");
    var kEnd   = kSel.property("ADBE Text Index End");

    var kaProps = ka.property("ADBE Text Animator Properties");
    kaProps.addProperty("ADBE Text Fill Color").setValue(wordOpts.hiColor);
    if (wordOpts.popF > 0 && wordOpts.popS !== 100) {
        kaProps.addProperty("ADBE Text Scale 3D").setValue([wordOpts.popS, wordOpts.popS, 100]);
    }

    var charPos = 0;
    for (var kw = 0; kw < lineWords.length; kw++) {
        var cStart = charPos;
        var cEnd   = charPos + lineWords[kw].word.length;
        kStart.setValueAtTime(lineWords[kw].start, cStart);
        kEnd.setValueAtTime(lineWords[kw].start, cEnd);
        try {
            kStart.setInterpolationTypeAtKey(kStart.numKeys, KeyframeInterpolationType.HOLD);
            kEnd.setInterpolationTypeAtKey(kEnd.numKeys, KeyframeInterpolationType.HOLD);
        } catch (e) {}
        charPos = cEnd + 1;
    }
}

function addWordRevealAnimators(anims, lineWords, wordOpts, layerInPoint, fps) {
    var needScale = (wordOpts.popF > 0 && wordOpts.popS !== 100);
    var charPos = 0;
    for (var wi = 0; wi < lineWords.length; wi++) {
        var w = lineWords[wi];
        var c0 = charPos;
        var c1 = charPos + w.word.length;

        if (needScale || wi > 0) {
            var ma = anims.addProperty("ADBE Text Animator");
            ma.name = needScale ? ("Pop_" + wi) : ("Rev_" + wi);
            addIndexSelector(ma, c0, c1);
            var maProps = ma.property("ADBE Text Animator Properties");

            if (wi > 0) {
                var opProp = maProps.addProperty("ADBE Text Opacity");
                var tHide = Math.max(layerInPoint, w.start - (1 / fps));
                if (tHide >= w.start) { tHide = w.start - 0.005; }
                opProp.setValueAtTime(tHide, 0);
                opProp.setValueAtTime(w.start, 100);
                try { opProp.setInterpolationTypeAtKey(1, KeyframeInterpolationType.HOLD); } catch (e) {}
            }

            if (needScale) {
                var scProp = maProps.addProperty("ADBE Text Scale 3D");
                var tPopEnd = w.start + (wordOpts.popF / fps);
                scProp.setValueAtTime(w.start, [wordOpts.popS, wordOpts.popS, 100]);
                scProp.setValueAtTime(tPopEnd, [100, 100, 100]);
                setEasyEase(scProp, 1);
                setEasyEase(scProp, 2);
            }
        }
        charPos = c1 + 1;
    }
}

function applyWordAnimators(layer, lineWords, wordOpts, fps) {
    var anims = layer.property("ADBE Text Properties").property("ADBE Text Animators");
    setWordAnchorGrouping(layer);

    if (wordOpts.mode === "karaoke") {
        addKaraokeAnimator(anims, lineWords, wordOpts);
        return;
    }
    if (wordOpts.multiColor && lineWords.length > 1) {
        addWordColorAnimators(anims, lineWords);
    }
    if (wordOpts.mode === "word_reveal") {
        addWordRevealAnimators(anims, lineWords, wordOpts, layer.inPoint, fps);
    }
}

function createCaptionLayer(comp, ld, style, idx, anchorTarget, prevLayer, cacheKey) {
    var fps = comp.frameRate || 30;
    var inF = Math.round(ld.start * fps);
    var outF = Math.round(ld.end * fps);
    if (outF <= inF) { outF = inF + 2; }

    var txtParts = [];
    for (var wi = 0; wi < ld.words.length; wi++) {
        txtParts.push(ld.words[wi].word);
    }
    var txt = txtParts.join(" ");

    var layer = comp.layers.addText(txt);
    var numStr = (idx + 1) < 10 ? ("0" + (idx + 1)) : String(idx + 1);
    layer.name = "ACAP_" + numStr + "_" + txt.substring(0, 18);
    layer.label = 11;
    try { if (cacheKey) { layer.comment = "ACAP_KEY:" + cacheKey; } } catch (e) {}
    layer.inPoint = inF / fps;
    layer.outPoint = outF / fps;

    // Place ABOVE selected comp layer in timeline stack
    try {
        if (anchorTarget) {
            layer.moveBefore(anchorTarget);
        } else if (prevLayer) {
            layer.moveAfter(prevLayer);
        }
    } catch (e) {}

    // Position
    var tf = layer.property("ADBE Transform Group");
    try { tf.property("ADBE Position").setValue([comp.width * 0.5, comp.height * style.line.posY]); } catch (e) {}

    // Optional single-word pop via Transform Scale when in 1-word mode
    if (!style.plain && style.word.mode === "single_word" && style.word.popF > 0 && style.word.popS !== 100) {
        try {
            var lScale = tf.property("ADBE Scale");
            lScale.setValueAtTime(layer.inPoint, [style.word.popS, style.word.popS]);
            lScale.setValueAtTime(layer.inPoint + (style.word.popF / fps), [100, 100]);
            setEasyEase(lScale, 1);
            setEasyEase(lScale, 2);
        } catch (e) {}
    }

    // Text Document styling
    var tdProp = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var doc = tdProp.value;
    if (style.fontEntry) {
        try { if (style.fontEntry.fontObj) { doc.fontObject = style.fontEntry.fontObj; } } catch (e) {}
        try { if (style.fontEntry.psName)  { doc.font = style.fontEntry.psName; } } catch (e) {}
    }
    try { doc.fontSize = style.line.size; } catch (e) {}
    try { doc.justification = ParagraphJustification.CENTER_JUSTIFY; } catch (e) {}

    if (!style.plain) {
        doc.applyFill = true;
        if (style.word.mode === "single_word" && style.word.multiColor) {
            doc.fillColor = ld.words[0].color_rgb;
        } else if (style.word.lineAlt) {
            doc.fillColor = (idx % 2 === 0) ? style.word.baseColor : style.word.hiColor;
        } else {
            doc.fillColor = style.word.baseColor;
        }
        if (style.stroke) {
            try { doc.applyStroke = true; doc.strokeColor = [0, 0, 0]; doc.strokeWidth = 3; } catch (e) {}
        }
    }
    tdProp.setValue(doc);

    if (style.plain) {
        return layer;
    }

    if (style.line.shadow) {
        try {
            var ds = layer.property("ADBE Effect Parade").addProperty("ADBE Drop Shadow");
            ds.property("ADBE Drop Shadow-0001").setValue([0, 0, 0, 1]);
            ds.property("ADBE Drop Shadow-0002").setValue(200);
            ds.property("ADBE Drop Shadow-0003").setValue(135);
            ds.property("ADBE Drop Shadow-0004").setValue(5);
            ds.property("ADBE Drop Shadow-0005").setValue(12);
        } catch (e) {}
    }

    if (style.word.mode !== "single_word") {
        applyWordAnimators(layer, ld.words, style.word, fps);
    }

    return layer;
}

function generateCaptionLayers(comp, targetLayer, rawWords, style, cacheKey, onProgress) {
    var words = prepareWords(rawWords, style.word);
    var lines = groupLines(words, style.line, style.word.mode === "single_word");
    var total = lines.length;
    var prevLayer = null;

    app.beginUndoGroup("AutoCaption Generate");
    try {
        clearACAPLayers(comp, cacheKey);
        for (var i = 0; i < total; i++) {
            if (onProgress) { onProgress(i + 1, total); }
            prevLayer = createCaptionLayer(comp, lines[i], style, i, targetLayer, prevLayer, cacheKey);
            if (i % 6 === 0) { try { $.sleep(0); } catch (e) {} }
        }
    } finally {
        app.endUndoGroup();
    }
    return total;
}

function clearACAPLayers(comp, onlyCacheKey) {
    var removed = 0;
    var tag = onlyCacheKey ? ("ACAP_KEY:" + onlyCacheKey) : "";
    app.beginUndoGroup("AutoCaption Clear");
    try {
        for (var i = comp.layers.length; i >= 1; i--) {
            try {
                var lyr = comp.layers[i];
                if (lyr.name.indexOf("ACAP_") !== 0) { continue; }
                if (onlyCacheKey && trimStr(lyr.comment) !== tag) { continue; }
                lyr.remove();
                removed++;
            } catch (e) {}
        }
    } finally {
        app.endUndoGroup();
    }
    return removed;
}

// -----------------------------------------------------------------------------
//  ASYNC BACKGROUND RUNNER (VBS + scheduleTask — never freezes AE!)
// -----------------------------------------------------------------------------
function stopActiveBackgroundTask() {
    if ($.global.__AC_TaskId !== undefined && $.global.__AC_TaskId !== null) {
        try { app.cancelTask($.global.__AC_TaskId); } catch (e) {}
        $.global.__AC_TaskId = null;
    }
}

function launchAsyncTranscription(jobObj, callbacks) {
    stopActiveBackgroundTask();

    var workDir = getWorkDir();
    var jobPath  = workDir + "\\ac_job.json";
    var progPath = workDir + "\\ac_prog.json";
    var donePath = workDir + "\\ac_done.flag";
    var logPath  = workDir + "\\ac_run.log";
    var batPath  = workDir + "\\ac_run.bat";
    var vbsPath  = workDir + "\\ac_run.vbs";

    var filesToClear = [progPath, donePath, logPath];
    for (var fci = 0; fci < filesToClear.length; fci++) {
        var oldF = new File(filesToClear[fci]);
        if (oldF.exists) { try { oldF.remove(); } catch (e) {} }
    }

    jobObj.progress_file = progPath;

    var jf = new File(jobPath);
    jf.encoding = "UTF-8";
    jf.open("w");
    jf.write(JSON_AC.stringify(jobObj));
    jf.close();

    // Write ASCII batch script (no UTF-8 BOM — cmd.exe chokes on BOM!)
    var batLines = [
        "@echo off",
        '"' + PYTHON_EXE + '" "' + TRANSCRIBE_PY + '" --job "' + jobPath + '" > "' + logPath + '" 2>&1',
        "if %ERRORLEVEL%==0 (",
        '  echo OK>"' + donePath + '"',
        ") else (",
        '  echo ERR>"' + donePath + '"',
        ")"
    ];
    var bf = new File(batPath);
    bf.encoding = "ASCII";
    bf.open("w");
    bf.write(batLines.join("\r\n") + "\r\n");
    bf.close();

    // Launch via hidden WScript.Shell (window style 0, async False -> instant return)
    var vf = new File(vbsPath);
    vf.encoding = "ASCII";
    vf.open("w");
    vf.write('CreateObject("WScript.Shell").Run Chr(34) & "' + batPath + '" & Chr(34), 0, False\r\n');
    vf.close();

    $.global.__AC_ActiveJob = {
        progPath: progPath,
        donePath: donePath,
        logPath:  logPath,
        outPath:  jobObj.output,
        onProgress: callbacks.onProgress,
        onComplete: callbacks.onComplete,
        onError:    callbacks.onError,
        ticks: 0
    };

    $.global.__AC_OnTick = function () {
        var st = $.global.__AC_ActiveJob;
        if (!st) { stopActiveBackgroundTask(); return; }
        st.ticks++;

        // Update progress bar from progress JSON
        try {
            var pf = new File(st.progPath);
            if (pf.exists && pf.open("r")) {
                var ptxt = pf.read();
                pf.close();
                if (ptxt) {
                    var pd = JSON_AC.parse(ptxt);
                    if (pd && st.onProgress) { st.onProgress(pd.pct || 0, pd.msg || "Processing..."); }
                }
            }
        } catch (e) {}

        // Check completion flag
        var df = new File(st.donePath);
        if (!df.exists) { return; }

        stopActiveBackgroundTask();
        var flagText = "";
        try {
            if (df.open("r")) { flagText = trimStr(df.read()); df.close(); }
        } catch (e) {}

        var logTail = "";
        try {
            var lf = new File(st.logPath);
            if (lf.exists && lf.open("r")) { logTail = lf.read(); lf.close(); }
        } catch (e) {}

        if (flagText.indexOf("OK") === 0) {
            var outF = new File(st.outPath);
            if (outF.exists) {
                try {
                    outF.encoding = "UTF-8";
                    outF.open("r");
                    var rawJson = outF.read();
                    outF.close();
                    var parsed = JSON_AC.parse(rawJson);
                    var words = (parsed && parsed.words) ? parsed.words : [];
                    if (words.length > 0) {
                        st.onComplete(words, logTail);
                        return;
                    }
                } catch (parseErr) {
                    st.onError("Failed to read output: " + parseErr.message, logTail);
                    return;
                }
            }
        }

        st.onError("Transcription failed. Check log details.", logTail);
    };

    try {
        system.callSystem('cmd.exe /c wscript.exe //B //Nologo "' + vbsPath + '"');
    } catch (e) {
        if (callbacks.onError) { callbacks.onError("Failed to start Python runner: " + e.message, ""); }
        return;
    }

    $.global.__AC_TaskId = app.scheduleTask("__AC_OnTick()", 350, true);
}

// -----------------------------------------------------------------------------
//  UI PANEL (CaptionPro-style clean layout)
// -----------------------------------------------------------------------------
function buildUI(root) {
    var isPanel = (root instanceof Panel);
    var w = isPanel ? root : new Window("palette", "AutoCaption v" + VERSION, undefined, { resizeable: true });
    w.orientation   = "column";
    w.alignChildren = ["fill", "top"];
    w.spacing = 4;
    w.margins = 7;

    var ST = {
        fonts: loadSystemFonts(),
        settings: loadUserSettings(),
        comps: [],        // Array of CompItem matching ddComp indices
        layers: [],       // Array of Layer (index 0 = null meaning Entire Comp)
        cachedWords: null,
        cachedKey: "",
        lastProjectItems: -1,
        busy: false
    };

    var fontLabels = [];
    for (var fi = 0; fi < ST.fonts.length; fi++) { fontLabels.push(ST.fonts[fi].label); }

    // ---- HEADER + NAVIGATION TABS ----
    var hdr = w.add("group");
    hdr.orientation = "row";
    hdr.alignment   = ["fill", "top"];
    hdr.alignChildren = ["left", "center"];
    hdr.spacing = 4;
    var lblTitle = hdr.add("statictext", undefined, "AUTO CAPTION  v" + VERSION);
    try { lblTitle.graphics.font = ScriptUI.newFont("dialog", "BOLD", 12); } catch (e) {}

    var navGroup = hdr.add("group");
    navGroup.orientation = "row";
    navGroup.alignment   = ["right", "center"];
    navGroup.spacing     = 3;
    var btnTabCaptions = navGroup.add("button", undefined, "Captions");
    btnTabCaptions.preferredSize.width = 64;
    var btnTabSettings = navGroup.add("button", undefined, "Settings");
    btnTabSettings.preferredSize.width = 62;

    // ---- STACKED SCREENS: CAPTIONS | SETTINGS ----
    var viewStack = w.add("group");
    viewStack.orientation   = "stack";
    viewStack.alignment     = ["fill", "fill"];
    viewStack.alignChildren = ["fill", "top"];

    var screenCaptions = viewStack.add("group");
    screenCaptions.orientation   = "column";
    screenCaptions.alignChildren = ["fill", "top"];
    screenCaptions.spacing       = 4;

    var screenSettings = viewStack.add("group");
    screenSettings.orientation   = "column";
    screenSettings.alignChildren = ["fill", "top"];
    screenSettings.spacing       = 6;
    screenSettings.visible       = false;

    // =========================================================================
    //  SCREEN 1: CAPTIONS GENERATOR
    // =========================================================================

    // ---- 1. SOURCE (COMP & LAYER) ----
    var pSource = screenCaptions.add("panel", undefined, "1. Target Comp & Layer");
    pSource.orientation   = "column";
    pSource.alignChildren = ["fill", "top"];
    pSource.spacing = 3;
    pSource.margins = [6, 9, 6, 6];

    var rowComp = pSource.add("group");
    rowComp.orientation = "row";
    rowComp.alignChildren = ["left", "center"];
    rowComp.add("statictext", undefined, "Comp:").preferredSize.width = 42;
    var ddComp = rowComp.add("dropdownlist", undefined, []);
    ddComp.alignment = ["fill", "center"];
    var btnSync = rowComp.add("button", undefined, "Sync");
    btnSync.preferredSize.width = 48;
    btnSync.helpTip = "Detect active composition and selected timeline layer";

    var rowLayer = pSource.add("group");
    rowLayer.orientation = "row";
    rowLayer.alignChildren = ["left", "center"];
    rowLayer.add("statictext", undefined, "Layer:").preferredSize.width = 42;
    var ddLayer = rowLayer.add("dropdownlist", undefined, []);
    ddLayer.alignment = ["fill", "center"];

    var lblSourceInfo = pSource.add("statictext", undefined, "Open a comp or select a layer, then click Sync.");
    try { lblSourceInfo.graphics.foregroundColor = lblSourceInfo.graphics.newPen(lblSourceInfo.graphics.PenType.SOLID_COLOR, [0.7, 0.7, 0.7], 1); } catch (e) {}

    var rowLang = pSource.add("group");
    rowLang.orientation = "row";
    rowLang.alignChildren = ["left", "center"];
    rowLang.spacing = 5;
    rowLang.add("statictext", undefined, "Language:");
    var langLabels = [];
    for (var li = 0; li < LANGUAGES.length; li++) { langLabels.push(LANGUAGES[li].label); }
    var ddLang = rowLang.add("dropdownlist", undefined, langLabels);
    ddLang.selection = 0; // Hinglish default
    ddLang.preferredSize.width = 128;

    rowLang.add("statictext", undefined, "Model:");
    var ddModel = rowLang.add("dropdownlist", undefined, ["tiny", "base", "small", "medium", "large-v3"]);
    ddModel.selection = 3; // medium offline CUDA default
    ddModel.preferredSize.width = 70;

    // ---- 2. STYLE, WORDS & LINES ----
    var pStyle = screenCaptions.add("panel", undefined, "2. Style & Typography");
    pStyle.orientation   = "column";
    pStyle.alignChildren = ["fill", "top"];
    pStyle.spacing = 3;
    pStyle.margins = [6, 9, 6, 6];

    var rowTpl = pStyle.add("group");
    rowTpl.orientation = "row";
    rowTpl.alignChildren = ["left", "center"];
    rowTpl.add("statictext", undefined, "Template:").preferredSize.width = 56;
    var ddTpl = rowTpl.add("dropdownlist", undefined, STYLE_KEYS);
    ddTpl.selection = 0;
    ddTpl.alignment = ["fill", "center"];

    var rowFont = pStyle.add("group");
    rowFont.orientation = "row";
    rowFont.alignChildren = ["left", "center"];
    rowFont.add("statictext", undefined, "Font:").preferredSize.width = 56;
    var ddFont = rowFont.add("dropdownlist", undefined, fontLabels);
    ddFont.alignment = ["fill", "center"];

    // Separate Words Options vs Lines Options
    var pWords = pStyle.add("panel", undefined, "Words Options");
    pWords.orientation   = "column";
    pWords.alignChildren = ["fill", "top"];
    pWords.spacing = 3;
    pWords.margins = [5, 8, 5, 4];

    var rowWMode = pWords.add("group");
    rowWMode.orientation = "row";
    rowWMode.alignChildren = ["left", "center"];
    rowWMode.add("statictext", undefined, "Mode:").preferredSize.width = 40;
    var wModeLabels = [];
    for (var wmi = 0; wmi < WORD_DISPLAY_MODES.length; wmi++) { wModeLabels.push(WORD_DISPLAY_MODES[wmi].label); }
    var ddWordMode = rowWMode.add("dropdownlist", undefined, wModeLabels);
    ddWordMode.selection = 0;
    ddWordMode.alignment = ["fill", "center"];

    var rowWProps = pWords.add("group");
    rowWProps.orientation = "row";
    rowWProps.alignChildren = ["left", "center"];
    rowWProps.spacing = 8;
    rowWProps.add("statictext", undefined, "Pop %:");
    var etPopScale = rowWProps.add("edittext", undefined, "100");
    etPopScale.preferredSize.width = 36;
    etPopScale.helpTip = "100 = steady scale (no pop), 115-125 = pop zoom";
    var chkMultiColor = rowWProps.add("checkbox", undefined, "Multi-Color");
    chkMultiColor.value = true;
    var chkCaps = rowWProps.add("checkbox", undefined, "ALL CAPS");
    chkCaps.value = true;

    var pLines = pStyle.add("panel", undefined, "Lines Options");
    pLines.orientation   = "column";
    pLines.alignChildren = ["fill", "top"];
    pLines.spacing = 3;
    pLines.margins = [5, 8, 5, 4];

    var rowL1 = pLines.add("group");
    rowL1.orientation = "row";
    rowL1.alignChildren = ["left", "center"];
    rowL1.spacing = 5;
    rowL1.add("statictext", undefined, "Wds:");
    var etWpl      = rowL1.add("edittext", undefined, "4");    etWpl.preferredSize.width = 30;
    rowL1.add("statictext", undefined, "Chars:");
    var etMaxChars = rowL1.add("edittext", undefined, "24");   etMaxChars.preferredSize.width = 34;
    rowL1.add("statictext", undefined, "Gap(s):");
    var etPause    = rowL1.add("edittext", undefined, "0.4");  etPause.preferredSize.width = 36;

    var rowL2 = pLines.add("group");
    rowL2.orientation = "row";
    rowL2.alignChildren = ["left", "center"];
    rowL2.spacing = 5;
    rowL2.add("statictext", undefined, "Size:");
    var etSize    = rowL2.add("edittext", undefined, "85");    etSize.preferredSize.width = 36;
    rowL2.add("statictext", undefined, "Pos Y:");
    var etPosY    = rowL2.add("edittext", undefined, "0.78");  etPosY.preferredSize.width = 38;
    var chkShadow = rowL2.add("checkbox", undefined, "Shadow"); chkShadow.value = true;
    var chkCache  = rowL2.add("checkbox", undefined, "Cache");  chkCache.value = true;
    chkCache.helpTip = "Reuse previous transcript for this comp/layer/language";

    // ---- 3. GENERATE + PROGRESS ----
    var pRun = screenCaptions.add("panel", undefined, "3. Generate");
    pRun.orientation   = "column";
    pRun.alignChildren = ["fill", "top"];
    pRun.spacing = 3;
    pRun.margins = [6, 9, 6, 6];

    var btnGenerate = pRun.add("button", undefined, "GENERATE CAPTIONS");
    btnGenerate.preferredSize.height = 32;

    var rowSecondary = pRun.add("group");
    rowSecondary.orientation = "row";
    rowSecondary.alignment   = ["fill", "top"];
    rowSecondary.spacing     = 4;
    var btnRestyle = rowSecondary.add("button", undefined, "Re-style");
    btnRestyle.helpTip = "Apply a new Template/Font instantly without re-transcribing";
    var btnClear   = rowSecondary.add("button", undefined, "Clear");
    var btnCancel  = rowSecondary.add("button", undefined, "Stop");
    btnCancel.enabled = false;
    var btnHelp    = rowSecondary.add("button", undefined, "?");
    btnHelp.preferredSize.width = 26;

    var lblStatus = pRun.add("statictext", undefined, "Ready.");
    lblStatus.alignment = ["fill", "top"];
    var pbar = pRun.add("progressbar", undefined, 0, 100);
    pbar.preferredSize.height = 7;

    var txLog = pRun.add("edittext", undefined, "", { multiline: true, readonly: true, scrollable: true });
    txLog.preferredSize.height = 40;

    // =========================================================================
    //  SCREEN 2: DEFAULT SETTINGS
    // =========================================================================
    var pDef = screenSettings.add("panel", undefined, "Default Caption Settings");
    pDef.orientation   = "column";
    pDef.alignChildren = ["fill", "top"];
    pDef.spacing = 8;
    pDef.margins = [8, 14, 8, 10];

    var rowDefFont = pDef.add("group");
    rowDefFont.orientation = "row";
    rowDefFont.alignChildren = ["left", "center"];
    rowDefFont.add("statictext", undefined, "Default Font:").preferredSize.width = 96;
    var defFontItems = ["[Use Template Font]"].concat(fontLabels);
    var ddDefFont = rowDefFont.add("dropdownlist", undefined, defFontItems);
    ddDefFont.alignment = ["fill", "center"];

    var rowDefSize = pDef.add("group");
    rowDefSize.orientation = "row";
    rowDefSize.alignChildren = ["left", "center"];
    rowDefSize.spacing = 6;
    rowDefSize.add("statictext", undefined, "Default Size:").preferredSize.width = 96;
    var etDefSize = rowDefSize.add("edittext", undefined, String(ST.settings.defaultSize));
    etDefSize.preferredSize.width = 55;
    rowDefSize.add("statictext", undefined, "(0 = use template size)");

    var rowDefKar = pDef.add("group");
    rowDefKar.orientation = "row";
    rowDefKar.alignChildren = ["left", "center"];
    rowDefKar.spacing = 6;
    rowDefKar.add("statictext", undefined, "Karaoke Color:").preferredSize.width = 96;
    var karLabels = [];
    for (var ki = 0; ki < KARAOKE_COLOR_PRESETS.length; ki++) { karLabels.push(KARAOKE_COLOR_PRESETS[ki].label); }
    var ddDefKaraoke = rowDefKar.add("dropdownlist", undefined, karLabels);
    ddDefKaraoke.alignment = ["fill", "center"];

    var rowDefHex = pDef.add("group");
    rowDefHex.orientation = "row";
    rowDefHex.alignChildren = ["left", "center"];
    rowDefHex.spacing = 6;
    rowDefHex.add("statictext", undefined, "Color Hex:").preferredSize.width = 96;
    var etDefKaraokeHex = rowDefHex.add("edittext", undefined, ST.settings.karaokeHex);
    etDefKaraokeHex.preferredSize.width = 72;
    var swatchPreview = rowDefHex.add("panel", undefined, "");
    swatchPreview.preferredSize = [26, 20];
    var btnPickColor = rowDefHex.add("button", undefined, "Pick...");
    btnPickColor.preferredSize.width = 52;

    var rowDefBtns = screenSettings.add("group");
    rowDefBtns.orientation = "row";
    rowDefBtns.alignment   = ["fill", "top"];
    rowDefBtns.spacing     = 6;
    var btnSaveSettings  = rowDefBtns.add("button", undefined, "Save Defaults");
    btnSaveSettings.preferredSize.height = 30;
    var btnResetSettings = rowDefBtns.add("button", undefined, "Reset");
    btnResetSettings.preferredSize.height = 30;
    var btnBackCaptions  = rowDefBtns.add("button", undefined, "Back");
    btnBackCaptions.preferredSize.height = 30;

    var lblSettingsStatus = screenSettings.add("statictext", undefined, "Settings apply across templates & are saved locally.");
    try { lblSettingsStatus.graphics.foregroundColor = lblSettingsStatus.graphics.newPen(lblSettingsStatus.graphics.PenType.SOLID_COLOR, [0.7, 0.7, 0.7], 1); } catch (e) {}

    // -------------------------------------------------------------------------
    //  UI HELPERS
    // -------------------------------------------------------------------------
    function safeLayout() {
        try { w.layout.layout(true); } catch (e) {}
    }

    function setStatus(msg, colorRgb) {
        lblStatus.text = msg;
        try {
            lblStatus.graphics.foregroundColor = lblStatus.graphics.newPen(
                lblStatus.graphics.PenType.SOLID_COLOR,
                colorRgb || [0.35, 0.95, 0.55],
                1
            );
        } catch (e) {}
    }

    function setBusy(isBusy) {
        ST.busy = isBusy;
        btnGenerate.enabled = !isBusy;
        btnRestyle.enabled  = !isBusy;
        btnSync.enabled     = !isBusy;
        btnClear.enabled    = !isBusy;
        btnCancel.enabled   = isBusy;
    }

    function getSelectedComp() {
        if (!ddComp.selection || ST.comps.length === 0) { return null; }
        return ST.comps[ddComp.selection.index] || null;
    }

    function getSelectedLayer() {
        if (!ddLayer.selection || ST.layers.length === 0) { return null; }
        return ST.layers[ddLayer.selection.index] || null; // null when [Entire Comp]
    }

    function updateSourceSummary() {
        var comp = getSelectedComp();
        if (!comp) {
            lblSourceInfo.text = "No composition found. Open an AE project first.";
            return;
        }
        var lyr = getSelectedLayer();
        if (!lyr) {
            lblSourceInfo.text = "Target: Top of \"" + comp.name + "\" | Audio: Full Comp (" + comp.duration.toFixed(1) + "s)";
            return;
        }
        var t0 = Math.max(0, lyr.inPoint).toFixed(1);
        var t1 = Math.min(comp.duration, lyr.outPoint).toFixed(1);
        var audioTag = layerHasActiveAudio(lyr) ? "Layer Audio" : "Comp Audio Mix";
        lblSourceInfo.text = "Above: \"" + lyr.name + "\" (" + t0 + "s-" + t1 + "s) | " + audioTag;
    }

    function populateLayers(comp, preferredLayer) {
        ddLayer.removeAll();
        ST.layers = [];
        if (!comp) {
            ddLayer.add("item", "(No active comp)");
            ddLayer.selection = 0;
            updateSourceSummary();
            return;
        }

        ddLayer.add("item", "[Entire Comp] (place at top)");
        ST.layers.push(null);

        var targetIdx = 0;
        var selectedTimelineLayer = null;
        try {
            if (preferredLayer) { selectedTimelineLayer = preferredLayer; }
            else if (comp.selectedLayers && comp.selectedLayers.length > 0) { selectedTimelineLayer = comp.selectedLayers[0]; }
        } catch (e) {}

        for (var i = 1; i <= comp.layers.length; i++) {
            var lyr = comp.layers[i];
            if (lyr.name.indexOf("ACAP_") === 0) { continue; }
            var tag = "";
            try {
                if (lyr.source instanceof CompItem) { tag = " [Comp]"; }
                else if (lyr instanceof AVLayer)    { tag = layerHasActiveAudio(lyr) ? " [AV]" : " [Vid]"; }
                else if (lyr instanceof TextLayer)  { tag = " [Text]"; }
            } catch (e) {}
            ddLayer.add("item", i + ". " + lyr.name + tag);
            ST.layers.push(lyr);
            if (selectedTimelineLayer && lyr === selectedTimelineLayer) {
                targetIdx = ST.layers.length - 1;
            }
        }
        ddLayer.selection = targetIdx;
        updateSourceSummary();
    }

    function syncProjectComps(forcePickActive) {
        ddComp.removeAll();
        ST.comps = [];
        ST.lastProjectItems = app.project ? app.project.numItems : 0;

        if (!app.project || app.project.numItems === 0) {
            ddComp.add("item", "(No comps - open a project)");
            ddComp.selection = 0;
            populateLayers(null, null);
            return;
        }

        var activeComp = null;
        try {
            if (app.project.activeItem instanceof CompItem) { activeComp = app.project.activeItem; }
        } catch (e) {}

        var bestCompIdx = 0;
        var foundSelectedComp = null;

        for (var i = 1; i <= app.project.numItems; i++) {
            var item = app.project.item(i);
            if (item instanceof CompItem) {
                ddComp.add("item", item.name);
                ST.comps.push(item);
                if (activeComp && item === activeComp) {
                    bestCompIdx = ST.comps.length - 1;
                } else if (!activeComp && !foundSelectedComp) {
                    try {
                        if (item.selectedLayers && item.selectedLayers.length > 0) {
                            foundSelectedComp = item;
                            bestCompIdx = ST.comps.length - 1;
                        }
                    } catch (e) {}
                }
            }
        }

        if (ST.comps.length === 0) {
            ddComp.add("item", "(No comps in project)");
            ddComp.selection = 0;
            populateLayers(null, null);
            return;
        }

        ddComp.selection = bestCompIdx;
        populateLayers(ST.comps[bestCompIdx], null);
        safeLayout();
    }

    function switchScreen(tabName) {
        var showSettings = (tabName === "settings");
        screenCaptions.visible = !showSettings;
        screenSettings.visible = showSettings;
        btnTabCaptions.enabled = showSettings;
        btnTabSettings.enabled = !showSettings;
        safeLayout();
    }

    function updateSwatchColor(hex) {
        var norm = normalizeHexColor(hex, "#FFD700");
        var rgb = hexToRgbNorm(norm);
        try {
            swatchPreview.graphics.backgroundColor = swatchPreview.graphics.newBrush(
                swatchPreview.graphics.BrushType.SOLID_COLOR,
                [rgb[0], rgb[1], rgb[2], 1]
            );
        } catch (e) {}
    }

    function syncSettingsToSettingsUI() {
        // Default font dropdown (0 = [Use Template Font])
        var defFontIdx = 0;
        if (ST.settings.defaultFontPs) {
            for (var fi2 = 0; fi2 < ST.fonts.length; fi2++) {
                if (ST.fonts[fi2].psName === ST.settings.defaultFontPs) {
                    defFontIdx = fi2 + 1;
                    break;
                }
            }
        }
        if (ddDefFont.items.length > defFontIdx) { ddDefFont.selection = ddDefFont.items[defFontIdx]; }
        etDefSize.text = String(ST.settings.defaultSize);

        var normHex = normalizeHexColor(ST.settings.karaokeHex, "#FFD700");
        etDefKaraokeHex.text = normHex;
        var presetIdx = KARAOKE_COLOR_PRESETS.length - 1;
        for (var ki2 = 0; ki2 < KARAOKE_COLOR_PRESETS.length - 1; ki2++) {
            if (KARAOKE_COLOR_PRESETS[ki2].hex === normHex) {
                presetIdx = ki2;
                break;
            }
        }
        if (ddDefKaraoke.items.length > presetIdx) { ddDefKaraoke.selection = ddDefKaraoke.items[presetIdx]; }
        updateSwatchColor(normHex);
    }

    function getSelectedFontEntry() {
        if (!ddFont.selection || ST.fonts.length === 0) { return null; }
        return ST.fonts[ddFont.selection.index] || null;
    }

    function updateLineFieldStates() {
        var wModeObj = WORD_DISPLAY_MODES[ddWordMode.selection ? ddWordMode.selection.index : 0];
        var multiWord = (wModeObj.id !== "single_word");
        etWpl.enabled      = multiWord;
        etMaxChars.enabled = multiWord;
        etPause.enabled    = multiWord;
    }

    function applyTemplateToControls(tplKey) {
        var tpl = STYLES[tplKey] || STYLES[STYLE_KEYS[0]];

        // Apply saved Default Font override if user configured one, else match template font
        var targetFontIdx = -1;
        if (ST.settings.defaultFontPs) {
            for (var fi3 = 0; fi3 < ST.fonts.length; fi3++) {
                if (ST.fonts[fi3].psName === ST.settings.defaultFontPs) {
                    targetFontIdx = fi3;
                    break;
                }
            }
        }
        if (targetFontIdx < 0) {
            targetFontIdx = findBestFontIndex(ST.fonts, tpl.fontCandidates);
        }
        if (ddFont.items.length > targetFontIdx && targetFontIdx >= 0) {
            ddFont.selection = ddFont.items[targetFontIdx];
        }

        for (var wmi = 0; wmi < WORD_DISPLAY_MODES.length; wmi++) {
            if (WORD_DISPLAY_MODES[wmi].id === tpl.wordMode) {
                ddWordMode.selection = ddWordMode.items[wmi];
                break;
            }
        }
        etPopScale.text     = String(tpl.popS);
        chkMultiColor.value = Boolean(tpl.multiColor);
        chkCaps.value       = Boolean(tpl.caps);

        etWpl.text          = String(tpl.wpl);
        etMaxChars.text     = String(tpl.maxChars);
        etPause.text        = String(tpl.pause);
        etSize.text         = String((ST.settings.defaultSize > 0) ? ST.settings.defaultSize : tpl.size);
        etPosY.text         = String(tpl.posY);
        chkShadow.value     = Boolean(tpl.shadow);

        updateLineFieldStates();
        safeLayout();
    }

    function readCurrentStyle() {
        var tplKey = ddTpl.selection ? ddTpl.selection.text : STYLE_KEYS[0];
        var base = STYLES[tplKey] || STYLES[STYLE_KEYS[0]];
        var wModeObj = WORD_DISPLAY_MODES[ddWordMode.selection ? ddWordMode.selection.index : 0];
        var popS = parseFloat(etPopScale.text);
        if (isNaN(popS) || popS < 10) { popS = 100; }
        var popF = (Math.abs(popS - 100) < 0.5) ? 0 : (base.popF > 0 ? base.popF : 3);
        var pauseVal = parseFloat(etPause.text);
        if (isNaN(pauseVal) || pauseVal < 0) { pauseVal = base.pause; }

        var hiRgb = (wModeObj.id === "karaoke") ? hexToRgbNorm(ST.settings.karaokeHex) : base.hiColor;

        return {
            name:      tplKey,
            plain:     Boolean(base.plain),
            fontEntry: getSelectedFontEntry(),
            stroke:    Boolean(base.stroke),
            word: {
                mode:       wModeObj.id,
                multiColor: chkMultiColor.value,
                lineAlt:    Boolean(base.lineAlt),
                popF:       popF,
                popS:       popS,
                caps:       chkCaps.value,
                baseColor:  base.baseColor,
                hiColor:    hiRgb
            },
            line: {
                wpl:      Math.max(1, parseInt(etWpl.text, 10) || base.wpl),
                maxChars: Math.max(8, parseInt(etMaxChars.text, 10) || base.maxChars),
                pause:    pauseVal,
                size:     parseFloat(etSize.text) || base.size,
                posY:     isNaN(parseFloat(etPosY.text)) ? base.posY : parseFloat(etPosY.text),
                shadow:   chkShadow.value
            }
        };
    }

    function buildCacheKey(comp, lyr, langCode, modelName) {
        var lName = lyr ? lyr.name : "ENTIRE_COMP";
        var lStart = lyr ? Math.round(lyr.inPoint * 100) : 0;
        var lEnd = lyr ? Math.round(lyr.outPoint * 100) : Math.round(comp.duration * 100);
        return sanitizeFileKey(comp.name + "_" + lName + "_" + lStart + "_" + lEnd + "_" + langCode + "_" + modelName);
    }

    function readJsonWordsIfValid(filePath) {
        var f = new File(filePath);
        if (!f.exists) { return null; }
        try {
            f.encoding = "UTF-8";
            f.open("r");
            var txt = f.read();
            f.close();
            var parsed = JSON_AC.parse(txt);
            if (parsed && parsed.words && parsed.words.length > 0) {
                return parsed.words;
            }
        } catch (e) {}
        return null;
    }

    // -------------------------------------------------------------------------
    //  EVENTS
    // -------------------------------------------------------------------------
    // Gentle auto-sync if panel opened before AE finished loading a project
    try {
        w.addEventListener("mouseover", function () {
            if (!ST.busy && app.project && (ST.comps.length === 0 || app.project.numItems !== ST.lastProjectItems)) {
                syncProjectComps(false);
            }
        });
    } catch (e) {}

    btnSync.onClick = function () {
        syncProjectComps(true);
        setStatus("Synced active comp & layer.");
    };

    ddComp.onChange = function () {
        var comp = getSelectedComp();
        populateLayers(comp, null);
        ST.cachedWords = null;
        ST.cachedKey = "";
    };

    ddLayer.onChange = function () {
        updateSourceSummary();
        ST.cachedWords = null;
        ST.cachedKey = "";
    };

    ddTpl.onChange = function () {
        if (ddTpl.selection) { applyTemplateToControls(ddTpl.selection.text); }
    };

    btnTabCaptions.onClick = function () {
        switchScreen("captions");
    };

    btnTabSettings.onClick = function () {
        syncSettingsToSettingsUI();
        switchScreen("settings");
    };

    btnBackCaptions.onClick = function () {
        switchScreen("captions");
    };

    ddDefKaraoke.onChange = function () {
        if (!ddDefKaraoke.selection) { return; }
        var preset = KARAOKE_COLOR_PRESETS[ddDefKaraoke.selection.index];
        if (preset && preset.hex) {
            etDefKaraokeHex.text = preset.hex;
            updateSwatchColor(preset.hex);
        }
    };

    etDefKaraokeHex.onChange = function () {
        var norm = normalizeHexColor(etDefKaraokeHex.text, ST.settings.karaokeHex);
        etDefKaraokeHex.text = norm;
        updateSwatchColor(norm);
    };

    btnPickColor.onClick = function () {
        var curInt = parseInt(normalizeHexColor(etDefKaraokeHex.text, "#FFD700").substring(1), 16);
        var picked = -1;
        try { picked = $.colorPicker(curInt); } catch (e) {}
        if (picked !== -1 && picked !== undefined) {
            var newHex = intColorToHex(picked);
            etDefKaraokeHex.text = newHex;
            ddDefKaraoke.selection = ddDefKaraoke.items[KARAOKE_COLOR_PRESETS.length - 1];
            updateSwatchColor(newHex);
        }
    };

    btnSaveSettings.onClick = function () {
        var defFontIdx = ddDefFont.selection ? ddDefFont.selection.index : 0;
        var defFontPs = (defFontIdx > 0 && ST.fonts[defFontIdx - 1]) ? ST.fonts[defFontIdx - 1].psName : "";
        var defSize = parseFloat(etDefSize.text);
        if (isNaN(defSize) || defSize < 0) { defSize = 85; }
        var kHex = normalizeHexColor(etDefKaraokeHex.text, "#FFD700");

        ST.settings = {
            defaultFontPs: defFontPs,
            defaultSize:   defSize,
            karaokeHex:    kHex
        };
        var ok = saveUserSettings(ST.settings);
        syncSettingsToSettingsUI();
        applyTemplateToControls(ddTpl.selection ? ddTpl.selection.text : STYLE_KEYS[0]);

        lblSettingsStatus.text = ok ? "Saved defaults! Applied to Captions tab." : "Applied in memory (could not write disk file).";
        try {
            lblSettingsStatus.graphics.foregroundColor = lblSettingsStatus.graphics.newPen(
                lblSettingsStatus.graphics.PenType.SOLID_COLOR,
                ok ? [0.35, 0.95, 0.55] : [1.0, 0.75, 0.25],
                1
            );
        } catch (e) {}
    };

    btnResetSettings.onClick = function () {
        ST.settings = getDefaultUserSettings();
        saveUserSettings(ST.settings);
        syncSettingsToSettingsUI();
        applyTemplateToControls(ddTpl.selection ? ddTpl.selection.text : STYLE_KEYS[0]);
        lblSettingsStatus.text = "Reset to factory defaults.";
    };

    ddWordMode.onChange = function () {
        updateLineFieldStates();
    };

    btnCancel.onClick = function () {
        stopActiveBackgroundTask();
        setBusy(false);
        pbar.value = 0;
        setStatus("Cancelled by user.", [1, 0.7, 0.2]);
    };

    btnClear.onClick = function () {
        var comp = getSelectedComp();
        if (!comp) { alert("Select a composition first."); return; }
        var removed = clearACAPLayers(comp, null);
        setStatus("Cleared " + removed + " caption layer(s).");
        pbar.value = 0;
    };

    btnRestyle.onClick = function () {
        var comp = getSelectedComp();
        if (!comp) { alert("Select a composition first."); return; }
        var lyr = getSelectedLayer();
        var langObj = LANGUAGES[ddLang.selection ? ddLang.selection.index : 0];
        var modelName = ddModel.selection ? ddModel.selection.text : "medium";
        var cacheKey = buildCacheKey(comp, lyr, langObj.code, modelName);
        var cachePath = getWorkDir() + "\\" + cacheKey + ".words.json";

        var words = (ST.cachedKey === cacheKey && ST.cachedWords) ? ST.cachedWords : readJsonWordsIfValid(cachePath);
        if (!words) {
            alert("No cached transcription yet for this comp/layer/language.\nClick GENERATE CAPTIONS first.");
            return;
        }
        ST.cachedWords = words;
        ST.cachedKey = cacheKey;

        var style = readCurrentStyle();
        var count = generateCaptionLayers(comp, lyr, words, style, cacheKey, function (cur, tot) {
            pbar.value = Math.round((cur / tot) * 100);
        });
        pbar.value = 100;
        setStatus("Re-styled " + count + " caption layers (" + style.name + ").");
        txLog.text = "Re-styled " + count + " layers cleanly (Ctrl+Z to undo).";
    };

    btnGenerate.onClick = function () {
        // Sync if empty
        if (ST.comps.length === 0) { syncProjectComps(true); }
        var comp = getSelectedComp();
        if (!comp) {
            alert("No composition selected.\nOpen your project and click Sync.");
            return;
        }

        var lyr       = getSelectedLayer();
        var langObj   = LANGUAGES[ddLang.selection ? ddLang.selection.index : 0];
        var modelName = ddModel.selection ? ddModel.selection.text : "medium";
        var style     = readCurrentStyle();
        var workDir   = getWorkDir();
        var cacheKey  = buildCacheKey(comp, lyr, langObj.code, modelName);
        var cachePath = workDir + "\\" + cacheKey + ".words.json";

        txLog.text = "";
        pbar.value = 4;

        // Instant cache hit
        if (chkCache.value) {
            var cached = (ST.cachedKey === cacheKey && ST.cachedWords) ? ST.cachedWords : readJsonWordsIfValid(cachePath);
            if (cached) {
                setStatus("Using cached transcript — creating layers...");
                var cCount = generateCaptionLayers(comp, lyr, cached, style, cacheKey, function (cur, tot) {
                    pbar.value = 10 + Math.round((cur / tot) * 90);
                });
                ST.cachedWords = cached;
                ST.cachedKey = cacheKey;
                pbar.value = 100;
                setStatus("Done! " + cCount + " caption layers placed above " + (lyr ? lyr.name : comp.name) + ".");
                txLog.text = "Generated " + cCount + " layers from cache.\nTip: Change Style/Font and click Re-style anytime!";
                return;
            }
        }

        setBusy(true);
        setStatus("Preparing audio...", [1.0, 0.85, 0.3]);
        txLog.text = "Comp: " + comp.name + (lyr ? ("\nLayer: " + lyr.name) : "\nLayer: Entire Comp") + "\nLang: " + langObj.label;

        var audioSpec = resolveAudioJobInput(comp, lyr, workDir);
        if (!audioSpec.ok) {
            setBusy(false);
            pbar.value = 0;
            setStatus("Audio error.", [1, 0.35, 0.35]);
            txLog.text = audioSpec.err;
            alert(audioSpec.err);
            return;
        }

        pbar.value = 10;
        setStatus("Starting AI transcription (" + langObj.code + ")...", [1.0, 0.85, 0.3]);
        txLog.text += "\nAudio source: " + audioSpec.modeLabel;

        launchAsyncTranscription({
            input:         audioSpec.inputPath,
            model:         modelName,
            lang:          langObj.code,
            device:        "cuda",
            compute:       "float16",
            wpl:           style.line.wpl,
            pause:         style.line.pause,
            trim_start:    audioSpec.trimStart,
            trim_duration: audioSpec.trimDur,
            offset:        audioSpec.offset,
            output:        cachePath
        }, {
            onProgress: function (pct, msg) {
                pbar.value = Math.min(92, Math.max(10, Math.round(10 + pct * 0.82)));
                setStatus(msg, [1.0, 0.85, 0.3]);
            },
            onComplete: function (words, logTxt) {
                try {
                    ST.cachedWords = words;
                    ST.cachedKey = cacheKey;
                    setStatus("Creating caption layers...", [0.35, 0.95, 0.55]);
                    var count = generateCaptionLayers(comp, lyr, words, style, cacheKey, function (cur, tot) {
                        pbar.value = 92 + Math.round((cur / tot) * 8);
                    });
                    pbar.value = 100;
                    setStatus("Done! " + count + " caption layer(s) created.");
                    txLog.text = "Created " + count + " caption layers above " + (lyr ? lyr.name : "top") +
                                 ".\nWords: " + words.length + " (" + langObj.label + ")\nCtrl+Z undoes all at once.";
                } catch (err) {
                    setStatus("Layer error: " + err.message, [1, 0.35, 0.35]);
                    txLog.text = "Layer error: " + err.message;
                }
                setBusy(false);
            },
            onError: function (errMsg, logTxt) {
                setBusy(false);
                pbar.value = 0;
                setStatus("Failed: " + errMsg, [1, 0.35, 0.35]);
                txLog.text = errMsg + (logTxt ? ("\n" + logTxt.substring(0, 600)) : "");
            }
        });
    };

    btnHelp.onClick = function () {
        alert(
            "AutoCaption v" + VERSION + "\n" +
            "=============================\n\n" +
            "1. Open your project and click Sync\n" +
            "   (auto-picks active comp & timeline layer)\n" +
            "2. Choose Language: Hinglish, Hindi, or English\n" +
            "3. Pick a Template, Font, and adjust Words / Lines Options\n" +
            "4. Use the Settings tab to save Default Font, Size, and Karaoke Color\n" +
            "5. Click GENERATE CAPTIONS\n\n" +
            "Caption layers are placed directly ABOVE your selected layer.\n" +
            "Use Re-style after changing Font, Words, or Lines to update instantly."
        );
    };

    // Init
    syncProjectComps(true);
    syncSettingsToSettingsUI();
    applyTemplateToControls(STYLE_KEYS[0]);
    switchScreen("captions");

    if (!isPanel) {
        w.center();
        w.show();
    } else {
        safeLayout();
    }
    return w;
}

buildUI(thisObj);

}(this));
