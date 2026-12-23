#!/usr/bin/env python3
"""
AutoCaption Transcription Engine
================================
Local Whisper AI (faster-whisper + CUDA/CPU fallback) with:
- Automatic Windows CUDA DLL resolution (nvidia-cublas-cu12 / nvidia-cuda-nvrtc-cu12)
- Offline-first model loading (uses cached HuggingFace models before touching network)
- PyAV audio decoding, trimming (--trim-start, --trim-duration), and timeline --offset
- Native Hinglish (Romanized Hindi), Hindi (Devanagari), and English output
- Live JSON progress reporting (--progress-file) for responsive UI panels

Output JSON schema (.words.json):
{
  "version": "2.0.0",
  "video": "...",
  "fps": 60.0,
  "language": "hi",
  "total_words": 42,
  "total_lines": 10,
  "lines": [...],
  "words": [{"word": "...", "start": 0.12, "end": 0.45, "confidence": 0.98, ...}]
}
"""

import argparse
import json
import os
import random
import re
import site
import sys
import sysconfig
import time
from pathlib import Path


def _register_cuda_dlls() -> None:
    """Register pip-installed NVIDIA CUDA DLL directories before loading ctranslate2."""
    if os.name != "nt":
        return

    roots = []
    for path_fn in (sysconfig.get_paths().get("purelib"), sysconfig.get_paths().get("platlib")):
        if path_fn:
            roots.append(Path(path_fn))
    for sp in site.getsitepackages():
        roots.append(Path(sp))

    candidate_bins = []
    seen = set()
    for root in roots:
        for rel in ("nvidia/cublas/bin", "nvidia/cuda_nvrtc/bin", "nvidia/cudnn/bin", "ctranslate2"):
            d = root / rel
            if d.is_dir():
                key = str(d.resolve())
                if key not in seen:
                    seen.add(key)
                    candidate_bins.append(key)

    for bin_dir in candidate_bins:
        try:
            os.add_dll_directory(bin_dir)
        except OSError:
            pass
    if candidate_bins:
        os.environ["PATH"] = os.pathsep.join(candidate_bins) + os.pathsep + os.environ.get("PATH", "")


_register_cuda_dlls()


# ─────────────────────────────────────────────────────────────
#  COLOUR PALETTE  (matches Shivam Creations YT reference)
# ─────────────────────────────────────────────────────────────
PALETTE_HEX = [
    "#FFD700",  # Yellow
    "#FFFFFF",  # White
    "#39FF14",  # Neon Green
    "#00FFFF",  # Cyan
    "#FF3333",  # Red
    "#FF00FF",  # Magenta
    "#FF8C00",  # Orange
]


def _hex_to_rgb_norm(hex_color: str) -> list:
    h = hex_color.lstrip("#")
    return [
        round(int(h[0:2], 16) / 255, 6),
        round(int(h[2:4], 16) / 255, 6),
        round(int(h[4:6], 16) / 255, 6),
    ]


PALETTE_RGB = [_hex_to_rgb_norm(h) for h in PALETTE_HEX]


# ─────────────────────────────────────────────────────────────
#  HINGLISH TRANSLITERATOR (Devanagari -> natural Hinglish)
# ─────────────────────────────────────────────────────────────
_VOWELS_INDEP = {
    "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo",
    "ऋ": "ri", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o", "ऍ": "e",
}

_MATRAS = {
    "ा": "aa", "ि": "i", "ी": "i", "ु": "u", "ू": "oo",
    "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
    "ॉ": "o", "ॅ": "e",
}

_CONSONANTS = {
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "ng",
    "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "ny",
    "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
    "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
    "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
    "य": "y", "र": "r", "ल": "l", "व": "v",
    "श": "sh", "ष": "sh", "स": "s", "ह": "h",
    "ड़": "d", "ढ़": "dh",
    # Nukta precomposed
    "क़": "q", "ख़": "kh", "ग़": "gh", "ज़": "z", "फ़": "f",
    "य़": "y", "ऱ": "r", "ल़": "l", "ळ": "l",
}

