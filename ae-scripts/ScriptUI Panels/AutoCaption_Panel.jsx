// =============================================================================
//  AutoCaption_Panel.jsx  v5.0.1  (Dark studio UI: Captions | Edit Text | Settings)
//  Dockable ScriptUI Panel for After Effects 2024+
// =============================================================================
(function AutoCaptionPanel(thisObj) {
var VERSION       = "5.0.1";
var PYTHON_EXE    = "C:\\Users\\Asus\\AppData\\Local\\Programs\\Python\\Python311\\python.exe";
var TRANSCRIBE_PY = "d:\\caption project\\tools\\transcribe.py";
var DICT_JSON     = "d:\\caption project\\tools\\hinglish_dict.json";
var DEFAULT_FFX_DIR = "d:\\caption project\\presets";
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
function sanitizeFileKey(s, maxLen) {
    return String(s || "clip").replace(/[^a-zA-Z0-9_\-]/g, "_").substring(0, maxLen || 48);
}
function strHash(s) {
    var str = String(s || "");
    var h = 5381;
    for (var i = 0; i < str.length; i++) {
        h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    }
    return (h >>> 0).toString(36);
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
            else if (ch === '\f') { out += '\\f'; }
            else if (ch === '\n') { out += '\\n'; }
            else if (ch === '\r') { out += '\\r'; }
            else if (ch === '\t') { out += '\\t'; }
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
            if (src.charAt(pos) !== '"') { throw new Error("Expected '\"' at pos " + pos); }
            pos++;
            var out = "";
            while (pos < src.length) {
                var ch = src.charAt(pos);
                if (ch === '"') { pos++; return out; }
                if (ch === '\\') {
                    pos++;
                    if (pos >= src.length) { throw new Error("Unterminated escape in JSON"); }
                    var e = src.charAt(pos); pos++;
                    if      (e === '"')  { out += '"'; }
                    else if (e === '\\') { out += '\\'; }
                    else if (e === '/')  { out += '/'; }
                    else if (e === 'b')  { out += '\b'; }
                    else if (e === 'f')  { out += '\f'; }
                    else if (e === 'n')  { out += '\n'; }
                    else if (e === 'r')  { out += '\r'; }
                    else if (e === 't')  { out += '\t'; }
                    else if (e === 'u')  {
                        var hex = src.substring(pos, pos + 4);
                        if (!/^[0-9a-fA-F]{4}$/.test(hex)) { throw new Error("Invalid \\u escape at pos " + pos); }
                        out += String.fromCharCode(parseInt(hex, 16));
                        pos += 4;
                    } else { out += e; }
                } else {
                    out += ch;
                    pos++;
                }
            }
            throw new Error("Unterminated string in JSON");
        }
        function parseArr() {
            pos++;
            var a = [];
            ws();
            if (pos < src.length && src.charAt(pos) === ']') { pos++; return a; }
            while (pos < src.length) {
                a.push(parseVal());
                ws();
                if (src.charAt(pos) === ',') { pos++; }
                else if (src.charAt(pos) === ']') { pos++; return a; }
                else { throw new Error("Expected ',' or ']' in array at pos " + pos); }
            }
            throw new Error("Unterminated array in JSON");
        }
        function parseObj() {
            pos++;
            var o = {};
            ws();
            if (pos < src.length && src.charAt(pos) === '}') { pos++; return o; }
            while (pos < src.length) {
                ws();
                var k = parseStr();
                ws();
                if (src.charAt(pos) !== ':') { throw new Error("Expected ':' at pos " + pos); }
                pos++;
                o[k] = parseVal();
                ws();
                if (src.charAt(pos) === ',') { pos++; }
                else if (src.charAt(pos) === '}') { pos++; return o; }
                else { throw new Error("Expected ',' or '}' in object at pos " + pos); }
            }
            throw new Error("Unterminated object in JSON");
        }
        function parseNum() {
            var s = pos;
            if (src.charAt(pos) === '-') { pos++; }
            var dStart = pos;
            while (pos < src.length && src.charAt(pos) >= '0' && src.charAt(pos) <= '9') { pos++; }
            if (pos === dStart) { throw new Error("Unexpected token '" + src.charAt(pos) + "' at pos " + pos); }
            if (src.charAt(pos) === '.') {
                pos++;
                while (pos < src.length && src.charAt(pos) >= '0' && src.charAt(pos) <= '9') { pos++; }
            }
            if (src.charAt(pos) === 'e' || src.charAt(pos) === 'E') {
                pos++;
                if (src.charAt(pos) === '+' || src.charAt(pos) === '-') { pos++; }
                while (pos < src.length && src.charAt(pos) >= '0' && src.charAt(pos) <= '9') { pos++; }
            }
            var num = parseFloat(src.substring(s, pos));
            if (isNaN(num)) { throw new Error("Invalid number at pos " + s); }
            return num;
        }
        var rootVal = parseVal();
        ws();
        if (pos < src.length) { throw new Error("Trailing characters in JSON at pos " + pos); }
        return rootVal;
    }
    return { parse: parse, stringify: stringify };
}());
// -----------------------------------------------------------------------------
//  STYLE TEMPLATES
// -----------------------------------------------------------------------------
var DEFAULT_PALETTE_HEX = [
    "#FFD700", // Yellow
    "#FFFFFF", // White
    "#39FF14", // Neon Green
    "#00FFFF", // Cyan
    "#FF4040", // Red
    "#FF00FF", // Magenta
    "#FF8C00"  // Orange
];
var PALETTE = [
    [1.000, 0.843, 0.000], // Yellow
    [1.000, 1.000, 1.000], // White
    [0.224, 1.000, 0.078], // Neon Green
    [0.000, 1.000, 1.000], // Cyan
    [1.000, 0.250, 0.250], // Red
    [1.000, 0.000, 1.000], // Magenta
    [1.000, 0.549, 0.000]  // Orange
];
var CAPTION_TIMING = {
    LEAD_IN:      0.08, // open caption 80ms early when Smooth Timing is enabled
    TAIL_PAD:     0.15, // slight linger after final word
    MAX_GAP_FILL: 0.60, // bridge short silent gaps to prevent blinking
    MIN_DUR:      0.30  // minimum readable duration
};
var _rectFitCache = {};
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
            lowC = candidates[c].toLowerCase().replace(/[\s\-*]/g, "");
            for (i = 0; i < entries.length; i++) {
                var lowL = entries[i].label.toLowerCase().replace(/[\s\-*]/g, "");
                var lowP = entries[i].psName.toLowerCase().replace(/[\s\-*]/g, "");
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
    { label: "Gold Yellow", hex: "#FFD700" },
    { label: "Cyan",        hex: "#00FFFF" },
    { label: "Neon Green",  hex: "#39FF14" },
    { label: "Orange",      hex: "#FF8C00" },
    { label: "Magenta",     hex: "#FF00FF" },
    { label: "Red",         hex: "#FF3333" },
    { label: "White",       hex: "#FFFFFF" },
    { label: "Custom Hex",  hex: ""        }
];
var GENERATION_MODES = [
    { label: "Single Layer (Current)",       id: "single" },
    { label: "Hybrid (Word Layers + Groups)", id: "hybrid" }
];
var HYBRID_INPOINT_MODES = [
    { label: "Word Start (Reveal on Audio)", id: "word"  },
    { label: "Group Start (All Visible)",    id: "group" }
];
var DEFAULT_SIZE = 140;
var DEFAULT_POS_Y = 0.78;
var DEFAULT_WORD_GAP = 1.2;
function getDefaultUserSettings() {
    return {
        defaultFontPs:     "",
        hindiFontPs:       "",
        defaultSize:       DEFAULT_SIZE,
        defaultPosY:       DEFAULT_POS_Y,
        wordGap:           DEFAULT_WORD_GAP,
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
        resAwareScaling:   true,
        smoothTiming:      false,
        karaokeHex:        "#FFD700",
        paletteHex:        DEFAULT_PALETTE_HEX.slice(),
        customMotions:     [],
        motionOverrides:   {},
        extraPrompt:       "",
        pythonExe:         PYTHON_EXE,
        transcribePy:      TRANSCRIBE_PY,
        dictPath:          DICT_JSON,
        ffxFolder:         DEFAULT_FFX_DIR
    };
}
function syncPaletteFromSettings(paletteHexArr) {
    var src = (isArr(paletteHexArr) && paletteHexArr.length >= 7) ? paletteHexArr : DEFAULT_PALETTE_HEX;
    for (var i = 0; i < 7; i++) {
        PALETTE[i] = hexToRgbNorm(normalizeHexColor(src[i], DEFAULT_PALETTE_HEX[i]));
    }
}
function isBuiltInMotion(id) {
    return Object.prototype.hasOwnProperty.call(ANIM_DEFS, id);
}
function getCustomMotionIndex(settingsObj, id) {
    var list = (settingsObj && isArr(settingsObj.customMotions)) ? settingsObj.customMotions : [];
    for (var i = 0; i < list.length; i++) {
        if (list[i] && list[i].id === id) { return i; }
    }
    return -1;
}
function sanitizeMotionObject(raw, fallbackId, fallbackLabel) {
    if (!raw || typeof raw !== "object") { return null; }
    var mId = trimStr(raw.id || fallbackId || "");
    if (!mId) { return null; }
    var label = trimStr(raw.label || fallbackLabel || mId);
    var ease = trimStr(raw.ease || "ease").toLowerCase();
    if (ease !== "linear" && ease !== "hold" && ease !== "ease") { ease = "ease"; }
    function pairNum(val, defA, defB) {
        if (isArr(val) && val.length >= 2) {
            var a = Number(val[0]), b = Number(val[1]);
            return [isNaN(a) ? defA : a, isNaN(b) ? defB : b];
        }
        return [defA, defB];
    }
    function numVal(v, d) {
        var n = Number(v);
        return isNaN(n) ? d : n;
    }
    return {
        custom:     true,
        id:         mId,
        label:      label,
        startF:     Math.round(numVal(raw.startF, 0)),
        durF:       Math.max(1, Math.round(numVal(raw.durF, 6))),
        ease:       ease,
        fade:       (raw.fade !== undefined) ? Boolean(raw.fade) : true,
        opStart:    Math.max(0, Math.min(100, numVal(raw.opStart, 0))),
        opEnd:      Math.max(0, Math.min(100, numVal(raw.opEnd, 100))),
        posStart:   pairNum(raw.posStart, 0, 0),
        posEnd:     pairNum(raw.posEnd, 0, 0),
        scaleStart: pairNum(raw.scaleStart, 100, 100),
        scaleEnd:   pairNum(raw.scaleEnd, 100, 100),
        rotStart:   numVal(raw.rotStart, 0),
        rotEnd:     numVal(raw.rotEnd, 0),
        skewStart:  numVal(raw.skewStart, 0),
        skewEnd:    numVal(raw.skewEnd, 0),
        trackStart: numVal(raw.trackStart, 0),
        trackEnd:   numVal(raw.trackEnd, 0)
    };
}
function serializeMotionForSave(m) {
    var s = sanitizeMotionObject(m, m.id, m.label);
    if (!s) { return null; }
    return {
        id:         s.id,
        label:      s.label,
        startF:     s.startF,
        durF:       s.durF,
        ease:       s.ease,
        fade:       s.fade,
        opStart:    s.opStart,
        opEnd:      s.opEnd,
        posStart:   [s.posStart[0], s.posStart[1]],
        posEnd:     [s.posEnd[0], s.posEnd[1]],
        scaleStart: [s.scaleStart[0], s.scaleStart[1]],
        scaleEnd:   [s.scaleEnd[0], s.scaleEnd[1]],
        rotStart:   s.rotStart,
        rotEnd:     s.rotEnd,
        skewStart:  s.skewStart,
        skewEnd:    s.skewEnd,
        trackStart: s.trackStart,
        trackEnd:   s.trackEnd
    };
}
function builtInMotionToEditable(animId) {
    var def = ANIM_DEFS[animId] || ANIM_DEFS.steady;
    var pS = (def.pos && def.pos.length > 0) ? [def.pos[0][0], def.pos[0][1]] : [0, 0];
    var pE = (def.pos && def.pos.length > 1) ? [def.pos[def.pos.length - 1][0], def.pos[def.pos.length - 1][1]] : [0, 0];
    var sS = (def.scale && def.scale.length > 0) ? [def.scale[0][0], def.scale[0][1]] : [100, 100];
    var sE = (def.scale && def.scale.length > 1) ? [def.scale[def.scale.length - 1][0], def.scale[def.scale.length - 1][1]] : [100, 100];
    var rS = (def.rot && def.rot.length > 0) ? def.rot[0] : 0;
    var rE = (def.rot && def.rot.length > 1) ? def.rot[def.rot.length - 1] : 0;
    var skS = (def.skew && def.skew.length > 0) ? def.skew[0] : 0;
    var skE = (def.skew && def.skew.length > 1) ? def.skew[def.skew.length - 1] : 0;
    var trS = (def.track && def.track.length > 0) ? def.track[0] : 0;
    var trE = (def.track && def.track.length > 1) ? def.track[def.track.length - 1] : 0;
    return {
        custom:     true,
        id:         animId,
        label:      def.label || animId,
        startF:     0,
        durF:       (def.fadeF && def.fadeF > 0) ? def.fadeF : 6,
        ease:       "ease",
        fade:       Boolean(def.fade),
        opStart:    def.fade ? 0 : 100,
        opEnd:      100,
        posStart:   pS,
        posEnd:     pE,
        scaleStart: sS,
        scaleEnd:   sE,
        rotStart:   rS,
        rotEnd:     rE,
        skewStart:  skS,
        skewEnd:    skE,
        trackStart: trS,
        trackEnd:   trE
    };
}
function getEffectiveMotionDef(animId, settingsObj) {
    var cIdx = getCustomMotionIndex(settingsObj, animId);
    if (cIdx >= 0) {
        var cm = sanitizeMotionObject(settingsObj.customMotions[cIdx], animId, "");
        if (cm) { return cm; }
    }
    if (settingsObj && settingsObj.motionOverrides && Object.prototype.hasOwnProperty.call(settingsObj.motionOverrides, animId)) {
        var ov = sanitizeMotionObject(settingsObj.motionOverrides[animId], animId, (ANIM_DEFS[animId] ? ANIM_DEFS[animId].label : animId));
        if (ov) { return ov; }
    }
    return ANIM_DEFS[animId] || ANIM_DEFS.steady;
}
function getMotionDropdownItems(settingsObj) {
    var list = ANIM_STYLES.slice();
    var customs = (settingsObj && isArr(settingsObj.customMotions)) ? settingsObj.customMotions : [];
    for (var i = 0; i < customs.length; i++) {
        if (customs[i] && customs[i].id && !isBuiltInMotion(customs[i].id)) {
            list.push({ id: customs[i].id, label: customs[i].label || customs[i].id });
        }
    }
    return list;
}
function slugMotionId(label) {
    var base = trimStr(label).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    return base || ("custom_motion_" + new Date().getTime());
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
var EDIT_COLOR_PRESETS = [
    { label: "Keep Current / Style", hex: ""        },
    { label: "White",                hex: "#FFFFFF" },
    { label: "Gold Yellow",          hex: "#FFD700" },
    { label: "Cyan",                 hex: "#00FFFF" },
    { label: "Neon Green",           hex: "#39FF14" },
    { label: "Red",                  hex: "#FF4040" },
    { label: "Magenta",              hex: "#FF00FF" },
    { label: "Orange",               hex: "#FF8C00" },
    { label: "Custom Hex",           hex: null      }
];
function rgbNormToHex(rgb) {
    if (!isArr(rgb) || rgb.length < 3) { return "#FFFFFF"; }
    var c = ((Math.round(Math.max(0, Math.min(1, Number(rgb[0]))) * 255) & 0xFF) << 16) |
            ((Math.round(Math.max(0, Math.min(1, Number(rgb[1]))) * 255) & 0xFF) << 8) |
            (Math.round(Math.max(0, Math.min(1, Number(rgb[2]))) * 255) & 0xFF);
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
        f.encoding = "UTF-8";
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
                if (typeof parsed.resAwareScaling === "boolean")   { def.resAwareScaling   = parsed.resAwareScaling; }
                if (typeof parsed.smoothTiming === "boolean")      { def.smoothTiming      = parsed.smoothTiming; }
                if (typeof parsed.karaokeHex === "string")         { def.karaokeHex        = normalizeHexColor(parsed.karaokeHex, "#FFD700"); }
                if (typeof parsed.strokeHex === "string")          { def.strokeHex         = normalizeHexColor(parsed.strokeHex, "#000000"); }
                if (isArr(parsed.paletteHex) && parsed.paletteHex.length >= 7) {
                    var cleanPal = [];
                    for (var pi = 0; pi < 7; pi++) { cleanPal.push(normalizeHexColor(parsed.paletteHex[pi], DEFAULT_PALETTE_HEX[pi])); }
                    def.paletteHex = cleanPal;
                }
                if (isArr(parsed.customMotions)) {
                    var cleanMotions = [];
                    for (var cmi = 0; cmi < parsed.customMotions.length; cmi++) {
                        var sm = sanitizeMotionObject(parsed.customMotions[cmi], "", "");
                        if (sm && !isBuiltInMotion(sm.id)) { cleanMotions.push(serializeMotionForSave(sm)); }
                    }
                    def.customMotions = cleanMotions;
                }
                if (parsed.motionOverrides && typeof parsed.motionOverrides === "object" && !isArr(parsed.motionOverrides)) {
                    var cleanMo = {};
                    for (var moKey in parsed.motionOverrides) {
                        if (!Object.prototype.hasOwnProperty.call(parsed.motionOverrides, moKey)) { continue; }
                        if (isBuiltInMotion(moKey)) {
                            var smo = sanitizeMotionObject(parsed.motionOverrides[moKey], moKey, ANIM_DEFS[moKey].label);
                            if (smo) { cleanMo[moKey] = serializeMotionForSave(smo); }
                        }
                    }
                    def.motionOverrides = cleanMo;
                }
                if (typeof parsed.pythonExe === "string" && trimStr(parsed.pythonExe)) { def.pythonExe = trimStr(parsed.pythonExe); }
                if (typeof parsed.transcribePy === "string" && trimStr(parsed.transcribePy)) { def.transcribePy = trimStr(parsed.transcribePy); }
                if (typeof parsed.dictPath === "string" && trimStr(parsed.dictPath)) { def.dictPath = trimStr(parsed.dictPath); }
                if (typeof parsed.ffxFolder === "string" && trimStr(parsed.ffxFolder)) { def.ffxFolder = trimStr(parsed.ffxFolder); }
            }
        }
    } catch (e) {}
    syncPaletteFromSettings(def.paletteHex);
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
function getActivePythonExe(settingsObj) {
    var p = (settingsObj && typeof settingsObj.pythonExe === "string") ? trimStr(settingsObj.pythonExe) : "";
    return p || PYTHON_EXE;
}
function getActiveTranscribePy(settingsObj) {
    var p = (settingsObj && typeof settingsObj.transcribePy === "string") ? trimStr(settingsObj.transcribePy) : "";
    return p || TRANSCRIBE_PY;
}
function formatPythonFoundLabel(pyPath) {
    var p = String(pyPath || "");
    var m = p.match(/(Python\d+)/i);
    if (m) { return "Python: Found (" + m[1] + ")"; }
    var fn = (new File(p)).name || "python.exe";
    return "Python: Found (" + fn + ")";
}
function autoDetectPythonExe() {
    var candidates = [];
    var localApp = "";
    try { localApp = $.getenv("LOCALAPPDATA") || ""; } catch (e0) {}
    if (localApp) {
        candidates.push(localApp + "\\Programs\\Python\\Python311\\python.exe");
        candidates.push(localApp + "\\Programs\\Python\\Python312\\python.exe");
        candidates.push(localApp + "\\Programs\\Python\\Python310\\python.exe");
    }
    candidates.push("C:\\Python311\\python.exe");
    candidates.push("C:\\Python312\\python.exe");
    candidates.push("C:\\Python310\\python.exe");
    candidates.push(PYTHON_EXE);
    for (var i = 0; i < candidates.length; i++) {
        try { if ((new File(candidates[i])).exists) { return candidates[i]; } } catch (e1) {}
    }
    try {
        var found = trimStr(system.callSystem('cmd.exe /c where python 2>nul')).split(/\r\n|\r|\n/)[0];
        if (found && (new File(found)).exists) { return found; }
    } catch (e2) {}
    return "";
}
function getActiveDictPath(settingsObj) {
    var p = (settingsObj && typeof settingsObj.dictPath === "string") ? trimStr(settingsObj.dictPath) : "";
    return p || DICT_JSON;
}
function getActiveFfxFolder(settingsObj) {
    var p = (settingsObj && typeof settingsObj.ffxFolder === "string") ? trimStr(settingsObj.ffxFolder) : "";
    return p || DEFAULT_FFX_DIR;
}
function scanFfxPresets(folderPath) {
    var out = [];
    var fp = trimStr(folderPath) || DEFAULT_FFX_DIR;
    try {
        var dir = new Folder(fp);
        if (!dir.exists) { return out; }
        var files = dir.getFiles();
        for (var i = 0; i < files.length; i++) {
            var it = files[i];
            if (!it || !it.name) { continue; }
            if (it instanceof Folder) { continue; }
            if (/\.ffx$/i.test(it.name)) {
                out.push({ name: it.name.replace(/\.ffx$/i, ""), path: it.fsName || String(it) });
            }
        }
        out.sort(function (a, b) {
            var la = a.name.toLowerCase(), lb = b.name.toLowerCase();
            if (la < lb) { return -1; }
            if (la > lb) { return 1; }
            return 0;
        });
    } catch (e) {}
    return out;
}
function writeUtf8SrtFile(outFile, body) {
    outFile.encoding = "UTF-8";
    try { outFile.lineFeed = "Unix"; } catch (eLf) {}
    if (!outFile.open("w")) {
        return { ok: false, err: "Could not open destination file for writing:\n" + outFile.fsName };
    }
    try { outFile.write(body); } finally { outFile.close(); }
    return { ok: true, err: "" };
}
function applyFfxPresetToLayer(comp, layer, ffxPath) {
    if (!layer || !ffxPath) { return { ok: false, err: "" }; }
    var f = new File(ffxPath);
    if (!f.exists || typeof layer.applyPreset !== "function") {
        return { ok: false, err: f.exists ? "Layer does not support applyPreset." : ("Preset not found: " + ffxPath) };
    }
    var prevTime = comp ? comp.time : 0;
    var prevSel = [];
    if (comp) {
        try {
            var curSel = comp.selectedLayers;
            for (var si = 0; si < curSel.length; si++) { prevSel.push(curSel[si]); }
            for (var di = 0; di < prevSel.length; di++) {
                try { prevSel[di].selected = false; } catch (eD) {}
            }
        } catch (eSel) {}
        try { comp.time = layer.inPoint; } catch (eT) {}
    }
    try {
        // Layer.applyPreset targets ALL selected layers in AE (or creates a new solid if none selected)
        layer.selected = true;
        layer.applyPreset(f);
        return { ok: true, err: "" };
    } catch (e) {
        return { ok: false, err: e.message || String(e) };
    } finally {
        try { layer.selected = false; } catch (eU) {}
        if (comp) {
            for (var ri = 0; ri < prevSel.length; ri++) {
                try { prevSel[ri].selected = true; } catch (eRS) {}
            }
            try { comp.time = prevTime; } catch (eR) {}
        }
    }
}
function countDictEntries(reps) {
    var n = 0;
    if (!reps) { return 0; }
    for (var k in reps) {
        if (Object.prototype.hasOwnProperty.call(reps, k)) { n++; }
    }
    return n;
}
function sortedDictKeys(reps, filterStr) {
    var out = [];
    if (!reps) { return out; }
    var q = trimStr(filterStr || "").toLowerCase();
    for (var k in reps) {
        if (!Object.prototype.hasOwnProperty.call(reps, k)) { continue; }
        var val = String(reps[k] || "");
        if (!q || k.toLowerCase().indexOf(q) >= 0 || val.toLowerCase().indexOf(q) >= 0) {
            out.push(k);
        }
    }
    out.sort();
    return out;
}
var _dictFileCache = { path: "", stamp: 0, data: null };
function cloneDictRes(d) {
    var c = {
        ok: d.ok, exists: d.exists, path: d.path, comment: d.comment,
        initial_prompt: d.initial_prompt, replacements: {}, extraFields: {}, error: d.error
    };
    for (var rk in d.replacements) {
        if (Object.prototype.hasOwnProperty.call(d.replacements, rk)) { c.replacements[rk] = d.replacements[rk]; }
    }
    for (var cek in d.extraFields) {
        if (Object.prototype.hasOwnProperty.call(d.extraFields, cek)) { c.extraFields[cek] = d.extraFields[cek]; }
    }
    return c;
}
function loadHinglishDict(filePath) {
    var p = trimStr(filePath) || DICT_JSON;
    var res = {
        ok: false,
        exists: false,
        path: p,
        comment: "Editable Hinglish prompt hints and post-processing word fixes for transcribe.py",
        initial_prompt: "",
        replacements: {},
        extraFields: {},
        error: ""
    };
    try {
        var f = new File(p);
        if (!f.exists) {
            res.error = "File not found: " + p;
            return res;
        }
        res.exists = true;
        var stamp = 0;
        try { stamp = f.modified.getTime(); } catch (eM) { stamp = 0; }
        // Serve from the mtime-keyed memo so per-word application stays cheap
        if (stamp && _dictFileCache.data && _dictFileCache.path === p && _dictFileCache.stamp === stamp) {
            return cloneDictRes(_dictFileCache.data);
        }
        f.encoding = "UTF-8";
        if (!f.open("r")) {
            res.error = "Could not open file for reading.";
            return res;
        }
        var raw = f.read();
        f.close();
        var parsed = trimStr(raw) ? JSON_AC.parse(raw) : {};
        if (!parsed || typeof parsed !== "object" || isArr(parsed)) {
            throw new Error("Dictionary JSON root must be an object");
        }
        if (typeof parsed._comment === "string" && trimStr(parsed._comment)) { res.comment = parsed._comment; }
        if (typeof parsed.initial_prompt === "string") { res.initial_prompt = trimStr(parsed.initial_prompt); }
        var rawRep = parsed.replacements;
        if (rawRep && typeof rawRep === "object") {
            for (var k in rawRep) {
                if (!Object.prototype.hasOwnProperty.call(rawRep, k)) { continue; }
                var ks = trimStr(k).toLowerCase();
                var vs = trimStr(rawRep[k]);
                if (ks && vs) { res.replacements[ks] = vs; }
            }
        }
        for (var ek in parsed) {
            if (!Object.prototype.hasOwnProperty.call(parsed, ek)) { continue; }
            if (ek !== "_comment" && ek !== "initial_prompt" && ek !== "replacements") {
                res.extraFields[ek] = parsed[ek];
            }
        }
        res.ok = true;
        if (stamp) { _dictFileCache = { path: p, stamp: stamp, data: cloneDictRes(res) }; }
    } catch (e) {
        res.error = e.message || String(e);
    }
    return res;
}
function saveHinglishDict(filePath, dictData) {
    var p = trimStr(filePath) || DICT_JSON;
    try {
        var f = new File(p);
        if (f.parent && !f.parent.exists) { try { f.parent.create(); } catch (e0) {} }
        if (f.exists) { try { f.copy(p + ".bak"); } catch (eBak) {} }
        var keys = sortedDictKeys(dictData.replacements, "");
        var repLines = [];
        for (var i = 0; i < keys.length; i++) {
            var k = keys[i];
            repLines.push("    " + JSON_AC.stringify(k) + ": " + JSON_AC.stringify(String(dictData.replacements[k])));
        }
        var commentStr = trimStr(dictData.comment) || "Editable Hinglish prompt hints and post-processing word fixes for transcribe.py";
        var promptStr = trimStr(dictData.initial_prompt || "");
        var topParts = [
            "  \"_comment\": " + JSON_AC.stringify(commentStr),
            "  \"initial_prompt\": " + JSON_AC.stringify(promptStr)
        ];
        if (dictData.extraFields && typeof dictData.extraFields === "object") {
            for (var ek in dictData.extraFields) {
                if (!Object.prototype.hasOwnProperty.call(dictData.extraFields, ek)) { continue; }
                if (ek === "_comment" || ek === "initial_prompt" || ek === "replacements") { continue; }
                topParts.push("  " + JSON_AC.stringify(ek) + ": " + JSON_AC.stringify(dictData.extraFields[ek]));
            }
        }
        topParts.push("  \"replacements\": {\n" + (repLines.length ? (repLines.join(",\n") + "\n") : "") + "  }");
        var jsonOut = "{\n" + topParts.join(",\n") + "\n}\n";
        f.encoding = "UTF-8";
        if (f.open("w")) {
            f.write(jsonOut);
            f.close();
            _dictFileCache.data = null; // invalidate memoized dictionary
            return { ok: true, count: keys.length, path: p };
        }
        return { ok: false, err: "Could not open file for writing: " + p };
    } catch (e) {
        return { ok: false, err: e.message || String(e) };
    }
}
function applyDictToWords(wordsArr, langCode, settingsObj) {
    if (!wordsArr || wordsArr.length === 0) { return wordsArr; }
    var dInfo = loadHinglishDict(getActiveDictPath(settingsObj));
    if (!dInfo.ok || countDictEntries(dInfo.replacements) === 0) { return wordsArr; }
    var allowLatin = (langCode === "hinglish" || langCode === "en");
    var out = [];
    for (var i = 0; i < wordsArr.length; i++) {
        var w = wordsArr[i];
        var txt = String(w.word || "");
        // Match optional leading/trailing punctuation around the core word so
        // dictionary rules actually fire for normal words (e.g. "lishta," -> "rishta,")
        var m = txt.match(/^([^a-zA-Z0-9\u0900-\u097f]*)([a-zA-Z0-9\u0900-\u097f]+)([^a-zA-Z0-9\u0900-\u097f]*)$/);
        if (m && m[2]) {
            var hit = dInfo.replacements[m[2].toLowerCase()];
            if (hit && (allowLatin || hasDevanagariText(hit))) {
                txt = m[1] + hit + m[3];
            }
        }
        out.push({
            word:      txt,
            start:     w.start,
            end:       w.end,
            rawStart:  w.rawStart,
            rawEnd:    w.rawEnd,
            color_rgb: w.color_rgb,
            rowBreak:  w.rowBreak,
            lockColor: Boolean(w.lockColor),
            cueId:     w.cueId,
            cueStart:  w.cueStart,
            cueEnd:    w.cueEnd
        });
    }
    return out;
}
function clearCachedTranscripts() {
    var removed = 0;
    try {
        var dir = new Folder(getWorkDir());
        var files = dir.getFiles();
        for (var i = 0; i < files.length; i++) {
            var fn = String(files[i].name || "");
            if (fn.length > 11 && fn.substring(fn.length - 11) === ".words.json") {
                try { if (files[i].remove()) { removed++; } } catch (e0) {}
            }
        }
    } catch (e) {}
    return removed;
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
                return { path: direct, layer: lyr, offset: offset + (lyr.startTime || 0) };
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
            // Unqueue EVERY pre-existing item (incl. DONE items with a lingering
            // render flag) so rq.render() only renders our temporary audio item.
            try { item.render = false; } catch (eUnq) {}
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
                var rqIt = rq.item(q2);
                if (prevRenderFlags[q2 - 1] && (rqIt.status === RQItemStatus.UNQUEUED || rqIt.status === RQItemStatus.QUEUED)) {
                    rqIt.render = true;
                }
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
        try {
            tlStart = Math.max(0, targetSpec.layer.inPoint);
            tlEnd   = Math.min(comp.duration, targetSpec.layer.outPoint);
            soloList = [targetSpec.layer];
        } catch (e) {}
    } else if (targetSpec.kind === "batch" && targetSpec.layers && targetSpec.layers.length > 0) {
        tlStart = comp.duration;
        tlEnd   = 0;
        for (var bi = 0; bi < targetSpec.layers.length; bi++) {
            var bl = targetSpec.layers[bi];
            try {
                tlStart = Math.min(tlStart, Math.max(0, bl.inPoint));
                tlEnd   = Math.max(tlEnd, Math.min(comp.duration, bl.outPoint));
                soloList.push(bl);
            } catch (e2) {}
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
    return trimStr(s).replace(/^[.,;:!?"'\(\)\[\]\-]+|[.,;:!?"'\(\)\[\]\-]+$/g, "").replace(/^[ \u0964\u0965]+|[ \u0964\u0965]+$/g, "");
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
        if (!w.lockColor && (!colRgb || (wordOpts.neverRepeat && colorsEqual(colRgb, lastCol)))) {
            var pick = (i + 1) % PALETTE.length;
            if (wordOpts.neverRepeat) {
                for (var tries = 0; tries < PALETTE.length; tries++) {
                    if (!colorsEqual(PALETTE[pick], lastCol)) { break; }
                    pick = (pick + 1) % PALETTE.length;
                }
            }
            colRgb = PALETTE[pick];
        }
        if (!colRgb) { colRgb = PALETTE[i % PALETTE.length]; }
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
            rowBreak:  Boolean(w.rowBreak),
            lockColor: Boolean(w.lockColor),
            cueId:     w.cueId,
            cueStart:  (w.cueStart !== undefined) ? (Number(w.cueStart) + offSec) : undefined,
            cueEnd:    (w.cueEnd !== undefined) ? (Number(w.cueEnd) + offSec) : undefined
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
    var useSmooth = Boolean(lineOpts && lineOpts.smoothTiming);
    for (var j = 0; j < lines.length - 1; j++) {
        if (useSmooth) {
            lines[j].start = Math.max(0, lines[j].start - CAPTION_TIMING.LEAD_IN);
            var gapBetween = lines[j + 1].start - lines[j].end;
            if (gapBetween > 0 && gapBetween <= CAPTION_TIMING.MAX_GAP_FILL) {
                lines[j].end = Math.max(lines[j].start + 0.05, lines[j + 1].start - 0.01);
            }
            if (lines[j].end - lines[j].start < CAPTION_TIMING.MIN_DUR) {
                lines[j].end = lines[j].start + CAPTION_TIMING.MIN_DUR;
            }
        }
        if (lines[j].end > lines[j + 1].start) {
            lines[j].end = Math.max(lines[j].start + 0.05, lines[j + 1].start - 0.01);
        }
    }
    if (useSmooth && lines.length > 0) {
        var lastL = lines[lines.length - 1];
        lastL.start = Math.max(0, lastL.start - CAPTION_TIMING.LEAD_IN);
        if (lastL.end - lastL.start < CAPTION_TIMING.MIN_DUR) {
            lastL.end = lastL.start + CAPTION_TIMING.MIN_DUR;
        }
    }
    return lines;
}
// -----------------------------------------------------------------------------
//  SRT PARSER (ES3-safe UTF-8 .srt / pasted cues -> timed words & cues)
// -----------------------------------------------------------------------------
function parseSrtTimestamp(tsStr) {
    var m = trimStr(tsStr).match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[,.](\d{1,3}))?$/);
    if (!m) { return NaN; }
    var hrs  = m[1] ? parseInt(m[1], 10) : 0;
    var mins = parseInt(m[2], 10);
    var secs = parseInt(m[3], 10);
    var msPadded = m[4] ? (m[4] + "00").substring(0, 3) : "000";
    var ms = parseInt(msPadded, 10);
    if (isNaN(hrs) || isNaN(mins) || isNaN(secs) || isNaN(ms)) { return NaN; }
    return hrs * 3600 + mins * 60 + secs + (ms / 1000.0);
}
function cleanSrtLineText(rawLine) {
    var s = String(rawLine || "");
    s = s.replace(/\{\\[^}]\}/g, "");
    s = s.replace(/<[^>]+>/g, "");
    s = s.replace(/&nbsp;/gi, " ").replace(/&#39;|&apos;/gi, "'")
         .replace(/&quot;/gi, '"').replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
         .replace(/&amp;/gi, "&"); // decode entities (&amp; last so it decodes once)
    return trimStr(s.replace(/\s+/g, " "));
}
function parseSrtContent(srtText, anchorShiftSec) {
    var shift = isNaN(Number(anchorShiftSec)) ? 0 : Number(anchorShiftSec);
    var norm = String(srtText || "").replace(/^\uFEFF/, "").replace(/\r\n|\r/g, "\n");
    var rawLines = norm.split("\n");
    var tsRe = /^\s*(\S+)\s*-->\s*(\S+)/;
    var words = [];
    var cueCount = 0;
    var i = 0;
    while (i < rawLines.length) {
        var tm = rawLines[i].match(tsRe);
        if (!tm) { i++; continue; }
        var cStart = parseSrtTimestamp(tm[1]);
        var cEnd   = parseSrtTimestamp(tm[2]);
        if (isNaN(cStart) || isNaN(cEnd)) { i++; continue; }
        cStart = Math.max(0, cStart + shift);
        cEnd   = Math.max(cStart + 0.05, cEnd + shift);
        i++;
        var rows = [];
        while (i < rawLines.length) {
            var ln = rawLines[i];
            if (trimStr(ln) === "") { i++; break; }
            if (tsRe.test(ln)) { break; }
            if (/^\s*\d+\s*$/.test(ln) && (i + 1 < rawLines.length) && tsRe.test(rawLines[i + 1])) {
                break;
            }
            var cleaned = cleanSrtLineText(ln);
            if (cleaned) { rows.push(cleaned); }
            i++;
        }
        if (rows.length === 0) { continue; }
        var cueTokens = [];
        var totalWeight = 0;
        for (var r = 0; r < rows.length; r++) {
            var toks = rows[r].split(/\s+/);
            for (var tk = 0; tk < toks.length; tk++) {
                if (!toks[tk]) { continue; }
                var wt = Math.max(1, toks[tk].length);
                cueTokens.push({ text: toks[tk], rowBreak: (tk === 0 && r > 0), weight: wt });
                totalWeight += wt;
            }
        }
        if (cueTokens.length === 0) { continue; }
        cueCount++;
        var span = Math.max(0.05, cEnd - cStart);
        var curT = cStart;
        for (var wi = 0; wi < cueTokens.length; wi++) {
            var tok = cueTokens[wi];
            var wDur = (wi === cueTokens.length - 1) ? Math.max(0.04, cEnd - curT) : (span * (tok.weight / totalWeight));
            var wEnd = (wi === cueTokens.length - 1) ? Math.max(curT + 0.04, cEnd) : (curT + wDur);
            words.push({
                word:      tok.text,
                start:     curT,
                end:       wEnd,
                rawStart:  curT,
                rawEnd:    wEnd,
                color_rgb: PALETTE[words.length % PALETTE.length],
                rowBreak:  tok.rowBreak,
                cueId:     cueCount,
                cueStart:  cStart,
                cueEnd:    cEnd
            });
            curT = wEnd;
        }
    }
    var minT = words.length > 0 ? words[0].cueStart : 0;
    var maxT = words.length > 0 ? words[words.length - 1].cueEnd : 0;
    return {
        ok:       words.length > 0,
        cues:     cueCount,
        words:    words,
        minStart: minT,
        maxEnd:   maxT
    };
}
function formatSrtTimestamp(sec) {
    var s = Math.max(0, Number(sec) || 0);
    var totalMs = Math.round(s * 1000);
    var ms = totalMs % 1000;
    var totalSec = Math.floor(totalMs / 1000);
    var secs = totalSec % 60;
    var totalMin = Math.floor(totalSec / 60);
    var mins = totalMin % 60;
    var hrs = Math.floor(totalMin / 60);
    function pad2(n) { return (n < 10 ? "0" : "") + String(n); }
    function pad3(n) { return (n < 10 ? "00" : (n < 100 ? "0" : "")) + String(n); }
    return pad2(hrs) + ":" + pad2(mins) + ":" + pad2(secs) + "," + pad3(ms);
}
function buildSrtStringFromCues(cues) {
    var out = [];
    for (var i = 0; i < cues.length; i++) {
        var c = cues[i];
        var txt = trimStr(String(c.text || "").replace(/\r\n|\r|\n/g, " ").replace(/\s+/g, " "));
        if (!txt) { continue; }
        var t0 = Math.max(0, Number(c.start) || 0);
        var t1 = Math.max(t0 + 0.05, Number(c.end) || (t0 + 0.5));
        out.push((out.length + 1) + "\n" + formatSrtTimestamp(t0) + " --> " + formatSrtTimestamp(t1) + "\n" + txt);
    }
    return out.length > 0 ? (out.join("\n\n") + "\n") : "";
}
function collectTimelineSrtCues(comp) {
    if (!comp) { return []; }
    var grpLayers = [];
    var standalone = [];
    var hybridChildrenByParent = {};
    for (var i = 1; i <= comp.numLayers; i++) {
        var lyr = comp.layer(i);
        if (!lyr || !lyr.name || lyr.name.indexOf("ACAP_") !== 0) { continue; }
        if (lyr.name === "ACAP_SAFE_GUIDE" || lyr.name === "ACAP_PREVIEW") { continue; }
        if (lyr.name.indexOf("ACAP_GRP_") === 0) {
            grpLayers.push(lyr);
            continue;
        }
        var pIdx = 0;
        try {
            if (lyr.parent && lyr.parent.name && lyr.parent.name.indexOf("ACAP_GRP_") === 0) {
                pIdx = lyr.parent.index;
            }
        } catch (e0) {}
        if (pIdx > 0) {
            if (!hybridChildrenByParent[pIdx]) { hybridChildrenByParent[pIdx] = []; }
            hybridChildrenByParent[pIdx].push(lyr);
        } else if (isCaptionTextLayer(lyr)) {
            standalone.push(lyr);
        }
    }
    var cues = [];
    if (grpLayers.length > 0) {
        grpLayers.sort(function (a, b) {
            if (Math.abs(a.inPoint - b.inPoint) > 0.001) { return a.inPoint - b.inPoint; }
            return a.index - b.index;
        });
        for (var gi = 0; gi < grpLayers.length; gi++) {
            var grp = grpLayers[gi];
            var kids = hybridChildrenByParent[grp.index] || [];
            kids.sort(function (a, b) { return a.index - b.index; });
            var parts = [];
            for (var ki = 0; ki < kids.length; ki++) {
                try {
                    var kd = kids[ki].property("ADBE Text Properties").property("ADBE Text Document").value;
                    var kt = trimStr(String(kd.text || "").replace(/\r\n|\r|\n/g, " ").replace(/\s+/g, " "));
                    if (kt) { parts.push(kt); }
                } catch (eK) {}
            }
            if (parts.length > 0) {
                cues.push({ start: grp.inPoint, end: grp.outPoint, text: parts.join(" ") });
            }
        }
    }
    if (standalone.length > 0) {
        standalone.sort(function (a, b) {
            if (Math.abs(a.inPoint - b.inPoint) > 0.001) { return a.inPoint - b.inPoint; }
            return a.index - b.index;
        });
        for (var si = 0; si < standalone.length; si++) {
            var sl = standalone[si];
            try {
                var sd = sl.property("ADBE Text Properties").property("ADBE Text Document").value;
                var st = trimStr(String(sd.text || "").replace(/\r\n|\r|\n/g, " ").replace(/\s+/g, " "));
                if (st) { cues.push({ start: sl.inPoint, end: sl.outPoint, text: st }); }
            } catch (eS) {}
        }
    }
    cues.sort(function (a, b) { return a.start - b.start; });
    return cues;
}
function pickSrtSaveFile(defaultFileName) {
    var defDir = "";
    try {
        if (app.project && app.project.file && app.project.file.parent) {
            defDir = app.project.file.parent.fsName;
        }
    } catch (e) {}
    if (!defDir) {
        try { defDir = Folder.desktop.fsName; } catch (e2) { defDir = getWorkDir(); }
    }
    var suggestedPath = defDir + "\\" + (defaultFileName || "captions.srt");
    var f = null;
    try {
        var seed = new File(suggestedPath);
        if (typeof seed.saveDlg === "function") {
            f = seed.saveDlg("Export SRT Subtitle File", "SRT Subtitles:.srt;All Files:.");
        }
    } catch (e3) {}
    if (!f) {
        try {
            if (typeof File.saveDialog === "function") {
                f = File.saveDialog("Export SRT Subtitle File", "*.srt;*.SRT");
            }
        } catch (e4) {}
    }
    if (!f) { return null; }
    var p = f.fsName || String(f);
    if (!/\.srt$/i.test(p)) { p += ".srt"; }
    return new File(p);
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
        var isSpat = false;
        try { isSpat = Boolean(prop.isSpatial); } catch (eS) {}
        var easeArr = [e];
        if (isArr(val) && !isSpat) {
            easeArr = [];
            for (var k = 0; k < val.length; k++) { easeArr.push(e); }
        }
        prop.setTemporalEaseAtKey(keyIdx, easeArr, easeArr);
    } catch (err) {}
}
function addIndexSelector(animator, charStart, charEnd) {
    var sel = animator.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
    var adv = sel.property("ADBE Text Range Advanced");
    // "Based On" matchName is ADBE Text Range Type2 (1 = Characters, incl. spaces);
    // the old "ADBE Text Based On" lookup silently failed and relied on the default.
    try { adv.property("ADBE Text Range Type2").setValue(1); } catch (e) {}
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
function applyTwoKeyframes(prop, t0, t1, v0, v1, easeMode) {
    prop.setValueAtTime(t0, v0);
    prop.setValueAtTime(t1, v1);
    if (easeMode === "hold") {
        try { prop.setInterpolationTypeAtKey(1, KeyframeInterpolationType.HOLD); } catch (e0) {}
        try { prop.setInterpolationTypeAtKey(2, KeyframeInterpolationType.HOLD); } catch (e1) {}
    } else if (easeMode === "ease") {
        setEasyEase(prop, 1);
        setEasyEase(prop, 2);
    }
}
function applyCustomMotionToTextProps(props, mDef, tReveal, fps, resScale, layerInPoint, hideBefore) {
    var s = resScale || 1;
    var t0 = Math.max(layerInPoint !== undefined ? layerInPoint : 0, tReveal + (mDef.startF / fps));
    var t1 = Math.max(t0 + (1 / fps), t0 + (Math.max(1, mDef.durF) / fps));
    var hasOp = Boolean(mDef.fade) || mDef.opStart !== 100 || mDef.opEnd !== 100 || hideBefore;
    if (hasOp) {
        var opP = props.addProperty("ADBE Text Opacity");
        if (hideBefore) {
            var tPre = Math.max(layerInPoint || 0, t0 - (1 / fps));
            if (tPre < t0) {
                opP.setValueAtTime(tPre, 0);
                try { opP.setInterpolationTypeAtKey(1, KeyframeInterpolationType.HOLD); } catch (eH) {}
            }
        }
        applyTwoKeyframes(opP, t0, t1, mDef.opStart, mDef.opEnd, mDef.ease);
    }
    if (mDef.posStart[0] !== mDef.posEnd[0] || mDef.posStart[1] !== mDef.posEnd[1]) {
        var posP = props.addProperty("ADBE Text Position 3D");
        applyTwoKeyframes(posP, t0, t1,
            [Math.round(mDef.posStart[0] * s), Math.round(mDef.posStart[1] * s), 0],
            [Math.round(mDef.posEnd[0] * s), Math.round(mDef.posEnd[1] * s), 0],
            mDef.ease
        );
    }
    if (mDef.scaleStart[0] !== mDef.scaleEnd[0] || mDef.scaleStart[1] !== mDef.scaleEnd[1]) {
        var scP = props.addProperty("ADBE Text Scale 3D");
        applyTwoKeyframes(scP, t0, t1,
            [mDef.scaleStart[0], mDef.scaleStart[1], 100],
            [mDef.scaleEnd[0], mDef.scaleEnd[1], 100],
            mDef.ease
        );
    }
    if (mDef.rotStart !== mDef.rotEnd) {
        applyTwoKeyframes(props.addProperty("ADBE Text Rotation"), t0, t1, mDef.rotStart, mDef.rotEnd, mDef.ease);
    }
    if (mDef.skewStart !== mDef.skewEnd) {
        applyTwoKeyframes(props.addProperty("ADBE Text Skew"), t0, t1, mDef.skewStart, mDef.skewEnd, mDef.ease);
    }
    if (mDef.trackStart !== mDef.trackEnd) {
        applyTwoKeyframes(props.addProperty("ADBE Text Tracking Amount"), t0, t1, mDef.trackStart, mDef.trackEnd, mDef.ease);
    }
}
function applyCustomMotionToTransform(tf, mDef, tReveal, fps, resScale) {
    var s = resScale || 1;
    var t0 = Math.max(0, tReveal + (mDef.startF / fps));
    var t1 = Math.max(t0 + (1 / fps), t0 + (Math.max(1, mDef.durF) / fps));
    if (Boolean(mDef.fade) || mDef.opStart !== 100 || mDef.opEnd !== 100) {
        applyTwoKeyframes(tf.property("ADBE Opacity"), t0, t1, mDef.opStart, mDef.opEnd, mDef.ease);
    }
    if (mDef.posStart[0] !== mDef.posEnd[0] || mDef.posStart[1] !== mDef.posEnd[1]) {
        var curPos = tf.property("ADBE Position").value;
        applyTwoKeyframes(tf.property("ADBE Position"), t0, t1,
            [curPos[0] + mDef.posStart[0] * s, curPos[1] + mDef.posStart[1] * s],
            [curPos[0] + mDef.posEnd[0] * s, curPos[1] + mDef.posEnd[1] * s],
            mDef.ease
        );
    }
    if (mDef.scaleStart[0] !== mDef.scaleEnd[0] || mDef.scaleStart[1] !== mDef.scaleEnd[1]) {
        applyTwoKeyframes(tf.property("ADBE Scale"), t0, t1,
            [mDef.scaleStart[0], mDef.scaleStart[1]],
            [mDef.scaleEnd[0], mDef.scaleEnd[1]],
            mDef.ease
        );
    }
    if (mDef.rotStart !== mDef.rotEnd) {
        applyTwoKeyframes(tf.property("ADBE Rotation"), t0, t1, mDef.rotStart, mDef.rotEnd, mDef.ease);
    }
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
    var mDef = wordOpts.motionDef || ANIM_DEFS[animStyle] || ANIM_DEFS.steady;
    if (mDef && mDef.custom) {
        for (var cwi = 0; cwi < lineWords.length; cwi++) {
            var cw = lineWords[cwi];
            var crg = ranges[cwi];
            var cma = anims.addProperty("ADBE Text Animator");
            cma.name = animStyle + "_" + cwi;
            addIndexSelector(cma, crg.c0, crg.c1);
            var cProps = cma.property("ADBE Text Animator Properties");
            applyCustomMotionToTextProps(cProps, mDef, cw.start, fps, wordOpts.resScale || 1, layerInPoint, (cwi > 0));
        }
        return;
    }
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
    var mDef = wordOpts.motionDef || null;
    if (mDef && mDef.custom) {
        var cAnims = layer.property("ADBE Text Properties").property("ADBE Text Animators");
        var cMa = cAnims.addProperty("ADBE Text Animator");
        cMa.name = "LineAnim_" + animStyle;
        cMa.property("ADBE Text Selectors").addProperty("ADBE Text Selector");
        applyCustomMotionToTextProps(cMa.property("ADBE Text Animator Properties"), mDef, layer.inPoint, fps, wordOpts.resScale || 1, layer.inPoint, false);
        return;
    }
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
        motionDef:  wordOpts.motionDef || null,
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
        var rowItem = [
            w.word,
            Math.round(rs * 1000) / 1000,
            Math.round(re * 1000) / 1000,
            w.color_rgb,
            w.rowBreak ? 1 : 0
        ];
        if (w.lockColor) { rowItem.push(1); }
        compact.push(rowItem);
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
                        rowBreak:  Boolean(item[4]),
                        lockColor: Boolean(item[5])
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
function clearPropKeyframes(prop, defaultVal) {
    try {
        var keepVal = defaultVal;
        if (keepVal === undefined && prop.numKeys > 0) {
            try { keepVal = prop.keyValue(prop.numKeys); } catch (e0) {}
        }
        while (prop.numKeys > 0) { prop.removeKey(prop.numKeys); }
        if (keepVal !== undefined) { prop.setValue(keepVal); }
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
function resetCharacterPanelProps(doc) {
    try { doc.horizontalScale = 1; } catch (e0) {}
    try { doc.verticalScale   = 1; } catch (e1) {}
    try { doc.tracking        = 0; } catch (e2) {}
    try { doc.baselineShift   = 0; } catch (e3) {}
    try { doc.fauxBold        = false; } catch (e4) {}
    try { doc.fauxItalic      = false; } catch (e5) {}
    try { doc.allCaps         = false; } catch (e6) {}
    try { doc.smallCaps       = false; } catch (e7) {}
    try { doc.autoLeading     = true; } catch (e8) {}
}
function fitCaptionLayerToWidth(comp, layer, textStr, baseFontSize, fontName) {
    if (!comp || !layer || !textStr) { return; }
    var maxW = comp.width * 0.92;
    if (!(maxW > 0)) { return; }
    var cacheKey = Math.round(comp.width) + "|" + String(fontName || "") + "|" + textStr + "|" + Math.round(baseFontSize);
    var fitSize = _rectFitCache[cacheKey];
    if (fitSize === undefined) {
        fitSize = baseFontSize;
        try {
            var r = layer.sourceRectAtTime(layer.inPoint + 0.01, false);
            if (r && typeof r.width === "number" && r.width > maxW) {
                var scaled = Math.floor(baseFontSize * (maxW / r.width));
                fitSize = Math.max(Math.max(18, Math.round(baseFontSize * 0.45)), scaled);
            }
        } catch (eR) {}
        _rectFitCache[cacheKey] = fitSize;
    }
    if (fitSize < baseFontSize - 0.5) {
        try {
            var tdF = layer.property("ADBE Text Properties").property("ADBE Text Document");
            var dF = tdF.value;
            dF.fontSize = fitSize;
            tdF.setValue(dF);
        } catch (eSet) {}
    }
}
function applyDocAndShadow(layer, textStr, docFillColor, style, metrics, compForFit) {
    var fontEntry = style.resolveFontForText ? style.resolveFontForText(textStr) : style.fontEntry;
    var tdProp = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var doc = tdProp.value;
    resetCharacterPanelProps(doc);
    doc.text = textStr;
    if (fontEntry) {
        try { if (fontEntry.fontObj) { doc.fontObject = fontEntry.fontObj; } } catch (e) {}
        try { if (fontEntry.psName)  { doc.font = fontEntry.psName; } } catch (e) {}
    }
    try { doc.fontSize = metrics.fontSize; } catch (e) {}
    try { doc.justification = ParagraphJustification.CENTER_JUSTIFY; } catch (e) {}
    if (!style.plain || (style.word && style.word.forceColorRgb)) {
        doc.applyFill = true;
        doc.fillColor = docFillColor;
    }
    if (!style.plain) {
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
    if (compForFit) {
        fitCaptionLayerToWidth(compForFit, layer, textStr, metrics.fontSize, fontEntry ? fontEntry.psName : "");
    }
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
    var basePos = [comp.width * 0.5, metrics.yPx];
    var tf = layer.property("ADBE Transform Group");
    clearPropKeyframes(tf.property("ADBE Position"), updatePosition ? basePos : undefined);
    clearPropKeyframes(tf.property("ADBE Scale"), [100, 100]);
    clearPropKeyframes(tf.property("ADBE Rotation"), 0);
    clearPropKeyframes(tf.property("ADBE Opacity"), 100);
    if (!style.plain && style.word.mode === "single_word") {
        try {
            var smDef = style.word.motionDef || null;
            if (smDef && smDef.custom) {
                applyCustomMotionToTransform(tf, smDef, layer.inPoint, fps, metrics.resScale);
            } else if (style.word.animStyle !== "steady") {
                var popS = (style.word.popS && style.word.popS !== 100) ? style.word.popS : 120;
                var dur = resolveAnimDurationSec(style.word.animStyle, style.word.popF, fps, 3);
                applyTransformAnimFromDef(tf, style.word.animStyle, layer.inPoint, dur, popS, metrics.resScale);
            }
        } catch (e) {}
    }
    var docFillColor = style.word.forceColorRgb || style.word.baseColor;
    if (!style.word.forceColorRgb && !style.plain) {
        if (style.word.mode === "single_word" && style.word.multiColor) {
            docFillColor = ld.words[0].color_rgb;
        } else if (style.word.lineAlt) {
            docFillColor = (idx % 2 === 0) ? style.word.baseColor : style.word.hiColor;
        } else if (ld.words.length > 0 && ld.words[0].lockColor) {
            docFillColor = ld.words[0].color_rgb;
        }
    }
    applyDocAndShadow(layer, layout.text, docFillColor, style, metrics, comp);
    if (!style.plain && style.word.mode !== "single_word") {
        applyWordAnimators(layer, ld.words, layout.ranges, style.word, fps, metrics.resScale);
    }
    if (!style.plain && style.ffxPath) {
        applyFfxPresetToLayer(comp, layer, style.ffxPath);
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
        var kSel = addIndexSelector(ka, 0, len);
        var kStart = kSel.property("ADBE Text Index Start");
        kSel.property("ADBE Text Index End").setValue(len);
        ka.property("ADBE Text Animator Properties").addProperty("ADBE Text Fill Color").setValue(style.word.hiColor);
        if (w.start > grpIn) {
            kStart.setValueAtTime(grpIn, len);
            try { kStart.setInterpolationTypeAtKey(kStart.numKeys, KeyframeInterpolationType.HOLD); } catch (e) {}
        }
        kStart.setValueAtTime(w.start, 0);
        try { kStart.setInterpolationTypeAtKey(kStart.numKeys, KeyframeInterpolationType.HOLD); } catch (e2) {}
        if (w.end < wordLyr.outPoint) {
            kStart.setValueAtTime(w.end, len);
            try { kStart.setInterpolationTypeAtKey(kStart.numKeys, KeyframeInterpolationType.HOLD); } catch (e3) {}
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
        var pSel = addIndexSelector(pa, 0, len);
        var pStart = pSel.property("ADBE Text Index Start");
        pSel.property("ADBE Text Index End").setValue(len);
        pa.property("ADBE Text Animator Properties").addProperty("ADBE Text Fill Color").setValue(style.word.multiColor ? w.color_rgb : style.word.hiColor);
        if (w.start > grpIn) {
            pStart.setValueAtTime(grpIn, len);
            try { pStart.setInterpolationTypeAtKey(pStart.numKeys, KeyframeInterpolationType.HOLD); } catch (e4) {}
        }
        pStart.setValueAtTime(w.start, 0);
        try { pStart.setInterpolationTypeAtKey(pStart.numKeys, KeyframeInterpolationType.HOLD); } catch (e5) {}
        return;
    }
    // Standard entrance animations (word_reveal / wave_word / full_line / single_word)
    var mDefHyb = style.word.motionDef || null;
    if (mDefHyb && mDefHyb.custom) {
        applyCustomMotionToTransform(tf, mDefHyb, tAnim, fps, metrics.resScale);
        if (mDefHyb.skewStart !== mDefHyb.skewEnd || mDefHyb.trackStart !== mDefHyb.trackEnd) {
            var animsCE = wordLyr.property("ADBE Text Properties").property("ADBE Text Animators");
            var cea = animsCE.addProperty("ADBE Text Animator");
            cea.name = "WordAnim_" + animStyle;
            addIndexSelector(cea, 0, len);
            var ceaP = cea.property("ADBE Text Animator Properties");
            var ct0 = Math.max(0, tAnim + (mDefHyb.startF / fps));
            var ct1 = Math.max(ct0 + (1 / fps), ct0 + (Math.max(1, mDefHyb.durF) / fps));
            if (mDefHyb.skewStart !== mDefHyb.skewEnd) { applyTwoKeyframes(ceaP.addProperty("ADBE Text Skew"), ct0, ct1, mDefHyb.skewStart, mDefHyb.skewEnd, mDefHyb.ease); }
            if (mDefHyb.trackStart !== mDefHyb.trackEnd) { applyTwoKeyframes(ceaP.addProperty("ADBE Text Tracking Amount"), ct0, ct1, mDefHyb.trackStart, mDefHyb.trackEnd, mDefHyb.ease); }
        }
        return;
    }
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
        if (!style.plain && style.ffxPath) {
            applyFfxPresetToLayer(comp, wordEntries[ai].layer, style.ffxPath);
        }
    }
    return { groupLayer: grpNull, tailLayer: lastCreated };
}
function isCaptionTextLayer(lyr) {
    if (!lyr || lyr.name.indexOf("ACAP_") !== 0) { return false; }
    if (lyr.name === "ACAP_CTRL" || lyr.name === "ACAP_SAFE_GUIDE" || lyr.name === "ACAP_PREVIEW" || lyr.name.indexOf("ACAP_GRP_") === 0) { return false; }
    try { return Boolean(lyr.property("ADBE Text Properties") && lyr.property("ADBE Text Properties").property("ADBE Text Document")); } catch (e) { return false; }
}
function restyleHybridGroups(comp, grpLayers, style) {
    var fps = comp.frameRate || 30;
    var offSec = Number(style.word.offsetSec || 0);
    // Single pass: bucket children by parent layer index (O(layers + groups))
    var childrenByGroup = [];
    var groupIdxByParentIndex = {};
    for (var gi0 = 0; gi0 < grpLayers.length; gi0++) {
        childrenByGroup.push([]);
        try { groupIdxByParentIndex["" + grpLayers[gi0].index] = gi0; } catch (eGi) {}
    }
    for (var li = 1; li <= comp.numLayers; li++) {
        var c = comp.layer(li);
        if (!isCaptionTextLayer(c)) { continue; }
        var cp = null;
        try { cp = c.parent; } catch (eP) {}
        if (!cp) { continue; }
        var giHit = groupIdxByParentIndex["" + cp.index];
        if (giHit !== undefined) { childrenByGroup[giHit].push(c); }
    }
    app.beginUndoGroup("AutoCaption Re-style Hybrid");
    try {
        for (var gi = 0; gi < grpLayers.length; gi++) {
            var grp = grpLayers[gi];
            var gMeta = parseAcapMeta(grp);
            if (gMeta) {
                var newGIn  = Math.max(0, gMeta.s + offSec);
                var newGOut = Math.max(newGIn + (2 / fps), gMeta.e + offSec);
                grp.inPoint  = Math.round(newGIn * fps) / fps;
                grp.outPoint = Math.round(newGOut * fps) / fps;
            }
            var childWords = childrenByGroup[gi];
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
                grp.property("ADBE Transform Group").property("ADBE Position").setValue([comp.width * 0.5, metrics.yPx]);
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
                var wFill = pw.lockColor ? pw.color_rgb : style.word.baseColor;
                if (!pw.lockColor && !style.plain) {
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
                if (!style.plain && style.ffxPath) {
                    applyFfxPresetToLayer(comp, wordEntries[ai].layer, style.ffxPath);
                }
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
    for (var i = 1; i <= comp.numLayers; i++) {
        var lyr = comp.layer(i);
        if (lyr.name.indexOf("ACAP_GRP_") === 0) { grpLayers.push(lyr); }
        else if (isCaptionTextLayer(lyr)) { targets.push(lyr); }
    }
    if (grpLayers.length > 0) {
        return restyleHybridGroups(comp, grpLayers, style);
    }
    if (targets.length === 0) { return 0; }
    var fps = comp.frameRate || 30;
    var offSec = Number(style.word.offsetSec || 0);
    app.beginUndoGroup("AutoCaption Re-style");
    try {
        for (var k = 0; k < targets.length; k++) {
            var capLyr = targets[k];
            var meta = parseAcapMeta(capLyr);
            var docTxt = "";
            try { docTxt = capLyr.property("ADBE Text Properties").property("ADBE Text Document").value.text; } catch (e) {}
            var baseWords = (meta && meta.words && meta.words.length > 0) ? meta.words : null;
            var rawBaseIn  = meta ? meta.s : Math.max(0, capLyr.inPoint - offSec);
            var rawBaseOut = meta ? meta.e : Math.max(rawBaseIn + 0.05, capLyr.outPoint - offSec);
            var currentLines = buildRowsFromTextLines(docTxt, rawBaseIn, rawBaseOut, baseWords);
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
                        rowBreak:  currentLines[mw].rowBreak,
                        lockColor: Boolean(baseWords[mw].lockColor)
                    });
                }
            }
            var prep = prepareWords(ldWordsInput, style.word);
            if (meta) {
                var newIn  = Math.max(0, meta.s + offSec);
                var newOut = Math.max(newIn + (2 / fps), meta.e + offSec);
                capLyr.inPoint  = Math.round(newIn * fps) / fps;
                capLyr.outPoint = Math.round(newOut * fps) / fps;
            }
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
function groupCueBlocks(words) {
    var lines = [];
    var curCue = null;
    var curWords = [];
    var cStart = 0, cEnd = 0;
    function flushCue() {
        if (curWords.length === 0) { return; }
        lines.push({ words: curWords, start: cStart, end: Math.max(cStart + 0.05, cEnd) });
        curWords = [];
    }
    for (var i = 0; i < words.length; i++) {
        var w = words[i];
        var cid = (w.cueId !== undefined) ? w.cueId : (i + 1);
        if (curCue !== null && cid !== curCue) { flushCue(); }
        if (curWords.length === 0) {
            curCue = cid;
            cStart = (w.cueStart !== undefined) ? w.cueStart : w.start;
            cEnd   = (w.cueEnd !== undefined) ? w.cueEnd : w.end;
        }
        curWords.push(w);
    }
    flushCue();
    for (var j = 0; j < lines.length - 1; j++) {
        if (lines[j].end > lines[j + 1].start) {
            lines[j].end = Math.max(lines[j].start + 0.05, lines[j + 1].start - 0.01);
        }
    }
    return lines;
}
// Stable per-target identity shared by cache keys and layer-clear scoping.
function buildTargetBaseId(comp, spec) {
    var tag = spec.kind;
    if (spec.kind === "layer" && spec.layer) {
        try { tag = spec.layer.name; } catch (e) { tag = "layer"; }
    } else if (spec.kind === "batch") {
        tag = "BATCH_" + spec.layers.length;
    }
    return comp.name + "|" + tag;
}
// Prefixes matching every cache key ever written for this target:
//   whisper keys = sanitize(baseId,28) + strHash(baseId) + tail
//   SRT keys     = sanitize(baseId,28) + "_" + strHash(baseId) + "srt" + hash
// (legacy batch SRT keys used "BATCHn" instead of "BATCH_n", so both are covered)
function buildTargetKeyPrefixes(comp, spec) {
    function prefixesFor(baseId) {
        var s = sanitizeFileKey(baseId, 28);
        var h = strHash(baseId);
        return [s + h, s + "_" + h];
    }
    var out = prefixesFor(buildTargetBaseId(comp, spec));
    if (spec.kind === "batch") {
        var alt = prefixesFor(comp.name + "|BATCH" + spec.layers.length);
        out.push(alt[0]);
        out.push(alt[1]);
    }
    return out;
}
function generateForTargets(comp, targetSpec, rawWords, style, cacheKey, onProgress, preserveCueGroups) {
    var createdRoots = [];
    var isHybrid = (style.generationMode === "hybrid");
    var singleWordGrouping = !isHybrid && !preserveCueGroups && (style.word.mode === "single_word");
    var wordsAll = prepareWords(rawWords, style.word);
    function buildLines(wordList) {
        if (preserveCueGroups) { return groupCueBlocks(wordList); }
        return groupLines(wordList, style.line, singleWordGrouping);
    }
    function emitBlock(ld, idx, anchorTarget, prevTail) {
        app.beginUndoGroup("AutoCaption Block " + (idx + 1));
        try {
            if (isHybrid) {
                var res = createHybridCaptionGroup(comp, ld, style, idx, anchorTarget, prevTail, cacheKey);
                createdRoots.push(res.groupLayer);
                return res.tailLayer;
            }
            var layer = createCaptionLayer(comp, ld, style, idx, anchorTarget, prevTail, cacheKey);
            createdRoots.push(layer);
            return layer;
        } finally {
            app.endUndoGroup();
        }
    }
    clearACAPLayers(comp, buildTargetKeyPrefixes(comp, targetSpec), false);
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
                        word:      w.word,
                        start:     Math.max(lStart, w.start),
                        end:       Math.min(lEnd, Math.max(lStart + 0.05, w.end)),
                        rawStart:  w.rawStart,
                        rawEnd:    w.rawEnd,
                        color_rgb: w.color_rgb,
                        rowBreak:  w.rowBreak,
                        cueId:     w.cueId,
                        cueStart:  (w.cueStart !== undefined) ? Math.max(lStart, w.cueStart) : undefined,
                        cueEnd:    (w.cueEnd !== undefined) ? Math.min(lEnd, Math.max(lStart + 0.05, w.cueEnd)) : undefined
                    });
                }
            }
            if (sliceWords.length === 0) { continue; }
            var bLines = buildLines(sliceWords);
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
        var lines = buildLines(filteredWords);
        var prevTail = null;
        for (var i = 0; i < lines.length; i++) {
            if (onProgress) { onProgress(i + 1, lines.length); }
            prevTail = emitBlock(lines[i], i, (i === 0 ? singleTarget : null), prevTail);
        }
    }
    return createdRoots.length;
}
function clearACAPLayers(comp, keyScope, includeGuide) {
    // keyScope: null = all ACAP layers | string = exact cache key (legacy) | array = key prefixes
    var removed = 0;
    var isPrefixList = isArr(keyScope);
    var exactTag = (!isPrefixList && keyScope) ? ("ACAP_KEY:" + keyScope) : "";
    var toRemove = [];
    for (var i = comp.numLayers; i >= 1; i--) {
        try {
            var lyr = comp.layer(i);
            if (lyr.name.indexOf("ACAP_") !== 0) { continue; }
            if (!includeGuide && lyr.name === "ACAP_SAFE_GUIDE") { continue; }
            if (keyScope) {
                var meta = parseAcapMeta(lyr);
                var key = meta ? String(meta.cacheKey || "") : "";
                if (!key) {
                    var cmtRaw = trimStr(lyr.comment);
                    if (cmtRaw.indexOf("ACAP_KEY:") === 0) { key = cmtRaw.substring(9); }
                }
                var keyHit = false;
                if (isPrefixList) {
                    for (var pi = 0; pi < keyScope.length; pi++) {
                        if (key && key.indexOf(keyScope[pi]) === 0) { keyHit = true; break; }
                    }
                } else {
                    keyHit = (key === keyScope) || (trimStr(lyr.comment) === exactTag);
                }
                if (!keyHit) { continue; }
            }
            toRemove.push(lyr);
        } catch (e) {}
    }
    if (toRemove.length === 0) { return 0; }
    app.beginUndoGroup("AutoCaption Clear");
    try {
        for (var ri = 0; ri < toRemove.length; ri++) {
            try { toRemove[ri].remove(); removed++; } catch (e2) {}
        }
    } finally {
        app.endUndoGroup();
    }
    return removed;
}
// -----------------------------------------------------------------------------
//  ASYNC BACKGROUND RUNNER (VBS + scheduleTask - never freezes AE!)
// -----------------------------------------------------------------------------
function getAcGlobals() {
    if (!$.global.__AC || typeof $.global.__AC !== "object") {
        $.global.__AC = { taskId: null, activeJob: null, jobSeq: 0, onTick: null, srtParseTick: null, barProbe: null };
    }
    return $.global.__AC;
}
function stopActiveBackgroundTask() {
    var g = getAcGlobals();
    if (g.taskId !== undefined && g.taskId !== null) {
        try { app.cancelTask(g.taskId); } catch (e) {}
        g.taskId = null;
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
    var g = getAcGlobals();
    var st = g.activeJob;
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
    g.activeJob = null;
}
function writeTextFileStrict(filePath, content, encoding) {
    var f = new File(filePath);
    if (encoding) { f.encoding = encoding; }
    if (!f.open("w")) {
        throw new Error("Could not open file for writing: " + filePath);
    }
    try { f.write(content); } finally { f.close(); }
}
function launchAsyncTranscription(jobObj, callbacks) {
    cancelActiveTranscription();
    var g = getAcGlobals();
    var jobId      = String(++g.jobSeq) + "_" + String(new Date().getTime());
    var workDir    = getWorkDir();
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
    jobObj.job_id        = jobId;
    jobObj.progress_file = progPath;
    jobObj.pid_file      = pidPath;
    jobObj.cancel_file   = cancelPath;
    try {
        var pyExe = getActivePythonExe(jobObj.settingsObj);
        var pyScr = getActiveTranscribePy(jobObj.settingsObj);
        var cleanJobObj = {};
        for (var jk in jobObj) {
            if (Object.prototype.hasOwnProperty.call(jobObj, jk) && jk !== "settingsObj") { cleanJobObj[jk] = jobObj[jk]; }
        }
        writeTextFileStrict(jobPath, JSON_AC.stringify(cleanJobObj), "UTF-8");
        // Write ASCII batch script (no UTF-8 BOM - cmd.exe chokes on BOM!)
        var batLines = [
            "@echo off",
            '"' + pyExe + '" "' + pyScr + '" --job "' + jobPath + '" > "' + logPath + '" 2>&1',
            "if %ERRORLEVEL%==0 (",
            '  echo OK>"' + donePath + '"',
            ") else (",
            '  echo ERR>"' + donePath + '"',
            ")"
        ];
        writeTextFileStrict(batPath, batLines.join("\r\n") + "\r\n", "ASCII");
        // Launch via hidden WScript.Shell (window style 0, async False -> instant return)
        writeTextFileStrict(vbsPath, 'CreateObject("WScript.Shell").Run Chr(34) & "' + batPath + '" & Chr(34), 0, False\r\n', "ASCII");
    } catch (ioErr) {
        if (callbacks.onError) { callbacks.onError("Failed to prepare job files: " + ioErr.message, ""); }
        return;
    }
    g.activeJob = {
        jobId:      jobId,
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
    g.onTick = function () {
        var st = g.activeJob;
        if (!st || st.jobId !== jobId) { return; }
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
        g.activeJob = null;   // block any duplicate tick before callbacks run
        var flagText = "";
        try {
            if (df.open("r")) { flagText = trimStr(df.read()); df.close(); }
            try { df.remove(); } catch (eRm) {}   // consume the flag so it can never re-fire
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
                    if (!outF.open("r")) {
                        st.onError("Could not open output file: " + st.outPath, logTail);
                        return;
                    }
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
    $.global.__AC_OnTick = g.onTick; // stable trampoline for scheduleTask & mocks
    try {
        system.callSystem('cmd.exe /c wscript.exe //B //Nologo "' + vbsPath + '"');
    } catch (e) {
        g.activeJob = null;
        if (callbacks.onError) { callbacks.onError("Failed to start Python runner: " + e.message, ""); }
        return;
    }
    g.taskId = app.scheduleTask("__AC_OnTick()", 350, true);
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
function runPreflightChecks(modelName, settingsObj) {
    var pyExe = getActivePythonExe(settingsObj);
    var pyScr = getActiveTranscribePy(settingsObj);
    var pyOk = (new File(pyExe)).exists;
    var cudaOk = false, cudaLabel = "CUDA GPU: not checked";
    if (pyOk && (new File(pyScr)).exists) {
        try {
            var out = system.callSystem('cmd.exe /c ""' + pyExe + '" "' + pyScr + '" --check"');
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
        python:  { ok: pyOk,   text: pyOk ? formatPythonFoundLabel(pyExe) : "Python: Missing (" + pyExe + ")" },
        cuda:    { ok: cudaOk, text: cudaLabel },
        model:   { ok: modOk,  text: "Model (" + (modelName || "medium") + "): " + (modOk ? "Cached offline" : "Not cached (needs internet once)") },
        project: { ok: projOk, text: projOk ? ("Project: Saved (" + projName + ")") : "Project: Unsaved (press Ctrl+S)" }
    };
}
// -----------------------------------------------------------------------------
//  UI THEME + WIDGET KIT  (flat dark surfaces, single #EB2344 accent)
// -----------------------------------------------------------------------------
var THEME = {
    app:      [0.078, 0.082, 0.094],   // #141518  panel background
    card:     [0.118, 0.125, 0.145],   // #1E2025  cards + nav bar
    cardAlt:  [0.153, 0.161, 0.184],   // #27292F  ghost / disabled buttons
    field:    [0.184, 0.192, 0.216],   // #2F3137  inputs + inactive chips
    track:    [0.216, 0.227, 0.255],   // #373A41  progress track
    text:     [0.925, 0.933, 0.949],   // #ECEEF2  primary text
    dim:      [0.640, 0.663, 0.702],   // #A3A9B3  labels (6.9:1 on card)
    faint:    [0.549, 0.576, 0.627],   // #8C93A0  hints (5.3:1 on card)
    accent:   [0.922, 0.137, 0.267],   // #EB2344  brand accent
    onAccent: [1.000, 1.000, 1.000],   // #FFFFFF  text on accent (4.3:1)
    ok:       [0.290, 0.871, 0.502],   // #4ADE80
    warn:     [1.000, 0.722, 0.239],   // #FFB83D
    err:      [1.000, 0.447, 0.447]    // #FF7272
};
function uiFont(size, bold) {
    var fam = "dialog";
    try { if ($.os && String($.os).indexOf("Windows") !== -1) { fam = "Segoe UI"; } } catch (e) {}
    try { return ScriptUI.newFont(fam, bold ? "BOLD" : "REGULAR", size); } catch (e1) {}
    try { return ScriptUI.newFont("dialog", bold ? "BOLD" : "REGULAR", size); } catch (e2) {}
    return null;
}
function setBg(ctrl, rgb) {
    try {
        var g = ctrl.graphics;
        g.backgroundColor = g.newBrush(g.BrushType.SOLID_COLOR, [rgb[0], rgb[1], rgb[2], 1]);
    } catch (e) {}
}
function setFg(ctrl, rgb) {
    try {
        var g = ctrl.graphics;
        g.foregroundColor = g.newPen(g.PenType.SOLID_COLOR, [rgb[0], rgb[1], rgb[2]], 1);
    } catch (e) {}
}
function setFont(ctrl, size, bold) {
    try { var f = uiFont(size, bold); if (f) { ctrl.graphics.font = f; } } catch (e) {}
}
function styleLabel(ctrl, rgb, size, bold) {
    setFg(ctrl, rgb);
    setFont(ctrl, size, bold);
}
function styleField(ctrl, size) {
    setBg(ctrl, THEME.field);
    setFg(ctrl, THEME.text);
    setFont(ctrl, size || 9, false);
}
function styleButton(btn, kind) {
    var bg = THEME.field, fg = THEME.text, size = 9, bold = false;
    if (kind === "primary")     { bg = THEME.accent;  fg = THEME.onAccent; size = 10; bold = true; }
    else if (kind === "ghost")  { bg = THEME.cardAlt; fg = THEME.dim; }
    else if (kind === "danger") { bg = THEME.cardAlt; fg = THEME.err; }
    btn.__bg = bg;
    btn.__fg = fg;
    setBg(btn, bg);
    setFg(btn, fg);
    setFont(btn, size, bold);
}
function setButtonEnabled(btn, enabled) {
    btn.enabled = Boolean(enabled);
    if (btn.enabled) {
        setBg(btn, btn.__bg || THEME.field);
        setFg(btn, btn.__fg || THEME.text);
    } else {
        setBg(btn, THEME.cardAlt);
        setFg(btn, THEME.faint);
    }
}
function fitText(s, maxChars) {
    s = String(s === undefined || s === null ? "" : s);
    if (s.length <= maxChars) { return s; }
    return s.substring(0, Math.max(1, maxChars - 3)) + "...";
}
// -----------------------------------------------------------------------------
//  UI PANEL  (3 main tabs: Captions | Edit Text | Settings + persistent status bar)
// -----------------------------------------------------------------------------
function buildUI(root) {
    var isPanel = (root instanceof Panel);
    var w = isPanel ? root : new Window("palette", "AutoCaption v" + VERSION, undefined, { resizeable: true });
    w.orientation   = "column";
    w.alignChildren = ["fill", "top"];
    w.spacing       = 6;
    w.margins       = 8;
    try { setBg(w, THEME.app); } catch (e) {}
    var ST = {
        fonts: loadSystemFonts(),
        settings: loadUserSettings(),
        comps: [],          // Array of CompItem matching ddComp indices
        targetEntries: [],  // { kind: "entire"|"work_area"|"batch"|"layer", layer: Layer|null }
        sourceMode: "layer",// "layer" | "srt"
        stagedWords: null,  // Whisper words staged as SRT prior to APPLY TO COMP
        stagedKey: "",
        stagedComp: null,   // CompItem the staged SRT belongs to (stale-target guard)
        stagedSrtSnapshot: "",
        hasValidSrt: false,
        cachedWords: null,
        cachedKey: "",
        cachedPath: "",
        editLayer: null,    // { comp, layer, meta, cacheKey, origHex }
        editColorDirty: false,
        cudaProbe: null,    // last full CUDA probe result (null = not checked yet)
        lastProjectItems: -1,
        fontDropdownsLoaded: false,
        fontMemo: {},       // memoized font resolution (cleared when font settings change)
        busy: false
    };
    var fontLabels = [];
    for (var fi = 0; fi < ST.fonts.length; fi++) { fontLabels.push(ST.fonts[fi].label); }
    var langLabels = [];
    for (var li = 0; li < LANGUAGES.length; li++) { langLabels.push(LANGUAGES[li].label); }
    var wModeLabels = [];
    for (var wmi = 0; wmi < WORD_DISPLAY_MODES.length; wmi++) { wModeLabels.push(WORD_DISPLAY_MODES[wmi].label); }
    var animLabels = [];
    for (var ai = 0; ai < ANIM_STYLES.length; ai++) { animLabels.push(ANIM_STYLES[ai].label); }
    var genModeLabels = [];
    for (var gmi = 0; gmi < GENERATION_MODES.length; gmi++) { genModeLabels.push(GENERATION_MODES[gmi].label); }
    var hybInLabels = [];
    for (var hii = 0; hii < HYBRID_INPOINT_MODES.length; hii++) { hybInLabels.push(HYBRID_INPOINT_MODES[hii].label); }
    var karLabels = [];
    for (var ki = 0; ki < KARAOKE_COLOR_PRESETS.length; ki++) { karLabels.push(KARAOKE_COLOR_PRESETS[ki].label); }
    var editColLabels = [];
    for (var eci = 0; eci < EDIT_COLOR_PRESETS.length; eci++) { editColLabels.push(EDIT_COLOR_PRESETS[eci].label); }
    // -------------------------------------------------------------------------
    //  WIDGET KIT (closure helpers used by every screen)
    // -------------------------------------------------------------------------
    function addDropdown(parent, items) {
        var dd = null;
        try {
            dd = parent.add("dropdownlist", undefined, items);
        } catch (e) {
            dd = parent.add("dropdownlist");
            if (items && items.length) {
                for (var i = 0; i < items.length; i++) { dd.add("item", String(items[i])); }
            }
        }
        return dd;
    }
    function setStack(grp) {
        // "stack" lets one screen show at a time; hidden screens already handle the fallback
        try { grp.orientation = "stack"; } catch (e) { grp.orientation = "column"; }
    }
    function addRow(parent, label, labelW) {
        var row = parent.add("group");
        row.orientation   = "row";
        row.alignment     = ["fill", "top"];
        row.alignChildren = ["left", "center"];
        row.spacing       = 6;
        row.margins       = 0;
        if (label) {
            var l = row.add("statictext", undefined, label);
            l.preferredSize.width = labelW || 56;
            styleLabel(l, THEME.dim, 9, false);
            row.labelCtl = l;
        }
        return row;
    }
    function addCard(parent, stepNum, title) {
        var card = parent.add("group");
        card.orientation   = "column";
        card.alignChildren = ["fill", "top"];
        card.spacing       = 6;
        card.margins       = [10, 8, 10, 9];
        setBg(card, THEME.card);
        var head = card.add("group");
        head.orientation   = "row";
        head.alignChildren = ["left", "center"];
        head.spacing       = 7;
        head.margins       = 0;
        if (stepNum !== null && stepNum !== undefined) {
            var badge = head.add("group");
            badge.orientation = "row";
            badge.margins     = [5, 1, 5, 1];
            badge.spacing     = 0;
            setBg(badge, THEME.accent);
            var lblBadge = badge.add("statictext", undefined, String(stepNum));
            styleLabel(lblBadge, THEME.onAccent, 8, true);
        }
        var lblCardTitle = head.add("statictext", undefined, title);
        styleLabel(lblCardTitle, THEME.text, 9, true);
        card.head = head;
        return card;
    }
    function addChip(parent, label, initial, tip) {
        var chip = parent.add("group");
        chip.orientation = "row";
        chip.margins     = [6, 3, 8, 3];
        chip.spacing     = 0;
        var cb = chip.add("checkbox", undefined, label);
        cb.value      = Boolean(initial);
        chip.value    = Boolean(initial);
        chip.labelCtl = cb;
        chip.onChange = null;
        if (tip) { try { cb.helpTip = tip; chip.helpTip = tip; } catch (e) {} }
        function paint() {
            setBg(chip, THEME.field);
            setFg(cb, chip.value ? THEME.text : THEME.dim);
            setFont(cb, 9, chip.value);
        }
        cb.onClick = function () {
            chip.value = Boolean(cb.value);
            paint();
            if (chip.onChange) { chip.onChange(chip.value); }
        };
        chip.setValue = function (v) { chip.value = Boolean(v); cb.value = chip.value; paint(); };
        paint();
        return chip;
    }
    function addSegmented(parent, defs, onPick) {
        var bar = parent.add("group");
        bar.orientation   = "row";
        bar.alignment     = ["fill", "top"];
        bar.alignChildren = ["left", "center"];
        bar.margins       = [3, 3, 3, 3];
        bar.spacing       = 4;
        setBg(bar, THEME.card);
        var ctl = {};
        for (var i = 0; i < defs.length; i++) {
            (function (key, label) {
                var slot = bar.add("group");
                slot.orientation   = "column";
                slot.alignChildren = ["fill", "top"];
                slot.spacing       = 1;
                slot.margins       = 0;
                var btn = slot.add("button", undefined, label);
                btn.preferredSize.height = 22;
                styleButton(btn, "ghost");
                btn.onClick = function () { if (onPick) { onPick(key); } };
                var ind = slot.add("panel", undefined, "");
                ind.margins       = 0;
                ind.preferredSize = [24, 3];
                ind.alignment     = ["fill", "top"];
                setBg(ind, THEME.card);
                ctl[key] = { btn: btn, ind: ind };
            }(defs[i].key, defs[i].label));
        }
        function paint(activeKey) {
            for (var k in ctl) {
                if (!Object.prototype.hasOwnProperty.call(ctl, k)) { continue; }
                var act = (k === activeKey);
                styleButton(ctl[k].btn, act ? "primary" : "ghost");
                setBg(ctl[k].ind, act ? THEME.accent : THEME.card);
            }
        }
        return { bar: bar, items: ctl, paint: paint };
    }
    function addStatusLine(parent, text) {
        var row = parent.add("group");
        row.orientation   = "row";
        row.alignment     = ["fill", "top"];
        row.alignChildren = ["left", "center"];
        row.spacing       = 7;
        row.margins       = 0;
        var dot = row.add("panel", undefined, "");
        dot.margins = 0;
        dot.preferredSize = [8, 8];
        setBg(dot, THEME.faint);
        var lbl = row.add("statictext", undefined, text);
        lbl.alignment = ["fill", "center"];
        styleLabel(lbl, THEME.dim, 8, false);
        lbl.__dot = dot;
        return lbl;
    }
    function makeProgressBar(parent, barH) {
        var wrap = parent.add("group");
        wrap.orientation = "row";
        wrap.alignment   = ["fill", "top"];
        wrap.margins     = 0;
        wrap.spacing     = 0;
        var nativeBar = wrap.add("progressbar", undefined, 0, 100);
        nativeBar.preferredSize = [240, barH];
        nativeBar.alignment     = ["fill", "top"];
        nativeBar.visible       = false;
        var custom = wrap.add("group");
        custom.alignment     = ["fill", "top"];
        custom.preferredSize = [240, barH];
        custom.margins       = 0;
        var state = { value: 0, color: THEME.accent, drawn: false };
        custom.onDraw = function () {
            var g = this.graphics;
            var sz = this.size;
            if (!(sz.width > 0) || !(sz.height > 0)) { return; }
            state.drawn = true;
            try {
                g.newPath();
                g.rectPath(0, 0, sz.width, sz.height);
                g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, THEME.track, 1));
                var frac = Math.max(0, Math.min(1, state.value / 100));
                if (frac > 0) {
                    g.newPath();
                    g.rectPath(0, 0, Math.max(2, Math.round(sz.width * frac)), sz.height);
                    g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, state.color, 1));
                }
            } catch (e) {}
        };
        function redraw() { try { custom.notify("onDraw"); } catch (e) {} }
        return {
            wrap: wrap,
            setValue: function (v) {
                state.value = Math.max(0, Math.min(100, Number(v) || 0));
                try { nativeBar.value = state.value; } catch (e) {}
                redraw();
            },
            setColor: function (rgb) { state.color = rgb; redraw(); },
            isCustomDrawn: function () { return state.drawn; },
            useNativeFallback: function () {
                custom.visible = false;
                nativeBar.visible = true;
            },
            setHelpTip: function (t) { try { custom.helpTip = t; nativeBar.helpTip = t; } catch (e) {} }
        };
    }
    // -------------------------------------------------------------------------
    //  BRAND HEADER + MAIN NAVIGATION
    // -------------------------------------------------------------------------
    var header = w.add("group");
    header.orientation   = "row";
    header.alignment     = ["fill", "top"];
    header.alignChildren = ["left", "center"];
    header.spacing       = 8;
    header.margins       = 0;
    var logo = header.add("group");
    logo.orientation = "row";
    logo.margins     = [5, 3, 5, 3];
    logo.spacing     = 0;
    setBg(logo, THEME.accent);
    var lblLogo = logo.add("statictext", undefined, "AC");
    styleLabel(lblLogo, THEME.onAccent, 10, true);
    var titleBox = header.add("group");
    titleBox.orientation   = "column";
    titleBox.alignChildren = ["left", "center"];
    titleBox.spacing       = 0;
    titleBox.margins       = 0;
    var lblTitle = titleBox.add("statictext", undefined, "AUTO CAPTION v" + VERSION);
    styleLabel(lblTitle, THEME.text, 11, true);
    var lblTagline = titleBox.add("statictext", undefined, "AI word-level captions for After Effects");
    styleLabel(lblTagline, THEME.faint, 8, false);
    var mainNav = addSegmented(w, [
        { key: "captions", label: "Captions"  },
        { key: "edit",     label: "Edit Text" },
        { key: "settings", label: "Settings"  }
    ], function (key) {
        if (key === "edit")     { try { loadSelectedLayerIntoEditor(); } catch (eEd) {} }
        if (key === "settings") { try { syncSettingsToSettingsUI(true); } catch (eSt) {} }
        switchScreen(key);
        if (key === "settings") { try { refreshPreflightUI(false); } catch (ePf) {} }
    });
    var btnHelp = mainNav.bar.add("button", undefined, "?");
    btnHelp.alignment     = ["right", "center"];
    btnHelp.preferredSize = [26, 20];
    styleButton(btnHelp, "ghost");
    btnHelp.helpTip = "How to use AutoCaption";
    // -------------------------------------------------------------------------
    //  STACKED SCREENS: CAPTIONS | EDIT TEXT | SETTINGS
    // -------------------------------------------------------------------------
    var viewStack = w.add("group");
    setStack(viewStack);
    viewStack.alignment     = ["fill", "fill"];
    viewStack.alignChildren = ["fill", "fill"];
    viewStack.margins       = 0;
    viewStack.spacing       = 0;
    var screenCaptions = viewStack.add("group");
    screenCaptions.orientation   = "column";
    screenCaptions.alignChildren = ["fill", "top"];
    screenCaptions.alignment     = ["fill", "fill"];
    screenCaptions.spacing       = 6;
    screenCaptions.margins       = 0;
    var screenEdit = viewStack.add("group");
    screenEdit.orientation   = "column";
    screenEdit.alignChildren = ["fill", "top"];
    screenEdit.alignment     = ["fill", "fill"];
    screenEdit.spacing       = 6;
    screenEdit.margins       = 0;
    screenEdit.visible       = false;
    var screenSettings = viewStack.add("group");
    screenSettings.orientation   = "column";
    screenSettings.alignChildren = ["fill", "top"];
    screenSettings.alignment     = ["fill", "fill"];
    screenSettings.spacing       = 6;
    screenSettings.margins       = 0;
    screenSettings.visible       = false;
    // =========================================================================
    //  SCREEN 1: CAPTIONS   (1 Source -> 2 Style -> 3 Generate)
    // =========================================================================
    // ---- 1. SOURCE (1. Layer / Speech  |  2. Import SRT) ----
    var cSource = addCard(screenCaptions, 1, "SOURCE");
    var btnSafeGuide = cSource.head.add("button", undefined, "Safe Guide");
    btnSafeGuide.alignment     = ["right", "center"];
    btnSafeGuide.preferredSize = [74, 20];
    styleButton(btnSafeGuide, "ghost");
    btnSafeGuide.helpTip = "Toggle the non-rendering ACAP_SAFE_GUIDE overlay (Reels/Shorts UI zones)";
    var sourceNav = addSegmented(cSource, [
        { key: "layer", label: "1. Layer / Speech" },
        { key: "srt",   label: "2. Import SRT"     }
    ], function (key) { switchSourceMode(key); });
    var sourceStack = cSource.add("group");
    setStack(sourceStack);
    sourceStack.alignment     = ["fill", "top"];
    sourceStack.alignChildren = ["fill", "top"];
    sourceStack.margins       = 0;
    sourceStack.spacing       = 0;
    // Source 1: Layer, Sync, Speech Language, Model
    var srcPageLayer = sourceStack.add("group");
    srcPageLayer.orientation   = "column";
    srcPageLayer.alignChildren = ["fill", "top"];
    srcPageLayer.alignment     = ["fill", "top"];
    srcPageLayer.spacing       = 6;
    srcPageLayer.margins       = 0;
    var rowComp = addRow(srcPageLayer, "Comp", 50);
    var ddComp = addDropdown(rowComp, []);
    ddComp.alignment = ["fill", "center"];
    styleField(ddComp);
    var btnSync = rowComp.add("button", undefined, "Sync");
    btnSync.preferredSize = [52, 24];
    styleButton(btnSync, "secondary");
    btnSync.helpTip = "Detect active composition and selected timeline layer(s)";
    var rowLayer = addRow(srcPageLayer, "Layer", 50);
    var ddLayer = addDropdown(rowLayer, []);
    ddLayer.alignment = ["fill", "center"];
    styleField(ddLayer);
    ddLayer.helpTip = "Where captions are placed and which audio is transcribed";
    var rowLang = addRow(srcPageLayer, "Speech", 50);
    var ddLang = addDropdown(rowLang, langLabels);
    ddLang.alignment = ["fill", "center"];
    styleField(ddLang);
    var ddModel = addDropdown(rowLang, MODEL_NAMES);
    ddModel.preferredSize.width = 78;
    styleField(ddModel);
    ddModel.helpTip = "Whisper model size (bigger = slower, usually more accurate)";
    var lblSourceInfo = srcPageLayer.add("statictext", undefined, "Open a comp or select a layer, then click Sync.", { multiline: true });
    lblSourceInfo.preferredSize = [260, 24];
    styleLabel(lblSourceInfo, THEME.faint, 8, false);
    // Source 2: SRT Browse, Load, Clear, Sync
    var srcPageSrt = sourceStack.add("group");
    srcPageSrt.orientation   = "column";
    srcPageSrt.alignChildren = ["fill", "top"];
    srcPageSrt.alignment     = ["fill", "top"];
    srcPageSrt.spacing       = 5;
    srcPageSrt.margins       = 0;
    srcPageSrt.visible       = false;
    var rowSrtFile = addRow(srcPageSrt, "SRT", 32);
    var etSrtPath = rowSrtFile.add("edittext", undefined, "");
    etSrtPath.alignment = ["fill", "center"];
    styleField(etSrtPath);
    etSrtPath.helpTip = "Path to a UTF-8 .srt file (or paste SRT text below)";
    var btnSrtBrowse = rowSrtFile.add("button", undefined, "Browse...");
    btnSrtBrowse.preferredSize = [68, 22];
    styleButton(btnSrtBrowse, "secondary");
    btnSrtBrowse.helpTip = "Pick an .srt file from disk and load it";
    var rowSrtActions = srcPageSrt.add("group");
    rowSrtActions.orientation   = "row";
    rowSrtActions.alignment     = ["fill", "top"];
    rowSrtActions.alignChildren = ["fill", "center"];
    rowSrtActions.spacing       = 6;
    rowSrtActions.margins       = 0;
    var btnSrtLoad = rowSrtActions.add("button", undefined, "Load");
    btnSrtLoad.preferredSize.height = 22;
    styleButton(btnSrtLoad, "ghost");
    btnSrtLoad.helpTip = "Load the .srt file path shown in the box";
    var btnSrtClearText = rowSrtActions.add("button", undefined, "Clear");
    btnSrtClearText.preferredSize.height = 22;
    styleButton(btnSrtClearText, "ghost");
    btnSrtClearText.helpTip = "Clear the loaded SRT path and text";
    var btnSrtSync = rowSrtActions.add("button", undefined, "Sync");
    btnSrtSync.preferredSize.height = 22;
    styleButton(btnSrtSync, "secondary");
    btnSrtSync.helpTip = "Sync active composition and selected timeline layer";
    var btnSrtCueEditor = rowSrtActions.add("button", undefined, "Cues...");
    btnSrtCueEditor.preferredSize.height = 22;
    styleButton(btnSrtCueEditor, "secondary");
    btnSrtCueEditor.helpTip = "Open the Visual Cue List Editor (edit, split, merge cues & jump playhead)";
    var etSrtContent = srcPageSrt.add("edittext", undefined, "", { multiline: true, scrollable: true });
    etSrtContent.preferredSize.height = 58;
    etSrtContent.alignment            = ["fill", "top"];
    styleField(etSrtContent, 9);
    etSrtContent.helpTip = "Loaded SRT content (or paste SRT cues directly here to skip Whisper)";
    var rowSrtTiming = addRow(srcPageSrt, "Anchor", 44);
    var ddSrtAnchor = addDropdown(rowSrtTiming, [
        "Comp Start (0s)",
        "Selected Layer In-Point",
        "Current Playhead (CTI)"
    ]);
    ddSrtAnchor.selection = 0;
    ddSrtAnchor.alignment = ["fill", "center"];
    styleField(ddSrtAnchor);
    var ddSrtCueMode = addDropdown(rowSrtTiming, [
        "Keep SRT Cues",
        "Re-group by Style"
    ]);
    ddSrtCueMode.selection = 0;
    ddSrtCueMode.preferredSize.width = 114;
    styleField(ddSrtCueMode);
    var rowSrtMeta = addRow(srcPageSrt, null);
    var chkSrtApplyDict = addChip(rowSrtMeta, "Dict", true, "Apply hinglish_dict.json replacements to imported SRT words");
    var lblSrtTarget = rowSrtMeta.add("statictext", undefined, "Target: [Sync]");
    lblSrtTarget.alignment = ["fill", "center"];
    styleLabel(lblSrtTarget, THEME.dim, 8, false);
    var lblSrtParseInfo = srcPageSrt.add("statictext", undefined, "Browse or paste .srt to skip Whisper.", { multiline: false });
    lblSrtParseInfo.alignment = ["fill", "top"];
    styleLabel(lblSrtParseInfo, THEME.faint, 8, false);
    // ---- 2. STYLE ----
    var cStyle = addCard(screenCaptions, 2, "STYLE");
    var rowTpl = addRow(cStyle, "Template", 56);
    var ddTpl = addDropdown(rowTpl, STYLE_KEYS);
    ddTpl.selection = 0;
    ddTpl.alignment = ["fill", "center"];
    styleField(ddTpl);
    ddTpl.helpTip = "Loads a ready-made look; every field below stays editable";
    var rowWMode = addRow(cStyle, "Words", 56);
    var ddWordMode = addDropdown(rowWMode, wModeLabels);
    ddWordMode.selection = 0;
    ddWordMode.alignment = ["fill", "center"];
    styleField(ddWordMode);
    ddWordMode.helpTip = "How words appear on screen (reveal, karaoke, typewriter, and so on)";
    var rowWAnim = addRow(cStyle, "Motion", 56);
    var ddAnimStyle = addDropdown(rowWAnim, animLabels);
    ddAnimStyle.selection = 0;
    ddAnimStyle.alignment = ["fill", "center"];
    styleField(ddAnimStyle);
    var btnEditMotion = rowWAnim.add("button", undefined, "Edit...");
    btnEditMotion.preferredSize = [48, 22];
    styleButton(btnEditMotion, "secondary");
    btnEditMotion.helpTip = "Customize word motion keyframes (start frame, duration, opacity, position, scale, rotation, easing) & preview";
    var lblPop = rowWAnim.add("statictext", undefined, "Pop %");
    styleLabel(lblPop, THEME.dim, 9, false);
    var etPopScale = rowWAnim.add("edittext", undefined, "100");
    etPopScale.preferredSize.width = 40;
    styleField(etPopScale);
    etPopScale.helpTip = "Start scale (%) for pop-style animations (100 = no pop)";
    var rowL1 = addRow(cStyle, null);
    rowL1.spacing = 5;
    var lblWds = rowL1.add("statictext", undefined, "Wds");
    styleLabel(lblWds, THEME.dim, 9, false);
    var etWpl = rowL1.add("edittext", undefined, "4");
    etWpl.preferredSize.width = 30;
    styleField(etWpl);
    etWpl.helpTip = "Maximum words per caption line";
    var lblChars = rowL1.add("statictext", undefined, "Chars");
    styleLabel(lblChars, THEME.dim, 9, false);
    var etMaxChars = rowL1.add("edittext", undefined, "24");
    etMaxChars.preferredSize.width = 34;
    styleField(etMaxChars);
    etMaxChars.helpTip = "Maximum characters per caption line";
    var lblSize = rowL1.add("statictext", undefined, "Size");
    styleLabel(lblSize, THEME.dim, 9, false);
    var etSize = rowL1.add("edittext", undefined, String((!isNaN(ST.settings.defaultSize) && ST.settings.defaultSize > 0) ? ST.settings.defaultSize : 85));
    etSize.preferredSize.width = 38;
    styleField(etSize);
    etSize.helpTip = "Font size at 1920px height (scales with composition when Res-Aware Scale is on)";
    var lblNudge = rowL1.add("statictext", undefined, "Nudge");
    styleLabel(lblNudge, THEME.dim, 9, false);
    var etNudgeMs = rowL1.add("edittext", undefined, "0");
    etNudgeMs.preferredSize.width = 42;
    styleField(etNudgeMs);
    etNudgeMs.helpTip = "Per-run timing nudge in ms (e.g. -150 or +150), added to Settings Sync Offset";
    var rowChips = addRow(cStyle, null);
    var chkMultiColor = addChip(rowChips, "Multi-Color", true, "Each word gets its own colour from the caption palette");
    var chkCaps       = addChip(rowChips, "CAPS", true, "Convert caption text to UPPERCASE");
    var chkShadow     = addChip(rowChips, "Shadow", true, "Add a soft drop shadow to the captions");
    var chkCache      = addChip(rowChips, "Cache", true, "Re-use the last transcript for this comp/layer instead of re-running Whisper");
    var rowFfx = addRow(cStyle, "FFX", 56);
    var ddFfx = addDropdown(rowFfx, ["[None]"]);
    ddFfx.selection = 0;
    ddFfx.alignment = ["fill", "center"];
    styleField(ddFfx);
    ddFfx.helpTip = "Optional After Effects .ffx preset applied at each layer's inPoint (drop .ffx files in presets/)";
    var btnFfxScan = rowFfx.add("button", undefined, "Scan");
    btnFfxScan.preferredSize = [44, 22];
    styleButton(btnFfxScan, "ghost");
    btnFfxScan.helpTip = "Re-scan the presets/ folder for .ffx files";
    var btnFfxFolder = rowFfx.add("button", undefined, "Folder");
    btnFfxFolder.preferredSize = [48, 22];
    styleButton(btnFfxFolder, "secondary");
    btnFfxFolder.helpTip = "Open the presets/ folder to add or manage .ffx animation presets";
    var ffxPresetEntries = [];
    function refreshFfxDropdown(keepPath) {
        var curPath = keepPath;
        if (curPath === undefined && ddFfx.selection && ddFfx.selection.index > 0 && ffxPresetEntries[ddFfx.selection.index - 1]) {
            curPath = ffxPresetEntries[ddFfx.selection.index - 1].path;
        }
        ffxPresetEntries = scanFfxPresets(getActiveFfxFolder(ST.settings));
        ddFfx.removeAll();
        ddFfx.add("item", "[None]");
        var selIdx = 0;
        for (var fi = 0; fi < ffxPresetEntries.length; fi++) {
            ddFfx.add("item", ffxPresetEntries[fi].name);
            if (curPath && ffxPresetEntries[fi].path === curPath) { selIdx = fi + 1; }
        }
        if (ddFfx.items.length > selIdx) { ddFfx.selection = ddFfx.items[selIdx]; }
    }
    // ---- 3. GENERATE & APPLY ----
    var cRun = addCard(screenCaptions, 3, "GENERATE & APPLY");
    cRun.alignment = ["fill", "fill"];
    var lblUndoHint = cRun.head.add("statictext", undefined, "Generate SRT -> Apply to Comp");
    lblUndoHint.alignment = ["right", "center"];
    styleLabel(lblUndoHint, THEME.faint, 8, false);
    var rowPrimaryRun = cRun.add("group");
    rowPrimaryRun.orientation   = "row";
    rowPrimaryRun.alignment     = ["fill", "top"];
    rowPrimaryRun.alignChildren = ["fill", "center"];
    rowPrimaryRun.spacing       = 6;
    rowPrimaryRun.margins       = 0;
    var btnGenerate = rowPrimaryRun.add("button", undefined, "GENERATE SRT");
    btnGenerate.preferredSize.height = 34;
    styleButton(btnGenerate, "primary");
    btnGenerate.helpTip = "Step 1: Transcribe Comp/Layer audio (or load cache) into SRT cues without adding layers yet";
    var btnApply = rowPrimaryRun.add("button", undefined, "APPLY TO COMP");
    btnApply.preferredSize.height = 34;
    styleButton(btnApply, "secondary");
    setButtonEnabled(btnApply, false);
    btnApply.helpTip = "Step 2: Add the generated or imported SRT captions onto the After Effects timeline";
    var rowSecondary = cRun.add("group");
    rowSecondary.orientation   = "row";
    rowSecondary.alignment     = ["fill", "top"];
    rowSecondary.alignChildren = ["fill", "center"];
    rowSecondary.spacing       = 6;
    rowSecondary.margins       = 0;
    var btnRestyle = rowSecondary.add("button", undefined, "Re-style");
    btnRestyle.preferredSize.height = 26;
    styleButton(btnRestyle, "secondary");
    btnRestyle.helpTip = "Apply the current Style settings to existing ACAP_* layers in place";
    var btnClear = rowSecondary.add("button", undefined, "Clear");
    btnClear.preferredSize.height = 26;
    styleButton(btnClear, "secondary");
    btnClear.helpTip = "Remove all ACAP_* caption layers from the selected comp";
    var btnExportSrt = rowSecondary.add("button", undefined, "Export SRT");
    btnExportSrt.preferredSize.height = 26;
    styleButton(btnExportSrt, "secondary");
    btnExportSrt.helpTip = "Save captions as an .srt subtitle file (browse for location)";
    var btnCancel = rowSecondary.add("button", undefined, "Cancel");
    btnCancel.preferredSize.height = 26;
    styleButton(btnCancel, "danger");
    btnCancel.helpTip = "Stop the running transcription";
    setButtonEnabled(btnCancel, false);
    var txLog = cRun.add("edittext", undefined, "", { multiline: true, readonly: true, scrollable: true });
    txLog.preferredSize.height = 40;
    txLog.alignment           = ["fill", "fill"];
    styleField(txLog);
    setFg(txLog, THEME.dim);
    setFont(txLog, 8, false);
    // =========================================================================
    //  SCREEN 2: EDIT TEXT   (Selected Text Layer -> Load -> Edit -> Apply)
    // =========================================================================
    var cEdit = addCard(screenEdit, null, "EDIT LAYER TEXT");
    cEdit.alignment = ["fill", "fill"];
    var lblEditTarget = cEdit.add("statictext", undefined, "Layer: [None loaded]");
    styleLabel(lblEditTarget, THEME.accent, 9, true);
    var lblEditHint = cEdit.add("statictext", undefined, "Select a text layer in the Timeline, click Load, edit the text (Enter = new line), then Apply & Regenerate.", { multiline: true });
    lblEditHint.preferredSize = [260, 24];
    styleLabel(lblEditHint, THEME.faint, 8, false);
    var etEditTranscript = cEdit.add("edittext", undefined, "", { multiline: true, scrollable: true });
    etEditTranscript.preferredSize.height = 160;
    etEditTranscript.alignment           = ["fill", "fill"];
    styleField(etEditTranscript, 10);
    var rowEditColor = addRow(cEdit, "Color", 42);
    var ddEditColor = addDropdown(rowEditColor, editColLabels);
    ddEditColor.selection = 0;
    ddEditColor.alignment = ["fill", "center"];
    styleField(ddEditColor);
    ddEditColor.helpTip = "Pick a text colour override for this layer, or leave on Keep Current / Style";
    var etEditColorHex = rowEditColor.add("edittext", undefined, "#FFFFFF");
    etEditColorHex.preferredSize.width = 62;
    styleField(etEditColorHex);
    etEditColorHex.helpTip = "Text fill hex colour (#RRGGBB)";
    var editColorSwatch = rowEditColor.add("panel", undefined, "");
    editColorSwatch.margins = 0;
    editColorSwatch.preferredSize = [18, 18];
    setBg(editColorSwatch, [1, 1, 1]);
    var btnEditPickColor = rowEditColor.add("button", undefined, "Pick");
    btnEditPickColor.preferredSize = [40, 22];
    styleButton(btnEditPickColor, "secondary");
    btnEditPickColor.helpTip = "Pick text fill colour with the AE colour picker";
    var rowEditBtns = cEdit.add("group");
    rowEditBtns.orientation   = "row";
    rowEditBtns.alignment     = ["fill", "top"];
    rowEditBtns.alignChildren = ["left", "center"];
    rowEditBtns.spacing       = 6;
    rowEditBtns.margins       = 0;
    var btnEditLoad = rowEditBtns.add("button", undefined, "Load");
    btnEditLoad.preferredSize = [56, 28];
    styleButton(btnEditLoad, "secondary");
    btnEditLoad.helpTip = "Load the selected timeline text layer into the editor";
    var btnEditApply = rowEditBtns.add("button", undefined, "Apply & Regenerate");
    btnEditApply.alignment          = ["fill", "center"];
    btnEditApply.preferredSize.height = 28;
    styleButton(btnEditApply, "primary");
    btnEditApply.helpTip = "Write the edited text back to the layer and re-apply the current Style";
    var btnEditBack = rowEditBtns.add("button", undefined, "Back");
    btnEditBack.preferredSize = [52, 28];
    styleButton(btnEditBack, "ghost");
    var lblEditStatus = cEdit.add("statictext", undefined, "Select a timeline text layer and click Load.");
    styleLabel(lblEditStatus, THEME.dim, 8, false);
    // =========================================================================
    //  SCREEN 3: SETTINGS   (Text & Color | Layout | Engine)
    // =========================================================================
    var settingsNav = addSegmented(screenSettings, [
        { key: "text",   label: "Text & Color" },
        { key: "layout", label: "Layout"       },
        { key: "engine", label: "Engine"       }
    ], function (key) { switchSettingsPage(key); });
    var settingsStack = screenSettings.add("group");
    setStack(settingsStack);
    settingsStack.alignment     = ["fill", "fill"];
    settingsStack.alignChildren = ["fill", "top"];
    settingsStack.margins       = 0;
    settingsStack.spacing       = 0;
    var pageText = settingsStack.add("group");
    pageText.orientation   = "column";
    pageText.alignChildren = ["fill", "top"];
    pageText.alignment     = ["fill", "fill"];
    pageText.spacing       = 6;
    pageText.margins       = 0;
    var pageLayout = settingsStack.add("group");
    pageLayout.orientation   = "column";
    pageLayout.alignChildren = ["fill", "top"];
    pageLayout.alignment     = ["fill", "fill"];
    pageLayout.spacing       = 6;
    pageLayout.margins       = 0;
    pageLayout.visible       = false;
    var pageEngine = settingsStack.add("group");
    pageEngine.orientation   = "column";
    pageEngine.alignChildren = ["fill", "top"];
    pageEngine.alignment     = ["fill", "fill"];
    pageEngine.spacing       = 6;
    pageEngine.margins       = 0;
    pageEngine.visible       = false;
    // ---- PAGE: TEXT & COLOR ----
    var cFonts = addCard(pageText, null, "FONTS");
    var rowDefFont = addRow(cFonts, "Default", 56);
    var ddDefFont = addDropdown(rowDefFont, ["[Use Template Font]"]);
    ddDefFont.alignment = ["fill", "center"];
    styleField(ddDefFont);
    ddDefFont.helpTip = "Overrides the font of every template (leave on template font to keep each template's own font)";
    var rowDefHindiFont = addRow(cFonts, "Hindi", 56);
    var ddDefHindiFont = addDropdown(rowDefHindiFont, ["[Auto Devanagari Font]"]);
    ddDefHindiFont.alignment = ["fill", "center"];
    styleField(ddDefHindiFont);
    ddDefHindiFont.helpTip = "Font used when captions contain Devanagari script";
    var lblHindiFontNote = cFonts.add("statictext", undefined, "Devanagari: checking...");
    styleLabel(lblHindiFontNote, THEME.dim, 8, false);
    var cColors = addCard(pageText, null, "COLORS");
    var rowDefKar = addRow(cColors, "Karaoke", 56);
    var ddDefKaraoke = addDropdown(rowDefKar, karLabels);
    ddDefKaraoke.alignment = ["fill", "center"];
    styleField(ddDefKaraoke);
    ddDefKaraoke.helpTip = "Highlight colour for Karaoke Word Highlight mode";
    var etDefKaraokeHex = rowDefKar.add("edittext", undefined, ST.settings.karaokeHex);
    etDefKaraokeHex.preferredSize.width = 62;
    styleField(etDefKaraokeHex);
    var swatchPreview = rowDefKar.add("panel", undefined, "");
    swatchPreview.margins = 0;
    swatchPreview.preferredSize = [18, 18];
    var btnPickColor = rowDefKar.add("button", undefined, "Pick");
    btnPickColor.preferredSize = [40, 22];
    styleButton(btnPickColor, "secondary");
    var rowDefStroke = addRow(cColors, null);
    var chkDefStroke = addChip(rowDefStroke, "Stroke", Boolean(ST.settings.strokeEnabled), "Add an outline to the caption text");
    var lblStrokeW = rowDefStroke.add("statictext", undefined, "W");
    styleLabel(lblStrokeW, THEME.dim, 9, false);
    var etDefStrokeW = rowDefStroke.add("edittext", undefined, String(ST.settings.strokeWidth));
    etDefStrokeW.preferredSize.width = 30;
    styleField(etDefStrokeW);
    etDefStrokeW.helpTip = "Stroke width in px";
    var etDefStrokeHex = rowDefStroke.add("edittext", undefined, ST.settings.strokeHex);
    etDefStrokeHex.preferredSize.width = 62;
    styleField(etDefStrokeHex);
    var btnPickStroke = rowDefStroke.add("button", undefined, "Pick");
    btnPickStroke.preferredSize = [40, 22];
    styleButton(btnPickStroke, "secondary");
    var rowDefPalette = addRow(cColors, "Palette", 56);
    var paletteDraftHex = (isArr(ST.settings.paletteHex) && ST.settings.paletteHex.length >= 7) ? ST.settings.paletteHex.slice() : DEFAULT_PALETTE_HEX.slice();
    var paletteSwatches = [];
    for (var psw = 0; psw < 7; psw++) {
        (function (idx) {
            var swBtn = rowDefPalette.add("button", undefined, " ");
            swBtn.preferredSize = [22, 20];
            setBg(swBtn, hexToRgbNorm(paletteDraftHex[idx]));
            swBtn.helpTip = "Palette Color " + (idx + 1) + " (" + paletteDraftHex[idx] + ") — click to change";
            swBtn.onClick = function () {
                var curInt = parseInt(normalizeHexColor(paletteDraftHex[idx], DEFAULT_PALETTE_HEX[idx]).substring(1), 16);
                var picked = -1;
                try { picked = $.colorPicker(curInt); } catch (e) {}
                if (picked !== -1 && picked !== undefined) {
                    var nh = intColorToHex(picked);
                    paletteDraftHex[idx] = nh;
                    setBg(swBtn, hexToRgbNorm(nh));
                    swBtn.helpTip = "Palette Color " + (idx + 1) + " (" + nh + ") — click to change";
                }
            };
            paletteSwatches.push(swBtn);
        }(psw));
    }
    var btnResetPalette = rowDefPalette.add("button", undefined, "Reset");
    btnResetPalette.preferredSize = [46, 20];
    styleButton(btnResetPalette, "ghost");
    btnResetPalette.helpTip = "Restore the default 7-color caption palette";
    var cPrompt = addCard(pageText, null, "PROMPT & DICTIONARY");
    var rowDefPrompt = addRow(cPrompt, "Words", 56);
    var etDefPrompt = rowDefPrompt.add("edittext", undefined, ST.settings.extraPrompt);
    etDefPrompt.alignment = ["fill", "center"];
    styleField(etDefPrompt);
    etDefPrompt.helpTip = "Optional custom names/words passed to Whisper initial_prompt";
    var btnManageDict = rowDefPrompt.add("button", undefined, "Dict...");
    btnManageDict.preferredSize = [48, 22];
    styleButton(btnManageDict, "secondary");
    btnManageDict.helpTip = "Open the in-panel Hinglish Dictionary Manager (add, edit, delete, search, browse)";
    var btnOpenDict = rowDefPrompt.add("button", undefined, "File");
    btnOpenDict.preferredSize = [36, 22];
    styleButton(btnOpenDict, "ghost");
    btnOpenDict.helpTip = "Open the raw dictionary JSON file externally";
    var rowQuickDict = addRow(cPrompt, "Quick Fix", 56);
    var etQuickWrong = rowQuickDict.add("edittext", undefined, "");
    etQuickWrong.alignment = ["fill", "center"];
    styleField(etQuickWrong);
    etQuickWrong.helpTip = "Misheard word (e.g. lishta)";
    var lblArrow = rowQuickDict.add("statictext", undefined, "->");
    styleLabel(lblArrow, THEME.dim, 9, true);
    var etQuickRight = rowQuickDict.add("edittext", undefined, "");
    etQuickRight.alignment = ["fill", "center"];
    styleField(etQuickRight);
    etQuickRight.helpTip = "Correct replacement (e.g. rishta)";
    var btnQuickAddDict = rowQuickDict.add("button", undefined, "+ Add");
    btnQuickAddDict.preferredSize = [46, 22];
    styleButton(btnQuickAddDict, "secondary");
    btnQuickAddDict.helpTip = "Save Wrong -> Correct rule into hinglish_dict.json right away";
    var lblDictSummary = cPrompt.add("statictext", undefined, "Dictionary: checking...");
    styleLabel(lblDictSummary, THEME.dim, 8, false);
    // ---- PAGE: LAYOUT ----
    var cLayout = addCard(pageLayout, null, "SIZE & POSITION");
    var rowDefNum = addRow(cLayout, "Size", 56);
    var etDefSize = rowDefNum.add("edittext", undefined, String(ST.settings.defaultSize));
    etDefSize.preferredSize.width = 36;
    styleField(etDefSize);
    etDefSize.helpTip = "Default caption font size (at 1920px height)";
    var lblGap = rowDefNum.add("statictext", undefined, "Gap");
    styleLabel(lblGap, THEME.dim, 9, false);
    var etDefWordGap = rowDefNum.add("edittext", undefined, String(ST.settings.wordGap));
    etDefWordGap.preferredSize.width = 36;
    styleField(etDefWordGap);
    etDefWordGap.helpTip = "Silence gap (seconds) that forces a new caption line";
    var lblLines = rowDefNum.add("statictext", undefined, "Lines");
    styleLabel(lblLines, THEME.dim, 9, false);
    var ddDefMaxLines = addDropdown(rowDefNum, ["1", "2", "3"]);
    ddDefMaxLines.preferredSize.width = 44;
    styleField(ddDefMaxLines);
    ddDefMaxLines.helpTip = "How many rows a caption block may stack";
    var rowDefPos = addRow(cLayout, "Pos Y", 56);
    var etDefPosY = rowDefPos.add("edittext", undefined, String(ST.settings.defaultPosY));
    etDefPosY.preferredSize.width = 48;
    styleField(etDefPosY);
    etDefPosY.helpTip = "Vertical caption position (0.0 = top, 1.0 = bottom; 0.78 = Shorts/Reels safe)";
    var btnDefSafePos = rowDefPos.add("button", undefined, "Safe");
    btnDefSafePos.preferredSize = [44, 22];
    styleButton(btnDefSafePos, "secondary");
    btnDefSafePos.helpTip = "Snap Pos Y to the Reels/Shorts safe zone (0.78)";
    var lblSync = rowDefPos.add("statictext", undefined, "Sync");
    styleLabel(lblSync, THEME.dim, 9, false);
    var etDefSyncMs = rowDefPos.add("edittext", undefined, String(ST.settings.syncOffsetMs));
    etDefSyncMs.preferredSize.width = 46;
    styleField(etDefSyncMs);
    etDefSyncMs.helpTip = "Global timing offset in milliseconds (negative = earlier, positive = later)";
    var lblMs = rowDefPos.add("statictext", undefined, "ms");
    styleLabel(lblMs, THEME.faint, 8, false);
    var cBehave = addCard(pageLayout, null, "BEHAVIOUR");
    var rowDefFlags1 = addRow(cBehave, null);
    var chkDefNeverRep   = addChip(rowDefFlags1, "No Repeat Color", Boolean(ST.settings.neverRepeatColor), "Never use the same colour for two neighbouring words");
    var chkDefStripPunct = addChip(rowDefFlags1, "Strip Punct", Boolean(ST.settings.stripPunct), "Remove punctuation at the start/end of each word");
    var rowDefFlags2 = addRow(cBehave, null);
    var chkDefResScale     = addChip(rowDefFlags2, "Res-Aware Scale", Boolean(ST.settings.resAwareScaling), "Scale font, stroke and motion with composition height");
    var chkDefSmoothTiming = addChip(rowDefFlags2, "Smooth Timing", Boolean(ST.settings.smoothTiming), "Opens captions 80ms early, enforces 300ms min duration, and bridges silences <= 600ms");
    // ---- PAGE: ENGINE ----
    var cEngine = addCard(pageEngine, null, "TRANSCRIPTION");
    var rowDefLang = addRow(cEngine, "Speech", 56);
    var ddDefLang = addDropdown(rowDefLang, langLabels);
    ddDefLang.alignment = ["fill", "center"];
    styleField(ddDefLang);
    var ddDefModel = addDropdown(rowDefLang, MODEL_NAMES);
    ddDefModel.preferredSize.width = 78;
    styleField(ddDefModel);
    var rowDefGenMode = addRow(cEngine, "Engine", 56);
    var ddDefGenMode = addDropdown(rowDefGenMode, genModeLabels);
    ddDefGenMode.alignment = ["fill", "center"];
    styleField(ddDefGenMode);
    ddDefGenMode.helpTip = "Single Layer (Current) or Hybrid Mode (per-word layers inside timeline Caption Groups)";
    var rowDefHybridIn = addRow(cEngine, "In-Point", 56);
    var ddDefHybridInPt = addDropdown(rowDefHybridIn, hybInLabels);
    ddDefHybridInPt.alignment = ["fill", "center"];
    styleField(ddDefHybridInPt);
    ddDefHybridInPt.helpTip = "Controls default word inPoint animation timing in Hybrid Mode";
    var cSystem = addCard(pageEngine, null, "SYSTEM");
    var btnRunPreflight = cSystem.head.add("button", undefined, "Check");
    btnRunPreflight.alignment     = ["right", "center"];
    btnRunPreflight.preferredSize = [48, 20];
    styleButton(btnRunPreflight, "secondary");
    btnRunPreflight.helpTip = "Re-run the Python / CUDA / model / project checks";
    var lblPfPython  = addStatusLine(cSystem, "Python: checking...");
    var lblPfCuda    = addStatusLine(cSystem, "CUDA GPU: checking...");
    var lblPfModel   = addStatusLine(cSystem, "Model: checking...");
    var lblPfProject = addStatusLine(cSystem, "Project: checking...");
    var cPaths = addCard(pageEngine, null, "PATHS (PORTABLE)");
    var rowPathPy = addRow(cPaths, "Python", 48);
    var etDefPyExe = rowPathPy.add("edittext", undefined, getActivePythonExe(ST.settings));
    etDefPyExe.alignment = ["fill", "center"];
    styleField(etDefPyExe);
    etDefPyExe.helpTip = "Path to python.exe (Python 3.11+ with faster-whisper installed)";
    var btnBrowsePy = rowPathPy.add("button", undefined, "...");
    btnBrowsePy.preferredSize = [28, 22];
    styleButton(btnBrowsePy, "secondary");
    var btnAutoPy = rowPathPy.add("button", undefined, "Auto");
    btnAutoPy.preferredSize = [42, 22];
    styleButton(btnAutoPy, "ghost");
    btnAutoPy.helpTip = "Auto-detect Python on this PC";
    var rowPathScr = addRow(cPaths, "Script", 48);
    var etDefTransPy = rowPathScr.add("edittext", undefined, getActiveTranscribePy(ST.settings));
    etDefTransPy.alignment = ["fill", "center"];
    styleField(etDefTransPy);
    etDefTransPy.helpTip = "Path to tools/transcribe.py";
    var btnBrowseScr = rowPathScr.add("button", undefined, "...");
    btnBrowseScr.preferredSize = [28, 22];
    styleButton(btnBrowseScr, "secondary");
    var rowPathFfx = addRow(cPaths, "FFX Dir", 48);
    var etDefFfxDir = rowPathFfx.add("edittext", undefined, getActiveFfxFolder(ST.settings));
    etDefFfxDir.alignment = ["fill", "center"];
    styleField(etDefFfxDir);
    etDefFfxDir.helpTip = "Folder scanned for .ffx animation presets";
    var btnBrowseFfx = rowPathFfx.add("button", undefined, "...");
    btnBrowseFfx.preferredSize = [28, 22];
    styleButton(btnBrowseFfx, "secondary");
    // ---- SETTINGS ACTIONS (always visible) ----
    var rowDefBtns = screenSettings.add("group");
    rowDefBtns.orientation   = "row";
    rowDefBtns.alignment     = ["fill", "top"];
    rowDefBtns.alignChildren = ["left", "center"];
    rowDefBtns.spacing       = 6;
    rowDefBtns.margins       = 0;
    var btnSaveSettings = rowDefBtns.add("button", undefined, "Save Defaults");
    btnSaveSettings.alignment            = ["fill", "center"];
    btnSaveSettings.preferredSize.height = 28;
    styleButton(btnSaveSettings, "primary");
    btnSaveSettings.helpTip = "Save these defaults and apply them to the Captions tab";
    var btnResetSettings = rowDefBtns.add("button", undefined, "Reset");
    btnResetSettings.preferredSize = [56, 28];
    styleButton(btnResetSettings, "secondary");
    var btnBackCaptions = rowDefBtns.add("button", undefined, "Back");
    btnBackCaptions.preferredSize = [52, 28];
    styleButton(btnBackCaptions, "ghost");
    var lblSettingsStatus = screenSettings.add("statictext", undefined, "Settings apply across templates & persist locally.");
    styleLabel(lblSettingsStatus, THEME.faint, 8, false);
    // -------------------------------------------------------------------------
    //  PERSISTENT STATUS BAR (visible on every tab)
    // -------------------------------------------------------------------------
    var footer = w.add("group");
    footer.orientation   = "column";
    footer.alignment     = ["fill", "bottom"];
    footer.alignChildren = ["fill", "top"];
    footer.spacing       = 4;
    footer.margins       = [2, 0, 2, 0];
    var statusRow = footer.add("group");
    statusRow.orientation   = "row";
    statusRow.alignment     = ["fill", "top"];
    statusRow.alignChildren = ["left", "center"];
    statusRow.spacing       = 6;
    statusRow.margins       = 0;
    var statusDot = statusRow.add("panel", undefined, "");
    statusDot.margins       = 0;
    statusDot.preferredSize = [8, 8];
    setBg(statusDot, THEME.ok);
    var lblStatus = statusRow.add("statictext", undefined, "Ready.");
    lblStatus.alignment = ["fill", "center"];
    styleLabel(lblStatus, THEME.ok, 8, false);
    var lblEta = statusRow.add("statictext", undefined, "");
    lblEta.alignment = ["right", "center"];
    styleLabel(lblEta, THEME.dim, 8, false);
    var lblPct = statusRow.add("statictext", undefined, "");
    lblPct.alignment          = ["right", "center"];
    lblPct.preferredSize.width = 30;
    styleLabel(lblPct, THEME.text, 8, true);
    var pb = makeProgressBar(footer, 6);
    // -------------------------------------------------------------------------
    //  UI HELPERS
    // -------------------------------------------------------------------------
    function safeLayout() {
        try { sourceStack.layout.layout(true); } catch (eS) {}
        try { settingsStack.layout.layout(true); } catch (e0) {}
        try { viewStack.layout.layout(true); } catch (e1) {}
        try { w.layout.layout(true); } catch (e) {}
        try { w.update(); } catch (e2) {}
    }
    function setStatus(msg, colorRgb, etaStr) {
        var col = colorRgb || THEME.ok;
        var full = String(msg === undefined || msg === null ? "" : msg);
        lblStatus.text = fitText(full, 44);
        try { lblStatus.helpTip = full; } catch (e) {}
        setFg(lblStatus, col);
        setBg(statusDot, col);
        lblEta.text = etaStr ? fitText(String(etaStr), 14) : "";
    }
    function setProgress(pct) {
        var v = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
        pb.setColor(v >= 100 ? THEME.ok : THEME.accent);
        pb.setValue(v);
        lblPct.text = (v > 0) ? (v + "%") : "";
        setFg(lblPct, v >= 100 ? THEME.ok : THEME.text);
    }
    function refreshApplyButtonState() {
        var canApply = !ST.busy && (
            Boolean(ST.stagedWords && ST.stagedWords.length > 0) ||
            Boolean(ST.hasValidSrt)
        );
        // Keep only the active next step accented so the 2-step flow reads clearly
        styleButton(btnGenerate, canApply ? "secondary" : "primary");
        btnGenerate.preferredSize.height = 34;
        styleButton(btnApply, canApply ? "primary" : "secondary");
        btnApply.preferredSize.height = 34;
        setButtonEnabled(btnGenerate, !ST.busy);
        setButtonEnabled(btnApply, canApply);
    }
    function setBusy(isBusy) {
        ST.busy = isBusy;
        setButtonEnabled(btnGenerate, !isBusy);
        setButtonEnabled(btnRestyle, !isBusy);
        setButtonEnabled(btnSync, !isBusy);
        setButtonEnabled(btnClear, !isBusy);
        setButtonEnabled(btnExportSrt, !isBusy);
        setButtonEnabled(btnCancel, isBusy);
        setButtonEnabled(btnSrtBrowse, !isBusy);
        setButtonEnabled(btnSrtLoad, !isBusy);
        setButtonEnabled(btnSrtClearText, !isBusy);
        setButtonEnabled(btnSrtSync, !isBusy);
        setButtonEnabled(btnSrtCueEditor, !isBusy);
        btnGenerate.text = isBusy ? "WORKING..." : "GENERATE SRT";
        refreshApplyButtonState();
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
        try { syncSrtSummary(); } catch (eSs) {}
        safeLayout();
    }
    function switchSourceMode(modeKey) {
        ST.sourceMode = (modeKey === "srt") ? "srt" : "layer";
        srcPageLayer.visible = (ST.sourceMode === "layer");
        srcPageSrt.visible   = (ST.sourceMode === "srt");
        sourceNav.paint(ST.sourceMode);
        if (ST.sourceMode === "srt") { try { syncSrtSummary(); } catch (eS) {} }
        refreshApplyButtonState();
        safeLayout();
    }
    function switchScreen(tabName) {
        screenCaptions.visible = (tabName === "captions");
        screenEdit.visible     = (tabName === "edit");
        screenSettings.visible = (tabName === "settings");
        mainNav.paint(tabName);
        safeLayout();
    }
    function switchSettingsPage(pageKey) {
        pageText.visible   = (pageKey === "text");
        pageLayout.visible = (pageKey === "layout");
        pageEngine.visible = (pageKey === "engine");
        settingsNav.paint(pageKey);
        safeLayout();
    }
    function updateSwatchColor(hex) {
        var norm = normalizeHexColor(hex, "#FFD700");
        var rgb = hexToRgbNorm(norm);
        setBg(swatchPreview, rgb);
    }
    function updateEditSwatchColor(hex) {
        var norm = normalizeHexColor(hex, "#FFFFFF");
        setBg(editColorSwatch, hexToRgbNorm(norm));
    }
    function syncEditColorDropdownForHex(hex) {
        var norm = normalizeHexColor(hex, "#FFFFFF");
        var idx = EDIT_COLOR_PRESETS.length - 1;
        for (var i = 1; i < EDIT_COLOR_PRESETS.length - 1; i++) {
            if (EDIT_COLOR_PRESETS[i].hex === norm) { idx = i; break; }
        }
        if (ddEditColor.items.length > idx) { ddEditColor.selection = ddEditColor.items[idx]; }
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
    function setLabelTone(lbl, isOk, msg, neutral) {
        var full = String(msg === undefined || msg === null ? "" : msg);
        lbl.text = fitText(full, 50);
        try { lbl.helpTip = full; } catch (e) {}
        var col = neutral ? THEME.faint : (isOk ? THEME.ok : THEME.err);
        setFg(lbl, col);
        if (lbl.__dot) { setBg(lbl.__dot, col); }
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
        if (forceCudaProbe) {
            // Full probe: starts Python once (can take a few seconds) -> only when Check is pressed
            var res = runPreflightChecks(mSel, ST.settings);
            ST.cudaProbe = res.cuda;
            setLabelTone(lblPfPython,  res.python.ok,  res.python.text);
            setLabelTone(lblPfCuda,    res.cuda.ok,    res.cuda.text);
            setLabelTone(lblPfModel,   res.model.ok,   res.model.text);
            setLabelTone(lblPfProject, res.project.ok, res.project.text);
            safeLayout();
            return;
        }
        // Cheap checks only (no Python launch): script file, model cache folder, project file
        var pyExe = getActivePythonExe(ST.settings);
        var pyOk = false;
        try { pyOk = (new File(pyExe)).exists; } catch (e0) {}
        setLabelTone(lblPfPython, pyOk, pyOk ? formatPythonFoundLabel(pyExe) : "Python: Missing (" + pyExe + ")");
        if (ST.cudaProbe) {
            setLabelTone(lblPfCuda, ST.cudaProbe.ok, ST.cudaProbe.text);
        } else {
            setLabelTone(lblPfCuda, false, "CUDA GPU: not checked (press Check)", true);
        }
        var modOk = getHfModelCached(mSel);
        setLabelTone(lblPfModel, modOk, "Model (" + mSel + "): " + (modOk ? "Cached offline" : "Not cached (needs internet once)"));
        var projOk = false, projName = "";
        try {
            if (app.project && app.project.file && app.project.file.exists) { projOk = true; projName = app.project.file.name; }
        } catch (e2) {}
        setLabelTone(lblPfProject, projOk, projOk ? ("Project: Saved (" + projName + ")") : "Project: Unsaved (press Ctrl+S)");
    }
    function ensureFontDropdownsLoaded() {
        if (ST.fontDropdownsLoaded) { return; }
        ST.fontDropdownsLoaded = true;
        for (var i = 0; i < fontLabels.length; i++) {
            try { ddDefFont.add("item", fontLabels[i]); } catch (e1) {}
            try { ddDefHindiFont.add("item", fontLabels[i]); } catch (e2) {}
        }
    }
    function syncSettingsToSettingsUI(loadFonts) {
        if (loadFonts) { ensureFontDropdownsLoaded(); }
        var defFontIdx = 0;
        if (ST.fontDropdownsLoaded && ST.settings.defaultFontPs) {
            for (var fi2 = 0; fi2 < ST.fonts.length; fi2++) {
                if (ST.fonts[fi2].psName === ST.settings.defaultFontPs) { defFontIdx = fi2 + 1; break; }
            }
        }
        if (ddDefFont.items.length > defFontIdx) { ddDefFont.selection = ddDefFont.items[defFontIdx]; }
        var hindiIdx = 0;
        if (ST.fontDropdownsLoaded && ST.settings.hindiFontPs) {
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
        chkDefStroke.setValue(Boolean(ST.settings.strokeEnabled));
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
        etDefPyExe.text        = getActivePythonExe(ST.settings);
        etDefTransPy.text      = getActiveTranscribePy(ST.settings);
        etDefFfxDir.text       = getActiveFfxFolder(ST.settings);
        chkDefNeverRep.setValue(Boolean(ST.settings.neverRepeatColor));
        chkDefStripPunct.setValue(Boolean(ST.settings.stripPunct));
        chkDefResScale.setValue(Boolean(ST.settings.resAwareScaling));
        chkDefSmoothTiming.setValue(Boolean(ST.settings.smoothTiming));
        paletteDraftHex = (isArr(ST.settings.paletteHex) && ST.settings.paletteHex.length >= 7) ? ST.settings.paletteHex.slice() : DEFAULT_PALETTE_HEX.slice();
        for (var psI = 0; psI < paletteSwatches.length; psI++) {
            setBg(paletteSwatches[psI], hexToRgbNorm(paletteDraftHex[psI]));
            paletteSwatches[psI].helpTip = "Palette Color " + (psI + 1) + " (" + paletteDraftHex[psI] + ") — click to change";
        }
        refreshDictSummary();
        updateHindiFontWarning();
    }
    function refreshDictSummary() {
        var dp = getActiveDictPath(ST.settings);
        var info = loadHinglishDict(dp);
        var fname = (new File(dp)).name || "hinglish_dict.json";
        if (info.ok) {
            var n = countDictEntries(info.replacements);
            lblDictSummary.text = fitText(fname + " - " + n + " rule" + (n === 1 ? "" : "s") + (info.initial_prompt ? " (+hint)" : ""), 48);
            setFg(lblDictSummary, THEME.dim);
        } else {
            lblDictSummary.text = fitText(fname + " - " + (info.exists ? "invalid JSON" : "missing file"), 48);
            setFg(lblDictSummary, THEME.err);
        }
        try { lblDictSummary.helpTip = dp; } catch (e) {}
    }
    function openDictManagerDialog() {
        var curPath = getActiveDictPath(ST.settings);
        var curDict = loadHinglishDict(curPath);
        var dlg = new Window("dialog", "Hinglish Dictionary Manager", undefined, { resizeable: true });
        dlg.orientation   = "column";
        dlg.alignChildren = ["fill", "top"];
        dlg.spacing       = 7;
        dlg.margins       = 10;
        dlg.preferredSize = [430, 440];
        setBg(dlg, THEME.app);
        var cFile = addCard(dlg, null, "DICTIONARY FILE");
        var rowPath = addRow(cFile, "File", 46);
        var etDlgPath = rowPath.add("edittext", undefined, curPath);
        etDlgPath.alignment = ["fill", "center"];
        styleField(etDlgPath);
        var btnDlgBrowse = rowPath.add("button", undefined, "Browse...");
        btnDlgBrowse.preferredSize = [66, 22];
        styleButton(btnDlgBrowse, "secondary");
        var btnDlgReload = rowPath.add("button", undefined, "Reload");
        btnDlgReload.preferredSize = [54, 22];
        styleButton(btnDlgReload, "ghost");
        var rowDlgHint = addRow(cFile, "Prompt", 46);
        var etDlgPrompt = rowDlgHint.add("edittext", undefined, curDict.initial_prompt || "");
        etDlgPrompt.alignment = ["fill", "center"];
        styleField(etDlgPrompt);
        etDlgPrompt.helpTip = "Optional initial_prompt saved inside the dictionary JSON";
        var cRules = addCard(dlg, null, "REPLACEMENTS");
        cRules.alignment = ["fill", "fill"];
        var rowSearch = addRow(cRules, "Search", 46);
        var etSearch = rowSearch.add("edittext", undefined, "");
        etSearch.alignment = ["fill", "center"];
        styleField(etSearch);
        var lblRuleCount = rowSearch.add("statictext", undefined, "0 rules");
        lblRuleCount.preferredSize.width = 66;
        styleLabel(lblRuleCount, THEME.dim, 8, false);
        var lbRules = cRules.add("listbox", undefined, [], {
            numberOfColumns: 2,
            showHeaders: true,
            columnTitles: ["Wrong / Heard", "Replacement"],
            columnWidths: [180, 180]
        });
        lbRules.alignment     = ["fill", "fill"];
        lbRules.preferredSize = [390, 185];
        var rowEditRule = addRow(cRules, "Rule", 46);
        var etRuleWrong = rowEditRule.add("edittext", undefined, "");
        etRuleWrong.alignment = ["fill", "center"];
        styleField(etRuleWrong);
        var lblDlgArrow = rowEditRule.add("statictext", undefined, "->");
        styleLabel(lblDlgArrow, THEME.dim, 9, true);
        var etRuleRight = rowEditRule.add("edittext", undefined, "");
        etRuleRight.alignment = ["fill", "center"];
        styleField(etRuleRight);
        var rowRuleBtns = cRules.add("group");
        rowRuleBtns.orientation   = "row";
        rowRuleBtns.alignment     = ["fill", "top"];
        rowRuleBtns.alignChildren = ["left", "center"];
        rowRuleBtns.spacing       = 6;
        var btnRuleAddUpd = rowRuleBtns.add("button", undefined, "Add / Update");
        btnRuleAddUpd.preferredSize = [96, 24];
        styleButton(btnRuleAddUpd, "secondary");
        var btnRuleDel = rowRuleBtns.add("button", undefined, "Delete Selected");
        btnRuleDel.preferredSize = [104, 24];
        styleButton(btnRuleDel, "danger");
        var btnDlgClearCache = rowRuleBtns.add("button", undefined, "Clear Cache");
        btnDlgClearCache.preferredSize = [84, 24];
        styleButton(btnDlgClearCache, "ghost");
        btnDlgClearCache.helpTip = "Delete cached .words.json transcripts so new dictionary rules run fresh";
        var rowDlgFoot = dlg.add("group");
        rowDlgFoot.orientation   = "row";
        rowDlgFoot.alignment     = ["fill", "bottom"];
        rowDlgFoot.alignChildren = ["left", "center"];
        rowDlgFoot.spacing       = 6;
        var btnDlgSave = rowDlgFoot.add("button", undefined, "Save Dictionary");
        btnDlgSave.alignment            = ["fill", "center"];
        btnDlgSave.preferredSize.height = 28;
        styleButton(btnDlgSave, "primary");
        var btnDlgOpenFile = rowDlgFoot.add("button", undefined, "Open JSON");
        btnDlgOpenFile.preferredSize = [76, 28];
        styleButton(btnDlgOpenFile, "ghost");
        var btnDlgClose = rowDlgFoot.add("button", undefined, "Close");
        btnDlgClose.preferredSize = [60, 28];
        styleButton(btnDlgClose, "secondary");
        var lblDlgStatus = dlg.add("statictext", undefined, curDict.ok ? "Loaded dictionary." : (curDict.error || "New dictionary will be created on save."));
        styleLabel(lblDlgStatus, curDict.ok ? THEME.dim : THEME.warn, 8, false);
        var shownKeys = [];
        function rebuildRuleList(selectKey) {
            lbRules.removeAll();
            shownKeys = sortedDictKeys(curDict.replacements, etSearch.text);
            var selIdx = -1;
            for (var i = 0; i < shownKeys.length; i++) {
                var k = shownKeys[i];
                var it = lbRules.add("item", k);
                try { if (it.subItems && it.subItems.length > 0) { it.subItems[0].text = String(curDict.replacements[k]); } } catch (eSub) {}
                if (selectKey && k === selectKey) { selIdx = i; }
            }
            var tot = countDictEntries(curDict.replacements);
            lblRuleCount.text = shownKeys.length === tot ? (tot + " rules") : (shownKeys.length + "/" + tot);
            if (selIdx >= 0 && lbRules.items.length > selIdx) {
                try { lbRules.selection = lbRules.items[selIdx]; } catch (eSel) {}
            }
        }
        function loadFromPath(p) {
            curPath = trimStr(p) || DICT_JSON;
            etDlgPath.text = curPath;
            curDict = loadHinglishDict(curPath);
            etDlgPrompt.text = curDict.initial_prompt || "";
            rebuildRuleList(null);
            lblDlgStatus.text = curDict.ok ? ("Loaded " + countDictEntries(curDict.replacements) + " rules.") : (curDict.error || "Ready to create on save.");
            setFg(lblDlgStatus, curDict.ok ? THEME.ok : THEME.warn);
        }
        lbRules.onChange = function () {
            if (!lbRules.selection) { return; }
            var idx = lbRules.selection.index;
            if (idx >= 0 && idx < shownKeys.length) {
                var k = shownKeys[idx];
                etRuleWrong.text = k;
                etRuleRight.text = String(curDict.replacements[k] || "");
            }
        };
        etSearch.onChanging = function () { rebuildRuleList(null); };
        etSearch.onChange   = function () { rebuildRuleList(null); };
        btnRuleAddUpd.onClick = function () {
            var wk = trimStr(etRuleWrong.text).toLowerCase();
            var rv = trimStr(etRuleRight.text);
            if (!wk || !rv) {
                lblDlgStatus.text = "Enter both Wrong and Replacement words.";
                setFg(lblDlgStatus, THEME.err);
                return;
            }
            var existed = Object.prototype.hasOwnProperty.call(curDict.replacements, wk);
            curDict.replacements[wk] = rv;
            rebuildRuleList(wk);
            lblDlgStatus.text = (existed ? "Updated" : "Added") + " '" + wk + "' -> '" + rv + "' (click Save Dictionary).";
            setFg(lblDlgStatus, THEME.warn);
        };
        btnRuleDel.onClick = function () {
            var wk = "";
            if (lbRules.selection && lbRules.selection.index >= 0 && lbRules.selection.index < shownKeys.length) {
                wk = shownKeys[lbRules.selection.index];
            } else {
                wk = trimStr(etRuleWrong.text).toLowerCase();
            }
            if (!wk || !Object.prototype.hasOwnProperty.call(curDict.replacements, wk)) {
                lblDlgStatus.text = "Select a rule from the list to delete.";
                setFg(lblDlgStatus, THEME.err);
                return;
            }
            delete curDict.replacements[wk];
            etRuleWrong.text = "";
            etRuleRight.text = "";
            rebuildRuleList(null);
            lblDlgStatus.text = "Deleted '" + wk + "' (click Save Dictionary to persist).";
            setFg(lblDlgStatus, THEME.warn);
        };
        btnDlgBrowse.onClick = function () {
            var picked = null;
            try { picked = File.openDialog("Select Hinglish Dictionary JSON", "*.json"); } catch (e) {}
            if (picked) { loadFromPath(picked.fsName); }
        };
        btnDlgReload.onClick = function () { loadFromPath(etDlgPath.text); };
        btnDlgClearCache.onClick = function () {
            var cleared = clearCachedTranscripts();
            ST.cachedWords = null; ST.cachedKey = ""; ST.cachedPath = "";
            lblDlgStatus.text = "Cleared " + cleared + " cached transcript file(s).";
            setFg(lblDlgStatus, THEME.ok);
        };
        btnDlgOpenFile.onClick = function () {
            var df = new File(trimStr(etDlgPath.text) || DICT_JSON);
            if (!df.exists) { lblDlgStatus.text = "File does not exist yet — click Save Dictionary first."; setFg(lblDlgStatus, THEME.err); return; }
            try { df.execute(); } catch (e) { alert("Edit this file manually:\n" + df.fsName); }
        };
        btnDlgSave.onClick = function () {
            curPath = trimStr(etDlgPath.text) || DICT_JSON;
            curDict.initial_prompt = trimStr(etDlgPrompt.text);
            var saved = saveHinglishDict(curPath, curDict);
            if (saved.ok) {
                ST.settings.dictPath = curPath;
                saveUserSettings(ST.settings);
                ST.cachedWords = null; ST.cachedKey = ""; ST.cachedPath = "";
                refreshDictSummary();
                lblDlgStatus.text = "Saved " + saved.count + " rules to " + (new File(curPath)).name + "!";
                setFg(lblDlgStatus, THEME.ok);
                setStatus("Saved dictionary (" + saved.count + " rules).");
            } else {
                lblDlgStatus.text = "Save failed: " + saved.err;
                setFg(lblDlgStatus, THEME.err);
            }
        };
        btnDlgClose.onClick = function () { dlg.close(); };
        dlg.onResizing = dlg.onResize = function () { try { this.layout.resize(); } catch (e) {} };
        rebuildRuleList(null);
        dlg.center();
        dlg.show();
    }
    function resolveFontForLanguageAndText(baseCandidates, langCode, sampleText) {
        var needsDeva = (langCode === "hi") || hasDevanagariText(sampleText);
        // Memoized: caption generation resolves the font once per script type
        // instead of scanning the whole font list for every layer.
        var memoKey = (needsDeva ? "D" : "L") + "|" + (baseCandidates ? baseCandidates.join(",") : "");
        var memoHit = ST.fontMemo[memoKey];
        if (memoHit) { return memoHit; }
        var resolved = null;
        if (needsDeva) {
            var manualHindi = findFontEntryByPs(ST.fonts, ST.settings.hindiFontPs);
            if (manualHindi) {
                resolved = manualHindi;
            } else {
                var autoHindi = findAutoDevanagariFont(ST.fonts);
                if (autoHindi) { resolved = autoHindi; }
            }
        }
        if (!resolved && ST.settings.defaultFontPs) {
            resolved = findFontEntryByPs(ST.fonts, ST.settings.defaultFontPs);
        }
        if (!resolved) {
            var bestIdx = findBestFontIndex(ST.fonts, baseCandidates);
            resolved = ST.fonts[bestIdx] || null;
        }
        if (resolved) { ST.fontMemo[memoKey] = resolved; }
        return resolved;
    }
    function updateLineFieldStates() {
        var wModeObj = WORD_DISPLAY_MODES[ddWordMode.selection ? ddWordMode.selection.index : 0];
        var multiWord = (ST.settings.generationMode === "hybrid") || (wModeObj.id !== "single_word");
        etWpl.enabled      = multiWord;
        etMaxChars.enabled = multiWord;
    }
    function refreshMotionDropdown(selectId) {
        var items = getMotionDropdownItems(ST.settings);
        var curId = selectId;
        if (!curId && ddAnimStyle.selection) {
            var oldItems = getMotionDropdownItems(ST.settings);
            if (oldItems[ddAnimStyle.selection.index]) { curId = oldItems[ddAnimStyle.selection.index].id; }
        }
        ddAnimStyle.removeAll();
        var selIdx = 0;
        for (var i = 0; i < items.length; i++) {
            ddAnimStyle.add("item", items[i].label);
            if (curId && items[i].id === curId) { selIdx = i; }
        }
        if (ddAnimStyle.items.length > 0) { ddAnimStyle.selection = ddAnimStyle.items[selIdx]; }
    }
    function removePreviewLayer(comp) {
        if (!comp) { return; }
        try {
            for (var i = comp.numLayers; i >= 1; i--) {
                if (comp.layer(i).name === "ACAP_PREVIEW") {
                    try { comp.layer(i).remove(); } catch (e) {}
                }
            }
        } catch (e2) {}
    }
    function previewMotionOnComp(comp, mDraft) {
        if (!comp) { return { ok: false, err: "Select a composition first (click Sync)." }; }
        removePreviewLayer(comp);
        var fps = comp.frameRate || 30;
        var t0 = Math.max(0, Number(comp.time) || 0);
        var dur = 2.5;
        if (t0 + dur > comp.duration && comp.duration > 0.5) { t0 = Math.max(0, comp.duration - dur); }
        var stObj = readCurrentStyle();
        stObj.word.animStyle = mDraft.id || "preview_motion";
        stObj.word.motionDef = mDraft;
        stObj.word.mode = (stObj.word.mode === "karaoke" || stObj.word.mode === "typewriter") ? "word_reveal" : stObj.word.mode;
        stObj.ffxPath = "";
        var leadSec = Math.max(0, -mDraft.startF / fps) + (2 / fps);
        var sampleRaw = stObj.word.mode === "single_word"
            ? [{ word: "PREVIEW", start: t0 + leadSec, end: t0 + leadSec + 1.0, color_rgb: PALETTE[0] }]
            : [
                { word: "Hello",   start: t0 + leadSec,        end: t0 + leadSec + 0.5, color_rgb: PALETTE[0] },
                { word: "Motion",  start: t0 + leadSec + 0.55, end: t0 + leadSec + 1.1, color_rgb: PALETTE[2] },
                { word: "Preview", start: t0 + leadSec + 1.15, end: t0 + leadSec + 1.7, color_rgb: PALETTE[3] }
              ];
        var prep = prepareWords(sampleRaw, stObj.word);
        app.beginUndoGroup("AutoCaption Motion Preview");
        try {
            var pLyr = createCaptionLayer(comp, { words: prep, start: t0, end: t0 + dur }, stObj, 0, null, null, "ACAP_PREVIEW_TEMP");
            pLyr.name = "ACAP_PREVIEW";
            pLyr.label = 14;
            try { comp.time = t0; } catch (eT) {}
        } finally {
            app.endUndoGroup();
        }
        return { ok: true, time: t0 };
    }
    function openMotionEditorDialog() {
        var dlg = new Window("dialog", "Motion Keyframe Editor", undefined, { resizeable: true });
        dlg.orientation   = "column";
        dlg.alignChildren = ["fill", "top"];
        dlg.spacing       = 7;
        dlg.margins       = 10;
        dlg.preferredSize = [500, 560];
        setBg(dlg, THEME.app);

        var cList = addCard(dlg, null, "MOTIONS (BUILT-IN & CUSTOM)");
        var lbMotions = cList.add("listbox", undefined, []);
        lbMotions.preferredSize = [460, 100];
        lbMotions.alignment     = ["fill", "top"];

        var rowMBtns = cList.add("group");
        rowMBtns.orientation   = "row";
        rowMBtns.alignment     = ["fill", "top"];
        rowMBtns.alignChildren = ["left", "center"];
        rowMBtns.spacing       = 6;
        var btnNewMotion = rowMBtns.add("button", undefined, "New Motion");
        btnNewMotion.preferredSize = [92, 22];
        styleButton(btnNewMotion, "secondary");
        var btnRenameMotion = rowMBtns.add("button", undefined, "Rename");
        btnRenameMotion.preferredSize = [64, 22];
        styleButton(btnRenameMotion, "ghost");
        var btnDelMotion = rowMBtns.add("button", undefined, "Delete");
        btnDelMotion.preferredSize = [58, 22];
        styleButton(btnDelMotion, "danger");
        var btnResetMotion = rowMBtns.add("button", undefined, "Reset Built-in");
        btnResetMotion.preferredSize = [90, 22];
        styleButton(btnResetMotion, "ghost");

        var cKey = addCard(dlg, null, "START -> REVEAL KEYFRAMES (RELATIVE TO WORD TIMING)");
        var rowMName = addRow(cKey, "Name", 56);
        var etMLabel = rowMName.add("edittext", undefined, "");
        etMLabel.alignment = ["fill", "center"];
        styleField(etMLabel);

        var rowMTiming = addRow(cKey, "Timing", 56);
        var lblSF = rowMTiming.add("statictext", undefined, "Start(f)");
        styleLabel(lblSF, THEME.dim, 9, false);
        var etMStartF = rowMTiming.add("edittext", undefined, "0");
        etMStartF.preferredSize.width = 40;
        styleField(etMStartF);
        etMStartF.helpTip = "Frame offset from word reveal (e.g. -5 = start 5 frames before reveal, 0 = on reveal, +2 = after)";
        var lblDF = rowMTiming.add("statictext", undefined, "Dur(f)");
        styleLabel(lblDF, THEME.dim, 9, false);
        var etMDurF = rowMTiming.add("edittext", undefined, "6");
        etMDurF.preferredSize.width = 40;
        styleField(etMDurF);
        etMDurF.helpTip = "Duration of the entrance motion in frames";
        var lblEase = rowMTiming.add("statictext", undefined, "Ease");
        styleLabel(lblEase, THEME.dim, 9, false);
        var ddMEase = addDropdown(rowMTiming, ["Easy Ease", "Linear", "Hold"]);
        ddMEase.preferredSize.width = 86;
        styleField(ddMEase);

        var rowMOp = addRow(cKey, "Opacity", 56);
        var lblOpS = rowMOp.add("statictext", undefined, "Start %");
        styleLabel(lblOpS, THEME.dim, 9, false);
        var etMOpS = rowMOp.add("edittext", undefined, "0");
        etMOpS.preferredSize.width = 44;
        styleField(etMOpS);
        var lblOpArrow = rowMOp.add("statictext", undefined, "->");
        styleLabel(lblOpArrow, THEME.dim, 9, true);
        var lblOpE = rowMOp.add("statictext", undefined, "End %");
        styleLabel(lblOpE, THEME.dim, 9, false);
        var etMOpE = rowMOp.add("edittext", undefined, "100");
        etMOpE.preferredSize.width = 44;
        styleField(etMOpE);
        var chkMFade = addChip(rowMOp, "Fade", true, "Animate opacity from Start % to End %");

        var rowMPos = addRow(cKey, "Pos (px)", 56);
        var lblPSX = rowMPos.add("statictext", undefined, "Start");
        styleLabel(lblPSX, THEME.dim, 9, false);
        var etMPosSX = rowMPos.add("edittext", undefined, "0");
        etMPosSX.preferredSize.width = 42;
        styleField(etMPosSX);
        var etMPosSY = rowMPos.add("edittext", undefined, "24");
        etMPosSY.preferredSize.width = 42;
        styleField(etMPosSY);
        var lblPArrow = rowMPos.add("statictext", undefined, "->");
        styleLabel(lblPArrow, THEME.dim, 9, true);
        var lblPEX = rowMPos.add("statictext", undefined, "End");
        styleLabel(lblPEX, THEME.dim, 9, false);
        var etMPosEX = rowMPos.add("edittext", undefined, "0");
        etMPosEX.preferredSize.width = 42;
        styleField(etMPosEX);
        var etMPosEY = rowMPos.add("edittext", undefined, "0");
        etMPosEY.preferredSize.width = 42;
        styleField(etMPosEY);

        var rowMScale = addRow(cKey, "Scale %", 56);
        var lblSSX = rowMScale.add("statictext", undefined, "Start");
        styleLabel(lblSSX, THEME.dim, 9, false);
        var etMScSX = rowMScale.add("edittext", undefined, "100");
        etMScSX.preferredSize.width = 42;
        styleField(etMScSX);
        var etMScSY = rowMScale.add("edittext", undefined, "100");
        etMScSY.preferredSize.width = 42;
        styleField(etMScSY);
        var lblSArrow = rowMScale.add("statictext", undefined, "->");
        styleLabel(lblSArrow, THEME.dim, 9, true);
        var lblSEX = rowMScale.add("statictext", undefined, "End");
        styleLabel(lblSEX, THEME.dim, 9, false);
        var etMScEX = rowMScale.add("edittext", undefined, "100");
        etMScEX.preferredSize.width = 42;
        styleField(etMScEX);
        var etMScEY = rowMScale.add("edittext", undefined, "100");
        etMScEY.preferredSize.width = 42;
        styleField(etMScEY);

        var rowMRot = addRow(cKey, "Extra", 56);
        var lblRot = rowMRot.add("statictext", undefined, "Rot");
        styleLabel(lblRot, THEME.dim, 9, false);
        var etMRotS = rowMRot.add("edittext", undefined, "0");
        etMRotS.preferredSize.width = 36;
        styleField(etMRotS);
        var etMRotE = rowMRot.add("edittext", undefined, "0");
        etMRotE.preferredSize.width = 36;
        styleField(etMRotE);
        var lblSkew = rowMRot.add("statictext", undefined, "Skew");
        styleLabel(lblSkew, THEME.dim, 9, false);
        var etMSkewS = rowMRot.add("edittext", undefined, "0");
        etMSkewS.preferredSize.width = 36;
        styleField(etMSkewS);
        var etMSkewE = rowMRot.add("edittext", undefined, "0");
        etMSkewE.preferredSize.width = 36;
        styleField(etMSkewE);
        var lblTrk = rowMRot.add("statictext", undefined, "Trk");
        styleLabel(lblTrk, THEME.dim, 9, false);
        var etMTrkS = rowMRot.add("edittext", undefined, "0");
        etMTrkS.preferredSize.width = 36;
        styleField(etMTrkS);
        var etMTrkE = rowMRot.add("edittext", undefined, "0");
        etMTrkE.preferredSize.width = 36;
        styleField(etMTrkE);

        var cPrev = addCard(dlg, null, "FRAME CURVE PREVIEW (0f = WORD REVEAL)");
        var previewBox = cPrev.add("group");
        previewBox.alignment     = ["fill", "top"];
        previewBox.preferredSize = [440, 68];
        previewBox.margins       = 0;

        var motionItems = getMotionDropdownItems(ST.settings);
        var initIdx = ddAnimStyle.selection ? ddAnimStyle.selection.index : 0;
        var initId = (motionItems[initIdx]) ? motionItems[initIdx].id : "steady";
        var draftState = { id: initId, isNew: false };
        var previewCreated = false;

        function easeIdFromDd() {
            var idx = ddMEase.selection ? ddMEase.selection.index : 0;
            if (idx === 1) { return "linear"; }
            if (idx === 2) { return "hold"; }
            return "ease";
        }
        function collectMotionDraft() {
            var lbl = trimStr(etMLabel.text) || draftState.id;
            return sanitizeMotionObject({
                id:         draftState.isNew ? slugMotionId(lbl) : draftState.id,
                label:      lbl,
                startF:     parseInt(etMStartF.text, 10) || 0,
                durF:       Math.max(1, parseInt(etMDurF.text, 10) || 6),
                ease:       easeIdFromDd(),
                fade:       chkMFade.value,
                opStart:    parseFloat(etMOpS.text),
                opEnd:      parseFloat(etMOpE.text),
                posStart:   [parseFloat(etMPosSX.text) || 0, parseFloat(etMPosSY.text) || 0],
                posEnd:     [parseFloat(etMPosEX.text) || 0, parseFloat(etMPosEY.text) || 0],
                scaleStart: [parseFloat(etMScSX.text) || 100, parseFloat(etMScSY.text) || 100],
                scaleEnd:   [parseFloat(etMScEX.text) || 100, parseFloat(etMScEY.text) || 100],
                rotStart:   parseFloat(etMRotS.text) || 0,
                rotEnd:     parseFloat(etMRotE.text) || 0,
                skewStart:  parseFloat(etMSkewS.text) || 0,
                skewEnd:    parseFloat(etMSkewE.text) || 0,
                trackStart: parseFloat(etMTrkS.text) || 0,
                trackEnd:   parseFloat(etMTrkE.text) || 0
            }, draftState.id, lbl);
        }
        function redrawMotionPreview() {
            try { previewBox.notify("onDraw"); } catch (e) {}
        }

        previewBox.onDraw = function () {
            var g = this.graphics;
            var sz = this.size;
            if (!(sz.width > 0) || !(sz.height > 0)) { return; }
            var d = collectMotionDraft();
            try {
                g.newPath();
                g.rectPath(0, 0, sz.width, sz.height);
                g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, [0.06, 0.06, 0.08, 1]));

                var padL = 20, padR = 20, topY = 14, botY = sz.height - 22;
                var plotW = Math.max(40, sz.width - padL - padR);
                var plotH = Math.max(20, botY - topY);
                var minF = Math.min(-10, d.startF - 2);
                var maxF = Math.max(15, d.startF + d.durF + 3);
                var spanF = Math.max(1, maxF - minF);
                function xOf(f) { return padL + ((f - minF) / spanF) * plotW; }
                function yOfOp(op) { return botY - (Math.max(0, Math.min(100, op)) / 100) * plotH; }

                // Baseline + 0f Word Reveal marker (#EB2344)
                g.newPath();
                g.moveTo(padL, botY); g.lineTo(padL + plotW, botY);
                g.strokePath(g.newPen(g.PenType.SOLID_COLOR, THEME.track, 1));
                var xZero = xOf(0);
                g.newPath();
                g.moveTo(xZero, topY - 4); g.lineTo(xZero, botY);
                g.strokePath(g.newPen(g.PenType.SOLID_COLOR, THEME.accent, 1));

                // Active span bar
                var x0 = xOf(d.startF), x1 = xOf(d.startF + d.durF);
                g.newPath();
                g.rectPath(x0, topY, Math.max(2, x1 - x0), plotH);
                g.fillPath(g.newBrush(g.BrushType.SOLID_COLOR, [0.922, 0.137, 0.267, 0.14]));

                // Opacity curve
                var y0 = yOfOp(d.fade ? d.opStart : 100), y1 = yOfOp(d.fade ? d.opEnd : 100);
                g.newPath();
                g.moveTo(x0, y0);
                if (d.ease === "hold") { g.lineTo(x1, y0); g.lineTo(x1, y1); }
                else { g.lineTo(x1, y1); }
                g.strokePath(g.newPen(g.PenType.SOLID_COLOR, THEME.ok, 2));

                var lblTxt = d.startF + "f -> " + (d.startF + d.durF) + "f (" + d.ease + ")  |  Op " +
                    d.opStart + "->" + d.opEnd + "%  |  Pos (" + d.posStart[0] + "," + d.posStart[1] + ")->(" +
                    d.posEnd[0] + "," + d.posEnd[1] + ")  |  Sc " + d.scaleStart[0] + "->" + d.scaleEnd[0] + "%";
                g.drawString(lblTxt, g.newPen(g.PenType.SOLID_COLOR, THEME.dim, 1), padL, sz.height - 16, uiFont(8, false));
            } catch (eDr) {
                try { g.drawString("Preview error: " + (eDr.message || String(eDr)), g.newPen(g.PenType.SOLID_COLOR, THEME.err, 1), 12, 24, uiFont(8, false)); } catch (e2) {}
            }
        };

        function loadMotionIntoFields(mId, asNew) {
            var eff = getEffectiveMotionDef(mId, ST.settings);
            var ed = eff.custom ? eff : builtInMotionToEditable(mId);
            draftState.id    = mId;
            draftState.isNew = Boolean(asNew);
            etMLabel.text  = asNew ? ((ed.label || mId) + " Custom") : (ed.label || mId);
            etMStartF.text = String(ed.startF);
            etMDurF.text   = String(ed.durF);
            ddMEase.selection = ddMEase.items[ed.ease === "linear" ? 1 : (ed.ease === "hold" ? 2 : 0)];
            etMOpS.text    = String(ed.opStart);
            etMOpE.text    = String(ed.opEnd);
            chkMFade.setValue(Boolean(ed.fade));
            etMPosSX.text  = String(ed.posStart[0]);
            etMPosSY.text  = String(ed.posStart[1]);
            etMPosEX.text  = String(ed.posEnd[0]);
            etMPosEY.text  = String(ed.posEnd[1]);
            etMScSX.text   = String(ed.scaleStart[0]);
            etMScSY.text   = String(ed.scaleStart[1]);
            etMScEX.text   = String(ed.scaleEnd[0]);
            etMScEY.text   = String(ed.scaleEnd[1]);
            etMRotS.text   = String(ed.rotStart);
            etMRotE.text   = String(ed.rotEnd);
            etMSkewS.text  = String(ed.skewStart);
            etMSkewE.text  = String(ed.skewEnd);
            etMTrkS.text   = String(ed.trackStart);
            etMTrkE.text   = String(ed.trackEnd);
            var builtIn = !asNew && isBuiltInMotion(mId);
            var hasOv = builtIn && ST.settings.motionOverrides && Boolean(ST.settings.motionOverrides[mId]);
            setButtonEnabled(btnRenameMotion, !builtIn && !asNew);
            setButtonEnabled(btnDelMotion, !builtIn && !asNew);
            setButtonEnabled(btnResetMotion, hasOv);
            redrawMotionPreview();
        }
        function rebuildMotionList(selectId) {
            lbMotions.removeAll();
            motionItems = getMotionDropdownItems(ST.settings);
            var sel = 0;
            for (var i = 0; i < motionItems.length; i++) {
                var it = motionItems[i];
                var tag = isBuiltInMotion(it.id)
                    ? ((ST.settings.motionOverrides && ST.settings.motionOverrides[it.id]) ? " [Modified]" : "")
                    : " [Custom]";
                lbMotions.add("item", it.label + tag);
                if (it.id === selectId) { sel = i; }
            }
            if (lbMotions.items.length > 0) {
                try { lbMotions.selection = lbMotions.items[sel]; } catch (eS) {}
            }
        }

        lbMotions.onChange = function () {
            if (!lbMotions.selection) { return; }
            var idx = lbMotions.selection.index;
            if (idx >= 0 && idx < motionItems.length) { loadMotionIntoFields(motionItems[idx].id, false); }
        };
        var liveFields = [etMStartF, etMDurF, etMOpS, etMOpE, etMPosSX, etMPosSY, etMPosEX, etMPosEY, etMScSX, etMScSY, etMScEX, etMScEY, etMRotS, etMRotE, etMSkewS, etMSkewE, etMTrkS, etMTrkE];
        for (var lfi = 0; lfi < liveFields.length; lfi++) { liveFields[lfi].onChange = redrawMotionPreview; }
        ddMEase.onChange = chkMFade.onChange = redrawMotionPreview;

        btnNewMotion.onClick = function () {
            loadMotionIntoFields(draftState.id, true);
            lblDlgMStatus.text = "Editing new custom motion — preview or click Save Motion.";
            setFg(lblDlgMStatus, THEME.warn);
        };
        btnRenameMotion.onClick = function () {
            var cIdx = getCustomMotionIndex(ST.settings, draftState.id);
            if (cIdx < 0) { return; }
            var newLbl = trimStr(etMLabel.text);
            if (!newLbl) { lblDlgMStatus.text = "Name cannot be empty."; setFg(lblDlgMStatus, THEME.err); return; }
            ST.settings.customMotions[cIdx].label = newLbl;
            saveUserSettings(ST.settings);
            rebuildMotionList(draftState.id);
            refreshMotionDropdown(draftState.id);
            lblDlgMStatus.text = "Renamed motion to '" + newLbl + "'.";
            setFg(lblDlgMStatus, THEME.ok);
        };
        btnDelMotion.onClick = function () {
            var cIdx = getCustomMotionIndex(ST.settings, draftState.id);
            if (cIdx < 0) { return; }
            var remLbl = ST.settings.customMotions[cIdx].label;
            ST.settings.customMotions.splice(cIdx, 1);
            saveUserSettings(ST.settings);
            refreshMotionDropdown("steady");
            rebuildMotionList("steady");
            loadMotionIntoFields("steady", false);
            lblDlgMStatus.text = "Deleted motion '" + remLbl + "'.";
            setFg(lblDlgMStatus, THEME.warn);
        };
        btnResetMotion.onClick = function () {
            if (!isBuiltInMotion(draftState.id) || !ST.settings.motionOverrides) { return; }
            delete ST.settings.motionOverrides[draftState.id];
            saveUserSettings(ST.settings);
            rebuildMotionList(draftState.id);
            loadMotionIntoFields(draftState.id, false);
            lblDlgMStatus.text = "Reset '" + draftState.id + "' to built-in curve.";
            setFg(lblDlgMStatus, THEME.ok);
        };

        var rowDlgMFoot = dlg.add("group");
        rowDlgMFoot.orientation   = "row";
        rowDlgMFoot.alignment     = ["fill", "bottom"];
        rowDlgMFoot.alignChildren = ["left", "center"];
        rowDlgMFoot.spacing       = 6;
        var btnPreviewMotion = rowDlgMFoot.add("button", undefined, "Preview on Comp");
        btnPreviewMotion.preferredSize = [116, 28];
        styleButton(btnPreviewMotion, "secondary");
        var btnSaveMotion = rowDlgMFoot.add("button", undefined, "Save Motion");
        btnSaveMotion.alignment            = ["fill", "center"];
        btnSaveMotion.preferredSize.height = 28;
        styleButton(btnSaveMotion, "primary");
        var btnCloseMotion = rowDlgMFoot.add("button", undefined, "Close");
        btnCloseMotion.preferredSize = [60, 28];
        styleButton(btnCloseMotion, "ghost");

        var lblDlgMStatus = dlg.add("statictext", undefined, "Customize word motion start frame, duration, opacity & transform.");
        styleLabel(lblDlgMStatus, THEME.dim, 8, false);

        btnPreviewMotion.onClick = function () {
            var res = previewMotionOnComp(getSelectedComp(), collectMotionDraft());
            if (res.ok) {
                previewCreated = true;
                lblDlgMStatus.text = "Added temporary ACAP_PREVIEW at " + res.time.toFixed(2) + "s (auto-removed on Close).";
                setFg(lblDlgMStatus, THEME.ok);
            } else {
                lblDlgMStatus.text = res.err;
                setFg(lblDlgMStatus, THEME.err);
            }
        };
        btnSaveMotion.onClick = function () {
            var d = collectMotionDraft();
            if (!isArr(ST.settings.customMotions)) { ST.settings.customMotions = []; }
            if (!ST.settings.motionOverrides || typeof ST.settings.motionOverrides !== "object") { ST.settings.motionOverrides = {}; }
            var saveId = d.id;
            if (draftState.isNew) {
                saveId = slugMotionId(d.label);
                if (isBuiltInMotion(saveId)) { saveId = saveId + "_custom"; }
                var baseId = saveId, n = 1;
                while (getCustomMotionIndex(ST.settings, saveId) >= 0) { n++; saveId = baseId + "_" + n; }
                d.id = saveId;
                ST.settings.customMotions.push(serializeMotionForSave(d));
            } else if (isBuiltInMotion(draftState.id)) {
                d.id = draftState.id;
                ST.settings.motionOverrides[draftState.id] = serializeMotionForSave(d);
            } else {
                var exIdx = getCustomMotionIndex(ST.settings, draftState.id);
                if (exIdx >= 0) { ST.settings.customMotions[exIdx] = serializeMotionForSave(d); }
                else { ST.settings.customMotions.push(serializeMotionForSave(d)); }
            }
            var okSave = saveUserSettings(ST.settings);
            draftState.id = saveId;
            draftState.isNew = false;
            rebuildMotionList(saveId);
            refreshMotionDropdown(saveId);
            lblDlgMStatus.text = okSave ? ("Saved motion '" + d.label + "'!") : "Applied in memory (disk write failed).";
            setFg(lblDlgMStatus, okSave ? THEME.ok : THEME.warn);
            setStatus("Motion saved: " + d.label);
        };
        btnCloseMotion.onClick = function () {
            if (previewCreated) { removePreviewLayer(getSelectedComp()); }
            dlg.close();
        };
        dlg.onClose = function () {
            if (previewCreated) { removePreviewLayer(getSelectedComp()); }
        };
        dlg.onResizing = dlg.onResize = function () { try { this.layout.resize(); } catch (e) {} };

        rebuildMotionList(draftState.id);
        loadMotionIntoFields(draftState.id, false);
        dlg.center();
        dlg.show();
    }
    function applyTemplateToControls(tplKey) {
        var tpl = STYLES[tplKey] || STYLES[STYLE_KEYS[0]];
        for (var wmi = 0; wmi < WORD_DISPLAY_MODES.length; wmi++) {
            if (WORD_DISPLAY_MODES[wmi].id === tpl.wordMode) {
                ddWordMode.selection = ddWordMode.items[wmi];
                break;
            }
        }
        var mItemsT = getMotionDropdownItems(ST.settings);
        for (var ami = 0; ami < mItemsT.length; ami++) {
            if (mItemsT[ami].id === (tpl.animStyle || "steady")) {
                ddAnimStyle.selection = ddAnimStyle.items[ami];
                break;
            }
        }
        etPopScale.text = String(tpl.popS);
        chkMultiColor.setValue(Boolean(tpl.multiColor));
        chkCaps.setValue(Boolean(tpl.caps));
        etWpl.text      = String(tpl.wpl);
        etMaxChars.text = String(tpl.maxChars);
        etSize.text     = String((!isNaN(ST.settings.defaultSize) && ST.settings.defaultSize > 0) ? ST.settings.defaultSize : DEFAULT_SIZE);
        chkShadow.setValue(Boolean(tpl.shadow));
        updateLineFieldStates();
        safeLayout();
    }
    function readCurrentStyle() {
        var tplKey = ddTpl.selection ? ddTpl.selection.text : STYLE_KEYS[0];
        var base = STYLES[tplKey] || STYLES[STYLE_KEYS[0]];
        var wModeObj = WORD_DISPLAY_MODES[ddWordMode.selection ? ddWordMode.selection.index : 0];
        var mItemsR  = getMotionDropdownItems(ST.settings);
        var animObj  = mItemsR[ddAnimStyle.selection ? ddAnimStyle.selection.index : 0] || ANIM_STYLES[0];
        var langObj  = LANGUAGES[ddLang.selection ? ddLang.selection.index : 0];
        var popS = parseFloat(etPopScale.text);
        if (isNaN(popS) || popS < 10) { popS = 100; }
        var effMotion = getEffectiveMotionDef(animObj.id, ST.settings);
        var popF = effMotion.custom ? effMotion.durF : ((animObj.id === "steady") ? 0 : (effMotion.fadeF ? effMotion.fadeF : (base.popF > 0 ? base.popF : 4)));
        var gapVal = (!isNaN(ST.settings.wordGap) && ST.settings.wordGap >= 0) ? ST.settings.wordGap : DEFAULT_WORD_GAP;
        var defSize = (!isNaN(ST.settings.defaultSize) && ST.settings.defaultSize > 0) ? ST.settings.defaultSize : DEFAULT_SIZE;
        var posYVal = (!isNaN(ST.settings.defaultPosY) && ST.settings.defaultPosY >= 0 && ST.settings.defaultPosY <= 1) ? ST.settings.defaultPosY : DEFAULT_POS_Y;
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
            resAwareScaling:   Boolean(ST.settings.resAwareScaling),
            stroke: {
                enabled:  Boolean(ST.settings.strokeEnabled),
                width:    Number(ST.settings.strokeWidth) || 3,
                colorRgb: hexToRgbNorm(ST.settings.strokeHex)
            },
            word: {
                mode:        wModeObj.id,
                animStyle:   animObj.id,
                motionDef:   effMotion.custom ? effMotion : null,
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
                wpl:          Math.max(1, parseInt(etWpl.text, 10) || base.wpl),
                maxChars:     Math.max(8, parseInt(etMaxChars.text, 10) || base.maxChars),
                maxLines:     maxLinesVal,
                pause:        gapVal,
                smoothTiming: Boolean(ST.settings.smoothTiming),
                size:         sizeVal,
                posY:         posYVal,
                shadow:       chkShadow.value
            },
            ffxPath: (ddFfx.selection && ddFfx.selection.index > 0 && ffxPresetEntries[ddFfx.selection.index - 1])
                ? ffxPresetEntries[ddFfx.selection.index - 1].path
                : ""
        };
    }
    function buildCacheKey(comp, spec, langCode, modelName) {
        var span = getCompTimeSpanForTarget(comp, spec);
        var baseId = buildTargetBaseId(comp, spec);
        var dInfo = loadHinglishDict(getActiveDictPath(ST.settings));
        var promptSig = strHash((ST.settings.extraPrompt || "") + "|" + (dInfo.initial_prompt || ""));
        var tail = Math.round(span.start * 100) + "_" + Math.round(span.end * 100) + "_" + langCode + "_" + modelName + "_" + promptSig;
        return sanitizeFileKey(baseId, 28) + "_" + strHash(baseId) + "_" + sanitizeFileKey(tail, 60);
    }
    function readJsonWordsIfValid(filePath) {
        var f = new File(filePath);
        if (!f.exists) { return null; }
        try {
            f.encoding = "UTF-8";
            if (!f.open("r")) { return null; }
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
        var rawWords  = (ST.cachedKey === cacheKey && ST.cachedWords) ? ST.cachedWords : readJsonWordsIfValid(cachePath);
        var words     = rawWords ? applyDictToWords(rawWords, langObj.code, ST.settings) : null;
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
            ST.editColorDirty = false;
            lblEditTarget.text = "Layer: [No text layer selected]";
            etEditTranscript.text = "";
            etEditColorHex.text = "#FFFFFF";
            updateEditSwatchColor("#FFFFFF");
            if (ddEditColor.items.length > 0) { ddEditColor.selection = ddEditColor.items[0]; }
            lblEditStatus.text = "Select a Text Layer in Timeline first, then click Load.";
            return false;
        }
        var docTxt = "";
        var curHex = "#FFFFFF";
        try {
            var docObj = lyr.property("ADBE Text Properties").property("ADBE Text Document").value;
            docTxt = String(docObj.text || "");
            if (isArr(docObj.fillColor)) { curHex = rgbNormToHex(docObj.fillColor); }
        } catch (e) {}
        var meta = parseAcapMeta(lyr);
        ST.editLayer = {
            comp:     comp,
            layer:    lyr,
            meta:     meta,
            cacheKey: meta ? meta.cacheKey : "",
            origHex:  curHex
        };
        ST.editColorDirty = false;
        etEditColorHex.text = curHex;
        updateEditSwatchColor(curHex);
        if (ddEditColor.items.length > 0) { ddEditColor.selection = ddEditColor.items[0]; }
        lblEditTarget.text = fitText("Layer: " + lyr.name + " (" + lyr.inPoint.toFixed(2) + "s-" + lyr.outPoint.toFixed(2) + "s)", 52);
        try { lblEditTarget.helpTip = lyr.name; } catch (e2) {}
        etEditTranscript.text = docTxt.replace(/\r\n|\r|\n/g, "\r\n");
        lblEditStatus.text = "Loaded text layer! Edit text or colour, then click Apply & Regenerate.";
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
            var testName = lyr.name; // Check layer was not deleted
        } catch (e) {
            alert("Target layer is no longer in the composition. Select a layer and click Load.");
            ST.editLayer = null;
            return false;
        }
        if (lyr.name.indexOf("ACAP_") !== 0) {
            if (!confirm("'" + lyr.name + "' is not an AutoCaption layer.\nApply & Regenerate will replace its text animators and drop shadow. Continue?")) {
                return false;
            }
        }
        var editedTxt = String(etEditTranscript.text || "");
        var style = readCurrentStyle();
        var offSec = Number(style.word.offsetSec || 0);
        var rawIn  = ctxEdit.meta ? ctxEdit.meta.s : Math.max(0, lyr.inPoint - offSec);
        var rawOut = ctxEdit.meta ? ctxEdit.meta.e : Math.max(rawIn + 0.05, lyr.outPoint - offSec);
        var shiftSec = ctxEdit.meta ? (lyr.inPoint - ctxEdit.meta.s) : offSec;
        var metaWords = (ctxEdit.meta && ctxEdit.meta.words && ctxEdit.meta.words.length > 0) ? ctxEdit.meta.words : null;
        var builtWords = buildRowsFromTextLines(editedTxt, rawIn, rawOut, metaWords);
        if (builtWords.length === 0) {
            alert("Layer text cannot be empty.");
            return false;
        }
        // Prepare styling without overwriting manual case/punct if user deliberately typed specific text, unless CAPS is on
        var prepared = prepareWords(builtWords, {
            caps:        style.word.caps,
            stripPunct:  false,
            neverRepeat: style.word.neverRepeat,
            offsetSec:   shiftSec
        });
        var hasEditColor = Boolean(ST.editColorDirty);
        var editColorRgb = hasEditColor ? hexToRgbNorm(normalizeHexColor(etEditColorHex.text, "#FFFFFF")) : null;
        if (hasEditColor) {
            for (var ewi = 0; ewi < prepared.length; ewi++) {
                prepared[ewi].color_rgb = editColorRgb;
                prepared[ewi].lockColor = true;
            }
        }
        app.beginUndoGroup("AutoCaption Edit Layer");
        try {
            var isHybridChild = false;
            try { isHybridChild = Boolean(lyr.parent && lyr.parent.name.indexOf("ACAP_GRP_") === 0); } catch (e0) {}
            if (lyr.name.indexOf("ACAP_") === 0) {
                var hybMatch = lyr.name.match(/^(ACAP_G\d+_W\d+_)/);
                var numMatch = lyr.name.match(/^ACAP_(\d+)/);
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
                    color_rgb: hasEditColor ? editColorRgb : firstPrep.color_rgb,
                    lockColor: hasEditColor ? true : Boolean(firstPrep.lockColor),
                    rowBreak:  (ctxEdit.meta && ctxEdit.meta.words && ctxEdit.meta.words[0]) ? ctxEdit.meta.words[0].rowBreak : false
                };
                var gMetaEdit = parseAcapMeta(lyr.parent);
                var grpRawS = gMetaEdit ? gMetaEdit.s : Math.max(0, lyr.parent.inPoint - offSec);
                var grpRawE = gMetaEdit ? gMetaEdit.e : Math.max(grpRawS + 0.05, lyr.parent.outPoint - offSec);
                try {
                    var tdEdit = lyr.property("ADBE Text Properties").property("ADBE Text Document");
                    var dEdit = tdEdit.value;
                    dEdit.text = singleWordStr;
                    tdEdit.setValue(dEdit);
                    lyr.comment = encodeAcapMeta(ctxEdit.cacheKey, [mergedWord], grpRawS, grpRawE);
                } catch (e2) {}
                restyleHybridGroups(comp, [lyr.parent], style);
            } else {
                if (hasEditColor) {
                    style.word.forceColorRgb = editColorRgb;
                    style.word.multiColor = false;
                }
                try { lyr.comment = encodeAcapMeta(ctxEdit.cacheKey, prepared, rawIn, rawOut); } catch (e3) {}
                applyStylingToCaptionLayer(comp, lyr, { words: prepared, start: lyr.inPoint, end: lyr.outPoint }, style, 0, false);
            }
        } finally {
            app.endUndoGroup();
        }
        lblEditTarget.text = fitText("Layer: " + lyr.name + " (" + lyr.inPoint.toFixed(2) + "s-" + lyr.outPoint.toFixed(2) + "s)", 52);
        lblEditStatus.text = "Updated layer \"" + lyr.name + "\" (" + prepared.length + " words).";
        setStatus("Edited layer \"" + lyr.name + "\".");
        return true;
    }
    function getSrtAnchorShiftSec(comp, spec) {
        var idx = ddSrtAnchor.selection ? ddSrtAnchor.selection.index : 0;
        if (idx === 1) {
            if (spec && spec.layer) { return Math.max(0, Number(spec.layer.inPoint) || 0); }
            if (spec && spec.layers && spec.layers.length > 0) { return Math.max(0, Number(spec.layers[0].inPoint) || 0); }
            try {
                if (comp && comp.selectedLayers && comp.selectedLayers.length > 0) {
                    return Math.max(0, Number(comp.selectedLayers[0].inPoint) || 0);
                }
            } catch (e) {}
        } else if (idx === 2) {
            try { return comp ? Math.max(0, Number(comp.time) || 0) : 0; } catch (e2) {}
        }
        return 0;
    }
    function updateSrtParseStatus() {
        var txt = String(etSrtContent.text || "");
        if (!trimStr(txt)) {
            lblSrtParseInfo.text = "Browse an .srt file, paste cues, or click GENERATE SRT.";
            setFg(lblSrtParseInfo, THEME.faint);
            ST.hasValidSrt = false;
            refreshApplyButtonState();
            return null;
        }
        var comp = getSelectedComp();
        var spec = getSelectedTargetSpec();
        var shift = getSrtAnchorShiftSec(comp, spec);
        var parsed = parseSrtContent(txt, shift);
        if (!parsed.ok) {
            lblSrtParseInfo.text = "No valid SRT cues detected (needs HH:MM:SS,mmm --> HH:MM:SS,mmm).";
            setFg(lblSrtParseInfo, THEME.err);
            ST.hasValidSrt = false;
            refreshApplyButtonState();
            return parsed;
        }
        lblSrtParseInfo.text = "Ready: " + parsed.cues + " cue(s), " + parsed.words.length + " word(s) (" + parsed.minStart.toFixed(1) + "s - " + parsed.maxEnd.toFixed(1) + "s).";
        setFg(lblSrtParseInfo, THEME.ok);
        ST.hasValidSrt = true;
        refreshApplyButtonState();
        return parsed;
    }
    function loadSrtFilePath(filePath) {
        var p = trimStr(filePath);
        if (!p) { return false; }
        var f = new File(p);
        if (!f.exists) {
            alert("SRT file not found:\n" + p);
            return false;
        }
        try {
            f.encoding = "UTF-8";
            if (!f.open("r")) {
                alert("Could not open SRT file:\n" + p);
                return false;
            }
            var content = f.read();
            f.close();
            ST.stagedWords = null;
            ST.stagedKey   = "";
            ST.stagedComp  = null;
            ST.stagedSrtSnapshot = "";
            etSrtPath.text = p;
            etSrtContent.text = String(content || "").replace(/^\uFEFF/, "").replace(/\r\n|\r/g, "\r\n");
            var parsed = updateSrtParseStatus();
            if (parsed && parsed.ok) {
                setStatus("Loaded SRT: " + parsed.cues + " cues (" + parsed.words.length + " words). Click APPLY TO COMP.");
            }
            return true;
        } catch (e) {
            alert("Failed to read SRT file:\n" + (e.message || String(e)));
            return false;
        }
    }
    function syncSrtSummary() {
        var comp = getSelectedComp();
        var spec = getSelectedTargetSpec();
        if (!comp) {
            lblSrtTarget.text = "No comp (click Sync)";
        } else if (spec.kind === "entire") {
            lblSrtTarget.text = fitText(comp.name + " -> Entire", 28);
        } else if (spec.kind === "work_area") {
            lblSrtTarget.text = fitText(comp.name + " -> Work Area", 28);
        } else if (spec.kind === "batch") {
            lblSrtTarget.text = fitText(comp.name + " -> Batch (" + spec.layers.length + ")", 28);
        } else if (spec.layer) {
            lblSrtTarget.text = fitText(comp.name + " -> " + spec.layer.name, 28);
        }
        updateSrtParseStatus();
    }
    function buildSrtCacheKey(comp, spec, srtText) {
        var tag = spec.kind;
        if (spec.kind === "layer" && spec.layer) {
            try { tag = spec.layer.name; } catch (e) { tag = "layer"; }
        } else if (spec.kind === "batch") {
            tag = "BATCH" + spec.layers.length;
        }
        var baseId = comp.name + "|" + tag;
        return sanitizeFileKey(baseId, 28) + "_" + strHash(baseId) + "_srt_" + strHash(srtText);
    }
    function buildSrtFromWordsForSpec(comp, spec, rawWords, style) {
        var wordsAll = prepareWords(rawWords, {
            caps:        false,
            stripPunct:  Boolean(style.word.stripPunct),
            neverRepeat: Boolean(style.word.neverRepeat),
            offsetSec:   0
        });
        var singleWordGrouping = (style.generationMode !== "hybrid") && (style.word.mode === "single_word");
        var cues = [];
        if (spec.kind === "batch" && spec.layers && spec.layers.length > 0) {
            var sortedTargets = spec.layers.slice().sort(function (a, b) { return a.index - b.index; });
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
                for (var bli = 0; bli < bLines.length; bli++) {
                    cues.push({
                        start: bLines[bli].start,
                        end:   bLines[bli].end,
                        text:  formatCaptionWordsLayout(bLines[bli].words).text
                    });
                }
            }
        } else {
            var filteredWords = wordsAll;
            if (spec.kind === "work_area") {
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
            for (var i = 0; i < lines.length; i++) {
                cues.push({
                    start: lines[i].start,
                    end:   lines[i].end,
                    text:  formatCaptionWordsLayout(lines[i].words).text
                });
            }
        }
        return { cues: cues, srtText: buildSrtStringFromCues(cues) };
    }
    function stageGeneratedSrt(comp, spec, rawWords, style, cacheKey, sourceLabel) {
        var built = buildSrtFromWordsForSpec(comp, spec, rawWords, style);
        ST.cachedWords = rawWords;
        ST.cachedKey   = cacheKey;
        ST.stagedWords = rawWords;
        ST.stagedKey   = cacheKey;
        ST.stagedComp  = comp;
        etSrtPath.text    = "";
        etSrtContent.text = built.srtText ? built.srtText.replace(/\n/g, "\r\n") : "";
        ST.stagedSrtSnapshot = trimStr(etSrtContent.text);
        if (ddSrtAnchor.items.length > 0) { ddSrtAnchor.selection = ddSrtAnchor.items[0]; }
        if (ddSrtCueMode.items.length > 0) { ddSrtCueMode.selection = ddSrtCueMode.items[0]; }
        updateSrtParseStatus();
        switchSourceMode("srt");
        setProgress(100);
        setStatus("SRT ready (" + built.cues.length + " cues) - press APPLY TO COMP.", THEME.ok);
        txLog.text = "SRT generated from " + (sourceLabel || "speech") + " (" + built.cues.length + " cues, " + rawWords.length + " words).\nReview/edit or Export SRT, adjust Style if needed, then press APPLY TO COMP.";
    }
    function applyCaptionsToComp() {
        if (ST.comps.length === 0) { syncProjectComps(true); }
        var comp = getSelectedComp();
        if (!comp) {
            alert("No composition selected.\nOpen your project and click Sync.");
            return false;
        }
        var spec = getSelectedTargetSpec();
        if (spec.kind === "batch" && spec.layers.length === 0) {
            alert("Batch mode needs 1 or more layers selected in the Timeline.\nSelect your pre-comp/video layers and click Sync.");
            return false;
        }
        var useStagedWhisper = Boolean(
            ST.stagedWords && ST.stagedWords.length > 0 &&
            ST.stagedSrtSnapshot &&
            ST.stagedComp === comp &&
            trimStr(etSrtContent.text) === ST.stagedSrtSnapshot
        );
        if (useStagedWhisper) {
            var style = readCurrentStyle();
            txLog.text = "";
            setStatus("Applying captions to comp...", THEME.warn);
            setProgress(10);
            try {
                var count = generateForTargets(comp, spec, ST.stagedWords, style, ST.stagedKey, function (cur, tot) {
                    setProgress(10 + Math.round((cur / tot) * 90));
                });
                ST.cachedWords = ST.stagedWords;
                ST.cachedKey   = ST.stagedKey;
                setProgress(100);
                setStatus("Done! " + count + " caption layer(s) created.");
                txLog.text = "Applied " + count + " layer(s) (" + ST.stagedWords.length + " words, " + style.name + ").\nCtrl+Z undoes 1 block; Re-style tweaks style; Clear removes all.";
                return true;
            } catch (err) {
                setProgress(0);
                setStatus("Layer error: " + (err.message || String(err)), THEME.err);
                txLog.text = "Layer error: " + (err.message || String(err));
                alert("Layer apply error:\n" + (err.message || String(err)));
                return false;
            }
        }
        return generateCaptionsFromSrt();
    }
    function generateCaptionsFromSrt() {
        if (ST.comps.length === 0) { syncProjectComps(true); }
        var comp = getSelectedComp();
        if (!comp) {
            alert("No composition selected.\nOpen your project and click Sync.");
            return false;
        }
        var spec = getSelectedTargetSpec();
        if (spec.kind === "batch" && spec.layers.length === 0) {
            alert("Batch mode needs 1 or more layers selected in the Timeline.\nSelect your layers and click Sync or Generate.");
            return false;
        }
        var srtTxt = String(etSrtContent.text || "");
        if (!trimStr(srtTxt) && trimStr(etSrtPath.text)) {
            loadSrtFilePath(etSrtPath.text);
            srtTxt = String(etSrtContent.text || "");
        }
        var shift = getSrtAnchorShiftSec(comp, spec);
        var parsed = parseSrtContent(srtTxt, shift);
        if (!parsed.ok) {
            alert("No valid SRT subtitle cues found.\nBrowse an .srt file or paste cues in the format:\n\n1\n00:00:00,000 --> 00:00:02,000\nYour caption text");
            updateSrtParseStatus();
            return false;
        }
        var words = parsed.words;
        if (chkSrtApplyDict.value) {
            words = applyDictToWords(words, "hinglish", ST.settings);
        }
        var keepCueLines = !ddSrtCueMode.selection || (ddSrtCueMode.selection.index === 0);
        var style = readCurrentStyle();
        var srtKey = buildSrtCacheKey(comp, spec, trimStr(srtTxt));
        txLog.text = "";
        setProgress(10);
        setStatus("Creating captions from SRT (" + parsed.cues + " cues)...", THEME.warn);
        try {
            var count = generateForTargets(comp, spec, words, style, srtKey, function (cur, tot) {
                setProgress(10 + Math.round((cur / tot) * 90));
            }, keepCueLines);
            ST.cachedWords = words;
            ST.cachedKey   = srtKey;
            ST.cachedPath  = "";
            setProgress(100);
            setStatus("Done! " + count + " layer(s) created from SRT.");
            txLog.text = "Created " + count + " layer(s) from SRT (" + parsed.cues + " cues, " + words.length + " words, " + style.name + ").";
            syncSrtSummary();
            return true;
        } catch (err) {
            setProgress(0);
            setStatus("SRT layer error: " + (err.message || String(err)), THEME.err);
            txLog.text = "SRT error: " + (err.message || String(err));
            alert("SRT generation error:\n" + (err.message || String(err)));
            return false;
        }
    }
    function exportSrtFromComp() {
        var comp = getSelectedComp();
        if (!comp) { alert("Select a composition first."); return false; }
        var cues = collectTimelineSrtCues(comp);
        if (cues.length === 0) {
            var style = readCurrentStyle();
            if (ST.sourceMode === "srt" && trimStr(etSrtContent.text)) {
                var specSrt = getSelectedTargetSpec();
                var parsedSrt = parseSrtContent(etSrtContent.text, getSrtAnchorShiftSec(comp, specSrt));
                if (parsedSrt.ok) {
                    var sWords = chkSrtApplyDict.value ? applyDictToWords(parsedSrt.words, "hinglish", ST.settings) : parsedSrt.words;
                    var sPrep = prepareWords(sWords, style.word);
                    var keepCue = !ddSrtCueMode.selection || (ddSrtCueMode.selection.index === 0);
                    var sLines = keepCue ? groupCueBlocks(sPrep) : groupLines(sPrep, style.line, (style.generationMode !== "hybrid") && (style.word.mode === "single_word"));
                    for (var si = 0; si < sLines.length; si++) {
                        cues.push({ start: sLines[si].start, end: sLines[si].end, text: formatCaptionWordsLayout(sLines[si].words).text });
                    }
                }
            }
            if (cues.length === 0) {
                var ctx = getActiveCacheContext();
                if (ctx && ctx.words && ctx.words.length > 0) {
                    var cPrep = prepareWords(ctx.words, style.word);
                    var cLines = groupLines(cPrep, style.line, (style.generationMode !== "hybrid") && (style.word.mode === "single_word"));
                    for (var ci = 0; ci < cLines.length; ci++) {
                        cues.push({ start: cLines[ci].start, end: cLines[ci].end, text: formatCaptionWordsLayout(cLines[ci].words).text });
                    }
                }
            }
        }
        if (cues.length === 0) {
            alert("No captions found to export.\nGenerate captions on the timeline (or load a cached transcript / SRT) first.");
            return false;
        }
        var srtBody = buildSrtStringFromCues(cues);
        if (!srtBody) {
            alert("Could not format SRT subtitles (no non-empty caption text).");
            return false;
        }
        var outFile = pickSrtSaveFile(sanitizeFileKey(comp.name, 40) + ".srt");
        if (!outFile) { return false; }
        try {
            var wrRes = writeUtf8SrtFile(outFile, srtBody);
            if (!wrRes.ok) {
                alert(wrRes.err);
                return false;
            }
            setProgress(100);
            setStatus("Exported " + cues.length + " SRT cue(s) -> " + outFile.name);
            txLog.text = "Exported " + cues.length + " SRT cue(s) to:\n" + outFile.fsName;
            return true;
        } catch (eWr) {
            alert("Failed to write SRT file:\n" + (eWr.message || String(eWr)));
            return false;
        }
    }
    // -------------------------------------------------------------------------
    //  EVENTS
    // -------------------------------------------------------------------------
    try {
        w.addEventListener("mouseover", function () {
            if (!ST.busy && app.project && app.project.numItems !== ST.lastProjectItems && (app.project.numItems > 0 || ST.comps.length > 0)) {
                syncProjectComps(false);
            }
        });
    } catch (e) {}
    btnSync.onClick = function () {
        syncProjectComps(true);
        setStatus(ST.comps.length > 0 ? "Synced active comp & layer." : "No composition found.", ST.comps.length > 0 ? THEME.ok : THEME.warn);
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
        var mListC = getMotionDropdownItems(ST.settings);
        var animObj = mListC[ddAnimStyle.selection ? ddAnimStyle.selection.index : 0] || ANIM_STYLES[0];
        if (animObj.id === "overshoot" && parseFloat(etPopScale.text) === 100) {
            etPopScale.text = "120";
        } else if (animObj.id === "steady") {
            etPopScale.text = "100";
        }
    };
    ddWordMode.onChange = function () { updateLineFieldStates(); };
    ddLang.onChange     = function () { updateSourceSummary(); };
    btnSafeGuide.onClick = function () {
        var comp = getSelectedComp();
        if (!comp) { alert("Select a composition first."); return; }
        var created = toggleSafeZoneGuide(comp);
        setStatus(created ? "Safe-Zone Guide added (non-rendering)." : "Safe-Zone Guide removed.");
    };
    btnHelp.onClick = function () {
        alert(
            "AutoCaption v" + VERSION + "\n" +
            "=============================\n\n" +
            "CAPTIONS TAB (2 Sources -> Style -> Generate SRT -> Apply)\n" +
            "1. Source: switch between [1. Layer / Speech] (pick Comp + Layer, Sync, Speech language & model) or [2. Import SRT] (Browse, Load, Clear, Sync or review/edit SRT).\n" +
            "2. Style: Template, word mode, motion, line limits, size, timing nudge and toggles.\n" +
            "3. Actions: click GENERATE SRT to transcribe audio into editable SRT (no layers added yet), optionally edit or Export SRT, then click APPLY TO COMP to build ACAP* layers. Re-style updates them in place; Clear removes them.\n\n" +
            "EDIT TEXT TAB\n" +
            "Select any timeline Text Layer -> Load -> edit text (Enter = new line) -> Apply & Regenerate.\n\n" +
            "SETTINGS TAB\n" +
            "Text & Color (fonts, Hindi font, karaoke/stroke colours, prompt, dictionary), Layout (size, gap, lines, position, sync, behaviour) and Engine (language, model, Single/Hybrid engine, pre-flight checks).\n\n" +
            "The status bar at the bottom shows progress, ETA and the result on every tab. Ctrl+Z undoes 1 caption block at a time; Clear removes all."
        );
    };
    btnSrtBrowse.onClick = function () {
        var picked = null;
        try { picked = File.openDialog("Select .srt subtitle file", "*.srt;*.SRT"); } catch (e) {}
        if (picked) { loadSrtFilePath(picked.fsName || String(picked)); }
    };
    btnSrtLoad.onClick = function () {
        if (!trimStr(etSrtPath.text)) { btnSrtBrowse.onClick(); return; }
        loadSrtFilePath(etSrtPath.text);
    };
    btnSrtClearText.onClick = function () {
        etSrtPath.text = "";
        etSrtContent.text = "";
        ST.stagedWords = null;
        ST.stagedKey = "";
        ST.stagedComp = null;
        ST.stagedSrtSnapshot = "";
        updateSrtParseStatus();
    };
    etSrtContent.onChange = function () { updateSrtParseStatus(); };
    // Debounce onChanging: re-parse the whole SRT at most once per typing pause
    // instead of on every keystroke (large SRTs made typing laggy).
    var srtParsePending = false;
    etSrtContent.onChanging = function () {
        if (srtParsePending) { return; }
        srtParsePending = true;
        try {
            var g = getAcGlobals();
            g.srtParseTick = function () {
                srtParsePending = false;
                try { updateSrtParseStatus(); } catch (eSp) {}
            };
            $.global.__AC_SrtParseTick = g.srtParseTick;
            app.scheduleTask("__AC_SrtParseTick()", 300, false);
        } catch (eSch) {
            srtParsePending = false;
            updateSrtParseStatus();
        }
    };
    ddSrtAnchor.onChange    = function () { updateSrtParseStatus(); };
    function parseSrtToCuesList(srtText) {
        var parsed = parseSrtContent(srtText, 0);
        if (!parsed || !parsed.ok) { return []; }
        var blocks = groupCueBlocks(parsed.words);
        var out = [];
        for (var i = 0; i < blocks.length; i++) {
            var b = blocks[i];
            var txt = trimStr(formatCaptionWordsLayout(b.words).text.replace(/\r\n|\r|\n/g, " ").replace(/\s+/g, " "));
            if (!txt) { continue; }
            out.push({ start: b.start, end: Math.max(b.start + 0.05, b.end), text: txt });
        }
        return out;
    }
    function openCueListEditorDialog() {
        var cues = parseSrtToCuesList(String(etSrtContent.text || ""));
        if (cues.length === 0) {
            alert("No valid SRT cues loaded yet.\nClick GENERATE SRT or Browse an .srt file first.");
            return;
        }
        var comp = getSelectedComp();
        var spec = getSelectedTargetSpec();
        var anchorShift = getSrtAnchorShiftSec(comp, spec);
        var dirty = false;

        var dlg = new Window("dialog", "Visual Cue List Editor", undefined, { resizeable: true });
        dlg.orientation   = "column";
        dlg.alignChildren = ["fill", "top"];
        dlg.spacing       = 7;
        dlg.margins       = 10;
        dlg.preferredSize = [520, 460];
        setBg(dlg, THEME.app);

        var cList = addCard(dlg, null, "CUES (SELECT TO JUMP PLAYHEAD & EDIT)");
        cList.alignment = ["fill", "fill"];
        var rowCueFilter = addRow(cList, "Search", 48);
        var etCueSearch = rowCueFilter.add("edittext", undefined, "");
        etCueSearch.alignment = ["fill", "center"];
        styleField(etCueSearch);
        var chkAutoJump = addChip(rowCueFilter, "Jump Playhead", true, "Move comp playhead (CTI) to the selected cue start time");
        var lblCueCount = rowCueFilter.add("statictext", undefined, cues.length + " cues");
        lblCueCount.preferredSize.width = 58;
        styleLabel(lblCueCount, THEME.dim, 8, false);

        var lbCues = cList.add("listbox", undefined, [], {
            numberOfColumns: 3,
            showHeaders: true,
            columnTitles: ["#", "Time", "Caption Text"],
            columnWidths: [34, 150, 290]
        });
        lbCues.alignment     = ["fill", "fill"];
        lbCues.preferredSize = [480, 195];

        var cEditCue = addCard(dlg, null, "SELECTED CUE");
        var rowCueTime = addRow(cEditCue, "Time", 44);
        var lblCStart = rowCueTime.add("statictext", undefined, "Start(s)");
        styleLabel(lblCStart, THEME.dim, 9, false);
        var etCStart = rowCueTime.add("edittext", undefined, "0.00");
        etCStart.preferredSize.width = 62;
        styleField(etCStart);
        var lblCEnd = rowCueTime.add("statictext", undefined, "End(s)");
        styleLabel(lblCEnd, THEME.dim, 9, false);
        var etCEnd = rowCueTime.add("edittext", undefined, "0.50");
        etCEnd.preferredSize.width = 62;
        styleField(etCEnd);
        var btnCueJump = rowCueTime.add("button", undefined, "Jump");
        btnCueJump.preferredSize = [52, 22];
        styleButton(btnCueJump, "secondary");
        btnCueJump.helpTip = "Move After Effects playhead (CTI) to this cue's start time";

        var rowCueTxt = addRow(cEditCue, "Text", 44);
        var etCText = rowCueTxt.add("edittext", undefined, "");
        etCText.alignment = ["fill", "center"];
        styleField(etCText);

        var rowCueOps = cEditCue.add("group");
        rowCueOps.orientation   = "row";
        rowCueOps.alignment     = ["fill", "top"];
        rowCueOps.alignChildren = ["left", "center"];
        rowCueOps.spacing       = 6;
        var btnCueUpdate = rowCueOps.add("button", undefined, "Update Cue");
        btnCueUpdate.preferredSize = [86, 24];
        styleButton(btnCueUpdate, "secondary");
        var btnCueSplit = rowCueOps.add("button", undefined, "Split");
        btnCueSplit.preferredSize = [56, 24];
        styleButton(btnCueSplit, "secondary");
        btnCueSplit.helpTip = "Split the selected cue into two cues at its word midpoint";
        var btnCueMerge = rowCueOps.add("button", undefined, "Merge Next");
        btnCueMerge.preferredSize = [84, 24];
        styleButton(btnCueMerge, "secondary");
        btnCueMerge.helpTip = "Merge the selected cue with the following cue";
        var btnCueDel = rowCueOps.add("button", undefined, "Delete");
        btnCueDel.preferredSize = [60, 24];
        styleButton(btnCueDel, "danger");

        var rowCueFoot = dlg.add("group");
        rowCueFoot.orientation   = "row";
        rowCueFoot.alignment     = ["fill", "bottom"];
        rowCueFoot.alignChildren = ["left", "center"];
        rowCueFoot.spacing       = 6;
        var btnCueSave = rowCueFoot.add("button", undefined, "Save Cues");
        btnCueSave.alignment            = ["fill", "center"];
        btnCueSave.preferredSize.height = 28;
        styleButton(btnCueSave, "primary");
        var btnCueExport = rowCueFoot.add("button", undefined, "Export SRT");
        btnCueExport.preferredSize = [82, 28];
        styleButton(btnCueExport, "ghost");
        var btnCueCancel = rowCueFoot.add("button", undefined, "Cancel");
        btnCueCancel.preferredSize = [64, 28];
        styleButton(btnCueCancel, "secondary");

        var lblCueStatus = dlg.add("statictext", undefined, comp ? ("Linked to comp: " + comp.name) : "No active comp (playhead jump unavailable).");
        styleLabel(lblCueStatus, THEME.dim, 8, false);

        var shownIndices = [];
        var selectedCueIdx = -1;

        function jumpCompToCue(cObj) {
            if (!cObj || !comp) { return; }
            try { comp.time = Math.max(0, Math.min(comp.duration, cObj.start + anchorShift)); } catch (e) {}
        }
        function rebuildCueList(keepIdx) {
            lbCues.removeAll();
            shownIndices = [];
            var q = trimStr(etCueSearch.text).toLowerCase();
            var selectRow = -1;
            for (var i = 0; i < cues.length; i++) {
                var c = cues[i];
                if (q && c.text.toLowerCase().indexOf(q) < 0) { continue; }
                var rowIdx = shownIndices.length;
                shownIndices.push(i);
                var it = lbCues.add("item", String(i + 1));
                var timeLabel = formatSrtTimestamp(c.start).substring(0, 12) + " - " + formatSrtTimestamp(c.end).substring(0, 12);
                try {
                    if (it.subItems && it.subItems.length >= 2) {
                        it.subItems[0].text = timeLabel;
                        it.subItems[1].text = c.text;
                    }
                } catch (eSub) {}
                if (i === keepIdx) { selectRow = rowIdx; }
            }
            lblCueCount.text = (shownIndices.length === cues.length) ? (cues.length + " cues") : (shownIndices.length + "/" + cues.length);
            if (selectRow < 0 && lbCues.items.length > 0) { selectRow = 0; }
            if (selectRow >= 0 && lbCues.items.length > selectRow) {
                try { lbCues.selection = lbCues.items[selectRow]; } catch (eSel) {}
                loadSelectedCueIntoFields(shownIndices[selectRow], false);
            } else {
                selectedCueIdx = -1;
                etCStart.text = ""; etCEnd.text = ""; etCText.text = "";
            }
        }
        function loadSelectedCueIntoFields(realIdx, allowJump) {
            if (realIdx < 0 || realIdx >= cues.length) { return; }
            selectedCueIdx = realIdx;
            var c = cues[realIdx];
            etCStart.text = c.start.toFixed(2);
            etCEnd.text   = c.end.toFixed(2);
            etCText.text  = c.text;
            setButtonEnabled(btnCueMerge, realIdx < cues.length - 1);
            if (allowJump && chkAutoJump.value) { jumpCompToCue(c); }
        }

        lbCues.onChange = function () {
            if (!lbCues.selection) { return; }
            var rIdx = lbCues.selection.index;
            if (rIdx >= 0 && rIdx < shownIndices.length) {
                loadSelectedCueIntoFields(shownIndices[rIdx], true);
            }
        };
        lbCues.onDoubleClick = function () {
            if (selectedCueIdx >= 0 && selectedCueIdx < cues.length) {
                jumpCompToCue(cues[selectedCueIdx]);
            }
        };
        etCueSearch.onChanging = etCueSearch.onChange = function () { rebuildCueList(selectedCueIdx); };
        btnCueJump.onClick = function () {
            if (selectedCueIdx >= 0 && selectedCueIdx < cues.length) {
                jumpCompToCue(cues[selectedCueIdx]);
                lblCueStatus.text = "Jumped playhead to " + (cues[selectedCueIdx].start + anchorShift).toFixed(2) + "s.";
                setFg(lblCueStatus, THEME.ok);
            }
        };
        btnCueUpdate.onClick = function () {
            if (selectedCueIdx < 0 || selectedCueIdx >= cues.length) { return; }
            var sVal = parseFloat(etCStart.text);
            var eVal = parseFloat(etCEnd.text);
            var tVal = trimStr(etCText.text);
            if (isNaN(sVal) || isNaN(eVal) || sVal < 0 || eVal <= sVal) {
                lblCueStatus.text = "Invalid time range (End must be greater than Start >= 0).";
                setFg(lblCueStatus, THEME.err);
                return;
            }
            if (!tVal) {
                lblCueStatus.text = "Cue text cannot be empty (use Delete to remove).";
                setFg(lblCueStatus, THEME.err);
                return;
            }
            var updatedObj = { start: sVal, end: eVal, text: tVal };
            cues[selectedCueIdx] = updatedObj;
            cues.sort(function (a, b) {
                if (Math.abs(a.start - b.start) > 0.0001) { return a.start - b.start; }
                return a.end - b.end;
            });
            var movedIdx = selectedCueIdx;
            for (var mi = 0; mi < cues.length; mi++) {
                if (cues[mi] === updatedObj) { movedIdx = mi; break; }
            }
            dirty = true;
            rebuildCueList(movedIdx);
            lblCueStatus.text = "Updated cue #" + (movedIdx + 1) + ".";
            setFg(lblCueStatus, THEME.ok);
        };
        btnCueSplit.onClick = function () {
            if (selectedCueIdx < 0 || selectedCueIdx >= cues.length) { return; }
            var c = cues[selectedCueIdx];
            var words = trimStr(c.text).split(/\s+/);
            if (words.length < 2) {
                lblCueStatus.text = "Need at least 2 words to split a cue.";
                setFg(lblCueStatus, THEME.warn);
                return;
            }
            var span = c.end - c.start;
            if (span < 0.12) {
                lblCueStatus.text = "Cue is too short to split (needs at least 0.12s).";
                setFg(lblCueStatus, THEME.warn);
                return;
            }
            var cut = Math.ceil(words.length / 2);
            var leftTxt  = words.slice(0, cut).join(" ");
            var rightTxt = words.slice(cut).join(" ");
            var totalChars = Math.max(1, leftTxt.length + rightTxt.length);
            var midT = c.start + span * (leftTxt.length / totalChars);
            midT = Math.max(c.start + 0.05, Math.min(c.end - 0.05, Math.round(midT * 1000) / 1000));
            cues.splice(selectedCueIdx, 1,
                { start: c.start, end: midT, text: leftTxt },
                { start: midT,    end: c.end, text: rightTxt }
            );
            dirty = true;
            rebuildCueList(selectedCueIdx);
            lblCueStatus.text = "Split cue into #" + (selectedCueIdx + 1) + " & #" + (selectedCueIdx + 2) + ".";
            setFg(lblCueStatus, THEME.ok);
        };
        btnCueMerge.onClick = function () {
            if (selectedCueIdx < 0 || selectedCueIdx >= cues.length - 1) { return; }
            var c1 = cues[selectedCueIdx];
            var c2 = cues[selectedCueIdx + 1];
            cues.splice(selectedCueIdx, 2, {
                start: c1.start,
                end:   Math.max(c1.start + 0.05, c2.end),
                text:  trimStr(c1.text + " " + c2.text)
            });
            dirty = true;
            rebuildCueList(selectedCueIdx);
            lblCueStatus.text = "Merged into cue #" + (selectedCueIdx + 1) + ".";
            setFg(lblCueStatus, THEME.ok);
        };
        btnCueDel.onClick = function () {
            if (selectedCueIdx < 0 || selectedCueIdx >= cues.length) { return; }
            var delNum = selectedCueIdx + 1;
            cues.splice(selectedCueIdx, 1);
            dirty = true;
            rebuildCueList(Math.max(0, selectedCueIdx - 1));
            lblCueStatus.text = "Deleted cue #" + delNum + ".";
            setFg(lblCueStatus, THEME.warn);
        };
        btnCueExport.onClick = function () {
            var body = buildSrtStringFromCues(cues);
            if (!body) { lblCueStatus.text = "Nothing to export."; setFg(lblCueStatus, THEME.err); return; }
            var outFile = pickSrtSaveFile((comp ? sanitizeFileKey(comp.name, 40) : "captions") + ".srt");
            if (!outFile) { return; }
            try {
                var wrRes = writeUtf8SrtFile(outFile, body);
                if (!wrRes.ok) {
                    lblCueStatus.text = wrRes.err;
                    setFg(lblCueStatus, THEME.err);
                    return;
                }
                lblCueStatus.text = "Exported " + cues.length + " cues to " + outFile.name + ".";
                setFg(lblCueStatus, THEME.ok);
            } catch (eWr) {
                lblCueStatus.text = "Export error: " + (eWr.message || String(eWr));
                setFg(lblCueStatus, THEME.err);
            }
        };
        btnCueSave.onClick = function () {
            if (dirty) {
                var newSrt = buildSrtStringFromCues(cues);
                etSrtContent.text = newSrt ? newSrt.replace(/\n/g, "\r\n") : "";
                ST.stagedWords = null;
                ST.stagedKey = "";
                ST.stagedComp = null;
                ST.stagedSrtSnapshot = "";
                updateSrtParseStatus();
                setStatus("Updated SRT cues (" + cues.length + "). Click APPLY TO COMP.");
            }
            dlg.close();
        };
        btnCueCancel.onClick = function () { dlg.close(); };
        dlg.onResizing = dlg.onResize = function () { try { this.layout.resize(); } catch (e) {} };

        rebuildCueList(0);
        dlg.center();
        dlg.show();
    }
    btnSrtSync.onClick = function () {
        syncProjectComps(true);
        syncSrtSummary();
        setStatus(ST.comps.length > 0 ? "Synced active comp & layer." : "No composition found.", ST.comps.length > 0 ? THEME.ok : THEME.warn);
    };
    btnSrtCueEditor.onClick = function () {
        openCueListEditorDialog();
    };
    btnDefSafePos.onClick = function () {
        etDefPosY.text = "0.78";
    };
    btnEditLoad.onClick  = function () { loadSelectedLayerIntoEditor(); };
    btnEditApply.onClick = function () { applyLayerEditorChanges(); };
    btnEditBack.onClick  = function () { switchScreen("captions"); };
    ddEditColor.onChange = function () {
        if (!ddEditColor.selection) { return; }
        var pCol = EDIT_COLOR_PRESETS[ddEditColor.selection.index];
        if (!pCol) { return; }
        if (ddEditColor.selection.index === 0) {
            ST.editColorDirty = false;
            var revertHex = (ST.editLayer && ST.editLayer.origHex) ? ST.editLayer.origHex : "#FFFFFF";
            etEditColorHex.text = revertHex;
            updateEditSwatchColor(revertHex);
        } else if (pCol.hex) {
            ST.editColorDirty = true;
            etEditColorHex.text = pCol.hex;
            updateEditSwatchColor(pCol.hex);
        }
    };
    etEditColorHex.onChange = function () {
        var norm = normalizeHexColor(etEditColorHex.text, (ST.editLayer && ST.editLayer.origHex) ? ST.editLayer.origHex : "#FFFFFF");
        etEditColorHex.text = norm;
        updateEditSwatchColor(norm);
        ST.editColorDirty = true;
        syncEditColorDropdownForHex(norm);
    };
    btnEditPickColor.onClick = function () {
        pickHexInto(etEditColorHex, function (hex) {
            ST.editColorDirty = true;
            updateEditSwatchColor(hex);
            syncEditColorDropdownForHex(hex);
        });
    };
    btnBackCaptions.onClick = function () { switchScreen("captions"); };
    btnBrowsePy.onClick = function () {
        var picked = null;
        try { picked = File.openDialog("Select python.exe", "*.exe"); } catch (e) {}
        if (picked) { etDefPyExe.text = picked.fsName || String(picked); }
    };
    btnAutoPy.onClick = function () {
        var found = autoDetectPythonExe();
        if (found) {
            etDefPyExe.text = found;
            lblSettingsStatus.text = "Detected Python: " + (new File(found)).fsName;
            setFg(lblSettingsStatus, THEME.ok);
        } else {
            lblSettingsStatus.text = "Could not auto-detect Python. Click '...' to browse.";
            setFg(lblSettingsStatus, THEME.err);
        }
    };
    btnBrowseScr.onClick = function () {
        var picked = null;
        try { picked = File.openDialog("Select transcribe.py", "*.py"); } catch (e) {}
        if (picked) { etDefTransPy.text = picked.fsName || String(picked); }
    };
    btnBrowseFfx.onClick = function () {
        var picked = null;
        try { picked = Folder.selectDialog("Select .ffx Presets Folder"); } catch (e) {}
        if (picked) { etDefFfxDir.text = picked.fsName || String(picked); }
    };
    btnRunPreflight.onClick = function () { refreshPreflightUI(true); };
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
    btnPickStroke.onClick   = function () { pickHexInto(etDefStrokeHex, null); };
    ddDefHindiFont.onChange = function () { updateHindiFontWarning(); };
    ddDefLang.onChange      = function () { updateHindiFontWarning(); };
    ddDefModel.onChange     = function () { refreshPreflightUI(false); };
    btnFfxScan.onClick = function () {
        refreshFfxDropdown();
        setStatus("Found " + ffxPresetEntries.length + " .ffx preset(s).", ffxPresetEntries.length > 0 ? THEME.ok : THEME.warn);
    };
    btnFfxFolder.onClick = function () {
        var fp = getActiveFfxFolder(ST.settings);
        var dir = new Folder(fp);
        if (!dir.exists) { try { dir.create(); } catch (e0) {} }
        try { dir.execute(); } catch (e1) { alert("Drop .ffx files into:\n" + fp); }
    };
    btnEditMotion.onClick = function () { openMotionEditorDialog(); };
    btnResetPalette.onClick = function () {
        paletteDraftHex = DEFAULT_PALETTE_HEX.slice();
        for (var rpi = 0; rpi < paletteSwatches.length; rpi++) {
            setBg(paletteSwatches[rpi], hexToRgbNorm(paletteDraftHex[rpi]));
            paletteSwatches[rpi].helpTip = "Palette Color " + (rpi + 1) + " (" + paletteDraftHex[rpi] + ") — click to change";
        }
    };
    btnManageDict.onClick = function () { openDictManagerDialog(); };
    btnQuickAddDict.onClick = function () {
        var wk = trimStr(etQuickWrong.text).toLowerCase();
        var rv = trimStr(etQuickRight.text);
        if (!wk || !rv) {
            lblSettingsStatus.text = "Enter both Wrong and Replacement words for Quick Fix.";
            setFg(lblSettingsStatus, THEME.err);
            return;
        }
        var dp = getActiveDictPath(ST.settings);
        var dict = loadHinglishDict(dp);
        var existed = Object.prototype.hasOwnProperty.call(dict.replacements, wk);
        dict.replacements[wk] = rv;
        var res = saveHinglishDict(dp, dict);
        if (res.ok) {
            etQuickWrong.text = "";
            etQuickRight.text = "";
            ST.cachedWords = null; ST.cachedKey = ""; ST.cachedPath = "";
            refreshDictSummary();
            lblSettingsStatus.text = (existed ? "Updated" : "Added") + " '" + wk + "' -> '" + rv + "' (" + res.count + " rules).";
            setFg(lblSettingsStatus, THEME.ok);
            setStatus("Dict rule saved: " + wk + " -> " + rv);
        } else {
            lblSettingsStatus.text = "Dictionary save error: " + res.err;
            setFg(lblSettingsStatus, THEME.err);
        }
    };
    btnOpenDict.onClick = function () {
        var dp = getActiveDictPath(ST.settings);
        var df = new File(dp);
        if (!df.exists) { alert("Dictionary file not found:\n" + dp); return; }
        try { df.execute(); } catch (e) { alert("Edit this file manually:\n" + dp); }
    };
    btnSaveSettings.onClick = function () {
        var defFontIdx   = ddDefFont.selection ? ddDefFont.selection.index : 0;
        var defFontPs    = (defFontIdx > 0 && ST.fonts[defFontIdx - 1]) ? ST.fonts[defFontIdx - 1].psName : "";
        var hindiFontIdx = ddDefHindiFont.selection ? ddDefHindiFont.selection.index : 0;
        var hindiFontPs  = (hindiFontIdx > 0 && ST.fonts[hindiFontIdx - 1]) ? ST.fonts[hindiFontIdx - 1].psName : "";
        var defSize      = parseFloat(etDefSize.text);    if (isNaN(defSize) || defSize <= 0)  { defSize = DEFAULT_SIZE; }
        var defPosY      = parseFloat(etDefPosY.text);    if (isNaN(defPosY) || defPosY < 0 || defPosY > 1) { defPosY = DEFAULT_POS_Y; }
        var wGap         = parseFloat(etDefWordGap.text); if (isNaN(wGap) || wGap < 0)         { wGap = DEFAULT_WORD_GAP; }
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
            resAwareScaling:   chkDefResScale.value,
            smoothTiming:      chkDefSmoothTiming.value,
            karaokeHex:        normalizeHexColor(etDefKaraokeHex.text, "#FFD700"),
            paletteHex:        paletteDraftHex.slice(),
            customMotions:     isArr(ST.settings.customMotions) ? ST.settings.customMotions.slice() : [],
            motionOverrides:   (ST.settings.motionOverrides && typeof ST.settings.motionOverrides === "object") ? ST.settings.motionOverrides : {},
            extraPrompt:       trimStr(etDefPrompt.text),
            pythonExe:         trimStr(etDefPyExe.text) || PYTHON_EXE,
            transcribePy:      trimStr(etDefTransPy.text) || TRANSCRIBE_PY,
            dictPath:          getActiveDictPath(ST.settings),
            ffxFolder:         trimStr(etDefFfxDir.text) || DEFAULT_FFX_DIR
        };
        syncPaletteFromSettings(ST.settings.paletteHex);
        ST.fontMemo = {};   // font defaults may have changed
        _rectFitCache = {}; // font/size defaults may have changed
        var ok = saveUserSettings(ST.settings);
        syncSettingsToSettingsUI();
        refreshFfxDropdown();
        selectDropdownByLangAndModel(ST.settings.defaultLang, ST.settings.defaultModel);
        applyTemplateToControls(ddTpl.selection ? ddTpl.selection.text : STYLE_KEYS[0]);
        updateLineFieldStates();
        updateSourceSummary();
        lblSettingsStatus.text = ok ? "Saved defaults! Applied to Captions tab." : "Applied in memory (could not write disk file).";
        setFg(lblSettingsStatus, ok ? THEME.ok : THEME.warn);
        setStatus(ok ? "Defaults saved." : "Defaults applied (not saved to disk).", ok ? THEME.ok : THEME.warn);
    };
    btnResetSettings.onClick = function () {
        if (!confirm("Reset all Settings defaults to factory values?\n(Your saved custom motions and motion overrides will be kept.)")) {
            return;
        }
        var keepMotions = isArr(ST.settings.customMotions) ? ST.settings.customMotions.slice() : [];
        var keepMotionOv = (ST.settings.motionOverrides && typeof ST.settings.motionOverrides === "object") ? ST.settings.motionOverrides : {};
        ST.settings = getDefaultUserSettings();
        ST.settings.customMotions = keepMotions;
        ST.settings.motionOverrides = keepMotionOv;
        syncPaletteFromSettings(ST.settings.paletteHex);
        ST.fontMemo = {};
        _rectFitCache = {};
        saveUserSettings(ST.settings);
        syncSettingsToSettingsUI();
        refreshFfxDropdown();
        refreshMotionDropdown();
        selectDropdownByLangAndModel(ST.settings.defaultLang, ST.settings.defaultModel);
        applyTemplateToControls(STYLE_KEYS[0]);
        lblSettingsStatus.text = "Reset to factory defaults (custom motions kept).";
        setFg(lblSettingsStatus, THEME.dim);
        setStatus("Settings reset to factory defaults.", THEME.warn);
    };
    btnCancel.onClick = function () {
        cancelActiveTranscription();
        setBusy(false);
        setProgress(0);
        setStatus("Cancelled (stopped Python).", THEME.warn);
    };
    btnClear.onClick = function () {
        var comp = getSelectedComp();
        if (!comp) { alert("Select a composition first."); return; }
        var removed = clearACAPLayers(comp, null, false);
        setStatus("Cleared " + removed + " caption layer(s).");
        setProgress(0);
    };
    btnExportSrt.onClick = function () {
        exportSrtFromComp();
    };
    btnRestyle.onClick = function () {
        var comp = getSelectedComp();
        if (!comp) { alert("Select a composition first."); return; }
        var style = readCurrentStyle();
        var updated = restyleExistingACAPLayers(comp, style);
        if (updated > 0) {
            setProgress(100);
            setStatus("Re-styled " + updated + " existing layer(s).");
            txLog.text = "Updated " + updated + " existing ACAP_* layer(s) in-place (" + style.name + "). Ctrl+Z to undo.";
            return;
        }
        if (ST.stagedWords || (ST.sourceMode === "srt" && trimStr(etSrtContent.text))) {
            applyCaptionsToComp();
            return;
        }
        var ctx = getActiveCacheContext();
        if (!ctx || !ctx.words) {
            alert("No existing ACAP_* caption layers or cached transcription found.\nClick GENERATE SRT first.");
            return;
        }
        if (ctx.spec.kind === "batch" && ctx.spec.layers.length === 0) {
            alert("Select 1 or more layers in the timeline for Batch mode.");
            return;
        }
        var count = generateForTargets(ctx.comp, ctx.spec, ctx.words, style, ctx.cacheKey, function (cur, tot) {
            setProgress(Math.round((cur / tot) * 100));
        });
        setProgress(100);
        setStatus("Re-styled " + count + " caption layer(s).");
        txLog.text = "Created " + count + " styled layers cleanly (" + style.name + "). Use Clear to remove all.";
    };
    btnApply.onClick = function () {
        applyCaptionsToComp();
    };
    btnGenerate.onClick = function () {
        if (ST.comps.length === 0) { syncProjectComps(true); }
        var ctx = getActiveCacheContext();
        if (!ctx) {
            alert("No composition selected.\nOpen your project and click Sync.");
            return;
        }
        if (ctx.spec.kind === "batch" && ctx.spec.layers.length === 0) {
            alert("Batch mode needs 1 or more layers selected in the Timeline.\nSelect your pre-comp/video layers and click Sync or Generate SRT.");
            return;
        }
        var style = readCurrentStyle();
        txLog.text = "";
        setProgress(4);
        if (chkCache.value && ctx.words) {
            ST.cachedWords = ctx.words; ST.cachedKey = ctx.cacheKey; ST.cachedPath = ctx.cachePath;
            stageGeneratedSrt(ctx.comp, ctx.spec, ctx.words, style, ctx.cacheKey, "cache");
            return;
        }
        var workDir = getWorkDir();
        setBusy(true);
        setStatus("Preparing audio...", THEME.warn);
        txLog.text = "Comp: " + ctx.comp.name + " | Mode: " + ctx.spec.kind + "\nLang: " + ctx.langObj.label;
        var audioSpec = resolveAudioJobInput(ctx.comp, ctx.spec, workDir);
        if (!audioSpec.ok) {
            setBusy(false); setProgress(0);
            setStatus("Audio error.", THEME.err);
            txLog.text = audioSpec.err;
            alert(audioSpec.err);
            return;
        }
        setProgress(10);
        setStatus("Generating SRT (" + ctx.langObj.code + ")...", THEME.warn);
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
            dict_path:     getActiveDictPath(ST.settings),
            extra_prompt:  ST.settings.extraPrompt || "",
            strip_punct:   false,
            settingsObj:   ST.settings
        }, {
            onProgress: function (pct, msg, etaStr) {
                setProgress(Math.min(92, Math.max(10, Math.round(10 + pct * 0.82))));
                setStatus(msg, THEME.warn, etaStr ? ("ETA " + etaStr) : "");
                pb.setHelpTip(msg);
            },
            onComplete: function (words, logTxt) {
                try {
                    ST.cachedWords = words; ST.cachedKey = ctx.cacheKey; ST.cachedPath = ctx.cachePath;
                    stageGeneratedSrt(ctx.comp, ctx.spec, words, style, ctx.cacheKey, ctx.langObj.label);
                } catch (err) {
                    setStatus("SRT stage error: " + err.message, THEME.err);
                    txLog.text = "SRT stage error: " + err.message;
                }
                setBusy(false);
            },
            onError: function (errMsg, logTxt) {
                setBusy(false); setProgress(0);
                setStatus("Failed: " + errMsg, THEME.err);
                txLog.text = errMsg + (logTxt ? ("\n" + logTxt.substring(Math.max(0, logTxt.length - 600))) : "");
            }
        });
    };
    // -------------------------------------------------------------------------
    //  INIT
    // -------------------------------------------------------------------------
    w.onResizing = w.onResize = function () { this.layout.resize(); };
    syncProjectComps(true);
    syncSettingsToSettingsUI();
    selectDropdownByLangAndModel(ST.settings.defaultLang, ST.settings.defaultModel);
    refreshMotionDropdown();
    applyTemplateToControls(STYLE_KEYS[0]);
    refreshFfxDropdown("");
    switchSourceMode("layer");
    switchSettingsPage("text");
    switchScreen("captions");
    setProgress(0);
    setStatus("Ready.");
    function scheduleBarProbe(delayMs) {
        try {
            var g = getAcGlobals();
            g.barProbe = function () {
                try {
                    if (!pb.isCustomDrawn()) { pb.useNativeFallback(); safeLayout(); }
                } catch (e) {}
            };
            $.global.__AC_BarProbe = g.barProbe;
            app.scheduleTask("__AC_BarProbe()", delayMs, false);
        } catch (e) {}
    }
    if (!isPanel) {
        w.center();
        w.show();
    } else {
        safeLayout();
    }
    scheduleBarProbe(700);
    scheduleBarProbe(2500);
    return w;
}
buildUI(thisObj);
}(this));
