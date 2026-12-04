// =============================================================================
//  AutoCaption_Panel.jsx  v4.2.7  (3-Screen UI: Captions | Edit Text | Settings)
//  Dockable ScriptUI Panel for After Effects 2024+
// =============================================================================

(function AutoCaptionPanel(thisObj) {

var VERSION       = "4.2.7";
var PYTHON_EXE    = "C:\\Users\\Asus\\AppData\\Local\\Programs\\Python\\Python311\\python.exe";
var TRANSCRIBE_PY = "d:\\caption project\\tools\\transcribe.py";
var DICT_JSON     = "d:\\caption project\\tools\\hinglish_dict.json";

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
    "Hormozi Punch (1-Word)",
    "MrBeast Slam (1-Word)",
    "Podcast Typewriter",
    "Cinematic Fade",
    "Kinetic Slide Up",
    "Neon Cyan Pop",
    "Sunset Wave",
    "Documentary Lower-Third",
    "Active Scale Spotlight",
    "Minimal Subtitle",
    "Plain Text (No Style)"
];

var WORD_DISPLAY_MODES = [
    { label: "Reveal Word-by-Word",      id: "word_reveal"  },
    { label: "Karaoke Word Highlight",   id: "karaoke"      },
    { label: "Single Word (1 Word)",     id: "single_word"  },
    { label: "Show Whole Line",          id: "full_line"    },
    { label: "Active Word Spotlight",    id: "active_scale" },
    { label: "Typewriter Reveal",        id: "typewriter"   },
    { label: "Progressive Color Fill",   id: "prog_color"   },
    { label: "Phrase Fade Sequence",     id: "wave_word"    }
];

var ANIM_DEFS = {
    steady:           { label: "Steady (No Motion)",       fade: false },
    overshoot:        { label: "Scale Overshoot",          fade: false, scale: [[120,120],[95,95],[100,100]], scaleT: [0, 0.65, 1], usePopS: true },
    slide_up:         { label: "Slide Up + Fade",          fade: true,  pos: [[0,24],[0,0]], posT: [0, 1] },
    slide_down:       { label: "Slide Down + Fade",        fade: true,  pos: [[0,-24],[0,0]], posT: [0, 1] },
    slide_left:       { label: "Slide Left + Fade",        fade: true,  pos: [[36,0],[0,0]], posT: [0, 1] },
    slide_right:      { label: "Slide Right + Fade",       fade: true,  pos: [[-36,0],[0,0]], posT: [0, 1] },
    fade_in:          { label: "Smooth Fade In",           fade: true,  fadeF: 20 },
    zoom_in:          { label: "Zoom In (0 -> 100%)",      fade: true,  scale: [[10,10],[100,100]], scaleT: [0, 1] },
    zoom_punch:       { label: "Zoom Punch (135 -> 100%)", fade: true,  scale: [[135,135],[100,100]], scaleT: [0, 1], usePopS: true },
    bounce_pop:       { label: "Elastic Bounce Pop",       fade: false, scale: [[30,30],[118,118],[94,94],[100,100]], scaleT: [0, 0.45, 0.78, 1] },
    drop_slam:        { label: "Drop Slam (Heavy)",        fade: true,  pos: [[0,-42],[0,4],[0,0]], posT: [0, 0.7, 1], scale: [[140,140],[96,96],[100,100]], scaleT: [0, 0.7, 1] },
    squash_stretch:   { label: "Squash & Stretch",         fade: false, scale: [[145,65],[85,118],[100,100]], scaleT: [0, 0.55, 1] },
    stretch_x:        { label: "Horizontal Stretch Pop",   fade: false, scale: [[160,80],[96,104],[100,100]], scaleT: [0, 0.6, 1] },
    stretch_y:        { label: "Vertical Stretch Pop",     fade: false, scale: [[75,155],[104,95],[100,100]], scaleT: [0, 0.6, 1] },
    pop_rotate:       { label: "Pop + Tilt Snap",          fade: true,  scale: [[125,125],[100,100]], scaleT: [0, 1], rot: [-12, 0], rotT: [0, 1] },
    swing_in:         { label: "Swing Rotation In",        fade: true,  rot: [18, -5, 0], rotT: [0, 0.65, 1] },
    whip_skew:        { label: "Whip Skew Snap",           fade: true,  skew: [28, -6, 0], skewT: [0, 0.65, 1], pos: [[-30,0],[0,0]], posT: [0, 1] },
    tracking_expand:  { label: "Tracking Expand In",       fade: true,  track: [45, 0], trackT: [0, 1] },
    tracking_squeeze: { label: "Tracking Squeeze Snap",    fade: true,  track: [-18, 4, 0], trackT: [0, 0.65, 1] },
    wave_hop:         { label: "Wave Hop Up",              fade: true,  pos: [[0,18],[0,-10],[0,0]], posT: [0, 0.55, 1] },
    rise_scale:       { label: "Rise + Scale In",          fade: true,  pos: [[0,26],[0,0]], posT: [0, 1], scale: [[75,75],[100,100]], scaleT: [0, 1] },
    tilt_slide:       { label: "Tilt Slide Up",            fade: true,  pos: [[0,22],[0,0]], posT: [0, 1], rot: [8, 0], rotT: [0, 1] }
};

var ANIM_STYLES = (function () {
    var list = [];
    for (var k in ANIM_DEFS) {
        if (Object.prototype.hasOwnProperty.call(ANIM_DEFS, k)) {
            list.push({ label: ANIM_DEFS[k].label, id: k });
        }
    }
    return list;
}());

var MODEL_NAMES = ["tiny", "base", "small", "medium", "large-v3"];

var STYLES = {
    "Shivam Style (Multi-Color)": {
        fontCandidates: ["Montserrat-ExtraBold", "Anton-Regular", "Impact", "Arial-BoldMT"],
        wpl: 4, maxChars: 24, pause: 0.4,
        wordMode: "word_reveal", animStyle: "steady", multiColor: true, popF: 0, popS: 100,
        caps: true, shadow: true,
        baseColor: [1, 1, 1], hiColor: [1, 0.84, 0], plain: false
    },
    "Karaoke Highlight": {
        fontCandidates: ["Montserrat-ExtraBold", "Poppins-Bold", "Arial-BoldMT", "Impact"],
        wpl: 5, maxChars: 28, pause: 0.4,
        wordMode: "karaoke", animStyle: "overshoot", multiColor: false, popF: 3, popS: 112,
        caps: true, shadow: true,
        baseColor: [1, 1, 1], hiColor: [1, 0.84, 0], plain: false
    },
    "Clean White Pop": {
        fontCandidates: ["Montserrat-Bold", "Roboto-Bold", "Arial-BoldMT", "Impact"],
        wpl: 5, maxChars: 28, pause: 0.4,
        wordMode: "word_reveal", animStyle: "overshoot", multiColor: false, popF: 3, popS: 118,
        caps: true, shadow: true,
        baseColor: [1, 1, 1], hiColor: [1, 1, 1], plain: false
    },
    "Bold Yellow Cut": {
        fontCandidates: ["Anton-Regular", "Impact", "BebasNeue-Regular", "Arial-BoldMT"],
        wpl: 5, maxChars: 28, pause: 0.45,
        wordMode: "full_line", animStyle: "steady", multiColor: false, lineAlt: true, popF: 0, popS: 100,
        caps: true, shadow: true,
        baseColor: [1, 0.88, 0], hiColor: [1, 1, 1], plain: false
    },
    "Hormozi Punch (1-Word)": {
        fontCandidates: ["Montserrat-Black", "Montserrat-ExtraBold", "Anton-Regular", "Impact"],
        wpl: 1, maxChars: 16, pause: 0.35,
        wordMode: "single_word", animStyle: "bounce_pop", multiColor: false, lineAlt: true, popF: 4, popS: 120,
        caps: true, shadow: true,
        baseColor: [1, 0.84, 0], hiColor: [1, 1, 1], plain: false
    },
    "MrBeast Slam (1-Word)": {
        fontCandidates: ["Impact", "Anton-Regular", "Montserrat-ExtraBold", "Arial-BoldMT"],
        wpl: 1, maxChars: 16, pause: 0.35,
        wordMode: "single_word", animStyle: "drop_slam", multiColor: true, popF: 4, popS: 135,
        caps: true, shadow: true,
        baseColor: [1, 1, 1], hiColor: [1, 0.84, 0], plain: false
    },
    "Podcast Typewriter": {
        fontCandidates: ["Roboto-Bold", "Poppins-SemiBold", "Arial-BoldMT"],
        wpl: 6, maxChars: 34, pause: 0.45,
        wordMode: "typewriter", animStyle: "steady", multiColor: false, popF: 0, popS: 100,
        caps: false, shadow: true,
        baseColor: [1, 0.97, 0.86], hiColor: [1, 0.84, 0], plain: false
    },
    "Cinematic Fade": {
        fontCandidates: ["Helvetica-Bold", "Arial-BoldMT", "SegoeUI-Semibold"],
        wpl: 6, maxChars: 38, pause: 0.5,
        wordMode: "full_line", animStyle: "fade_in", multiColor: false, popF: 6, popS: 100,
        caps: false, shadow: true,
        baseColor: [0.96, 0.96, 0.96], hiColor: [1, 1, 1], plain: false
    },
    "Kinetic Slide Up": {
        fontCandidates: ["Montserrat-ExtraBold", "Poppins-Bold", "Arial-BoldMT"],
        wpl: 4, maxChars: 24, pause: 0.4,
        wordMode: "word_reveal", animStyle: "slide_up", multiColor: false, popF: 4, popS: 100,
        caps: true, shadow: true,
        baseColor: [1, 1, 1], hiColor: [0, 1, 1], plain: false
    },
    "Neon Cyan Pop": {
        fontCandidates: ["BebasNeue-Regular", "Anton-Regular", "Impact", "Arial-BoldMT"],
        wpl: 4, maxChars: 24, pause: 0.4,
        wordMode: "word_reveal", animStyle: "zoom_in", multiColor: false, popF: 4, popS: 120,
        caps: true, shadow: true,
        baseColor: [0.0, 1.0, 1.0], hiColor: [1, 1, 1], plain: false
    },
    "Sunset Wave": {
        fontCandidates: ["Poppins-Bold", "Montserrat-Bold", "Arial-BoldMT"],
        wpl: 4, maxChars: 26, pause: 0.4,
        wordMode: "wave_word", animStyle: "wave_hop", multiColor: true, popF: 5, popS: 100,
        caps: true, shadow: true,
        baseColor: [1, 0.55, 0], hiColor: [1, 0.84, 0], plain: false
    },
    "Documentary Lower-Third": {
        fontCandidates: ["Roboto-Medium", "Arial-BoldMT", "SegoeUI-Semibold"],
        wpl: 7, maxChars: 42, pause: 0.5,
        wordMode: "full_line", animStyle: "slide_left", multiColor: false, popF: 5, popS: 100,
        caps: false, shadow: true,
        baseColor: [0.95, 0.95, 0.95], hiColor: [1, 0.84, 0], plain: false
    },
    "Active Scale Spotlight": {
        fontCandidates: ["Montserrat-ExtraBold", "Poppins-Bold", "Arial-BoldMT"],
        wpl: 5, maxChars: 28, pause: 0.4,
        wordMode: "active_scale", animStyle: "overshoot", multiColor: false, popF: 3, popS: 122,
        caps: true, shadow: true,
        baseColor: [1, 1, 1], hiColor: [1, 0.84, 0], plain: false
    },
    "Minimal Subtitle": {
        fontCandidates: ["Arial-BoldMT", "Roboto-Bold", "Helvetica-Bold", "SegoeUI-Semibold"],
        wpl: 7, maxChars: 40, pause: 0.5,
        wordMode: "full_line", animStyle: "slide_up", multiColor: false, popF: 4, popS: 100,
        caps: false, shadow: true,
        baseColor: [1, 1, 1], hiColor: [1, 1, 1], plain: false
    },
    "Plain Text (No Style)": {
        fontCandidates: ["Arial-BoldMT", "ArialMT", "Impact"],
        wpl: 6, maxChars: 36, pause: 0.5,
        wordMode: "full_line", animStyle: "steady", multiColor: false, popF: 0, popS: 100,
        caps: false, shadow: false,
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

var HINDI_FONT_CANDIDATES = [
    "NirmalaUI-Bold", "NirmalaUI", "Mangal-Bold", "Mangal",
    "KohinoorDevanagari-Bold", "KohinoorDevanagari-Regular",
    "NotoSansDevanagari-Bold", "NotoSansDevanagari-Regular",
    "Poppins-Bold", "Aparajita-Bold", "Kokila-Bold", "Utsaah-Bold"
];

function hasDevanagariText(s) {
    return /[\u0900-\u097F]/.test(String(s || ""));
}

function isDevanagariCapableFont(entry) {
    if (!entry) { return false; }
    var probe = ((entry.psName || "") + " " + (entry.label || "")).toLowerCase();
    return /nirmala|mangal|devanagari|kohinoor|noto\s*sans\s*deva|aparajita|kokila|utsaah|kruti|mukta|tiro|khand|poppins|hind|kalam|amita|yatra|gotu|modak|baloo|shobhika|sahitya|sakal|lohit|gargi/.test(probe);
}

function findFontEntryByPs(entries, psName) {
    if (!entries || !psName) { return null; }
    for (var i = 0; i < entries.length; i++) {
        if (entries[i].psName === psName) { return entries[i]; }
    }
    return null;
}

function findAutoDevanagariFont(entries) {
    if (!entries || entries.length === 0) { return null; }
    var idx = findBestFontIndex(entries, HINDI_FONT_CANDIDATES);
    if (entries[idx] && isDevanagariCapableFont(entries[idx])) { return entries[idx]; }
    for (var i = 0; i < entries.length; i++) {
        if (isDevanagariCapableFont(entries[i])) { return entries[i]; }
    }
    return null;
}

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

var GENERATION_MODES = [
    { label: "Single Layer (Current)",       id: "single" },
    { label: "Hybrid (Word Layers + Groups)", id: "hybrid" }
];

var HYBRID_INPOINT_MODES = [
    { label: "Word Start (Reveal on Audio)", id: "word"  },
    { label: "Group Start (All Visible)",    id: "group" }
];

function getDefaultUserSettings() {
    return {
        defaultFontPs:     "",
        hindiFontPs:       "",
        defaultSize:       140,
        defaultPosY:       0.90,
        wordGap:           1.2,
        maxLines:          1,
        syncOffsetMs:      0,
        defaultLang:       "hinglish",
        defaultModel:      "medium",
        generationMode:    "single",
        hybridInPointMode: "word",
        strokeEnabled:     false,
        strokeWidth:       3,
        strokeHex:         "#000000",
        neverRepeatColor:  true,
        stripPunct:        true,
        useControllerNull: true,
        resAwareScaling:   true,
        karaokeHex:        "#FFD700",
        extraPrompt:       ""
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

function rgbNormToHex(rgb) {
    if (!isArr(rgb) || rgb.length < 3) { return "#FFFFFF"; }
    var c = ((Math.round(rgb[0] * 255) & 0xFF) << 16) |
            ((Math.round(rgb[1] * 255) & 0xFF) << 8) |
            (Math.round(rgb[2] * 255) & 0xFF);
    return intColorToHex(c);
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
                if (typeof parsed.defaultFontPs === "string")     { def.defaultFontPs     = trimStr(parsed.defaultFontPs); }
                if (typeof parsed.hindiFontPs === "string")       { def.hindiFontPs       = trimStr(parsed.hindiFontPs); }
                if (typeof parsed.defaultLang === "string")       { def.defaultLang       = trimStr(parsed.defaultLang) || def.defaultLang; }
                if (typeof parsed.defaultModel === "string")      { def.defaultModel      = trimStr(parsed.defaultModel) || def.defaultModel; }
                if (parsed.generationMode === "single" || parsed.generationMode === "hybrid") { def.generationMode = parsed.generationMode; }
                if (parsed.hybridInPointMode === "word" || parsed.hybridInPointMode === "group") { def.hybridInPointMode = parsed.hybridInPointMode; }
                if (typeof parsed.extraPrompt === "string")       { def.extraPrompt       = trimStr(parsed.extraPrompt); }
                if (!isNaN(Number(parsed.defaultSize)) && Number(parsed.defaultSize) > 0) { def.defaultSize = Number(parsed.defaultSize); }
                if (!isNaN(Number(parsed.defaultPosY)) && Number(parsed.defaultPosY) >= 0 && Number(parsed.defaultPosY) <= 1) { def.defaultPosY = Number(parsed.defaultPosY); }
                if (!isNaN(Number(parsed.wordGap))     && Number(parsed.wordGap) >= 0)     { def.wordGap     = Number(parsed.wordGap); }
                if (!isNaN(Number(parsed.maxLines)))    { def.maxLines = Math.max(1, Math.min(3, parseInt(parsed.maxLines, 10) || 1)); }
                if (!isNaN(Number(parsed.syncOffsetMs))){ def.syncOffsetMs = Number(parsed.syncOffsetMs); }
                if (!isNaN(Number(parsed.strokeWidth)) && Number(parsed.strokeWidth) >= 0) { def.strokeWidth = Number(parsed.strokeWidth); }
                if (typeof parsed.strokeEnabled === "boolean")     { def.strokeEnabled     = parsed.strokeEnabled; }
                if (typeof parsed.neverRepeatColor === "boolean")  { def.neverRepeatColor  = parsed.neverRepeatColor; }
                if (typeof parsed.stripPunct === "boolean")        { def.stripPunct        = parsed.stripPunct; }
                if (typeof parsed.useControllerNull === "boolean") { def.useControllerNull = parsed.useControllerNull; }
                if (typeof parsed.resAwareScaling === "boolean")   { def.resAwareScaling   = parsed.resAwareScaling; }
                if (typeof parsed.karaokeHex === "string")         { def.karaokeHex        = normalizeHexColor(parsed.karaokeHex, "#FFD700"); }
                if (typeof parsed.strokeHex === "string")          { def.strokeHex         = normalizeHexColor(parsed.strokeHex, "#000000"); }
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

function exportCompAudioWav(comp, soloLayers, startTime, endTime, outWavPath) {
    var rq = app.project.renderQueue;
    var prevRenderFlags = [];
    var prevSoloFlags = [];
    var prevWorkStart = comp.workAreaStart;
    var prevWorkDur = comp.workAreaDuration;
    var rqItem = null;
    var soloApplied = false;
    var dur = Math.max(0.1, endTime - startTime);

    var audioSoloList = [];
    if (soloLayers && soloLayers.length) {
        for (var si = 0; si < soloLayers.length; si++) {
            if (layerHasActiveAudio(soloLayers[si])) { audioSoloList.push(soloLayers[si]); }
        }
    }

    try {
        for (var q = 1; q <= rq.numItems; q++) {
            var item = rq.item(q);
            prevRenderFlags.push(item.render);
            if (item.status === RQItemStatus.QUEUED) { item.render = false; }
        }

        if (audioSoloList.length > 0) {
            for (var l = 1; l <= comp.layers.length; l++) {
                var lyr = comp.layers[l];
                prevSoloFlags.push(lyr.solo);
                try { if (!lyr.locked) { lyr.solo = arrContains(audioSoloList, lyr); } } catch (e) {}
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

function getCompTimeSpanForTarget(comp, targetSpec) {
    var tlStart = 0;
    var tlEnd = comp.duration;
    var soloList = [];

    if (targetSpec.kind === "work_area") {
        tlStart = Math.max(0, comp.workAreaStart);
        tlEnd   = Math.min(comp.duration, comp.workAreaStart + comp.workAreaDuration);
    } else if (targetSpec.kind === "layer" && targetSpec.layer) {
        tlStart = Math.max(0, targetSpec.layer.inPoint);
        tlEnd   = Math.min(comp.duration, targetSpec.layer.outPoint);
        soloList = [targetSpec.layer];
    } else if (targetSpec.kind === "batch" && targetSpec.layers && targetSpec.layers.length > 0) {
        tlStart = comp.duration;
        tlEnd   = 0;
        for (var bi = 0; bi < targetSpec.layers.length; bi++) {
            var bl = targetSpec.layers[bi];
            tlStart = Math.min(tlStart, Math.max(0, bl.inPoint));
            tlEnd   = Math.max(tlEnd, Math.min(comp.duration, bl.outPoint));
            soloList.push(bl);
        }
    }
    if (tlEnd <= tlStart) { tlStart = 0; tlEnd = comp.duration; }
    return { start: tlStart, end: tlEnd, soloList: soloList };
}

function resolveAudioJobInput(comp, targetSpec, workDir) {
    var span = getCompTimeSpanForTarget(comp, targetSpec);
    var tlStart = span.start;
    var tlEnd   = span.end;

    // Tier A: Direct un-stretched, un-remapped AV footage layer
    if (targetSpec.kind === "layer" && targetSpec.layer && layerHasActiveAudio(targetSpec.layer)) {
        var lyr = targetSpec.layer;
        var directPath = findDirectFootageMedia(lyr);
        var unstretched = false;
        try { unstretched = (Math.abs(lyr.stretch - 100) < 0.05) && !lyr.timeRemapEnabled; } catch (e) {}
        if (directPath && unstretched) {
            var trimStart = Math.max(0, tlStart - lyr.startTime);
            var trimDur   = Math.max(0.1, tlEnd - tlStart);
            return { ok: true, inputPath: directPath, trimStart: trimStart, trimDur: trimDur, offset: tlStart, modeLabel: "Direct layer media" };
        }
    }

    // Tier B: Universal AE WAV audio render (Pre-Comps, Batch Comp mix, Work Area, Full Comp)
    var wavPath = workDir + "\\ac_audio_" + sanitizeFileKey(comp.name) + ".wav";
    var exported = exportCompAudioWav(comp, span.soloList, tlStart, tlEnd, wavPath);
    if (exported.ok) {
        var label = targetSpec.kind === "batch" ? "Batch Comp Audio Mix" :
                    (targetSpec.kind === "work_area" ? "Work Area Audio" : "AE Comp/Layer Audio");
        return { ok: true, inputPath: exported.path, trimStart: 0, trimDur: 0, offset: tlStart, modeLabel: label };
    }

    // Tier C: Recursive footage fallback inside nested pre-comp (single layer / entire comp)
    var singleLyr = targetSpec.layer || null;
    var nestedComp = (singleLyr && singleLyr.source instanceof CompItem) ? singleLyr.source : comp;
    var nested = findNestedCompMedia(nestedComp, singleLyr ? singleLyr.startTime : 0);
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
function stripEdgePunctuation(s) {
    return trimStr(s).replace(/^[.,;:!?"'\(\)\[\]\-]+|[.,;:!?"'\(\)\[\]\-]+$/g, "").replace(/^[\u0964\u0965]+|[\u0964\u0965]+$/g, "");
}

function colorsEqual(a, b) {
    if (!a || !b) { return false; }
    return Math.abs(a[0] - b[0]) < 0.02 && Math.abs(a[1] - b[1]) < 0.02 && Math.abs(a[2] - b[2]) < 0.02;
}

function prepareWords(rawWords, wordOpts) {
    var out = [];
    var lastCol = null;
    var offSec = Number(wordOpts.offsetSec || 0);
    for (var i = 0; i < rawWords.length; i++) {
        var w = rawWords[i];
        if (!w || w.word === undefined || w.word === null) { continue; }
        var txt = trimStr(w.word);
        if (wordOpts.stripPunct) { txt = stripEdgePunctuation(txt); }
        if (!txt) { continue; }
        if (wordOpts.caps) { txt = txt.toUpperCase(); }

        var colRgb = (isArr(w.color_rgb) && w.color_rgb.length === 3) ? w.color_rgb : null;
        if (!colRgb || (wordOpts.neverRepeat && colorsEqual(colRgb, lastCol))) {
            var pick = (i + 1) % PALETTE.length;
            if (wordOpts.neverRepeat) {
                for (var tries = 0; tries < PALETTE.length; tries++) {
                    if (!colorsEqual(PALETTE[pick], lastCol)) { break; }
                    pick = (pick + 1) % PALETTE.length;
                }
            }
            colRgb = PALETTE[pick];
        }
        lastCol = colRgb;

        var t0 = Math.max(0, Number(w.start) + offSec);
        var t1 = Math.max(t0 + 0.05, Number(w.end) + offSec);
        out.push({
            word:      txt,
            start:     t0,
            end:       t1,
            rawStart:  (w.rawStart !== undefined) ? Number(w.rawStart) : Number(w.start),
            rawEnd:    (w.rawEnd !== undefined) ? Number(w.rawEnd) : Number(w.end),
            color_rgb: colRgb,
            rowBreak:  Boolean(w.rowBreak)
        });
    }
    return out;
}

function buildRowsFromTextLines(rawLinesText, baseStart, baseEnd, prevWords) {
    var rawRows = String(rawLinesText || "").split(/\r\n|\r|\n/);
    var parsedRows = [];
    var flatTokens = [];
    for (var ri = 0; ri < rawRows.length; ri++) {
        var cleanedRow = trimStr(rawRows[ri]);
        if (!cleanedRow) { continue; }
        var toks = cleanedRow.split(/\s+/);
        parsedRows.push(toks);
        for (var ti = 0; ti < toks.length; ti++) {
            flatTokens.push({ text: toks[ti], rowBreak: (ti === 0 && parsedRows.length > 1) });
        }
    }
    var outWords = [];
    if (flatTokens.length === 0) { return outWords; }

    var sameCount = (prevWords && prevWords.length === flatTokens.length);
    var span = Math.max(0.1, baseEnd - baseStart);
    var step = span / flatTokens.length;

    for (var fi = 0; fi < flatTokens.length; fi++) {
        var tk = flatTokens[fi];
        var refPrev = (prevWords && prevWords.length > 0) ? prevWords[Math.min(prevWords.length - 1, fi)] : null;
        var sT = sameCount ? prevWords[fi].start : (baseStart + fi * step);
        var eT = sameCount ? prevWords[fi].end : (baseStart + (fi + 1) * step);
        var col = (sameCount && isArr(prevWords[fi].color_rgb)) ? prevWords[fi].color_rgb :
                  (refPrev && isArr(refPrev.color_rgb) ? refPrev.color_rgb : PALETTE[fi % PALETTE.length]);
        outWords.push({
            word:      tk.text,
            start:     sT,
            end:       Math.max(sT + 0.05, eT),
            rawStart:  (sameCount && prevWords[fi].rawStart !== undefined) ? prevWords[fi].rawStart : sT,
            rawEnd:    (sameCount && prevWords[fi].rawEnd !== undefined) ? prevWords[fi].rawEnd : Math.max(sT + 0.05, eT),
            color_rgb: col,
            rowBreak:  tk.rowBreak
        });
    }
    return outWords;
}

// -----------------------------------------------------------------------------
//  LINES ENGINE (single-word split vs 1-to-N stacked multi-line grouping)
// -----------------------------------------------------------------------------
function formatCaptionWordsLayout(lineWords) {
    var text = "";
    var ranges = [];
    var aePos = 0;
    var rows = 1;
    for (var i = 0; i < lineWords.length; i++) {
        var w = lineWords[i];
        var txt = String(w.word || "");
        if (i > 0) {
            if (w.rowBreak) {
                text += "\r";
                rows++;
                // AE Range Selector ("Characters") excludes CR (\r), so aePos does not advance
            } else {
                text += " ";
                aePos += 1;
            }
        }
        var c0 = aePos;
        var c1 = aePos + txt.length;
        ranges.push({ c0: c0, c1: c1 });
        text += txt;
        aePos = c1;
    }
    return { text: text, ranges: ranges, rowCount: rows };
}

function groupLines(words, lineOpts, singleWordMode) {
    var lines = [];
    if (singleWordMode) {
        for (var s = 0; s < words.length; s++) {
            var sw = words[s];
            var endT = sw.end + 0.08;
            if (s + 1 < words.length && endT > words[s + 1].start) {
                endT = Math.max(sw.start + 0.05, words[s + 1].start - 0.01);
            }
            lines.push({ words: [{ word: sw.word, start: sw.start, end: sw.end, rawStart: sw.rawStart, rawEnd: sw.rawEnd, color_rgb: sw.color_rgb, rowBreak: false }], start: sw.start, end: endT });
        }
        return lines;
    }

    var rows = [];
    var cur = [], ls = 0, curChars = 0;
    var maxW = Math.max(1, lineOpts.wpl || 4);
    var maxC = Math.max(8, lineOpts.maxChars || 24);
    var gapLim = isNaN(lineOpts.pause) ? 0.4 : lineOpts.pause;
    var maxRows = Math.max(1, Math.min(3, parseInt(lineOpts.maxLines, 10) || 1));

    for (var i = 0; i < words.length; i++) {
        var w = words[i];
        if (cur.length === 0) { ls = w.start; curChars = 0; }
        cur.push({ word: w.word, start: w.start, end: w.end, rawStart: w.rawStart, rawEnd: w.rawEnd, color_rgb: w.color_rgb, rowBreak: false });
        curChars += (cur.length > 1 ? 1 : 0) + w.word.length;

        var nextLen = (i + 1 < words.length) ? words[i + 1].word.length : 0;
        var nextGap = (i + 1 < words.length) ? (words[i + 1].start - w.end) : 999;
        var wouldOverflow = (nextLen > 0) && (cur.length >= 2) && (curChars + 1 + nextLen > maxC);

        if (cur.length >= maxW || nextGap > gapLim || wouldOverflow) {
            rows.push({ words: cur.slice(), start: ls, end: w.end + 0.12, gapAfter: nextGap });
            cur = [];
            curChars = 0;
        }
    }
    if (cur.length > 0) {
        rows.push({ words: cur, start: cur[0].start, end: cur[cur.length - 1].end + 0.15, gapAfter: 999 });
    }

    if (maxRows <= 1) {
        lines = rows;
    } else {
        var rIdx = 0;
        while (rIdx < rows.length) {
            var blockWords = rows[rIdx].words.slice();
            var bStart = rows[rIdx].start;
            var bEnd   = rows[rIdx].end;
            var taken = 1;
            while (taken < maxRows && (rIdx + taken) < rows.length) {
                var prevRowGap = rows[rIdx + taken - 1].gapAfter;
                if (prevRowGap > gapLim) { break; }
                var nextRowWords = rows[rIdx + taken].words;
                for (var nw = 0; nw < nextRowWords.length; nw++) {
                    var nwCopy = nextRowWords[nw];
                    blockWords.push({
                        word: nwCopy.word, start: nwCopy.start, end: nwCopy.end,
                        rawStart: nwCopy.rawStart, rawEnd: nwCopy.rawEnd,
                        color_rgb: nwCopy.color_rgb, rowBreak: (nw === 0)
                    });
                }
                bEnd = rows[rIdx + taken].end;
                taken++;
            }
            lines.push({ words: blockWords, start: bStart, end: bEnd });
            rIdx += taken;
        }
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

function addWordColorAnimators(anims, lineWords, ranges) {
    for (var wi = 0; wi < lineWords.length; wi++) {
        var w = lineWords[wi];
        var rg = ranges[wi];
        var ca = anims.addProperty("ADBE Text Animator");
        ca.name = "Clr_" + wi;
        addIndexSelector(ca, rg.c0, rg.c1);
        ca.property("ADBE Text Animator Properties").addProperty("ADBE Text Fill Color").setValue(w.color_rgb);
    }
}

function addKaraokeAnimator(anims, lineWords, ranges, wordOpts) {
    var ka = anims.addProperty("ADBE Text Animator");
    ka.name = "KaraokeHighlight";
    var kSel = addIndexSelector(ka, ranges[0].c0, ranges[0].c1);
    var kStart = kSel.property("ADBE Text Index Start");
    var kEnd   = kSel.property("ADBE Text Index End");

    var kaProps = ka.property("ADBE Text Animator Properties");
    kaProps.addProperty("ADBE Text Fill Color").setValue(wordOpts.hiColor);
    if (wordOpts.popF > 0 && wordOpts.popS !== 100) {
        kaProps.addProperty("ADBE Text Scale 3D").setValue([wordOpts.popS, wordOpts.popS, 100]);
    }

    for (var kw = 0; kw < lineWords.length; kw++) {
        var rg = ranges[kw];
        kStart.setValueAtTime(lineWords[kw].start, rg.c0);
        kEnd.setValueAtTime(lineWords[kw].start, rg.c1);
        try {
            kStart.setInterpolationTypeAtKey(kStart.numKeys, KeyframeInterpolationType.HOLD);
            kEnd.setInterpolationTypeAtKey(kEnd.numKeys, KeyframeInterpolationType.HOLD);
        } catch (e) {}
    }
}

function setKeyframesArr(prop, times, vals, easeAll) {
    for (var i = 0; i < times.length; i++) {
        prop.setValueAtTime(times[i], vals[i]);
    }
    if (easeAll) {
        for (var j = 1; j <= prop.numKeys; j++) { setEasyEase(prop, j); }
    }
}

function buildScaledTimes(t0, dur, fractions) {
    var out = [];
    for (var i = 0; i < fractions.length; i++) {
        out.push(t0 + dur * fractions[i]);
    }
    return out;
}

function applyMotionSpecToProps(props, animId, t0, dur, popS, resScale) {
    var def = ANIM_DEFS[animId] || ANIM_DEFS.steady;
    var s = resScale || 1;

    if (def.scale) {
        var scProp = props.addProperty("ADBE Text Scale 3D");
        var scVals = [];
        for (var si = 0; si < def.scale.length; si++) {
            var sv = def.scale[si];
            if (si === 0 && def.usePopS && popS && popS !== 100) {
                scVals.push([popS, popS, 100]);
            } else {
                scVals.push([sv[0], sv[1], 100]);
            }
        }
        setKeyframesArr(scProp, buildScaledTimes(t0, dur, def.scaleT), scVals, true);
    }
    if (def.pos) {
        var posProp = props.addProperty("ADBE Text Position 3D");
        var pVals = [];
        for (var pi = 0; pi < def.pos.length; pi++) {
            pVals.push([Math.round(def.pos[pi][0] * s), Math.round(def.pos[pi][1] * s), 0]);
        }
        setKeyframesArr(posProp, buildScaledTimes(t0, dur, def.posT), pVals, true);
    }
    if (def.rot) {
        var rotProp = props.addProperty("ADBE Text Rotation");
        setKeyframesArr(rotProp, buildScaledTimes(t0, dur, def.rotT), def.rot, true);
    }
    if (def.skew) {
        var skProp = props.addProperty("ADBE Text Skew");
        setKeyframesArr(skProp, buildScaledTimes(t0, dur, def.skewT), def.skew, true);
    }
    if (def.track) {
        var trProp = props.addProperty("ADBE Text Tracking Amount");
        setKeyframesArr(trProp, buildScaledTimes(t0, dur, def.trackT), def.track, true);
    }
    return Boolean(def.fade);
}

function resolveAnimDurationSec(animId, popF, fps, minF) {
    var def = ANIM_DEFS[animId] || ANIM_DEFS.steady;
    var frames = (def.fadeF && def.fadeF > 0) ? def.fadeF : Math.max(minF || 2, popF || 4);
    return frames / fps;
}

function addWordRevealAnimators(anims, lineWords, ranges, wordOpts, layerInPoint, fps, forceAllFade) {
    var animStyle = wordOpts.animStyle || "steady";
    var def = ANIM_DEFS[animStyle] || ANIM_DEFS.steady;
    var animDur = resolveAnimDurationSec(animStyle, wordOpts.popF, fps, 2);
    var popScale = (wordOpts.popS && wordOpts.popS !== 100) ? wordOpts.popS : 120;
    var hasFade = Boolean(def.fade || forceAllFade);

    for (var wi = 0; wi < lineWords.length; wi++) {
        var w = lineWords[wi];
        var rg = ranges[wi];
        var needsMotion = (animStyle !== "steady");
        var needsReveal = (wi > 0) || hasFade;

        if (needsMotion || needsReveal) {
            var ma = anims.addProperty("ADBE Text Animator");
            ma.name = animStyle + "_" + wi;
            addIndexSelector(ma, rg.c0, rg.c1);
            var maProps = ma.property("ADBE Text Animator Properties");

            if (wi > 0 || hasFade) {
                var opProp = maProps.addProperty("ADBE Text Opacity");
                if (wi > 0 && !hasFade) {
                    var tHide = Math.max(layerInPoint, w.start - (1 / fps));
                    if (tHide >= w.start) { tHide = w.start - 0.005; }
                    opProp.setValueAtTime(tHide, 0);
                    opProp.setValueAtTime(w.start, 100);
                    try { opProp.setInterpolationTypeAtKey(1, KeyframeInterpolationType.HOLD); } catch (e) {}
                } else {
                    var tStart = (wi > 0) ? Math.max(layerInPoint, w.start) : w.start;
                    if (wi > 0) {
                        var tPre = Math.max(layerInPoint, tStart - (1 / fps));
                        if (tPre < tStart) { opProp.setValueAtTime(tPre, 0); }
                    }
                    opProp.setValueAtTime(tStart, 0);
                    opProp.setValueAtTime(tStart + animDur, 100);
                }
            }
            if (needsMotion) {
                applyMotionSpecToProps(maProps, animStyle, w.start, animDur, popScale, wordOpts.resScale || 1);
            }
        }
    }
}

function addActiveScaleAnimator(anims, lineWords, ranges, wordOpts) {
    var aa = anims.addProperty("ADBE Text Animator");
    aa.name = "ActiveWordSpotlight";
    var aSel = addIndexSelector(aa, ranges[0].c0, ranges[0].c1);
    var aStart = aSel.property("ADBE Text Index Start");
    var aEnd   = aSel.property("ADBE Text Index End");
    var popS   = (wordOpts.popS && wordOpts.popS !== 100) ? wordOpts.popS : 120;
    aa.property("ADBE Text Animator Properties").addProperty("ADBE Text Scale 3D").setValue([popS, popS, 100]);

    for (var wi = 0; wi < lineWords.length; wi++) {
        var rg = ranges[wi];
        aStart.setValueAtTime(lineWords[wi].start, rg.c0);
        aEnd.setValueAtTime(lineWords[wi].start, rg.c1);
        try {
            aStart.setInterpolationTypeAtKey(aStart.numKeys, KeyframeInterpolationType.HOLD);
            aEnd.setInterpolationTypeAtKey(aEnd.numKeys, KeyframeInterpolationType.HOLD);
        } catch (e) {}
    }
}

function addTypewriterAnimator(anims, lineWords, ranges) {
    var tw = anims.addProperty("ADBE Text Animator");
    tw.name = "TypewriterReveal";
    var totalChars = ranges[ranges.length - 1].c1;
    var twSel = addIndexSelector(tw, 0, totalChars);
    var twStart = twSel.property("ADBE Text Index Start");
    twSel.property("ADBE Text Index End").setValue(totalChars);
    tw.property("ADBE Text Animator Properties").addProperty("ADBE Text Opacity").setValue(0);

    for (var wi = 0; wi < lineWords.length; wi++) {
        var w = lineWords[wi];
        var rg = ranges[wi];
        var len = Math.max(1, rg.c1 - rg.c0);
        var wDur = Math.max(0.05, w.end - w.start);
        for (var ci = 0; ci < len; ci++) {
            var tChar = w.start + (wDur * ci) / len;
            twStart.setValueAtTime(tChar, rg.c0 + ci + 1);
            try { twStart.setInterpolationTypeAtKey(twStart.numKeys, KeyframeInterpolationType.HOLD); } catch (e) {}
        }
    }
}

function addProgressiveColorAnimators(anims, lineWords, ranges, wordOpts, layerInPoint, fps) {
    for (var wi = 0; wi < lineWords.length; wi++) {
        var w = lineWords[wi];
        var rg = ranges[wi];
        var pa = anims.addProperty("ADBE Text Animator");
        pa.name = "ProgClr_" + wi;
        addIndexSelector(pa, rg.c0, rg.c1);
        var props = pa.property("ADBE Text Animator Properties");
        var targetCol = wordOpts.multiColor ? w.color_rgb : wordOpts.hiColor;
        props.addProperty("ADBE Text Fill Color").setValue(targetCol);
        var opP = props.addProperty("ADBE Text Opacity");
        var tPre = Math.max(layerInPoint, w.start - (1 / fps));
        if (tPre < w.start) {
            opP.setValueAtTime(tPre, 0);
            try { opP.setInterpolationTypeAtKey(1, KeyframeInterpolationType.HOLD); } catch (e) {}
        }
        opP.setValueAtTime(w.start, 100);
    }
}

function addFullLineMotionAnimator(layer, wordOpts, fps) {
    var animStyle = wordOpts.animStyle || "steady";
    if (animStyle === "steady") { return; }
    var animDur = resolveAnimDurationSec(animStyle, wordOpts.popF, fps, 3);
    var anims = layer.property("ADBE Text Properties").property("ADBE Text Animators");
    var ma = anims.addProperty("ADBE Text Animator");
    ma.name = "LineAnim_" + animStyle;
    ma.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
    var props = ma.property("ADBE Text Animator Properties");
    var t0 = layer.inPoint;
    var popScale = (wordOpts.popS && wordOpts.popS !== 100) ? wordOpts.popS : 120;
    var hasFade = applyMotionSpecToProps(props, animStyle, t0, animDur, popScale, wordOpts.resScale || 1);
    if (hasFade) {
        var opP = props.addProperty("ADBE Text Opacity");
        opP.setValueAtTime(t0, 0);
        opP.setValueAtTime(t0 + animDur, 100);
    }
}

function applyWordAnimators(layer, lineWords, ranges, wordOpts, fps, resScale) {
    var anims = layer.property("ADBE Text Properties").property("ADBE Text Animators");
    setWordAnchorGrouping(layer);
    var opts = {
        mode:       wordOpts.mode,
        animStyle:  wordOpts.animStyle,
        multiColor: wordOpts.multiColor,
        popF:       wordOpts.popF,
        popS:       wordOpts.popS,
        hiColor:    wordOpts.hiColor,
        resScale:   resScale || 1
    };

    if (opts.mode === "karaoke") {
        addKaraokeAnimator(anims, lineWords, ranges, opts);
        return;
    }
    if (opts.mode === "active_scale") {
        if (opts.multiColor && lineWords.length > 1) { addWordColorAnimators(anims, lineWords, ranges); }
        addActiveScaleAnimator(anims, lineWords, ranges, opts);
        return;
    }
    if (opts.mode === "typewriter") {
        if (opts.multiColor && lineWords.length > 1) { addWordColorAnimators(anims, lineWords, ranges); }
        addTypewriterAnimator(anims, lineWords, ranges);
        return;
    }
    if (opts.mode === "prog_color") {
        addProgressiveColorAnimators(anims, lineWords, ranges, opts, layer.inPoint, fps);
        return;
    }
    if (opts.multiColor && lineWords.length > 1) {
        addWordColorAnimators(anims, lineWords, ranges);
    }
    if (opts.mode === "word_reveal" || opts.mode === "wave_word") {
        addWordRevealAnimators(anims, lineWords, ranges, opts, layer.inPoint, fps, opts.mode === "wave_word");
    } else if (opts.mode === "full_line") {
        addFullLineMotionAnimator(layer, opts, fps);
    }
}

function computeResMetrics(comp, style, rowCount) {
    var h = (comp && comp.height > 0) ? comp.height : 1920;
    var resScale = style.resAwareScaling ? (h / 1920.0) : 1.0;
    var fontSize = Math.max(12, Math.round(style.line.size * resScale));
    var strokeW  = Math.max(0.5, Math.round((style.stroke ? style.stroke.width : 3) * resScale * 10) / 10);
    var shadowDist = Math.max(2, Math.round(5 * resScale));
    var shadowSoft = Math.max(3, Math.round(12 * resScale));
    var rows = Math.max(1, rowCount || 1);
    var yPx = h * style.line.posY;
    var minY = fontSize * 0.8;
    var maxY = Math.max(minY, h - fontSize * 0.65 * rows);
    if (yPx < minY) { yPx = minY; }
    if (yPx > maxY) { yPx = maxY; }
    return {
        resScale:   resScale,
        fontSize:   fontSize,
        strokeW:    strokeW,
        shadowDist: shadowDist,
        shadowSoft: shadowSoft,
        yPx:        yPx
    };
}

function encodeAcapMeta(cacheKey, wordsArr, rawSrcStart, rawSrcEnd) {
    var compact = [];
    var rawS = Math.round(Math.max(0, Number(rawSrcStart || 0)) * 1000) / 1000;
    var rawE = Math.round(Math.max(rawS + 0.05, Number(rawSrcEnd || 0.1)) * 1000) / 1000;
    for (var i = 0; i < wordsArr.length; i++) {
        var w = wordsArr[i];
        var rs = (w.rawStart !== undefined) ? w.rawStart : w.start;
        var re = (w.rawEnd !== undefined) ? w.rawEnd : w.end;
        compact.push([
            w.word,
            Math.round(rs * 1000) / 1000,
            Math.round(re * 1000) / 1000,
            w.color_rgb,
            w.rowBreak ? 1 : 0
        ]);
    }
    return "ACAP_META:" + JSON_AC.stringify({ k: cacheKey || "", s: rawS, e: rawE, w: compact });
}

function encodeAcapGroupMeta(cacheKey, groupIdx, rawSrcStart, rawSrcEnd) {
    var rawS = Math.round(Math.max(0, Number(rawSrcStart || 0)) * 1000) / 1000;
    var rawE = Math.round(Math.max(rawS + 0.05, Number(rawSrcEnd || 0.1)) * 1000) / 1000;
    return "ACAP_GRP_META:" + JSON_AC.stringify({ k: cacheKey || "", g: groupIdx || 0, s: rawS, e: rawE });
}

function parseAcapMeta(layer) {
    var cmt = "";
    try { cmt = trimStr(layer.comment); } catch (e) {}
    if (cmt.indexOf("ACAP_META:") === 0) {
        try {
            var parsed = JSON_AC.parse(cmt.substring(10));
            if (parsed && isArr(parsed.w)) {
                var words = [];
                for (var i = 0; i < parsed.w.length; i++) {
                    var item = parsed.w[i];
                    words.push({
                        word:      String(item[0] || ""),
                        start:     Number(item[1] || 0),
                        end:       Number(item[2] || 0.1),
                        rawStart:  Number(item[1] || 0),
                        rawEnd:    Number(item[2] || 0.1),
                        color_rgb: isArr(item[3]) ? item[3] : PALETTE[i % PALETTE.length],
                        rowBreak:  Boolean(item[4])
                    });
                }
                var sVal = (parsed.s !== undefined && parsed.s !== null) ? Number(parsed.s) : layer.inPoint;
                var eVal = (parsed.e !== undefined && parsed.e !== null) ? Number(parsed.e) : layer.outPoint;
                return { cacheKey: parsed.k || "", s: sVal, e: eVal, words: words };
            }
        } catch (e2) {}
    } else if (cmt.indexOf("ACAP_GRP_META:") === 0) {
        try {
            var gParsed = JSON_AC.parse(cmt.substring(14));
            if (gParsed) {
                var gs = (gParsed.s !== undefined && gParsed.s !== null) ? Number(gParsed.s) : layer.inPoint;
                var ge = (gParsed.e !== undefined && gParsed.e !== null) ? Number(gParsed.e) : layer.outPoint;
                return { cacheKey: gParsed.k || "", groupIdx: parseInt(gParsed.g, 10) || 0, s: gs, e: ge, words: null };
            }
        } catch (e3) {}
    } else if (cmt.indexOf("ACAP_KEY:") === 0) {
        return { cacheKey: cmt.substring(9), s: layer.inPoint, e: layer.outPoint, words: null };
    }
    return null;
}

function createControllerNull(comp, captionLayers, posY, cacheKey, topAnchorLayer, metrics) {
    if (!captionLayers || captionLayers.length === 0) { return null; }
    var minIn = captionLayers[0].inPoint;
    var maxOut = captionLayers[0].outPoint;
    for (var i = 1; i < captionLayers.length; i++) {
        if (captionLayers[i].inPoint < minIn) { minIn = captionLayers[i].inPoint; }
        if (captionLayers[i].outPoint > maxOut) { maxOut = captionLayers[i].outPoint; }
    }

    var ctrl = comp.layers.addNull();
    ctrl.name = "ACAP_CTRL";
    ctrl.label = 9;
    try { if (cacheKey) { ctrl.comment = "ACAP_KEY:" + cacheKey; } } catch (e) {}
    ctrl.inPoint = minIn;
    ctrl.outPoint = maxOut;
    var yPx = metrics ? metrics.yPx : (comp.height * posY);
    try {
        var cTf = ctrl.property("ADBE Transform Group");
        cTf.property("ADBE Anchor Point").setValue([0, 0]);
        cTf.property("ADBE Position").setValue([comp.width * 0.5, yPx]);
    } catch (e) {}

    if (topAnchorLayer) {
        try { ctrl.moveBefore(topAnchorLayer); } catch (e) {}
    }

    for (var j = 0; j < captionLayers.length; j++) {
        try {
            captionLayers[j].parent = ctrl;
            captionLayers[j].property("ADBE Transform Group").property("ADBE Position").setValue([0, 0]);
        } catch (e) {}
    }
    return ctrl;
}

function clearPropKeyframes(prop, defaultVal) {
    try {
        while (prop.numKeys > 0) { prop.removeKey(prop.numKeys); }
        if (defaultVal !== undefined) { prop.setValue(defaultVal); }
    } catch (e) {}
}

function applyTransformAnimFromDef(tf, animId, t0, dur, popS, resScale) {
    var defSingle = ANIM_DEFS[animId] || ANIM_DEFS.steady;
    var curPos = tf.property("ADBE Position").value;
    if (defSingle.scale) {
        var sc2 = [];
        for (var s2 = 0; s2 < defSingle.scale.length; s2++) {
            var v2 = defSingle.scale[s2];
            sc2.push((s2 === 0 && defSingle.usePopS) ? [popS, popS] : [v2[0], v2[1]]);
        }
        setKeyframesArr(tf.property("ADBE Scale"), buildScaledTimes(t0, dur, defSingle.scaleT), sc2, true);
    }
    if (defSingle.pos) {
        var p2 = [];
        for (var pi2 = 0; pi2 < defSingle.pos.length; pi2++) {
            p2.push([curPos[0] + defSingle.pos[pi2][0] * resScale, curPos[1] + defSingle.pos[pi2][1] * resScale]);
        }
        setKeyframesArr(tf.property("ADBE Position"), buildScaledTimes(t0, dur, defSingle.posT), p2, true);
    }
    if (defSingle.rot) {
        setKeyframesArr(tf.property("ADBE Rotation"), buildScaledTimes(t0, dur, defSingle.rotT), defSingle.rot, true);
    }
    if (defSingle.fade) {
        setKeyframesArr(tf.property("ADBE Opacity"), [t0, t0 + dur], [0, 100], false);
    }
}

function clearLayerAnimatorsAndShadow(layer) {
    try {
        var anims = layer.property("ADBE Text Properties").property("ADBE Text Animators");
        while (anims.numProperties > 0) { anims.property(1).remove(); }
    } catch (e) {}
    try {
        var fx = layer.property("ADBE Effect Parade");
        for (var fi = fx.numProperties; fi >= 1; fi--) {
            if (fx.property(fi).matchName === "ADBE Drop Shadow") { fx.property(fi).remove(); }
        }
    } catch (e) {}
}

function applyDocAndShadow(layer, textStr, docFillColor, style, metrics) {
    var fontEntry = style.resolveFontForText ? style.resolveFontForText(textStr) : style.fontEntry;
    var tdProp = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var doc = tdProp.value;
    doc.text = textStr;
    if (fontEntry) {
        try { if (fontEntry.fontObj) { doc.fontObject = fontEntry.fontObj; } } catch (e) {}
        try { if (fontEntry.psName)  { doc.font = fontEntry.psName; } } catch (e) {}
    }
    try { doc.fontSize = metrics.fontSize; } catch (e) {}
    try { doc.justification = ParagraphJustification.CENTER_JUSTIFY; } catch (e) {}

    if (!style.plain) {
        doc.applyFill = true;
        doc.fillColor = docFillColor;
        try {
            if (style.stroke && style.stroke.enabled) {
                doc.applyStroke = true;
                doc.strokeColor = style.stroke.colorRgb;
                doc.strokeWidth = metrics.strokeW;
                doc.strokeOverFill = false;
            } else {
                doc.applyStroke = false;
            }
        } catch (e) {}
    } else {
        try { doc.applyStroke = false; } catch (e) {}
    }
    tdProp.setValue(doc);

    clearLayerAnimatorsAndShadow(layer);
    if (!style.plain && style.line.shadow) {
        try {
            var ds = layer.property("ADBE Effect Parade").addProperty("ADBE Drop Shadow");
            ds.property("ADBE Drop Shadow-0001").setValue([0, 0, 0, 1]);
            ds.property("ADBE Drop Shadow-0002").setValue(200);
            ds.property("ADBE Drop Shadow-0003").setValue(135);
            ds.property("ADBE Drop Shadow-0004").setValue(metrics.shadowDist);
            ds.property("ADBE Drop Shadow-0005").setValue(metrics.shadowSoft);
        } catch (e) {}
    }
}

function applyStylingToCaptionLayer(comp, layer, ld, style, idx, updatePosition) {
    var fps = comp.frameRate || 30;
    var layout = formatCaptionWordsLayout(ld.words);
    var metrics = computeResMetrics(comp, style, layout.rowCount);

    var basePos = (layer.parent && layer.parent.name === "ACAP_CTRL") ? [0, 0] : [comp.width * 0.5, metrics.yPx];
    var tf = layer.property("ADBE Transform Group");
    clearPropKeyframes(tf.property("ADBE Position"), updatePosition ? basePos : undefined);
    clearPropKeyframes(tf.property("ADBE Scale"), [100, 100]);
    clearPropKeyframes(tf.property("ADBE Rotation"), 0);
    clearPropKeyframes(tf.property("ADBE Opacity"), 100);

    if (!style.plain && style.word.mode === "single_word" && style.word.animStyle !== "steady") {
        try {
            var popS = (style.word.popS && style.word.popS !== 100) ? style.word.popS : 120;
            var dur = resolveAnimDurationSec(style.word.animStyle, style.word.popF, fps, 3);
            applyTransformAnimFromDef(tf, style.word.animStyle, layer.inPoint, dur, popS, metrics.resScale);
        } catch (e) {}
    }

    var docFillColor = style.word.baseColor;
    if (!style.plain) {
        if (style.word.mode === "single_word" && style.word.multiColor) {
            docFillColor = ld.words[0].color_rgb;
        } else if (style.word.lineAlt) {
            docFillColor = (idx % 2 === 0) ? style.word.baseColor : style.word.hiColor;
        }
    }
    applyDocAndShadow(layer, layout.text, docFillColor, style, metrics);

    if (!style.plain && style.word.mode !== "single_word") {
        applyWordAnimators(layer, ld.words, layout.ranges, style.word, fps, metrics.resScale);
    }
    return metrics;
}

function createCaptionLayer(comp, ld, style, idx, anchorTarget, prevLayer, cacheKey) {
    var fps = comp.frameRate || 30;
    var inF = Math.round(ld.start * fps);
    var outF = Math.round(ld.end * fps);
    if (outF <= inF) { outF = inF + 2; }

    var layout = formatCaptionWordsLayout(ld.words);
    var layer = comp.layers.addText(layout.text);
    var numStr = (idx + 1) < 10 ? ("0" + (idx + 1)) : String(idx + 1);
    var cleanPreview = layout.text.replace(/\r/g, " ").substring(0, 18);
    layer.name = "ACAP_" + numStr + "_" + cleanPreview;
    layer.label = 11;
    layer.inPoint = inF / fps;
    layer.outPoint = outF / fps;
    try {
        var genShift = (ld.words.length > 0 && ld.words[0].rawStart !== undefined) ? (ld.words[0].start - ld.words[0].rawStart) : 0;
        layer.comment = encodeAcapMeta(cacheKey, ld.words, Math.max(0, ld.start - genShift), Math.max(0.05, ld.end - genShift));
    } catch (e) {}

    // Place ABOVE selected comp layer in timeline stack
    try {
        if (anchorTarget) {
            layer.moveBefore(anchorTarget);
        } else if (prevLayer) {
            layer.moveAfter(prevLayer);
        }
    } catch (e) {}

    applyStylingToCaptionLayer(comp, layer, ld, style, idx, true);
    return layer;
}

var HYBRID_GROUP_LABELS = [11, 9, 10, 14];

function computeHybridWordTiming(w, grpIn, grpOut, style, fps) {
    var mode = style.word.mode;
    var simultaneous = (mode === "karaoke" || mode === "active_scale" || mode === "prog_color" || mode === "full_line");
    var inPt = grpIn;
    if (style.hybridInPointMode !== "group" && !simultaneous) {
        inPt = Math.max(grpIn, Math.round(w.start * fps) / fps);
        if (inPt > grpOut - (2 / fps)) { inPt = Math.max(grpIn, grpOut - (2 / fps)); }
    }
    var outPt = grpOut;
    if (mode === "single_word") {
        outPt = Math.min(grpOut, Math.max(inPt + (2 / fps), Math.round(w.end * fps) / fps));
    }
    return { inPoint: inPt, outPoint: outPt };
}

function layoutHybridGroupWords(wordEntries, metrics) {
    if (!wordEntries || wordEntries.length === 0) { return; }
    var rows = [];
    var curRow = [];
    for (var i = 0; i < wordEntries.length; i++) {
        var ent = wordEntries[i];
        if (ent.rowBreak && curRow.length > 0) {
            rows.push(curRow);
            curRow = [];
        }
        var r = null;
        try { r = ent.layer.sourceRectAtTime(ent.layer.inPoint + 0.01, false); } catch (e) {}
        var hasRect = Boolean(r && typeof r.width === "number" && r.width > 0);
        var txt = String(ent.word || "");
        var wWidth = hasRect ? r.width : Math.max(metrics.fontSize * 0.45, txt.length * metrics.fontSize * 0.54);
        var cx = hasRect ? (r.left + r.width * 0.5) : 0;
        var cy = -metrics.fontSize * 0.35;
        curRow.push({ layer: ent.layer, width: wWidth, cx: cx, cy: cy });
    }
    if (curRow.length > 0) { rows.push(curRow); }

    var spaceW = Math.max(8, Math.round(metrics.fontSize * 0.28));
    var rowStepY = Math.round(metrics.fontSize * 1.18);
    var rowCount = rows.length;

    for (var ri = 0; ri < rowCount; ri++) {
        var row = rows[ri];
        var totalW = (row.length - 1) * spaceW;
        for (var wi = 0; wi < row.length; wi++) { totalW += row[wi].width; }
        var curX = -totalW * 0.5;
        var yRow = (ri - (rowCount - 1) * 0.5) * rowStepY;
        for (var wi2 = 0; wi2 < row.length; wi2++) {
            var item = row[wi2];
            var xPos = curX + item.width * 0.5;
            try {
                var tf = item.layer.property("ADBE Transform Group");
                tf.property("ADBE Anchor Point").setValue([item.cx, item.cy]);
                tf.property("ADBE Position").setValue([xPos, yRow]);
            } catch (e2) {}
            curX += item.width + spaceW;
        }
    }
}

function applyHybridWordAnimations(wordLyr, w, grpIn, style, metrics, fps) {
    if (style.plain) { return; }
    var mode = style.word.mode;
    var animStyle = style.word.animStyle || "steady";
    var popS = (style.word.popS && style.word.popS !== 100) ? style.word.popS : 120;
    var dur = resolveAnimDurationSec(animStyle, style.word.popF, fps, 2);
    var len = Math.max(1, String(w.word || "").length);
    var tf = wordLyr.property("ADBE Transform Group");
    var tAnim = (style.hybridInPointMode === "word" && mode !== "full_line") ? wordLyr.inPoint : Math.max(grpIn, w.start);
    if (mode === "full_line") { tAnim = grpIn; }

    if (mode === "typewriter") {
        var animsTw = wordLyr.property("ADBE Text Properties").property("ADBE Text Animators");
        addTypewriterAnimator(animsTw, [w], [{ c0: 0, c1: len }]);
        return;
    }

    if (mode === "karaoke") {
        var animsK = wordLyr.property("ADBE Text Properties").property("ADBE Text Animators");
        var ka = animsK.addProperty("ADBE Text Animator");
        ka.name = "KaraokeWord";
        addIndexSelector(ka, 0, len);
        var kaP = ka.property("ADBE Text Animator Properties");
        kaP.addProperty("ADBE Text Fill Color").setValue(style.word.hiColor);
        var opK = kaP.addProperty("ADBE Text Opacity");
        if (w.start > grpIn) {
            opK.setValueAtTime(Math.max(grpIn, w.start - (1 / fps)), 0);
            try { opK.setInterpolationTypeAtKey(opK.numKeys, KeyframeInterpolationType.HOLD); } catch (e) {}
        }
        opK.setValueAtTime(w.start, 100);
        try { opK.setInterpolationTypeAtKey(opK.numKeys, KeyframeInterpolationType.HOLD); } catch (e2) {}
        if (w.end < wordLyr.outPoint) {
            opK.setValueAtTime(w.end, 0);
            try { opK.setInterpolationTypeAtKey(opK.numKeys, KeyframeInterpolationType.HOLD); } catch (e3) {}
        }
        if (style.word.popF > 0 && popS !== 100) {
            setKeyframesArr(tf.property("ADBE Scale"), [w.start, Math.min(w.end, w.start + dur), w.end], [[popS, popS], [popS, popS], [100, 100]], true);
        }
        return;
    }

    if (mode === "active_scale") {
        var tMid = Math.min(w.end, w.start + dur);
        setKeyframesArr(tf.property("ADBE Scale"), [w.start, tMid, w.end], [[popS, popS], [popS, popS], [100, 100]], true);
        return;
    }

    if (mode === "prog_color") {
        var animsPc = wordLyr.property("ADBE Text Properties").property("ADBE Text Animators");
        var pa = animsPc.addProperty("ADBE Text Animator");
        pa.name = "ProgClrWord";
        addIndexSelector(pa, 0, len);
        var paP = pa.property("ADBE Text Animator Properties");
        paP.addProperty("ADBE Text Fill Color").setValue(style.word.multiColor ? w.color_rgb : style.word.hiColor);
        var opP = paP.addProperty("ADBE Text Opacity");
        if (w.start > grpIn) {
            opP.setValueAtTime(Math.max(grpIn, w.start - (1 / fps)), 0);
            try { opP.setInterpolationTypeAtKey(opP.numKeys, KeyframeInterpolationType.HOLD); } catch (e4) {}
        }
        opP.setValueAtTime(w.start, 100);
        return;
    }

    // Standard entrance animations (word_reveal / wave_word / full_line / single_word)
    var def = ANIM_DEFS[animStyle] || ANIM_DEFS.steady;
    if (animStyle !== "steady") {
        applyTransformAnimFromDef(tf, animStyle, tAnim, dur, popS, metrics.resScale);
        if (def.skew || def.track) {
            var animsExtra = wordLyr.property("ADBE Text Properties").property("ADBE Text Animators");
            var ea = animsExtra.addProperty("ADBE Text Animator");
            ea.name = "WordAnim_" + animStyle;
            addIndexSelector(ea, 0, len);
            var eaP = ea.property("ADBE Text Animator Properties");
            if (def.skew)  { setKeyframesArr(eaP.addProperty("ADBE Text Skew"), buildScaledTimes(tAnim, dur, def.skewT), def.skew, true); }
            if (def.track) { setKeyframesArr(eaP.addProperty("ADBE Text Tracking Amount"), buildScaledTimes(tAnim, dur, def.trackT), def.track, true); }
        }
    } else if (mode === "wave_word") {
        setKeyframesArr(tf.property("ADBE Opacity"), [tAnim, tAnim + dur], [0, 100], false);
    }
}

function createHybridCaptionGroup(comp, ld, style, gIdx, anchorTarget, prevLayer, cacheKey) {
    var fps = comp.frameRate || 30;
    var inF = Math.round(ld.start * fps);
    var outF = Math.round(ld.end * fps);
    if (outF <= inF) { outF = inF + 2; }
    var grpIn = inF / fps;
    var grpOut = outF / fps;

    var grpStr = (gIdx + 1) < 10 ? ("0" + (gIdx + 1)) : String(gIdx + 1);
    var grpLabel = HYBRID_GROUP_LABELS[gIdx % HYBRID_GROUP_LABELS.length];

    // Row count for resolution Pos Y clamping
    var rowCount = 1;
    for (var rc = 1; rc < ld.words.length; rc++) {
        if (ld.words[rc].rowBreak) { rowCount++; }
    }
    var metrics = computeResMetrics(comp, style, rowCount);

    var grpNull = comp.layers.addNull();
    grpNull.name = "ACAP_GRP_" + grpStr;
    grpNull.label = grpLabel;
    grpNull.inPoint = grpIn;
    grpNull.outPoint = grpOut;
    try {
        var gTf = grpNull.property("ADBE Transform Group");
        gTf.property("ADBE Anchor Point").setValue([0, 0]);
        gTf.property("ADBE Position").setValue([comp.width * 0.5, metrics.yPx]);
    } catch (e) {}
    try {
        var gShift = (ld.words.length > 0 && ld.words[0].rawStart !== undefined) ? (ld.words[0].start - ld.words[0].rawStart) : 0;
        grpNull.comment = encodeAcapGroupMeta(cacheKey, gIdx, Math.max(0, ld.start - gShift), Math.max(0.05, ld.end - gShift));
    } catch (e2) {}

    try {
        if (anchorTarget) { grpNull.moveBefore(anchorTarget); }
        else if (prevLayer) { grpNull.moveAfter(prevLayer); }
    } catch (e3) {}

    var lastCreated = grpNull;
    var wordEntries = [];
    for (var wi = 0; wi < ld.words.length; wi++) {
        var w = ld.words[wi];
        var wStr = (wi + 1) < 10 ? ("0" + (wi + 1)) : String(wi + 1);
        var wLayer = comp.layers.addText(w.word);
        wLayer.name = "ACAP_G" + grpStr + "_W" + wStr + "_" + String(w.word).substring(0, 14);
        wLayer.label = grpLabel;

        var timing = computeHybridWordTiming(w, grpIn, grpOut, style, fps);
        wLayer.inPoint = timing.inPoint;
        wLayer.outPoint = timing.outPoint;
        try {
            var wShift = (w.rawStart !== undefined) ? (w.start - w.rawStart) : 0;
            wLayer.comment = encodeAcapMeta(cacheKey, [w], Math.max(0, grpIn - wShift), Math.max(0.05, grpOut - wShift));
        } catch (e4) {}

        try { wLayer.moveAfter(lastCreated); } catch (e5) {}
        wLayer.parent = grpNull;
        lastCreated = wLayer;

        var wFill = style.word.baseColor;
        if (!style.plain) {
            if (style.word.multiColor) { wFill = w.color_rgb; }
            else if (style.word.lineAlt) { wFill = (gIdx % 2 === 0) ? style.word.baseColor : style.word.hiColor; }
        }
        applyDocAndShadow(wLayer, w.word, wFill, style, metrics);
        wordEntries.push({ layer: wLayer, word: w.word, rowBreak: Boolean(w.rowBreak), wObj: w });
    }

    // Measure text bounds & lay out centered multi-row coordinates BEFORE adding scale/slide transforms
    layoutHybridGroupWords(wordEntries, metrics);

    for (var ai = 0; ai < wordEntries.length; ai++) {
        applyHybridWordAnimations(wordEntries[ai].layer, wordEntries[ai].wObj, grpIn, style, metrics, fps);
    }

    return { groupLayer: grpNull, tailLayer: lastCreated };
}

function isCaptionTextLayer(lyr) {
    if (!lyr || lyr.name.indexOf("ACAP_") !== 0) { return false; }
    if (lyr.name === "ACAP_CTRL" || lyr.name === "ACAP_SAFE_GUIDE" || lyr.name.indexOf("ACAP_GRP_") === 0) { return false; }
    try { return Boolean(lyr.property("ADBE Text Properties") && lyr.property("ADBE Text Properties").property("ADBE Text Document")); } catch (e) { return false; }
}

function restyleHybridGroups(comp, grpLayers, ctrlNull, style) {
    var fps = comp.frameRate || 30;
    var offSec = Number(style.word.offsetSec || 0);
    var firstMetrics = computeResMetrics(comp, style, style.line.maxLines || 1);

    app.beginUndoGroup("AutoCaption Re-style Hybrid");
    try {
        if (ctrlNull) {
            try { ctrlNull.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width * 0.5, firstMetrics.yPx]); } catch (e) {}
        }
        for (var gi = 0; gi < grpLayers.length; gi++) {
            var grp = grpLayers[gi];
            var gMeta = parseAcapMeta(grp);
            if (gMeta) {
                var newGIn  = Math.max(0, gMeta.s + offSec);
                var newGOut = Math.max(newGIn + (2 / fps), gMeta.e + offSec);
                grp.inPoint  = Math.round(newGIn * fps) / fps;
                grp.outPoint = Math.round(newGOut * fps) / fps;
            }
            var childWords = [];
            for (var li = 1; li <= comp.numLayers; li++) {
                var c = comp.layer(li);
                if (c.parent === grp && isCaptionTextLayer(c)) {
                    childWords.push(c);
                }
            }
            if (childWords.length === 0) { continue; }

            var rawWordsForGrp = [];
            var rowCount = 1;
            for (var ci = 0; ci < childWords.length; ci++) {
                var wl = childWords[ci];
                var wm = parseAcapMeta(wl);
                var liveTxt = "";
                try { liveTxt = trimStr(wl.property("ADBE Text Properties").property("ADBE Text Document").value.text); } catch (e2) {}
                var wRaw = (wm && wm.words && wm.words.length > 0) ? wm.words[0] : null;
                var wWordTxt = liveTxt || (wRaw ? wRaw.word : "");
                if (wRaw) {
                    var liveC = stripEdgePunctuation(liveTxt).toLowerCase();
                    var metaC = stripEdgePunctuation(wRaw.word).toLowerCase();
                    if (liveC === metaC) { wWordTxt = wRaw.word; }
                }
                var rb = wRaw ? Boolean(wRaw.rowBreak) : false;
                if (ci > 0 && rb) { rowCount++; }
                rawWordsForGrp.push({
                    word:      wWordTxt,
                    start:     wRaw ? wRaw.rawStart : wl.inPoint,
                    end:       wRaw ? wRaw.rawEnd : wl.outPoint,
                    rawStart:  wRaw ? wRaw.rawStart : wl.inPoint,
                    rawEnd:    wRaw ? wRaw.rawEnd : wl.outPoint,
                    color_rgb: wRaw ? wRaw.color_rgb : PALETTE[ci % PALETTE.length],
                    rowBreak:  rb
                });
            }
            var prepGrp = prepareWords(rawWordsForGrp, style.word);
            var metrics = computeResMetrics(comp, style, rowCount);
            try {
                grp.property("ADBE Transform Group").property("ADBE Position").setValue(
                    (ctrlNull && grp.parent === ctrlNull) ? [0, 0] : [comp.width * 0.5, metrics.yPx]
                );
            } catch (e3) {}

            var wordEntries = [];
            for (var wi = 0; wi < childWords.length && wi < prepGrp.length; wi++) {
                var wLyr = childWords[wi];
                var pw = prepGrp[wi];
                var tSpec = computeHybridWordTiming(pw, grp.inPoint, grp.outPoint, style, fps);
                wLyr.inPoint = tSpec.inPoint;
                wLyr.outPoint = tSpec.outPoint;

                var tfW = wLyr.property("ADBE Transform Group");
                clearPropKeyframes(tfW.property("ADBE Position"), undefined);
                clearPropKeyframes(tfW.property("ADBE Scale"), [100, 100]);
                clearPropKeyframes(tfW.property("ADBE Rotation"), 0);
                clearPropKeyframes(tfW.property("ADBE Opacity"), 100);

                var wFill = style.word.baseColor;
                if (!style.plain) {
                    if (style.word.multiColor) { wFill = pw.color_rgb; }
                    else if (style.word.lineAlt) { wFill = (gi % 2 === 0) ? style.word.baseColor : style.word.hiColor; }
                }
                applyDocAndShadow(wLyr, pw.word, wFill, style, metrics);
                try {
                    var wmOld = parseAcapMeta(wLyr);
                    var kOld = wmOld ? wmOld.cacheKey : (gMeta ? gMeta.cacheKey : "");
                    wLyr.comment = encodeAcapMeta(kOld, [pw], gMeta ? gMeta.s : Math.max(0, grp.inPoint - offSec), gMeta ? gMeta.e : Math.max(0.05, grp.outPoint - offSec));
                } catch (e4) {}
                wordEntries.push({ layer: wLyr, word: pw.word, rowBreak: pw.rowBreak, wObj: pw });
            }
            layoutHybridGroupWords(wordEntries, metrics);
            for (var ai = 0; ai < wordEntries.length; ai++) {
                applyHybridWordAnimations(wordEntries[ai].layer, wordEntries[ai].wObj, grp.inPoint, style, metrics, fps);
            }
        }
    } finally {
        app.endUndoGroup();
    }
    return grpLayers.length;
}

function restyleExistingACAPLayers(comp, style) {
    var targets = [];
    var grpLayers = [];
    var ctrlNull = null;
    for (var i = 1; i <= comp.numLayers; i++) {
        var lyr = comp.layer(i);
        if (lyr.name === "ACAP_CTRL") { ctrlNull = lyr; }
        else if (lyr.name.indexOf("ACAP_GRP_") === 0) { grpLayers.push(lyr); }
        else if (isCaptionTextLayer(lyr)) { targets.push(lyr); }
    }
    if (grpLayers.length > 0) {
        return restyleHybridGroups(comp, grpLayers, ctrlNull, style);
    }
    if (targets.length === 0) { return 0; }

    var fps = comp.frameRate || 30;
    var firstMetrics = computeResMetrics(comp, style, style.line.maxLines || 1);
    var offSec = Number(style.word.offsetSec || 0);

    app.beginUndoGroup("AutoCaption Re-style");
    try {
        if (ctrlNull) {
            try { ctrlNull.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width * 0.5, firstMetrics.yPx]); } catch (e) {}
        }

        for (var k = 0; k < targets.length; k++) {
            var capLyr = targets[k];
            var meta = parseAcapMeta(capLyr);
            var docTxt = "";
            try { docTxt = capLyr.property("ADBE Text Properties").property("ADBE Text Document").value.text; } catch (e) {}

            var baseWords = (meta && meta.words && meta.words.length > 0) ? meta.words : null;
            var currentLines = buildRowsFromTextLines(docTxt, capLyr.inPoint, capLyr.outPoint, baseWords);

            // Preserve user's timeline text edits while keeping raw Whisper timings when word counts match
            var useMeta = (baseWords && baseWords.length === currentLines.length);
            var ldWordsInput = currentLines;
            if (useMeta) {
                ldWordsInput = [];
                for (var mw = 0; mw < baseWords.length; mw++) {
                    var liveCore = stripEdgePunctuation(currentLines[mw].word).toLowerCase();
                    var metaCore = stripEdgePunctuation(baseWords[mw].word).toLowerCase();
                    ldWordsInput.push({
                        word:      (liveCore === metaCore) ? baseWords[mw].word : currentLines[mw].word,
                        start:     baseWords[mw].start,
                        end:       baseWords[mw].end,
                        rawStart:  baseWords[mw].rawStart,
                        rawEnd:    baseWords[mw].rawEnd,
                        color_rgb: baseWords[mw].color_rgb,
                        rowBreak:  currentLines[mw].rowBreak
                    });
                }
            }
            var prep = prepareWords(ldWordsInput, style.word);

            if (useMeta && meta) {
                var newIn  = Math.max(0, meta.s + offSec);
                var newOut = Math.max(newIn + (2 / fps), meta.e + offSec);
                capLyr.inPoint  = Math.round(newIn * fps) / fps;
                capLyr.outPoint = Math.round(newOut * fps) / fps;
            }
            var rawBaseIn  = (useMeta && meta) ? meta.s : Math.max(0, capLyr.inPoint - offSec);
            var rawBaseOut = (useMeta && meta) ? meta.e : Math.max(rawBaseIn + 0.05, capLyr.outPoint - offSec);
            try { capLyr.comment = encodeAcapMeta(meta ? meta.cacheKey : "", prep, rawBaseIn, rawBaseOut); } catch (e) {}
            applyStylingToCaptionLayer(comp, capLyr, { words: prep, start: capLyr.inPoint, end: capLyr.outPoint }, style, k, true);
        }
    } finally {
        app.endUndoGroup();
    }
    return targets.length;
}

function toggleSafeZoneGuide(comp) {
    if (!comp) { return false; }
    for (var i = comp.numLayers; i >= 1; i--) {
        var existing = comp.layer(i);
        if (existing && existing.name === "ACAP_SAFE_GUIDE") {
            try { existing.locked = false; existing.remove(); } catch (e) {}
            return false;
        }
    }

    var w = comp.width || 1080;
    var h = comp.height || 1920;
    var guide = comp.layers.addShape();
    guide.name = "ACAP_SAFE_GUIDE";
    guide.guideLayer = true;
    guide.label = 14;
    guide.inPoint = 0;
    guide.outPoint = comp.duration;
    try { if (comp.numLayers > 1) { guide.moveBefore(comp.layer(1)); } } catch (e) {}

    function addGuideBox(name, sizeArr, posArr, colorRgb, opacityVal, isStroke) {
        try {
            var root = guide.property("ADBE Root Vectors Group");
            var grp = root.addProperty("ADBE Vector Group");
            grp.name = name;
            var vecs = grp.property("ADBE Vectors Group");
            vecs.addProperty("ADBE Vector Shape - Rect");
            if (isStroke) { vecs.addProperty("ADBE Vector Graphic - Stroke"); }
            else { vecs.addProperty("ADBE Vector Graphic - Fill"); }

            var rect = vecs.property("ADBE Vector Shape - Rect");
            rect.property("ADBE Vector Rect Size").setValue(sizeArr);
            rect.property("ADBE Vector Rect Position").setValue([posArr[0] - w * 0.5, posArr[1] - h * 0.5]);
            if (isStroke) {
                var st = vecs.property("ADBE Vector Graphic - Stroke");
                st.property("ADBE Vector Stroke Color").setValue([colorRgb[0], colorRgb[1], colorRgb[2], 1]);
                st.property("ADBE Vector Stroke Width").setValue(3);
                st.property("ADBE Vector Stroke Opacity").setValue(opacityVal);
            } else {
                var fl = vecs.property("ADBE Vector Graphic - Fill");
                fl.property("ADBE Vector Fill Color").setValue([colorRgb[0], colorRgb[1], colorRgb[2], 1]);
                fl.property("ADBE Vector Fill Opacity").setValue(opacityVal);
            }
        } catch (e) {}
    }

    // Reels/Shorts non-safe UI overlay overlays + cyan Safe Caption frame
    addGuideBox("Bottom_Reels_UI", [w, h * 0.22],       [w * 0.5,  h * 0.89], [1, 0.2, 0.2], 22, false);
    addGuideBox("Right_Icons_UI",  [w * 0.14, h * 0.42],[w * 0.93, h * 0.57], [1, 0.2, 0.2], 22, false);
    addGuideBox("Top_Bar_UI",      [w, h * 0.10],       [w * 0.5,  h * 0.05], [1, 0.2, 0.2], 18, false);
    addGuideBox("Safe_Caption_Box",[w * 0.80, h * 0.66],[w * 0.47, h * 0.44], [0, 0.9, 1.0], 80, true);
    try { guide.locked = true; } catch (e) {}
    return true;
}

function generateForTargets(comp, targetSpec, rawWords, style, cacheKey, onProgress) {
    var createdRoots = [];
    var isHybrid = (style.generationMode === "hybrid");
    var singleWordGrouping = !isHybrid && (style.word.mode === "single_word");
    var wordsAll = prepareWords(rawWords, style.word);

    function emitBlock(ld, idx, anchorTarget, prevTail) {
        if (isHybrid) {
            var res = createHybridCaptionGroup(comp, ld, style, idx, anchorTarget, prevTail, cacheKey);
            createdRoots.push(res.groupLayer);
            return res.tailLayer;
        }
        var layer = createCaptionLayer(comp, ld, style, idx, anchorTarget, prevTail, cacheKey);
        createdRoots.push(layer);
        return layer;
    }

    app.beginUndoGroup("AutoCaption Generate");
    try {
        clearACAPLayers(comp, cacheKey, false);

        if (targetSpec.kind === "batch" && targetSpec.layers && targetSpec.layers.length > 0) {
            var sortedTargets = targetSpec.layers.slice().sort(function (a, b) { return a.index - b.index; });
            var globalIdx = 0;
            for (var bi = 0; bi < sortedTargets.length; bi++) {
                var targetLyr = sortedTargets[bi];
                var lStart = Math.max(0, targetLyr.inPoint);
                var lEnd   = Math.min(comp.duration, targetLyr.outPoint);
                var sliceWords = [];
                for (var wi = 0; wi < wordsAll.length; wi++) {
                    var w = wordsAll[wi];
                    var mid = (w.start + w.end) * 0.5;
                    if (mid >= lStart - 0.05 && mid <= lEnd + 0.05) {
                        sliceWords.push({
                            word: w.word,
                            start: Math.max(lStart, w.start),
                            end: Math.min(lEnd, Math.max(lStart + 0.05, w.end)),
                            rawStart: w.rawStart,
                            rawEnd: w.rawEnd,
                            color_rgb: w.color_rgb
                        });
                    }
                }
                if (sliceWords.length === 0) { continue; }
                var bLines = groupLines(sliceWords, style.line, singleWordGrouping);
                var batchTail = null;
                for (var bli = 0; bli < bLines.length; bli++) {
                    batchTail = emitBlock(bLines[bli], globalIdx++, (bli === 0 ? targetLyr : null), batchTail);
                }
            }
            if (onProgress) { onProgress(createdRoots.length, Math.max(1, createdRoots.length)); }
        } else {
            var singleTarget = (targetSpec.kind === "layer") ? targetSpec.layer : null;
            var filteredWords = wordsAll;
            if (targetSpec.kind === "work_area") {
                var wa0 = Math.max(0, comp.workAreaStart);
                var wa1 = Math.min(comp.duration, wa0 + comp.workAreaDuration);
                filteredWords = [];
                for (var wai = 0; wai < wordsAll.length; wai++) {
                    var ww = wordsAll[wai];
                    var wMid = (ww.start + ww.end) * 0.5;
                    if (wMid >= wa0 - 0.05 && wMid <= wa1 + 0.05) { filteredWords.push(ww); }
                }
            }
            var lines = groupLines(filteredWords, style.line, singleWordGrouping);
            var prevTail = null;
            for (var i = 0; i < lines.length; i++) {
                if (onProgress) { onProgress(i + 1, lines.length); }
                prevTail = emitBlock(lines[i], i, (i === 0 ? singleTarget : null), prevTail);
                if (i % 6 === 0) { try { $.sleep(0); } catch (e) {} }
            }
        }

        if (!style.plain && style.useControllerNull && createdRoots.length > 0) {
            var ctrlMetrics = computeResMetrics(comp, style, style.line.maxLines || 1);
            createControllerNull(comp, createdRoots, style.line.posY, cacheKey, createdRoots[0], ctrlMetrics);
        }
    } finally {
        app.endUndoGroup();
    }
    return createdRoots.length;
}

function clearACAPLayers(comp, onlyCacheKey, includeGuide) {
    var removed = 0;
    var tag = onlyCacheKey ? ("ACAP_KEY:" + onlyCacheKey) : "";
    app.beginUndoGroup("AutoCaption Clear");
    try {
        for (var i = comp.numLayers; i >= 1; i--) {
            try {
                var lyr = comp.layer(i);
                if (lyr.name.indexOf("ACAP_") !== 0) { continue; }
                if (!includeGuide && lyr.name === "ACAP_SAFE_GUIDE") { continue; }
                if (onlyCacheKey) {
                    var meta = parseAcapMeta(lyr);
                    var keyHit = (meta && meta.cacheKey === onlyCacheKey) || (trimStr(lyr.comment) === tag);
                    if (!keyHit) { continue; }
                }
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

function formatEtaSec(sec) {
    var s = Math.max(0, Math.round(Number(sec) || 0));
    if (s <= 0) { return ""; }
    if (s < 60) { return "~" + s + "s"; }
    var m = Math.floor(s / 60);
    var rem = s % 60;
    return "~" + m + "m " + rem + "s";
}

function cancelActiveTranscription() {
    var st = $.global.__AC_ActiveJob;
    stopActiveBackgroundTask();
    if (st) {
        if (st.cancelPath) {
            try {
                var cf = new File(st.cancelPath);
                if (cf.open("w")) { cf.write("CANCEL"); cf.close(); }
            } catch (e) {}
        }
        if (st.pidPath) {
            try {
                var pf = new File(st.pidPath);
                if (pf.exists && pf.open("r")) {
                    var pidVal = parseInt(trimStr(pf.read()), 10);
                    pf.close();
                    if (!isNaN(pidVal) && pidVal > 0) {
                        system.callSystem('cmd.exe /c taskkill /F /PID ' + pidVal + ' /T >nul 2>&1');
                    }
                    try { pf.remove(); } catch (e2) {}
                }
            } catch (e3) {}
        }
    }
    $.global.__AC_ActiveJob = null;
}

function launchAsyncTranscription(jobObj, callbacks) {
    cancelActiveTranscription();

    var workDir = getWorkDir();
    var jobPath    = workDir + "\\ac_job.json";
    var progPath   = workDir + "\\ac_prog.json";
    var donePath   = workDir + "\\ac_done.flag";
    var logPath    = workDir + "\\ac_run.log";
    var pidPath    = workDir + "\\ac_pid.txt";
    var cancelPath = workDir + "\\ac_cancel.flag";
    var batPath    = workDir + "\\ac_run.bat";
    var vbsPath    = workDir + "\\ac_run.vbs";

    var filesToClear = [progPath, donePath, logPath, pidPath, cancelPath];
    for (var fci = 0; fci < filesToClear.length; fci++) {
        var oldF = new File(filesToClear[fci]);
        if (oldF.exists) { try { oldF.remove(); } catch (e) {} }
    }

    jobObj.progress_file = progPath;
    jobObj.pid_file      = pidPath;
    jobObj.cancel_file   = cancelPath;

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
        progPath:   progPath,
        donePath:   donePath,
        logPath:    logPath,
        pidPath:    pidPath,
        cancelPath: cancelPath,
        outPath:    jobObj.output,
        onProgress: callbacks.onProgress,
        onComplete: callbacks.onComplete,
        onError:    callbacks.onError,
        startMs:    new Date().getTime(),
        ticks: 0
    };

    $.global.__AC_OnTick = function () {
        var st = $.global.__AC_ActiveJob;
        if (!st) { stopActiveBackgroundTask(); return; }
        st.ticks++;

        // Update progress bar + ETA from progress JSON
        try {
            var pf = new File(st.progPath);
            if (pf.exists && pf.open("r")) {
                var ptxt = pf.read();
                pf.close();
                if (ptxt) {
                    var pd = JSON_AC.parse(ptxt);
                    if (pd && st.onProgress) {
                        var pctVal = Number(pd.pct || 0);
                        var etaStr = "";
                        if (pd.eta_sec !== undefined && pd.eta_sec !== null && !isNaN(Number(pd.eta_sec))) {
                            etaStr = formatEtaSec(Number(pd.eta_sec));
                        } else if (pctVal >= 15 && pctVal < 100) {
                            var elapsed = Math.max(0.1, (new Date().getTime() - st.startMs) / 1000.0);
                            if (elapsed >= 1.5) { etaStr = formatEtaSec(elapsed * (100 - pctVal) / pctVal); }
                        }
                        st.onProgress(pctVal, pd.msg || "Processing...", etaStr);
                    }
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

function getHfModelCached(modelName) {
    try {
        var profile = $.getenv("USERPROFILE") || "";
        if (!profile && Folder.userData && Folder.userData.parent && Folder.userData.parent.parent) {
            profile = Folder.userData.parent.parent.fsName;
        }
        if (!profile) { return false; }
        var snapsDir = new Folder(profile + "\\.cache\\huggingface\\hub\\models--Systran--faster-whisper-" + modelName + "\\snapshots");
        if (!snapsDir.exists) { return false; }
        var items = snapsDir.getFiles();
        return Boolean(items && items.length > 0);
    } catch (e) {
        return false;
    }
}

function runPreflightChecks(modelName) {
    var pyOk = (new File(PYTHON_EXE)).exists;
    var cudaOk = false, cudaLabel = "CUDA GPU: not checked";
    if (pyOk && (new File(TRANSCRIBE_PY)).exists) {
        try {
            var out = system.callSystem('cmd.exe /c ""' + PYTHON_EXE + '" "' + TRANSCRIBE_PY + '" --check"');
            var m = String(out || "").match(/CUDA_DEVICES:(\d+)/);
            if (m && parseInt(m[1], 10) > 0) {
                cudaOk = true;
                cudaLabel = "CUDA GPU: " + m[1] + " device(s) ready";
            } else {
                cudaLabel = "CUDA GPU: Unavailable (CPU fallback)";
            }
        } catch (e) {
            cudaLabel = "CUDA GPU: Check error";
        }
    } else {
        cudaLabel = "CUDA GPU: Python/script missing";
    }

    var modOk = getHfModelCached(modelName || "medium");
    var projOk = false, projName = "";
    try {
        if (app.project && app.project.file && app.project.file.exists) {
            projOk = true;
            projName = app.project.file.name;
        }
    } catch (e2) {}

    return {
        python:  { ok: pyOk,   text: pyOk ? "Python: Found (Python311)" : "Python: Missing (" + PYTHON_EXE + ")" },
        cuda:    { ok: cudaOk, text: cudaLabel },
        model:   { ok: modOk,  text: "Model (" + (modelName || "medium") + "): " + (modOk ? "Cached offline" : "Not cached (needs internet once)") },
        project: { ok: projOk, text: projOk ? ("Project: Saved (" + projName + ")") : "Project: Unsaved (press Ctrl+S)" }
    };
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
        comps: [],          // Array of CompItem matching ddComp indices
        targetEntries: [],  // { kind: "entire"|"work_area"|"batch"|"layer", layer: Layer|null }
        cachedWords: null,
        cachedKey: "",
        cachedPath: "",
        editLayer: null,    // { comp, layer, baseWords, s, e, cacheKey }
        preflightDone: false,
        lastProjectItems: -1,
        busy: false
    };

    var fontLabels = [];
    for (var fi = 0; fi < ST.fonts.length; fi++) { fontLabels.push(ST.fonts[fi].label); }

    // ---- HEADER + 3-TAB NAVIGATION ----
    var hdr = w.add("group");
    hdr.orientation = "row";
    hdr.alignment   = ["fill", "top"];
    hdr.alignChildren = ["left", "center"];
    hdr.spacing = 3;
    var lblTitle = hdr.add("statictext", undefined, "AUTO CAPTION v" + VERSION);
    try { lblTitle.graphics.font = ScriptUI.newFont("dialog", "BOLD", 11); } catch (e) {}

    var navGroup = hdr.add("group");
    navGroup.orientation = "row";
    navGroup.alignment   = ["right", "center"];
    navGroup.spacing     = 2;
    var btnTabCaptions = navGroup.add("button", undefined, "Captions"); btnTabCaptions.preferredSize.width = 56;
    var btnTabEdit     = navGroup.add("button", undefined, "Edit");     btnTabEdit.preferredSize.width     = 42;
    var btnTabSettings = navGroup.add("button", undefined, "Settings"); btnTabSettings.preferredSize.width = 56;

    // ---- STACKED SCREENS: CAPTIONS | EDIT TEXT | SETTINGS ----
    var viewStack = w.add("group");
    viewStack.orientation   = "stack";
    viewStack.alignment     = ["fill", "fill"];
    viewStack.alignChildren = ["fill", "top"];

    var screenCaptions = viewStack.add("group");
    screenCaptions.orientation   = "column";
    screenCaptions.alignChildren = ["fill", "top"];
    screenCaptions.spacing       = 4;

    var screenEdit = viewStack.add("group");
    screenEdit.orientation   = "column";
    screenEdit.alignChildren = ["fill", "top"];
    screenEdit.spacing       = 5;
    screenEdit.visible       = false;

    var screenSettings = viewStack.add("group");
    screenSettings.orientation   = "column";
    screenSettings.alignChildren = ["fill", "top"];
    screenSettings.spacing       = 4;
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
    btnSync.helpTip = "Detect active composition and selected timeline layer(s)";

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
    ddLang.preferredSize.width = 126;

    rowLang.add("statictext", undefined, "Model:");
    var ddModel = rowLang.add("dropdownlist", undefined, MODEL_NAMES);
    ddModel.preferredSize.width = 70;

    // ---- 2. STYLE, WORDS & LINES ----
    var pStyle = screenCaptions.add("panel", undefined, "2. Style & Layout");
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

    // Separate Words Options vs Lines Options
    var pWords = pStyle.add("panel", undefined, "Words Options");
    pWords.orientation   = "column";
    pWords.alignChildren = ["fill", "top"];
    pWords.spacing = 3;
    pWords.margins = [5, 8, 5, 4];

    var rowWMode = pWords.add("group");
    rowWMode.orientation = "row";
    rowWMode.alignChildren = ["left", "center"];
    rowWMode.spacing = 4;
    rowWMode.add("statictext", undefined, "Mode:").preferredSize.width = 38;
    var wModeLabels = [];
    for (var wmi = 0; wmi < WORD_DISPLAY_MODES.length; wmi++) { wModeLabels.push(WORD_DISPLAY_MODES[wmi].label); }
    var ddWordMode = rowWMode.add("dropdownlist", undefined, wModeLabels);
    ddWordMode.selection = 0;
    ddWordMode.alignment = ["fill", "center"];

    var rowWAnim = pWords.add("group");
    rowWAnim.orientation = "row";
    rowWAnim.alignChildren = ["left", "center"];
    rowWAnim.spacing = 4;
    rowWAnim.add("statictext", undefined, "Anim:").preferredSize.width = 38;
    var animLabels = [];
    for (var ai = 0; ai < ANIM_STYLES.length; ai++) { animLabels.push(ANIM_STYLES[ai].label); }
    var ddAnimStyle = rowWAnim.add("dropdownlist", undefined, animLabels);
    ddAnimStyle.selection = 0;
    ddAnimStyle.alignment = ["fill", "center"];
    rowWAnim.add("statictext", undefined, "Pop%:");
    var etPopScale = rowWAnim.add("edittext", undefined, "100");
    etPopScale.preferredSize.width = 34;

    var rowWProps = pWords.add("group");
    rowWProps.orientation = "row";
    rowWProps.alignChildren = ["left", "center"];
    rowWProps.spacing = 10;
    var chkMultiColor = rowWProps.add("checkbox", undefined, "Multi-Clr"); chkMultiColor.value = true;
    var chkCaps       = rowWProps.add("checkbox", undefined, "CAPS");      chkCaps.value       = true;

    var pLines = pStyle.add("panel", undefined, "Lines Options");
    pLines.orientation   = "column";
    pLines.alignChildren = ["fill", "top"];
    pLines.spacing = 3;
    pLines.margins = [5, 8, 5, 4];

    var rowL1 = pLines.add("group");
    rowL1.orientation = "row";
    rowL1.alignChildren = ["left", "center"];
    rowL1.spacing = 4;
    rowL1.add("statictext", undefined, "Wds:");
    var etWpl      = rowL1.add("edittext", undefined, "4");    etWpl.preferredSize.width = 28;
    rowL1.add("statictext", undefined, "Chars:");
    var etMaxChars = rowL1.add("edittext", undefined, "24");   etMaxChars.preferredSize.width = 30;
    rowL1.add("statictext", undefined, "Size:");
    var etSize     = rowL1.add("edittext", undefined, String((!isNaN(ST.settings.defaultSize) && ST.settings.defaultSize > 0) ? ST.settings.defaultSize : 85)); etSize.preferredSize.width = 34;
    rowL1.add("statictext", undefined, "Nudge:");
    var etNudgeMs  = rowL1.add("edittext", undefined, "0");    etNudgeMs.preferredSize.width = 36;
    etNudgeMs.helpTip = "Per-run timing nudge in ms (e.g. -150 or +150), added to Settings Sync Offset";

    var rowL2 = pLines.add("group");
    rowL2.orientation = "row";
    rowL2.alignChildren = ["left", "center"];
    rowL2.spacing = 6;
    var btnSafeGuide = rowL2.add("button", undefined, "Guide"); btnSafeGuide.preferredSize.width = 44;
    btnSafeGuide.helpTip = "Toggle non-rendering ACAP_SAFE_GUIDE overlay layer";
    var chkShadow   = rowL2.add("checkbox", undefined, "Shadow"); chkShadow.value = true;
    var chkCache    = rowL2.add("checkbox", undefined, "Cache");  chkCache.value = true;

    // ---- 3. GENERATE + PROGRESS ----
    var pRun = screenCaptions.add("panel", undefined, "3. Generate");
    pRun.orientation   = "column";
    pRun.alignChildren = ["fill", "top"];
    pRun.spacing = 3;
    pRun.margins = [6, 9, 6, 6];

    var btnGenerate = pRun.add("button", undefined, "GENERATE CAPTIONS");
    btnGenerate.preferredSize.height = 30;

    var rowSecondary = pRun.add("group");
    rowSecondary.orientation = "row";
    rowSecondary.alignment   = ["fill", "top"];
    rowSecondary.spacing     = 4;
    var btnRestyle = rowSecondary.add("button", undefined, "Re-style");
    var btnClear   = rowSecondary.add("button", undefined, "Clear");
    var btnCancel  = rowSecondary.add("button", undefined, "Cancel");
    btnCancel.enabled = false;
    var btnHelp    = rowSecondary.add("button", undefined, "?");
    btnHelp.preferredSize.width = 24;

    var lblStatus = pRun.add("statictext", undefined, "Ready.");
    lblStatus.alignment = ["fill", "top"];
    var pbar = pRun.add("progressbar", undefined, 0, 100);
    pbar.preferredSize.height = 6;

    var txLog = pRun.add("edittext", undefined, "", { multiline: true, readonly: true, scrollable: true });
    txLog.preferredSize.height = 36;

    // =========================================================================
    //  SCREEN 2: EDIT LAYER TEXT (Selected TextLayer -> Edit -> Apply)
    // =========================================================================
    var pEdit = screenEdit.add("panel", undefined, "Edit Selected Text Layer");
    pEdit.orientation   = "column";
    pEdit.alignChildren = ["fill", "top"];
    pEdit.spacing = 5;
    pEdit.margins = [6, 10, 6, 6];

    var lblEditHint = pEdit.add("statictext", undefined, "Select a text layer in Timeline, click Load, edit text (Enter = line break), then Apply & Regenerate:", { multiline: true });
    lblEditHint.preferredSize.height = 28;
    try { lblEditHint.graphics.foregroundColor = lblEditHint.graphics.newPen(lblEditHint.graphics.PenType.SOLID_COLOR, [0.75, 0.75, 0.75], 1); } catch (e) {}

    var lblEditTarget = pEdit.add("statictext", undefined, "Layer: [None loaded]");
    lblEditTarget.alignment = ["fill", "top"];

    var etEditTranscript = pEdit.add("edittext", undefined, "", { multiline: true, scrollable: true });
    etEditTranscript.preferredSize.height = 240;

    var rowEditBtns = screenEdit.add("group");
    rowEditBtns.orientation = "row";
    rowEditBtns.alignment   = ["fill", "top"];
    rowEditBtns.spacing     = 5;
    var btnEditLoad  = rowEditBtns.add("button", undefined, "Load");
    var btnEditApply = rowEditBtns.add("button", undefined, "Apply & Regenerate");
    var btnEditBack  = rowEditBtns.add("button", undefined, "Back");

    var lblEditStatus = screenEdit.add("statictext", undefined, "Select a timeline text layer and click Load.");

    // =========================================================================
    //  SCREEN 3: SETTINGS
    // =========================================================================
    var pDef = screenSettings.add("panel", undefined, "Defaults & Behavior");
    pDef.orientation   = "column";
    pDef.alignChildren = ["fill", "top"];
    pDef.spacing = 4;
    pDef.margins = [6, 9, 6, 5];

    var rowDefFont = pDef.add("group");
    rowDefFont.orientation = "row";
    rowDefFont.alignChildren = ["left", "center"];
    rowDefFont.add("statictext", undefined, "Default Font:").preferredSize.width = 76;
    var defFontItems = ["[Use Template Font]"].concat(fontLabels);
    var ddDefFont = rowDefFont.add("dropdownlist", undefined, defFontItems);
    ddDefFont.alignment = ["fill", "center"];

    var rowDefHindiFont = pDef.add("group");
    rowDefHindiFont.orientation = "row";
    rowDefHindiFont.alignChildren = ["left", "center"];
    rowDefHindiFont.add("statictext", undefined, "Hindi Font:").preferredSize.width = 76;
    var hindiFontItems = ["[Auto Devanagari Font]"].concat(fontLabels);
    var ddDefHindiFont = rowDefHindiFont.add("dropdownlist", undefined, hindiFontItems);
    ddDefHindiFont.alignment = ["fill", "center"];

    var lblHindiFontNote = pDef.add("statictext", undefined, "Devanagari: checking...");
    try { lblHindiFontNote.graphics.foregroundColor = lblHindiFontNote.graphics.newPen(lblHindiFontNote.graphics.PenType.SOLID_COLOR, [0.7, 0.8, 0.7], 1); } catch (e) {}

    var rowDefNum = pDef.add("group");
    rowDefNum.orientation = "row";
    rowDefNum.alignChildren = ["left", "center"];
    rowDefNum.spacing = 4;
    rowDefNum.add("statictext", undefined, "Size:");
    var etDefSize = rowDefNum.add("edittext", undefined, String(ST.settings.defaultSize)); etDefSize.preferredSize.width = 32;
    rowDefNum.add("statictext", undefined, "Gap:");
    var etDefWordGap = rowDefNum.add("edittext", undefined, String(ST.settings.wordGap)); etDefWordGap.preferredSize.width = 30;
    rowDefNum.add("statictext", undefined, "Lines:");
    var ddDefMaxLines = rowDefNum.add("dropdownlist", undefined, ["1", "2", "3"]); ddDefMaxLines.preferredSize.width = 38;
    rowDefNum.add("statictext", undefined, "Sync(ms):");
    var etDefSyncMs = rowDefNum.add("edittext", undefined, String(ST.settings.syncOffsetMs)); etDefSyncMs.preferredSize.width = 40;

    var rowDefLang = pDef.add("group");
    rowDefLang.orientation = "row";
    rowDefLang.alignChildren = ["left", "center"];
    rowDefLang.spacing = 4;
    rowDefLang.add("statictext", undefined, "Lang:");
    var ddDefLang = rowDefLang.add("dropdownlist", undefined, langLabels);
    ddDefLang.alignment = ["fill", "center"];
    rowDefLang.add("statictext", undefined, "Model:");
    var ddDefModel = rowDefLang.add("dropdownlist", undefined, MODEL_NAMES);
    ddDefModel.preferredSize.width = 68;

    var rowDefGenMode = pDef.add("group");
    rowDefGenMode.orientation = "row";
    rowDefGenMode.alignChildren = ["left", "center"];
    rowDefGenMode.spacing = 4;
    rowDefGenMode.add("statictext", undefined, "Engine:").preferredSize.width = 52;
    var genModeLabels = [];
    for (var gmi = 0; gmi < GENERATION_MODES.length; gmi++) { genModeLabels.push(GENERATION_MODES[gmi].label); }
    var ddDefGenMode = rowDefGenMode.add("dropdownlist", undefined, genModeLabels);
    ddDefGenMode.alignment = ["fill", "center"];
    ddDefGenMode.helpTip = "Single Layer (Current) or Hybrid Mode (per-word layers inside timeline Caption Groups)";

    var rowDefHybridIn = pDef.add("group");
    rowDefHybridIn.orientation = "row";
    rowDefHybridIn.alignChildren = ["left", "center"];
    rowDefHybridIn.spacing = 4;
    rowDefHybridIn.add("statictext", undefined, "InPoint Anim:").preferredSize.width = 76;
    var hybInLabels = [];
    for (var hii = 0; hii < HYBRID_INPOINT_MODES.length; hii++) { hybInLabels.push(HYBRID_INPOINT_MODES[hii].label); }
    var ddDefHybridInPt = rowDefHybridIn.add("dropdownlist", undefined, hybInLabels);
    ddDefHybridInPt.alignment = ["fill", "center"];
    ddDefHybridInPt.helpTip = "Controls default word inPoint animation timing in Hybrid Mode";

    var rowDefPos = pDef.add("group");
    rowDefPos.orientation = "row";
    rowDefPos.alignChildren = ["left", "center"];
    rowDefPos.spacing = 4;
    rowDefPos.add("statictext", undefined, "Pos Y:").preferredSize.width = 52;
    var etDefPosY = rowDefPos.add("edittext", undefined, String(ST.settings.defaultPosY));
    etDefPosY.preferredSize.width = 44;
    etDefPosY.helpTip = "Vertical caption position (0.0 = top, 1.0 = bottom; 0.78 = Shorts/Reels safe)";
    var btnDefSafePos = rowDefPos.add("button", undefined, "Safe");
    btnDefSafePos.preferredSize.width = 42;
    btnDefSafePos.helpTip = "Snap Pos Y to Reels/Shorts safe zone (0.78)";

    var rowDefStroke = pDef.add("group");
    rowDefStroke.orientation = "row";
    rowDefStroke.alignChildren = ["left", "center"];
    rowDefStroke.spacing = 4;
    var chkDefStroke = rowDefStroke.add("checkbox", undefined, "Stroke");
    rowDefStroke.add("statictext", undefined, "W:");
    var etDefStrokeW = rowDefStroke.add("edittext", undefined, String(ST.settings.strokeWidth)); etDefStrokeW.preferredSize.width = 28;
    var etDefStrokeHex = rowDefStroke.add("edittext", undefined, ST.settings.strokeHex); etDefStrokeHex.preferredSize.width = 62;
    var btnPickStroke = rowDefStroke.add("button", undefined, "Pick"); btnPickStroke.preferredSize.width = 40;

    var rowDefKar = pDef.add("group");
    rowDefKar.orientation = "row";
    rowDefKar.alignChildren = ["left", "center"];
    rowDefKar.spacing = 4;
    rowDefKar.add("statictext", undefined, "Karaoke:").preferredSize.width = 52;
    var karLabels = [];
    for (var ki = 0; ki < KARAOKE_COLOR_PRESETS.length; ki++) { karLabels.push(KARAOKE_COLOR_PRESETS[ki].label); }
    var ddDefKaraoke = rowDefKar.add("dropdownlist", undefined, karLabels); ddDefKaraoke.preferredSize.width = 100;
    var etDefKaraokeHex = rowDefKar.add("edittext", undefined, ST.settings.karaokeHex); etDefKaraokeHex.preferredSize.width = 58;
    var swatchPreview = rowDefKar.add("panel", undefined, ""); swatchPreview.preferredSize = [20, 18];
    var btnPickColor = rowDefKar.add("button", undefined, "Pick"); btnPickColor.preferredSize.width = 38;

    var rowDefPrompt = pDef.add("group");
    rowDefPrompt.orientation = "row";
    rowDefPrompt.alignChildren = ["left", "center"];
    rowDefPrompt.spacing = 4;
    rowDefPrompt.add("statictext", undefined, "Prompt:");
    var etDefPrompt = rowDefPrompt.add("edittext", undefined, ST.settings.extraPrompt);
    etDefPrompt.alignment = ["fill", "center"];
    etDefPrompt.helpTip = "Optional custom names/words passed to Whisper initial_prompt";
    var btnOpenDict = rowDefPrompt.add("button", undefined, "Dict");
    btnOpenDict.preferredSize.width = 40;
    btnOpenDict.helpTip = "Open hinglish_dict.json to edit recurring Hinglish replacements";

    var rowDefFlags1 = pDef.add("group");
    rowDefFlags1.orientation = "row";
    rowDefFlags1.spacing = 8;
    var chkDefCtrlNull   = rowDefFlags1.add("checkbox", undefined, "Controller Null");
    var chkDefNeverRep   = rowDefFlags1.add("checkbox", undefined, "No Repeat Color");

    var rowDefFlags2 = pDef.add("group");
    rowDefFlags2.orientation = "row";
    rowDefFlags2.spacing = 8;
    var chkDefStripPunct = rowDefFlags2.add("checkbox", undefined, "Strip Punct");
    var chkDefResScale   = rowDefFlags2.add("checkbox", undefined, "Res-Aware Scale");

    var pPreflight = screenSettings.add("panel", undefined, "Pre-flight Status");
    pPreflight.orientation   = "column";
    pPreflight.alignChildren = ["fill", "top"];
    pPreflight.spacing = 2;
    pPreflight.margins = [6, 8, 6, 5];

    var rowPfTop = pPreflight.add("group");
    rowPfTop.orientation = "row";
    rowPfTop.alignment   = ["fill", "top"];
    var lblPfPython = rowPfTop.add("statictext", undefined, "Python: checking...");
    lblPfPython.alignment = ["fill", "center"];
    var btnRunPreflight = rowPfTop.add("button", undefined, "Check");
    btnRunPreflight.preferredSize = [48, 20];

    var lblPfCuda    = pPreflight.add("statictext", undefined, "CUDA GPU: checking...");
    var lblPfModel   = pPreflight.add("statictext", undefined, "Model: checking...");
    var lblPfProject = pPreflight.add("statictext", undefined, "Project: checking...");

    var rowDefBtns = screenSettings.add("group");
    rowDefBtns.orientation = "row";
    rowDefBtns.alignment   = ["fill", "top"];
    rowDefBtns.spacing     = 5;
    var btnSaveSettings  = rowDefBtns.add("button", undefined, "Save Defaults"); btnSaveSettings.preferredSize.height = 26;
    var btnResetSettings = rowDefBtns.add("button", undefined, "Reset");         btnResetSettings.preferredSize.height = 26;
    var btnBackCaptions  = rowDefBtns.add("button", undefined, "Back");          btnBackCaptions.preferredSize.height = 26;

    var lblSettingsStatus = screenSettings.add("statictext", undefined, "Settings apply across templates & persist locally.");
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

    function getNonCaptionSelectedLayers(comp) {
        var out = [];
        if (!comp) { return out; }
        try {
            var sel = comp.selectedLayers;
            for (var i = 0; i < sel.length; i++) {
                if (sel[i].name.indexOf("ACAP_") !== 0) { out.push(sel[i]); }
            }
        } catch (e) {}
        return out;
    }

    function getSelectedTargetSpec() {
        if (!ddLayer.selection || ST.targetEntries.length === 0) {
            return { kind: "entire", layer: null, layers: [] };
        }
        var entry = ST.targetEntries[ddLayer.selection.index] || { kind: "entire", layer: null };
        if (entry.kind === "batch") {
            var comp = getSelectedComp();
            return { kind: "batch", layer: null, layers: getNonCaptionSelectedLayers(comp) };
        }
        return { kind: entry.kind, layer: entry.layer, layers: entry.layer ? [entry.layer] : [] };
    }

    function updateSourceSummary() {
        var comp = getSelectedComp();
        if (!comp) {
            lblSourceInfo.text = "No composition found. Open an AE project first.";
            return;
        }
        var spec = getSelectedTargetSpec();
        var summary = "";
        if (spec.kind === "entire") {
            summary = "Target: Top of \"" + comp.name + "\" | Audio: Full Comp (" + comp.duration.toFixed(1) + "s)";
        } else if (spec.kind === "work_area") {
            var wa0 = comp.workAreaStart.toFixed(1);
            var wa1 = (comp.workAreaStart + comp.workAreaDuration).toFixed(1);
            summary = "Work Area: " + wa0 + "s-" + wa1 + "s | Comp Audio Mix";
        } else if (spec.kind === "batch") {
            summary = "Batch: " + spec.layers.length + " timeline layer(s) selected | Full Span Audio";
        } else if (spec.layer) {
            var t0 = Math.max(0, spec.layer.inPoint).toFixed(1);
            var t1 = Math.min(comp.duration, spec.layer.outPoint).toFixed(1);
            var audioTag = layerHasActiveAudio(spec.layer) ? "Layer Audio" : "Comp Audio Mix";
            summary = "Above: \"" + spec.layer.name + "\" (" + t0 + "s-" + t1 + "s) | " + audioTag;
        }
        var langObj = LANGUAGES[ddLang.selection ? ddLang.selection.index : 0];
        if (langObj && langObj.code === "hi") {
            var hiFont = resolveFontForLanguageAndText(null, "hi", "");
            var hiOk = hiFont && isDevanagariCapableFont(hiFont);
            summary += hiOk ? (" | Hindi: " + hiFont.psName) : " | WARN: No Devanagari font";
        }
        lblSourceInfo.text = summary;
    }

    function populateLayers(comp, preferredLayer) {
        ddLayer.removeAll();
        ST.targetEntries = [];
        if (!comp) {
            ddLayer.add("item", "(No active comp)");
            ddLayer.selection = 0;
            updateSourceSummary();
            return;
        }

        ddLayer.add("item", "[Entire Comp] (place at top)");
        ST.targetEntries.push({ kind: "entire", layer: null });

        ddLayer.add("item", "[Work Area Only] (range -> top)");
        ST.targetEntries.push({ kind: "work_area", layer: null });

        var selTimeline = getNonCaptionSelectedLayers(comp);
        ddLayer.add("item", "[Batch: Selected Layers (" + selTimeline.length + ")]");
        ST.targetEntries.push({ kind: "batch", layer: null });

        var targetIdx = 0;
        if (!preferredLayer && selTimeline.length > 1) {
            targetIdx = 2; // Auto-pick Batch when 2+ timeline layers are highlighted
        }
        var firstSel = preferredLayer || (selTimeline.length === 1 ? selTimeline[0] : null);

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
            ST.targetEntries.push({ kind: "layer", layer: lyr });
            if (firstSel && lyr === firstSel) {
                targetIdx = ST.targetEntries.length - 1;
            }
        }
        ddLayer.selection = ddLayer.items[targetIdx];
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

        ddComp.selection = ddComp.items[bestCompIdx];
        populateLayers(ST.comps[bestCompIdx], null);
        safeLayout();
    }

    function switchScreen(tabName) {
        screenCaptions.visible = (tabName === "captions");
        screenEdit.visible     = (tabName === "edit");
        screenSettings.visible = (tabName === "settings");
        btnTabCaptions.enabled = (tabName !== "captions");
        btnTabEdit.enabled     = (tabName !== "edit");
        btnTabSettings.enabled = (tabName !== "settings");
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

    function pickHexInto(hexEdit, onApplied) {
        var curInt = parseInt(normalizeHexColor(hexEdit.text, "#FFD700").substring(1), 16);
        var picked = -1;
        try { picked = $.colorPicker(curInt); } catch (e) {}
        if (picked !== -1 && picked !== undefined) {
            var newHex = intColorToHex(picked);
            hexEdit.text = newHex;
            if (onApplied) { onApplied(newHex); }
        }
    }

    function selectDropdownByLangAndModel(langCode, modelName) {
        for (var li2 = 0; li2 < LANGUAGES.length; li2++) {
            if (LANGUAGES[li2].code === langCode) { ddLang.selection = ddLang.items[li2]; break; }
        }
        for (var mi = 0; mi < MODEL_NAMES.length; mi++) {
            if (MODEL_NAMES[mi] === modelName) { ddModel.selection = ddModel.items[mi]; break; }
        }
    }

    function setLabelTone(lbl, isOk, msg) {
        lbl.text = msg;
        try {
            lbl.graphics.foregroundColor = lbl.graphics.newPen(
                lbl.graphics.PenType.SOLID_COLOR,
                isOk ? [0.35, 0.95, 0.55] : [1.0, 0.42, 0.42],
                1
            );
        } catch (e) {}
    }

    function updateHindiFontWarning() {
        var hIdx = ddDefHindiFont.selection ? ddDefHindiFont.selection.index : 0;
        var chosenEntry = (hIdx > 0 && ST.fonts[hIdx - 1]) ? ST.fonts[hIdx - 1] : findAutoDevanagariFont(ST.fonts);
        var langSel = LANGUAGES[ddDefLang.selection ? ddDefLang.selection.index : 0];
        if (!chosenEntry) {
            setLabelTone(lblHindiFontNote, false, "Hindi font: No Devanagari font detected (boxes risk)");
            return;
        }
        var okDeva = isDevanagariCapableFont(chosenEntry);
        var note = (okDeva ? "Hindi OK: " : "Warn (may lack Devanagari): ") + chosenEntry.label;
        if (langSel && langSel.code === "hi" && !okDeva) { note = "ALERT: Hindi needs a Devanagari font (" + chosenEntry.label + ")"; }
        setLabelTone(lblHindiFontNote, okDeva, note);
    }

    function refreshPreflightUI(forceCudaProbe) {
        var mSel = MODEL_NAMES[ddDefModel.selection ? ddDefModel.selection.index : 3];
        if (!forceCudaProbe && ST.preflightDone) {
            var modOkFast = getHfModelCached(mSel);
            setLabelTone(lblPfModel, modOkFast, "Model (" + mSel + "): " + (modOkFast ? "Cached offline" : "Not cached"));
            var projOkFast = false, projNameFast = "";
            try { if (app.project && app.project.file && app.project.file.exists) { projOkFast = true; projNameFast = app.project.file.name; } } catch (e) {}
            setLabelTone(lblPfProject, projOkFast, projOkFast ? ("Project: Saved (" + projNameFast + ")") : "Project: Unsaved (press Ctrl+S)");
            return;
        }
        var res = runPreflightChecks(mSel);
        setLabelTone(lblPfPython,  res.python.ok,  res.python.text);
        setLabelTone(lblPfCuda,    res.cuda.ok,    res.cuda.text);
        setLabelTone(lblPfModel,   res.model.ok,   res.model.text);
        setLabelTone(lblPfProject, res.project.ok, res.project.text);
        ST.preflightDone = true;
        safeLayout();
    }

    function syncSettingsToSettingsUI() {
        var defFontIdx = 0;
        if (ST.settings.defaultFontPs) {
            for (var fi2 = 0; fi2 < ST.fonts.length; fi2++) {
                if (ST.fonts[fi2].psName === ST.settings.defaultFontPs) { defFontIdx = fi2 + 1; break; }
            }
        }
        if (ddDefFont.items.length > defFontIdx) { ddDefFont.selection = ddDefFont.items[defFontIdx]; }

        var hindiIdx = 0;
        if (ST.settings.hindiFontPs) {
            for (var hi2 = 0; hi2 < ST.fonts.length; hi2++) {
                if (ST.fonts[hi2].psName === ST.settings.hindiFontPs) { hindiIdx = hi2 + 1; break; }
            }
        }
        if (ddDefHindiFont.items.length > hindiIdx) { ddDefHindiFont.selection = ddDefHindiFont.items[hindiIdx]; }

        etDefSize.text    = String(ST.settings.defaultSize);
        etDefPosY.text    = String(ST.settings.defaultPosY !== undefined ? ST.settings.defaultPosY : 0.78);
        etDefWordGap.text = String(ST.settings.wordGap);
        var mLineIdx = Math.max(0, Math.min(2, (parseInt(ST.settings.maxLines, 10) || 1) - 1));
        if (ddDefMaxLines.items.length > mLineIdx) { ddDefMaxLines.selection = ddDefMaxLines.items[mLineIdx]; }
        etDefSyncMs.text  = String(ST.settings.syncOffsetMs || 0);

        for (var li3 = 0; li3 < LANGUAGES.length; li3++) {
            if (LANGUAGES[li3].code === ST.settings.defaultLang) { ddDefLang.selection = ddDefLang.items[li3]; break; }
        }
        for (var mi2 = 0; mi2 < MODEL_NAMES.length; mi2++) {
            if (MODEL_NAMES[mi2] === ST.settings.defaultModel) { ddDefModel.selection = ddDefModel.items[mi2]; break; }
        }

        for (var gm2 = 0; gm2 < GENERATION_MODES.length; gm2++) {
            if (GENERATION_MODES[gm2].id === ST.settings.generationMode) { ddDefGenMode.selection = ddDefGenMode.items[gm2]; break; }
        }
        for (var hi3 = 0; hi3 < HYBRID_INPOINT_MODES.length; hi3++) {
            if (HYBRID_INPOINT_MODES[hi3].id === ST.settings.hybridInPointMode) { ddDefHybridInPt.selection = ddDefHybridInPt.items[hi3]; break; }
        }

        chkDefStroke.value   = Boolean(ST.settings.strokeEnabled);
        etDefStrokeW.text    = String(ST.settings.strokeWidth);
        etDefStrokeHex.text  = normalizeHexColor(ST.settings.strokeHex, "#000000");

        var normHex = normalizeHexColor(ST.settings.karaokeHex, "#FFD700");
        etDefKaraokeHex.text = normHex;
        var presetIdx = KARAOKE_COLOR_PRESETS.length - 1;
        for (var ki2 = 0; ki2 < KARAOKE_COLOR_PRESETS.length - 1; ki2++) {
            if (KARAOKE_COLOR_PRESETS[ki2].hex === normHex) { presetIdx = ki2; break; }
        }
        if (ddDefKaraoke.items.length > presetIdx) { ddDefKaraoke.selection = ddDefKaraoke.items[presetIdx]; }
        updateSwatchColor(normHex);

        etDefPrompt.text       = ST.settings.extraPrompt || "";
        chkDefCtrlNull.value   = Boolean(ST.settings.useControllerNull);
        chkDefNeverRep.value   = Boolean(ST.settings.neverRepeatColor);
        chkDefStripPunct.value = Boolean(ST.settings.stripPunct);
        chkDefResScale.value   = Boolean(ST.settings.resAwareScaling);
        updateHindiFontWarning();
    }

    function resolveFontForLanguageAndText(baseCandidates, langCode, sampleText) {
        var needsDeva = (langCode === "hi") || hasDevanagariText(sampleText);
        if (needsDeva) {
            var manualHindi = findFontEntryByPs(ST.fonts, ST.settings.hindiFontPs);
            if (manualHindi) { return manualHindi; }
            var autoHindi = findAutoDevanagariFont(ST.fonts);
            if (autoHindi) { return autoHindi; }
        }
        if (ST.settings.defaultFontPs) {
            var defEntry = findFontEntryByPs(ST.fonts, ST.settings.defaultFontPs);
            if (defEntry) { return defEntry; }
        }
        var bestIdx = findBestFontIndex(ST.fonts, baseCandidates);
        return ST.fonts[bestIdx] || null;
    }

    function updateLineFieldStates() {
        var wModeObj = WORD_DISPLAY_MODES[ddWordMode.selection ? ddWordMode.selection.index : 0];
        var multiWord = (ST.settings.generationMode === "hybrid") || (wModeObj.id !== "single_word");
        etWpl.enabled      = multiWord;
        etMaxChars.enabled = multiWord;
    }

    function applyTemplateToControls(tplKey) {
        var tpl = STYLES[tplKey] || STYLES[STYLE_KEYS[0]];

        for (var wmi = 0; wmi < WORD_DISPLAY_MODES.length; wmi++) {
            if (WORD_DISPLAY_MODES[wmi].id === tpl.wordMode) {
                ddWordMode.selection = ddWordMode.items[wmi];
                break;
            }
        }
        for (var ami = 0; ami < ANIM_STYLES.length; ami++) {
            if (ANIM_STYLES[ami].id === (tpl.animStyle || "steady")) {
                ddAnimStyle.selection = ddAnimStyle.items[ami];
                break;
            }
        }
        etPopScale.text     = String(tpl.popS);
        chkMultiColor.value = Boolean(tpl.multiColor);
        chkCaps.value       = Boolean(tpl.caps);

        etWpl.text          = String(tpl.wpl);
        etMaxChars.text     = String(tpl.maxChars);
        etSize.text         = String((!isNaN(ST.settings.defaultSize) && ST.settings.defaultSize > 0) ? ST.settings.defaultSize : 85);
        chkShadow.value     = Boolean(tpl.shadow);

        updateLineFieldStates();
        safeLayout();
    }

    function readCurrentStyle() {
        var tplKey = ddTpl.selection ? ddTpl.selection.text : STYLE_KEYS[0];
        var base = STYLES[tplKey] || STYLES[STYLE_KEYS[0]];
        var wModeObj = WORD_DISPLAY_MODES[ddWordMode.selection ? ddWordMode.selection.index : 0];
        var animObj  = ANIM_STYLES[ddAnimStyle.selection ? ddAnimStyle.selection.index : 0];
        var langObj  = LANGUAGES[ddLang.selection ? ddLang.selection.index : 0];
        var popS = parseFloat(etPopScale.text);
        if (isNaN(popS) || popS < 10) { popS = 100; }
        var animDef = ANIM_DEFS[animObj.id] || ANIM_DEFS.steady;
        var popF = (animObj.id === "steady") ? 0 : (animDef.fadeF ? animDef.fadeF : (base.popF > 0 ? base.popF : 4));
        var gapVal = (!isNaN(ST.settings.wordGap) && ST.settings.wordGap >= 0) ? ST.settings.wordGap : base.pause;
        var defSize = (!isNaN(ST.settings.defaultSize) && ST.settings.defaultSize > 0) ? ST.settings.defaultSize : 85;
        var posYVal = (!isNaN(ST.settings.defaultPosY) && ST.settings.defaultPosY >= 0 && ST.settings.defaultPosY <= 1) ? ST.settings.defaultPosY : 0.78;
        var parsedSize = parseFloat(etSize.text);
        var sizeVal = (!isNaN(parsedSize) && parsedSize > 0) ? parsedSize : defSize;
        var hiRgb = (wModeObj.id === "karaoke") ? hexToRgbNorm(ST.settings.karaokeHex) : base.hiColor;

        var nudgeMs = parseFloat(etNudgeMs.text);
        if (isNaN(nudgeMs)) { nudgeMs = 0; }
        var syncMs = parseFloat(ST.settings.syncOffsetMs);
        if (isNaN(syncMs)) { syncMs = 0; }
        var offsetSec = (syncMs + nudgeMs) / 1000.0;

        var maxLinesVal = Math.max(1, Math.min(3, parseInt(ST.settings.maxLines, 10) || 1));

        return {
            name:              tplKey,
            plain:             Boolean(base.plain),
            generationMode:    ST.settings.generationMode || "single",
            hybridInPointMode: ST.settings.hybridInPointMode || "word",
            fontEntry:         resolveFontForLanguageAndText(base.fontCandidates, langObj ? langObj.code : "hinglish", ""),
            resolveFontForText: function (txt) {
                return resolveFontForLanguageAndText(base.fontCandidates, langObj ? langObj.code : "hinglish", txt);
            },
            useControllerNull: Boolean(ST.settings.useControllerNull),
            resAwareScaling:   Boolean(ST.settings.resAwareScaling),
            stroke: {
                enabled:  Boolean(ST.settings.strokeEnabled),
                width:    Number(ST.settings.strokeWidth) || 3,
                colorRgb: hexToRgbNorm(ST.settings.strokeHex)
            },
            word: {
                mode:        wModeObj.id,
                animStyle:   animObj.id,
                multiColor:  chkMultiColor.value,
                neverRepeat: Boolean(ST.settings.neverRepeatColor),
                stripPunct:  Boolean(ST.settings.stripPunct),
                offsetSec:   offsetSec,
                lineAlt:     Boolean(base.lineAlt),
                popF:        popF,
                popS:        popS,
                caps:        chkCaps.value,
                baseColor:   base.baseColor,
                hiColor:     hiRgb
            },
            line: {
                wpl:      Math.max(1, parseInt(etWpl.text, 10) || base.wpl),
                maxChars: Math.max(8, parseInt(etMaxChars.text, 10) || base.maxChars),
                maxLines: maxLinesVal,
                pause:    gapVal,
                size:     sizeVal,
                posY:     posYVal,
                shadow:   chkShadow.value
            }
        };
    }

    function buildCacheKey(comp, spec, langCode, modelName) {
        var span = getCompTimeSpanForTarget(comp, spec);
        var tag = spec.kind;
        if (spec.kind === "layer" && spec.layer) { tag = spec.layer.name; }
        else if (spec.kind === "batch")          { tag = "BATCH_" + spec.layers.length; }
        return sanitizeFileKey(comp.name + "_" + tag + "_" + Math.round(span.start * 100) + "_" + Math.round(span.end * 100) + "_" + langCode + "_" + modelName);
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

    function getActiveCacheContext() {
        var comp = getSelectedComp();
        if (!comp) { return null; }
        var spec      = getSelectedTargetSpec();
        var langObj   = LANGUAGES[ddLang.selection ? ddLang.selection.index : 0];
        var modelName = ddModel.selection ? ddModel.selection.text : "medium";
        var cacheKey  = buildCacheKey(comp, spec, langObj.code, modelName);
        var cachePath = getWorkDir() + "\\" + cacheKey + ".words.json";
        var words = (ST.cachedKey === cacheKey && ST.cachedWords) ? ST.cachedWords : readJsonWordsIfValid(cachePath);
        return { comp: comp, spec: spec, langObj: langObj, modelName: modelName, cacheKey: cacheKey, cachePath: cachePath, words: words };
    }

    function findSelectedTextLayerInComp(comp) {
        if (!comp) { return null; }
        try {
            var sel = comp.selectedLayers;
            for (var i = 0; i < sel.length; i++) {
                var lyr = sel[i];
                try {
                    if (lyr.property("ADBE Text Properties") && lyr.property("ADBE Text Properties").property("ADBE Text Document")) {
                        return lyr;
                    }
                } catch (e) {}
            }
        } catch (e2) {}
        return null;
    }

    function loadSelectedLayerIntoEditor() {
        var comp = getSelectedComp();
        if (!comp && app.project && app.project.activeItem instanceof CompItem) {
            comp = app.project.activeItem;
        }
        var lyr = findSelectedTextLayerInComp(comp);
        if (!lyr) {
            ST.editLayer = null;
            lblEditTarget.text = "Layer: [No text layer selected]";
            etEditTranscript.text = "";
            lblEditStatus.text = "Select a Text Layer in Timeline first, then click Load.";
            return false;
        }

        var docTxt = "";
        try { docTxt = String(lyr.property("ADBE Text Properties").property("ADBE Text Document").value.text || ""); } catch (e) {}
        var meta = parseAcapMeta(lyr);
        ST.editLayer = {
            comp:     comp,
            layer:    lyr,
            meta:     meta,
            cacheKey: meta ? meta.cacheKey : ""
        };
        lblEditTarget.text = "Layer: " + lyr.name + " (" + lyr.inPoint.toFixed(2) + "s-" + lyr.outPoint.toFixed(2) + "s)";
        etEditTranscript.text = docTxt.replace(/\r\n|\r|\n/g, "\r\n");
        lblEditStatus.text = "Loaded text layer! Edit text & click Apply & Regenerate.";
        return true;
    }

    function applyLayerEditorChanges() {
        var ctxEdit = ST.editLayer;
        if (!ctxEdit || !ctxEdit.layer) {
            alert("No text layer loaded. Select a Text Layer in Timeline and click Load first.");
            return false;
        }
        var lyr = ctxEdit.layer;
        var comp = ctxEdit.comp;
        try {
            var _testName = lyr.name; // Check layer was not deleted
        } catch (e) {
            alert("Target layer is no longer in the composition. Select a layer and click Load.");
            ST.editLayer = null;
            return false;
        }

        var editedTxt = String(etEditTranscript.text || "");
        var metaWords = (ctxEdit.meta && ctxEdit.meta.words && ctxEdit.meta.words.length > 0) ? ctxEdit.meta.words : null;
        var builtWords = buildRowsFromTextLines(editedTxt, lyr.inPoint, lyr.outPoint, metaWords);
        if (builtWords.length === 0) {
            alert("Layer text cannot be empty.");
            return false;
        }

        var style = readCurrentStyle();
        var langObj = LANGUAGES[ddLang.selection ? ddLang.selection.index : 0];
        // Prepare styling without overwriting manual case/punct if user deliberately typed specific text, unless CAPS is on
        var prepared = prepareWords(builtWords, {
            caps:        style.word.caps,
            stripPunct:  false,
            neverRepeat: style.word.neverRepeat,
            offsetSec:   0
        });

        app.beginUndoGroup("AutoCaption Edit Layer");
        try {
            var isHybridChild = false;
            try { isHybridChild = Boolean(lyr.parent && lyr.parent.name.indexOf("ACAP_GRP_") === 0); } catch (e0) {}

            if (lyr.name.indexOf("ACAP_") === 0) {
                var hybMatch = lyr.name.match(/^(ACAP_G\d+_W\d+_)/);
                var numMatch = lyr.name.match(/^ACAP_(\d+)_/);
                var numPrefix = hybMatch ? hybMatch[1] : (numMatch ? ("ACAP_" + numMatch[1] + "_") : "ACAP_ED_");
                var preview = formatCaptionWordsLayout(prepared).text.replace(/\r/g, " ").substring(0, 18);
                lyr.name = numPrefix + preview;
            }

            if (isHybridChild) {
                var singleWordStr = formatCaptionWordsLayout(prepared).text.replace(/\r/g, " ");
                var firstPrep = prepared[0];
                var mergedWord = {
                    word:      singleWordStr,
                    start:     firstPrep.start,
                    end:       prepared[prepared.length - 1].end,
                    rawStart:  firstPrep.rawStart,
                    rawEnd:    prepared[prepared.length - 1].rawEnd,
                    color_rgb: firstPrep.color_rgb,
                    rowBreak:  (ctxEdit.meta && ctxEdit.meta.words && ctxEdit.meta.words[0]) ? ctxEdit.meta.words[0].rowBreak : false
                };
                try {
                    var tdEdit = lyr.property("ADBE Text Properties").property("ADBE Text Document");
                    var dEdit = tdEdit.value;
                    dEdit.text = singleWordStr;
                    tdEdit.setValue(dEdit);
                    lyr.comment = encodeAcapMeta(ctxEdit.cacheKey, [mergedWord], lyr.parent.inPoint, lyr.parent.outPoint);
                } catch (e2) {}
                restyleHybridGroups(comp, [lyr.parent], null, style);
            } else {
                try { lyr.comment = encodeAcapMeta(ctxEdit.cacheKey, prepared, lyr.inPoint, lyr.outPoint); } catch (e3) {}
                applyStylingToCaptionLayer(comp, lyr, { words: prepared, start: lyr.inPoint, end: lyr.outPoint }, style, 0, false);
            }
        } finally {
            app.endUndoGroup();
        }

        lblEditTarget.text = "Layer: " + lyr.name + " (" + lyr.inPoint.toFixed(2) + "s-" + lyr.outPoint.toFixed(2) + "s)";
        lblEditStatus.text = "Updated layer \"" + lyr.name + "\" (" + prepared.length + " words).";
        setStatus("Edited layer \"" + lyr.name + "\".");
        return true;
    }

    // -------------------------------------------------------------------------
    //  EVENTS
    // -------------------------------------------------------------------------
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
        populateLayers(getSelectedComp(), null);
        ST.cachedWords = null; ST.cachedKey = "";
    };

    ddLayer.onChange = function () {
        updateSourceSummary();
        ST.cachedWords = null; ST.cachedKey = "";
    };

    ddTpl.onChange = function () {
        if (ddTpl.selection) { applyTemplateToControls(ddTpl.selection.text); }
    };

    ddAnimStyle.onChange = function () {
        var animObj = ANIM_STYLES[ddAnimStyle.selection ? ddAnimStyle.selection.index : 0];
        if (animObj.id === "overshoot" && parseFloat(etPopScale.text) === 100) {
            etPopScale.text = "120";
        } else if (animObj.id === "steady") {
            etPopScale.text = "100";
        }
    };

    btnDefSafePos.onClick = function () {
        etDefPosY.text = "0.78";
    };

    ddLang.onChange = function () { updateSourceSummary(); };

    btnSafeGuide.onClick = function () {
        var comp = getSelectedComp();
        if (!comp) { alert("Select a composition first."); return; }
        var created = toggleSafeZoneGuide(comp);
        setStatus(created ? "Safe-Zone Guide added (non-rendering)." : "Safe-Zone Guide removed.");
    };

    btnTabCaptions.onClick = function () { switchScreen("captions"); };
    btnTabEdit.onClick     = function () { loadSelectedLayerIntoEditor(); switchScreen("edit"); };
    btnTabSettings.onClick = function () { syncSettingsToSettingsUI(); switchScreen("settings"); refreshPreflightUI(false); };
    btnBackCaptions.onClick= function () { switchScreen("captions"); };
    btnEditBack.onClick    = function () { switchScreen("captions"); };
    btnEditLoad.onClick    = function () { loadSelectedLayerIntoEditor(); };
    btnEditApply.onClick   = function () { applyLayerEditorChanges(); };
    btnRunPreflight.onClick= function () { ST.preflightDone = false; refreshPreflightUI(true); };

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
        pickHexInto(etDefKaraokeHex, function (hex) {
            ddDefKaraoke.selection = ddDefKaraoke.items[KARAOKE_COLOR_PRESETS.length - 1];
            updateSwatchColor(hex);
        });
    };

    btnPickStroke.onClick  = function () { pickHexInto(etDefStrokeHex, null); };
    ddDefHindiFont.onChange= function () { updateHindiFontWarning(); };
    ddDefLang.onChange     = function () { updateHindiFontWarning(); };
    ddDefModel.onChange    = function () { refreshPreflightUI(false); };

    btnOpenDict.onClick = function () {
        var df = new File(DICT_JSON);
        if (!df.exists) { alert("Dictionary file not found:\n" + DICT_JSON); return; }
        try { df.execute(); } catch (e) { alert("Edit this file manually:\n" + DICT_JSON); }
    };

    btnSaveSettings.onClick = function () {
        var defFontIdx   = ddDefFont.selection ? ddDefFont.selection.index : 0;
        var defFontPs    = (defFontIdx > 0 && ST.fonts[defFontIdx - 1]) ? ST.fonts[defFontIdx - 1].psName : "";
        var hindiFontIdx = ddDefHindiFont.selection ? ddDefHindiFont.selection.index : 0;
        var hindiFontPs  = (hindiFontIdx > 0 && ST.fonts[hindiFontIdx - 1]) ? ST.fonts[hindiFontIdx - 1].psName : "";
        var defSize      = parseFloat(etDefSize.text);    if (isNaN(defSize) || defSize <= 0)  { defSize = 85; }
        var defPosY      = parseFloat(etDefPosY.text);    if (isNaN(defPosY) || defPosY < 0 || defPosY > 1) { defPosY = 0.78; }
        var wGap         = parseFloat(etDefWordGap.text); if (isNaN(wGap) || wGap < 0)         { wGap = 0.4; }
        var sW           = parseFloat(etDefStrokeW.text); if (isNaN(sW) || sW < 0)             { sW = 3; }
        var syncMs       = parseFloat(etDefSyncMs.text);  if (isNaN(syncMs))                   { syncMs = 0; }
        var maxL         = ddDefMaxLines.selection ? (ddDefMaxLines.selection.index + 1) : 1;
        var defLangObj   = LANGUAGES[ddDefLang.selection ? ddDefLang.selection.index : 0];
        var defModStr    = MODEL_NAMES[ddDefModel.selection ? ddDefModel.selection.index : 3];
        var genModeObj   = GENERATION_MODES[ddDefGenMode.selection ? ddDefGenMode.selection.index : 0];
        var hybInObj     = HYBRID_INPOINT_MODES[ddDefHybridInPt.selection ? ddDefHybridInPt.selection.index : 0];

        ST.settings = {
            defaultFontPs:     defFontPs,
            hindiFontPs:       hindiFontPs,
            defaultSize:       defSize,
            defaultPosY:       defPosY,
            wordGap:           wGap,
            maxLines:          maxL,
            syncOffsetMs:      syncMs,
            defaultLang:       defLangObj.code,
            defaultModel:      defModStr,
            generationMode:    genModeObj ? genModeObj.id : "single",
            hybridInPointMode: hybInObj ? hybInObj.id : "word",
            strokeEnabled:     chkDefStroke.value,
            strokeWidth:       sW,
            strokeHex:         normalizeHexColor(etDefStrokeHex.text, "#000000"),
            neverRepeatColor:  chkDefNeverRep.value,
            stripPunct:        chkDefStripPunct.value,
            useControllerNull: chkDefCtrlNull.value,
            resAwareScaling:   chkDefResScale.value,
            karaokeHex:        normalizeHexColor(etDefKaraokeHex.text, "#FFD700"),
            extraPrompt:       trimStr(etDefPrompt.text)
        };
        var ok = saveUserSettings(ST.settings);
        syncSettingsToSettingsUI();
        selectDropdownByLangAndModel(ST.settings.defaultLang, ST.settings.defaultModel);
        applyTemplateToControls(ddTpl.selection ? ddTpl.selection.text : STYLE_KEYS[0]);
        updateLineFieldStates();
        updateSourceSummary();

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
        selectDropdownByLangAndModel(ST.settings.defaultLang, ST.settings.defaultModel);
        applyTemplateToControls(ddTpl.selection ? ddTpl.selection.text : STYLE_KEYS[0]);
        lblSettingsStatus.text = "Reset to factory defaults.";
    };

    ddWordMode.onChange = function () { updateLineFieldStates(); };

    btnCancel.onClick = function () {
        cancelActiveTranscription();
        setBusy(false);
        pbar.value = 0;
        setStatus("Cancelled (stopped Python).", [1, 0.7, 0.2]);
    };

    btnClear.onClick = function () {
        var comp = getSelectedComp();
        if (!comp) { alert("Select a composition first."); return; }
        var removed = clearACAPLayers(comp, null, false);
        setStatus("Cleared " + removed + " caption layer(s).");
        pbar.value = 0;
    };

    btnRestyle.onClick = function () {
        var comp = getSelectedComp();
        if (!comp) { alert("Select a composition first."); return; }
        var style = readCurrentStyle();
        var updated = restyleExistingACAPLayers(comp, style);
        if (updated > 0) {
            pbar.value = 100;
            setStatus("Re-styled " + updated + " existing layer(s) (" + style.name + ").");
            txLog.text = "Updated " + updated + " existing ACAP_* layer(s) in-place (Ctrl+Z to undo).";
            return;
        }
        var ctx = getActiveCacheContext();
        if (!ctx || !ctx.words) {
            alert("No existing ACAP_* caption layers or cached transcription found.\nClick GENERATE CAPTIONS first.");
            return;
        }
        if (ctx.spec.kind === "batch" && ctx.spec.layers.length === 0) {
            alert("Select 1 or more layers in the timeline for Batch mode.");
            return;
        }
        var count = generateForTargets(ctx.comp, ctx.spec, ctx.words, style, ctx.cacheKey, function (cur, tot) {
            pbar.value = Math.round((cur / tot) * 100);
        });
        pbar.value = 100;
        setStatus("Re-styled " + count + " caption layer(s) (" + style.name + ").");
        txLog.text = "Created " + count + " styled layers cleanly (Ctrl+Z to undo).";
    };

    btnGenerate.onClick = function () {
        if (ST.comps.length === 0) { syncProjectComps(true); }
        var ctx = getActiveCacheContext();
        if (!ctx) {
            alert("No composition selected.\nOpen your project and click Sync.");
            return;
        }
        if (ctx.spec.kind === "batch" && ctx.spec.layers.length === 0) {
            alert("Batch mode needs 1 or more layers selected in the Timeline.\nSelect your pre-comp/video layers and click Sync or Generate.");
            return;
        }

        var style = readCurrentStyle();
        txLog.text = "";
        pbar.value = 4;

        if (chkCache.value && ctx.words) {
            setStatus("Using cached transcript — creating layers...");
            var cCount = generateForTargets(ctx.comp, ctx.spec, ctx.words, style, ctx.cacheKey, function (cur, tot) {
                pbar.value = 10 + Math.round((cur / tot) * 90);
            });
            ST.cachedWords = ctx.words; ST.cachedKey = ctx.cacheKey; ST.cachedPath = ctx.cachePath;
            pbar.value = 100;
            setStatus("Done! " + cCount + " caption layers generated.");
            txLog.text = "Generated " + cCount + " layers from cache.\nSelect a layer + Edit tab to tweak text, or Re-style anytime.";
            return;
        }

        var workDir = getWorkDir();
        setBusy(true);
        setStatus("Preparing audio...", [1.0, 0.85, 0.3]);
        txLog.text = "Comp: " + ctx.comp.name + " | Mode: " + ctx.spec.kind + "\nLang: " + ctx.langObj.label;

        var audioSpec = resolveAudioJobInput(ctx.comp, ctx.spec, workDir);
        if (!audioSpec.ok) {
            setBusy(false); pbar.value = 0;
            setStatus("Audio error.", [1, 0.35, 0.35]);
            txLog.text = audioSpec.err;
            alert(audioSpec.err);
            return;
        }

        pbar.value = 10;
        setStatus("Starting AI transcription (" + ctx.langObj.code + ")...", [1.0, 0.85, 0.3]);
        txLog.text += "\nAudio: " + audioSpec.modeLabel;

        launchAsyncTranscription({
            input:         audioSpec.inputPath,
            model:         ctx.modelName,
            lang:          ctx.langObj.code,
            device:        "cuda",
            compute:       "float16",
            wpl:           style.line.wpl,
            pause:         style.line.pause,
            trim_start:    audioSpec.trimStart,
            trim_duration: audioSpec.trimDur,
            offset:        audioSpec.offset,
            output:        ctx.cachePath,
            dict_path:     DICT_JSON,
            extra_prompt:  ST.settings.extraPrompt || "",
            strip_punct:   false
        }, {
            onProgress: function (pct, msg, etaStr) {
                pbar.value = Math.min(92, Math.max(10, Math.round(10 + pct * 0.82)));
                var statusLine = msg + (etaStr ? (" (ETA " + etaStr + ")") : "");
                setStatus(statusLine, [1.0, 0.85, 0.3]);
                try { pbar.helpTip = statusLine; } catch (e) {}
            },
            onComplete: function (words, logTxt) {
                try {
                    ST.cachedWords = words; ST.cachedKey = ctx.cacheKey; ST.cachedPath = ctx.cachePath;
                    setStatus("Creating caption layers...", [0.35, 0.95, 0.55]);
                    var count = generateForTargets(ctx.comp, ctx.spec, words, style, ctx.cacheKey, function (cur, tot) {
                        pbar.value = 92 + Math.round((cur / tot) * 8);
                    });
                    pbar.value = 100;
                    setStatus("Done! " + count + " caption layer(s) created.");
                    txLog.text = "Created " + count + " layers (" + words.length + " words, " + ctx.langObj.label + ").\nCtrl+Z undoes all at once.";
                } catch (err) {
                    setStatus("Layer error: " + err.message, [1, 0.35, 0.35]);
                    txLog.text = "Layer error: " + err.message;
                }
                setBusy(false);
            },
            onError: function (errMsg, logTxt) {
                setBusy(false); pbar.value = 0;
                setStatus("Failed: " + errMsg, [1, 0.35, 0.35]);
                txLog.text = errMsg + (logTxt ? ("\n" + logTxt.substring(0, 600)) : "");
            }
        });
    };

    btnHelp.onClick = function () {
        alert(
            "AutoCaption v" + VERSION + "\n" +
            "=============================\n\n" +
            "TABS:\n" +
            "- Captions: Sync Comp/Layer (Single, Work Area, Batch), pick Template/Anim/Nudge/Guide, Generate\n" +
            "- Edit: Select any Timeline Text Layer -> Load -> edit text -> Apply & Regenerate that layer\n" +
            "- Settings: Fonts (incl. Hindi font), Lines (1-3), Sync Offset (ms), Res-Aware Scale, Pre-flight Status, Dict\n\n" +
            "Re-style updates existing ACAP_* layers in place. Ctrl+Z undoes any pass at once."
        );
    };

    // Init
    syncProjectComps(true);
    syncSettingsToSettingsUI();
    selectDropdownByLangAndModel(ST.settings.defaultLang, ST.settings.defaultModel);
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