_NUKTA_BASE = {
    "क": "q", "ख": "kh", "ग": "gh", "ज": "z", "ड": "d", "ढ": "dh", "फ": "f",
}

_COMMON_HINGLISH = {
    "हम": "hum", "तुम": "tum", "मैं": "main", "मेरा": "mera", "मेरी": "meri",
    "मेरे": "mere", "तेरा": "tera", "तेरी": "teri", "तेरे": "tere",
    "तुम्हारा": "tumhara", "तुम्हारी": "tumhari", "तुम्हारे": "tumhare",
    "हमारा": "hamara", "हमारी": "hamari", "हमारे": "hamare",
    "आप": "aap", "आपका": "aapka", "आपकी": "aapki", "आपके": "aapke",
    "आपको": "aapko", "वह": "woh", "वो": "wo", "यह": "yeh", "ये": "ye",
    "हूँ": "hoon", "हूं": "hoon", "है": "hai", "हैं": "hain", "हो": "ho",
    "था": "tha", "थी": "thi", "थे": "the", "थीं": "thin",
    "नहीं": "nahi", "नही": "nahi", "ना": "na", "मत": "mat",
    "क्या": "kya", "क्यों": "kyon", "कैसे": "kaise", "कब": "kab",
    "कहाँ": "kahan", "कहां": "kahan", "यहाँ": "yahan", "यहां": "yahan",
    "वहाँ": "wahan", "वहां": "wahan", "जहाँ": "jahan", "जहां": "jahan",
    "को": "ko", "का": "ka", "की": "ki", "के": "ke", "से": "se", "में": "mein",
    "पे": "pe", "पर": "par", "और": "aur", "या": "ya", "तो": "toh", "भी": "bhi",
    "ही": "hi", "तक": "tak", "लिए": "liye", "साथ": "saath",
    "अगर": "agar", "मगर": "magar", "लेकिन": "lekin", "क्योंकि": "kyunki",
    "जब": "jab", "तब": "tab", "अब": "ab", "अभी": "abhi",
    "आज": "aaj", "कल": "kal", "बहुत": "bahut", "थोड़ा": "thoda",
    "अच्छा": "accha", "अच्छी": "acchi", "अच्छे": "acche",
    "भाई": "bhai", "बहन": "behen", "दोस्त": "dost", "जी": "ji",
    "रहा": "raha", "रही": "rahi", "रहे": "rahe", "गया": "gaya", "गई": "gayi",
    "गए": "gaye", "हुआ": "hua", "हुई": "hui", "हुए": "hue",
    "कर": "kar", "करो": "karo", "किया": "kiya", "होता": "hota",
    "होती": "hoti", "होते": "hote", "प्यार": "pyaar", "दिल": "dil",
    "जिंदगी": "zindagi", "ज़िंदगी": "zindagi", "दुनिया": "duniya",
    "बीवी": "biwi", "बीवियां": "biwiya", "बीवियाँ": "biwiya",
    "पति": "pati", "पत्नी": "patni", "रिश्ता": "rishta", "रिष्ता": "rishta",
    "साल": "saal", "सालों": "saalon", "बात": "baat", "बातें": "baatein",
    "सुनो": "suno", "देखो": "dekho", "बोलो": "bolo", "चलो": "chalo",
}

_DEV_DIGITS = str.maketrans("०१२३४५६७८९।", "0123456789.")


def _has_devanagari(text: str) -> bool:
    return any("\u0900" <= ch <= "\u097f" for ch in text)


def _transliterate_devanagari_word(word: str) -> str:
    """Convert a single Devanagari token into natural Romanized Hinglish."""
    word = word.translate(_DEV_DIGITS)
    m = re.match(r"^([^\u0900-\u097f]*)(.*?)([^\u0900-\u097f]*)$", word)
    if not m:
        return word
    prefix, core, suffix = m.groups()
    if not core:
        return prefix + suffix

    if core in _COMMON_HINGLISH:
        return prefix + _COMMON_HINGLISH[core] + suffix

    # Tokenize into phonological units: (type, base_str, explicit_vowel, has_virama, nasal)
    tokens = []
    i = 0
    n = len(core)
    while i < n:
        ch = core[i]
        # Independent vowel
        if ch in _VOWELS_INDEP:
            nasal = ""
            if i + 1 < n and core[i + 1] in ("ं", "ँ"):
                nasal = "n"
                i += 1
            tokens.append({"kind": "V", "text": _VOWELS_INDEP[ch], "nasal": nasal})
            i += 1
            continue

        # Consonant (possibly followed by nukta \u093c)
        if ch in _CONSONANTS or ch in _NUKTA_BASE:
            c_rom = _CONSONANTS.get(ch, ch)
            if i + 1 < n and core[i + 1] == "\u093c":
                c_rom = _NUKTA_BASE.get(ch, c_rom)
                i += 1
            has_virama = False
            vowel = None
            nasal = ""
            if i + 1 < n and core[i + 1] == "्":
                has_virama = True
                i += 1
            elif i + 1 < n and core[i + 1] in _MATRAS:
                vowel = _MATRAS[core[i + 1]]
                i += 1
            if i + 1 < n and core[i + 1] in ("ं", "ँ"):
                nasal = "n"
                i += 1
            elif i + 1 < n and core[i + 1] == "ः":
                nasal = "h"
                i += 1
            tokens.append({
                "kind": "C", "c": c_rom, "vowel": vowel,
                "virama": has_virama, "nasal": nasal,
            })
            i += 1
            continue

        # Standalone nasal/punctuation inside token
        if ch in ("ं", "ँ"):
            if tokens:
                tokens[-1]["nasal"] += "n"
            i += 1
            continue
        if ch == "\u200d":
            i += 1
            continue
        tokens.append({"kind": "RAW", "text": ch})
        i += 1

    # Assemble with Hindi schwa deletion
    out = []
    num_t = len(tokens)
    for idx, tk in enumerate(tokens):
        if tk["kind"] in ("V", "RAW"):
            t = tk["text"]
            # Trim final 'aa' of independent vowel unlikely; append nasal
            if tk["kind"] == "V":
                out.append(t + tk["nasal"])
            else:
                out.append(t)
            continue

        # Consonant token
        c = tk["c"]
        if tk["virama"]:
            out.append(c)
            continue

        if tk["vowel"] is not None:
            v = tk["vowel"]
            # Word-final ा sounds more natural as 'a' than 'aa' in Hinglish (hamara vs hamaraa)
            if v == "aa" and idx == num_t - 1 and not tk["nasal"]:
                v = "a"
            # Initial व + consonant sounds like 'w' at word start (wahan, wo, waqt)
            if idx == 0 and c == "v":
                c = "w"
            out.append(c + v + tk["nasal"])
            continue

        # Implicit schwa: apply Hindi schwa deletion rules
        if idx == 0 and c == "v":
            c = "w"

        keep_a = True
        if num_t > 1:
            if idx == num_t - 1 and not tk["nasal"]:
                # Drop trailing schwa on multi-unit word (unless preceded by virama cluster)
                prev = tokens[idx - 1]
                if not (prev["kind"] == "C" and prev.get("virama")):
                    keep_a = False
            elif 0 < idx < num_t - 1 and not tk["nasal"]:
                prev = tokens[idx - 1]
                nxt = tokens[idx + 1]
                prev_has_vowel = prev["kind"] == "V" or (
                    prev["kind"] == "C" and not prev.get("virama")
                )
                nxt_is_full_cv = (
                    nxt["kind"] == "C"
                    and (nxt["vowel"] is not None or idx + 1 < num_t - 1)
                    and not prev.get("virama")
                )
                if prev_has_vowel and nxt_is_full_cv and len(out) > 0:
                    keep_a = False

        out.append(c + ("a" if keep_a else "") + tk["nasal"])

    return prefix + "".join(out) + suffix


def devanagari_to_hinglish(text: str) -> str:
    if not _has_devanagari(text):
        return text
    parts = re.split(r"(\s+)", text)
    return "".join(
        _transliterate_devanagari_word(p) if (p and not p.isspace() and _has_devanagari(p)) else p
        for p in parts
    )


# ─────────────────────────────────────────────────────────────
#  PROGRESS + AUDIO HELPERS
# ─────────────────────────────────────────────────────────────
def write_progress(progress_file: str, pct: int, message: str, eta_sec=None) -> None:
    if not progress_file:
        return
    try:
        payload = {"pct": max(0, min(100, int(pct))), "msg": message}
        if eta_sec is not None:
            payload["eta_sec"] = max(0, int(round(float(eta_sec))))
        tmp = progress_file + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False)
        os.replace(tmp, progress_file)
    except Exception:
        pass


def _write_pid_file(pid_file: str) -> None:
    if not pid_file:
        return
    try:
        with open(pid_file, "w", encoding="ascii") as pf:
            pf.write(str(os.getpid()))
    except Exception:
        pass


def _remove_file_quiet(path: str) -> None:
    if not path:
        return
    try:
        if os.path.isfile(path):
            os.remove(path)
    except Exception:
        pass


def load_audio_segment(media_path: str, trim_start: float = 0.0, trim_duration: float = 0.0):
    """
    Decode audio from video/audio container into a 16kHz mono float32 NumPy array
    using PyAV. Supports exact --trim-start and --trim-duration clipping.
    """
    import av
    import numpy as np

    trim_start = max(0.0, float(trim_start or 0.0))
    trim_end = (trim_start + float(trim_duration)) if (trim_duration and trim_duration > 0) else None

    with av.open(media_path) as container:
        audio_stream = next((s for s in container.streams if s.type == "audio"), None)
        if audio_stream is None:
            raise RuntimeError(f"No audio track found in media: {media_path}")

        stream_fps = 60.0
        video_stream = next((s for s in container.streams if s.type == "video"), None)
        if video_stream and video_stream.average_rate:
            try:
                fps_val = float(video_stream.average_rate)
                if fps_val > 0:
                    stream_fps = fps_val
            except Exception:
                pass

        if trim_start > 1.0 and audio_stream.time_base:
            try:
                seek_target = max(0, int((trim_start - 0.5) / float(audio_stream.time_base)))
                container.seek(seek_target, stream=audio_stream, backward=True, any_frame=False)
            except Exception:
                pass

        resampler = av.AudioResampler(format="flt", layout="mono", rate=16000)
        chunks = []
        running_time = 0.0

        for packet in container.demux(audio_stream):
            for frame in packet.decode():
                if frame.pts is not None and frame.time_base:
                    frame_start = float(frame.pts * frame.time_base)
                else:
                    frame_start = running_time
                frame_dur = (frame.samples / float(frame.sample_rate or 48000)) if frame.samples else 0.0
                frame_end = frame_start + frame_dur
                running_time = frame_end

                if frame_end <= trim_start:
                    continue
                if trim_end is not None and frame_start >= trim_end:
                    break

                for out_frame in resampler.resample(frame):
                    arr = out_frame.to_ndarray().reshape(-1).astype(np.float32, copy=False)
                    # Sub-frame boundary trim
                    if frame_start < trim_start:
                        drop = int((trim_start - frame_start) * 16000)
                        if drop < len(arr):
                            arr = arr[drop:]
                        else:
                            arr = np.empty(0, dtype=np.float32)
                    if trim_end is not None and frame_end > trim_end and len(arr) > 0:
                        keep = int(max(0.0, trim_end - max(frame_start, trim_start)) * 16000)
                        arr = arr[:keep]
                    if len(arr) > 0:
                        chunks.append(arr.copy())
            else:
                continue
            break

        for out_frame in resampler.resample(None):
            arr = out_frame.to_ndarray().reshape(-1).astype(np.float32, copy=False)
            if len(arr) > 0:
                chunks.append(arr.copy())

    if not chunks:
        return np.empty(0, dtype=np.float32), stream_fps

    audio = np.concatenate(chunks)
    if trim_duration and trim_duration > 0:
        max_samples = int(trim_duration * 16000)
        if len(audio) > max_samples:
            audio = audio[:max_samples]
    return audio, stream_fps


# ─────────────────────────────────────────────────────────────
#  COLOUR + LINE GROUPING
# ─────────────────────────────────────────────────────────────
def assign_word_colors(words: list) -> list:
    last_idx = -1
    for word in words:
        available = [i for i in range(len(PALETTE_HEX)) if i != last_idx]
        idx = random.choice(available)
        word["color_hex"] = PALETTE_HEX[idx]
        word["color_rgb"] = PALETTE_RGB[idx]
        last_idx = idx
    return words


def group_into_lines(
    words: list,
    words_per_line: int = 5,
    pause_threshold: float = 0.4,
    tail_padding: float = 0.25,
) -> list:
    if not words:
        return []

    lines = []
    current = []
    for i, word in enumerate(words):
        gap = (word["start"] - words[i - 1]["end"]) if i > 0 else 0.0
        force_new = (len(current) >= words_per_line) or (current and gap > pause_threshold)
        if force_new and current:
            lines.append({
                "words": current,
                "lineStart": current[0]["start"],
                "lineEnd": current[-1]["end"] + tail_padding,
                "text": " ".join(w["word"] for w in current),
            })
            current = []
        current.append(word)

    if current:
        lines.append({
            "words": current,
            "lineStart": current[0]["start"],
            "lineEnd": current[-1]["end"] + tail_padding,
            "text": " ".join(w["word"] for w in current),
        })

    for i in range(len(lines) - 1):
        next_start = lines[i + 1]["lineStart"]
        if lines[i]["lineEnd"] > next_start:
            lines[i]["lineEnd"] = max(lines[i]["lineStart"] + 0.05, next_start - (1 / 60))

    return lines


def _load_hinglish_dict(dict_path: str = None) -> tuple:
    """Load initial_prompt hint and lowercase replacement mapping from JSON."""
    p = Path(dict_path) if dict_path else Path(__file__).with_name("hinglish_dict.json")
    if not p.is_file():
        return "", {}
    try:
        with open(p, "r", encoding="utf-8-sig") as f:
            data = json.load(f)
        prompt = str(data.get("initial_prompt", "") or "").strip()
        raw_rep = data.get("replacements", {}) or {}
        reps = {}
        for k, v in raw_rep.items():
            ks = str(k).strip().lower()
            vs = str(v).strip()
            if ks and vs:
                reps[ks] = vs
        return prompt, reps
    except Exception as e:
        print(f"[WARN] Could not parse dictionary {p}: {e}")
        return "", {}


def _apply_dict_word(word: str, replacements: dict, allow_latin_target: bool) -> str:
    if not replacements or not word:
        return word
    m = re.match(r"^([^\w\u0900-\u097f]*)(.*?)([^\w\u0900-\u097f]*)$", word)
    if not m:
        return word
    prefix, core, suffix = m.groups()
    if not core:
        return word
    hit = replacements.get(core.lower())
    if hit and (allow_latin_target or _has_devanagari(hit)):
        return prefix + hit + suffix
    return word


def strip_edge_punctuation(word: str) -> str:
    """Remove leading/trailing sentence punctuation while keeping internal apostrophes."""
    return re.sub(r"^[.,;:!?\"'«»()\[\]—–\-।॥]+|[.,;:!?\"'«»()\[\]—–\-।॥]+$", "", word).strip()


def _load_whisper_model(model_size: str, device: str, compute_type: str):
    """Try offline local cache first; download only if model isn't cached yet."""
    from faster_whisper import WhisperModel

    try:
        return WhisperModel(model_size, device=device, compute_type=compute_type, local_files_only=True)
    except Exception:
        print(f"[INFO] Model '{model_size}' not in local cache; checking HuggingFace Hub...")
        try:
            return WhisperModel(model_size, device=device, compute_type=compute_type, local_files_only=False)
        except Exception as net_err:
            raise RuntimeError(
                f"Whisper model '{model_size}' is not downloaded locally and could not be downloaded ({net_err}). "
                f"Connect to the internet once or select a cached model (tiny / medium)."
            ) from net_err


# ─────────────────────────────────────────────────────────────
#  MAIN TRANSCRIPTION
# ─────────────────────────────────────────────────────────────
def transcribe(
    video_path: str,
    model_size: str = "medium",
    language: str = "hinglish",
    words_per_line: int = 5,
    pause_threshold: float = 0.4,
    device: str = "cuda",
    compute_type: str = "float16",
    trim_start: float = 0.0,
    trim_duration: float = 0.0,
    offset: float = 0.0,
    output_path: str = None,
    progress_file: str = None,
    dict_path: str = None,
    extra_prompt: str = "",
    strip_punct: bool = False,
    pid_file: str = None,
    cancel_file: str = None,
) -> str:
    _write_pid_file(pid_file)
    try:
        return _transcribe_inner(
            video_path=video_path,
            model_size=model_size,
            language=language,
            words_per_line=words_per_line,
            pause_threshold=pause_threshold,
            device=device,
            compute_type=compute_type,
            trim_start=trim_start,
            trim_duration=trim_duration,
            offset=offset,
            output_path=output_path,
            progress_file=progress_file,
            dict_path=dict_path,
            extra_prompt=extra_prompt,
            strip_punct=strip_punct,
            cancel_file=cancel_file,
        )
    finally:
        _remove_file_quiet(pid_file)


def _transcribe_inner(
    video_path: str,
    model_size: str = "medium",
    language: str = "hinglish",
    words_per_line: int = 5,
    pause_threshold: float = 0.4,
    device: str = "cuda",
    compute_type: str = "float16",
    trim_start: float = 0.0,
    trim_duration: float = 0.0,
    offset: float = 0.0,
    output_path: str = None,
    progress_file: str = None,
    dict_path: str = None,
    extra_prompt: str = "",
    strip_punct: bool = False,
    cancel_file: str = None,
) -> str:
    if not os.path.isfile(video_path):
        write_progress(progress_file, 0, f"File not found: {video_path}")
        sys.exit(f"[ERROR] File not found: {video_path}")

    write_progress(progress_file, 5, "Decoding audio...")
    try:
        audio, fps = load_audio_segment(video_path, trim_start=trim_start, trim_duration=trim_duration)
    except Exception as e:
        write_progress(progress_file, 0, f"Audio decode failed: {e}")
        sys.exit(f"[ERROR] Audio decode failed: {e}")

    if len(audio) < 800:  # < 0.05s
        write_progress(progress_file, 0, "Selected audio range has no audio samples.")
        sys.exit("[ERROR] Audio segment is empty.")

    peak = float(abs(audio).max())
    if peak < 1e-5:
        write_progress(progress_file, 0, "Selected layer/comp audio is silent.")
        sys.exit("[ERROR] Selected audio track is silent (no speech to transcribe).")

    audio_dur = len(audio) / 16000.0
    print(f"[1/5] Audio ready            : {audio_dur:.2f}s (trim={trim_start:.2f}s, offset={offset:.2f}s)")

    try:
        import ctranslate2
        if device == "cuda" and ctranslate2.get_cuda_device_count() == 0:
            print("[INFO] No CUDA GPU detected, switching to CPU.")
            device, compute_type = "cpu", "int8"
    except Exception as e:
        write_progress(progress_file, 0, f"ctranslate2 error: {e}")
        sys.exit(f"[ERROR] Failed to import ctranslate2/faster-whisper: {e}")

    lang_mode = (language or "hi").strip().lower()
    is_hinglish = lang_mode in ("hinglish", "hi-latn", "roman")
    whisper_lang = None if lang_mode == "auto" else ("hi" if is_hinglish else lang_mode)

    dict_prompt, replacements = _load_hinglish_dict(dict_path)
    prompt_parts = []
    if dict_prompt and (whisper_lang == "en" or _has_devanagari(dict_prompt)):
        prompt_parts.append(dict_prompt)
    if extra_prompt and extra_prompt.strip():
        prompt_parts.append(extra_prompt.strip())
    merged_prompt = " ".join(prompt_parts).strip()

    def _run_model(dev: str, ctype: str):
        write_progress(progress_file, 15, f"Loading Whisper {model_size} ({dev})...")
        print(f"[2/5] Loading Whisper model  : {model_size} (device={dev}, compute_type={ctype})")
        model = _load_whisper_model(model_size, dev, ctype)

        write_progress(progress_file, 25, f"Transcribing ({lang_mode}) on {dev.upper()}...")
        print(f"[3/5] Transcribing           : {video_path} (lang={whisper_lang or 'auto'}, hinglish={is_hinglish})")
        transcribe_kwargs = {
            "language": whisper_lang,
            "word_timestamps": True,
            "vad_filter": True,
            "vad_parameters": {"min_silence_duration_ms": 300},
        }
        if merged_prompt:
            transcribe_kwargs["initial_prompt"] = merged_prompt

        segments, info = model.transcribe(audio, **transcribe_kwargs)
        extracted = []
        total_dur = max(0.1, float(getattr(info, "duration", audio_dur) or audio_dur))
        seg_t0 = time.monotonic()
        for seg in segments:
            if cancel_file and os.path.isfile(cancel_file):
                raise RuntimeError("Cancelled by user.")
            ratio = min(0.99, max(0.01, float(seg.end) / total_dur))
            elapsed = time.monotonic() - seg_t0
            eta_sec = (elapsed * (1.0 - ratio) / ratio) if (ratio >= 0.03 and elapsed >= 0.4) else None
            pct = 25 + int(min(65, ratio * 65))
            write_progress(progress_file, pct, f"Transcribing {seg.end:.1f}s / {total_dur:.1f}s...", eta_sec=eta_sec)
            if seg.words is None:
                continue
            for w in seg.words:
                clean = w.word.strip()
                if not clean:
                    continue
                if is_hinglish:
                    clean = _apply_dict_word(clean, replacements, allow_latin_target=True)
                    clean = devanagari_to_hinglish(clean)
                    clean = _apply_dict_word(clean, replacements, allow_latin_target=True)
                else:
                    clean = _apply_dict_word(clean, replacements, allow_latin_target=(lang_mode == "en"))
                if strip_punct:
                    clean = strip_edge_punctuation(clean)
                if not clean:
                    continue
                extracted.append({
                    "word": clean,
                    "start": round(float(w.start) + float(offset), 4),
                    "end": round(max(float(w.start) + 0.08, float(w.end)) + float(offset), 4),
                    "confidence": round(float(w.probability), 4),
                })
        return extracted, info

    try:
        words, info = _run_model(device, compute_type)
    except Exception as cuda_err:
        if cancel_file and os.path.isfile(cancel_file):
            write_progress(progress_file, 0, "Cancelled by user.")
            raise
        if device == "cuda":
            print(f"[WARN] CUDA execution failed ({cuda_err}); retrying on CPU (int8)...")
            write_progress(progress_file, 15, "CUDA unavailable, switching to CPU...")
            words, info = _run_model("cpu", "int8")
        else:
            write_progress(progress_file, 0, f"Transcription error: {cuda_err}")
            raise

    if not words:
        write_progress(progress_file, 0, "No speech words detected.")
        sys.exit("[ERROR] No speech words detected in the audio.")

    write_progress(progress_file, 92, f"Formatting {len(words)} words...")
    print(f"[4/5] Words detected         : {len(words)}")

    words = assign_word_colors(words)
    lines = group_into_lines(words, words_per_line, pause_threshold)

    if output_path is None:
        base = os.path.splitext(video_path)[0]
        output_path = f"{base}.{lang_mode}.words.json"

    output = {
        "_comment": "AutoCaption word-timestamp file",
        "version": "2.0.0",
        "video": os.path.basename(video_path),
        "fps": fps,
        "language": lang_mode,
        "detected_language": getattr(info, "language", whisper_lang or "unknown"),
        "total_words": len(words),
        "total_lines": len(lines),
        "style": {
            "palette_hex": PALETTE_HEX,
            "words_per_line": words_per_line,
            "pause_threshold": pause_threshold,
        },
        "lines": lines,
        "words": words,
    }

    tmp_output = output_path + ".tmp"
    with open(tmp_output, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)
    os.replace(tmp_output, output_path)

    write_progress(progress_file, 100, f"Ready: {len(words)} words")
    print(f"[5/5] JSON saved             : {output_path}")
    print(f"      Summary: {len(words)} words | {len(lines)} lines | {fps} fps")
    return output_path


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        prog="transcribe",
        description="AutoCaption - Local Whisper AI word-timestamp generator",
    )
    parser.add_argument("--job", default=None, help="JSON job config file (overrides CLI flags)")
    parser.add_argument("--input", default=None, help="Input media file (.mp4, .wav, .mov, etc.)")
    parser.add_argument("--model", default="medium", help="Whisper model size (tiny/base/small/medium/large-v3)")
    parser.add_argument("--lang", default="hinglish", help="Language: hinglish, hi, en, auto")
    parser.add_argument("--device", default="cuda", help="Device: cuda or cpu")
    parser.add_argument("--compute", default="float16", help="Compute type: float16, int8")
    parser.add_argument("--wpl", default=5, type=int, help="Words per line")
    parser.add_argument("--pause", default=0.4, type=float, help="Silence gap (s) to split lines")
    parser.add_argument("--trim-start", default=0.0, type=float, help="Audio start time in media (seconds)")
    parser.add_argument("--trim-duration", default=0.0, type=float, help="Duration to transcribe (seconds, 0=full)")
    parser.add_argument("--offset", default=0.0, type=float, help="Timeline offset added to output timestamps (seconds)")
    parser.add_argument("--output", default=None, help="Output JSON path")
    parser.add_argument("--progress-file", default=None, help="Optional live JSON progress output path")
    parser.add_argument("--dict", dest="dict_path", default=None, help="Path to Hinglish dictionary JSON")
    parser.add_argument("--extra-prompt", default="", help="Additional initial_prompt keywords for Whisper")
    parser.add_argument("--strip-punct", action="store_true", help="Strip leading/trailing punctuation")
    parser.add_argument("--pid-file", default=None, help="Write active Python PID here while running")
    parser.add_argument("--cancel-file", default=None, help="Stop cleanly if this file appears")
    parser.add_argument("--check", action="store_true", help="Print pre-flight CUDA device count and exit")

    args = parser.parse_args()

    if args.check:
        try:
            import ctranslate2
            cnt = ctranslate2.get_cuda_device_count()
            print(f"CUDA_DEVICES:{cnt}")
            sys.exit(0)
        except Exception as exc:
            print(f"CUDA_ERROR:{exc}")
            sys.exit(1)

    if args.job:
        with open(args.job, "r", encoding="utf-8-sig") as jf:
            job = json.load(jf)
        args.input = job.get("input", args.input)
        args.model = job.get("model", args.model)
        args.lang = job.get("lang", args.lang)
        args.device = job.get("device", args.device)
        args.compute = job.get("compute", args.compute)
        args.wpl = int(job.get("wpl", args.wpl))
        args.pause = float(job.get("pause", args.pause))
        args.trim_start = float(job.get("trim_start", args.trim_start))
        args.trim_duration = float(job.get("trim_duration", args.trim_duration))
        args.offset = float(job.get("offset", args.offset))
        args.output = job.get("output", args.output)
        args.progress_file = job.get("progress_file", args.progress_file)
        args.dict_path = job.get("dict_path", args.dict_path)
        args.extra_prompt = job.get("extra_prompt", args.extra_prompt)
        args.pid_file = job.get("pid_file", args.pid_file)
        args.cancel_file = job.get("cancel_file", args.cancel_file)
        if "strip_punct" in job:
            args.strip_punct = bool(job["strip_punct"])

    if not args.input:
        parser.error("--input or --job with 'input' is required")

    transcribe(
        video_path=args.input,
        model_size=args.model,
        language=args.lang,
        words_per_line=args.wpl,
        pause_threshold=args.pause,
        device=args.device,
        compute_type=args.compute,
        trim_start=args.trim_start,
        trim_duration=args.trim_duration,
        offset=args.offset,
        output_path=args.output,
        progress_file=args.progress_file,
        dict_path=args.dict_path,
        extra_prompt=args.extra_prompt,
        strip_punct=args.strip_punct,
        pid_file=args.pid_file,
        cancel_file=args.cancel_file,
    )
