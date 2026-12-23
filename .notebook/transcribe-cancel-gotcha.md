# Transcribe Engine Gotchas
> Python worker edge cases in `tools/transcribe.py`

Entry: `tools/transcribe.py:transcribe()` (L548) -> `_transcribe_inner()` (L591)

Cancel-on-CUDA fallback bug:
- `_run_model()` (L674-675) raises `RuntimeError("Cancelled by user.")`
- `_transcribe_inner()` (L705-714) catches `Exception` and retries on CPU (`int8`) whenever `device == "cuda"` — cancelling a GPU run starts a CPU run instead of exiting

Dictionary handling:
- `_transcribe_inner()` (L692) calls `_apply_dict_word(..., allow_latin_target=False)` for all non-hinglish modes, ignoring Latin replacements even for `en`
- Same rule in JSX `applyDictToWords()` (L781)

Non-atomic output write:
- `write_progress()` (L318-321) writes `.tmp` + `os.replace()`
- `_transcribe_inner()` (L748-749) writes `output_path` directly without temp + replace

Unused dependencies (`tools/requirements.txt`):
- `opencv-python==4.10.0.84` (L9) and `requests>=2.31.0` (L7) — 0 imports/usages in `tools/transcribe.py`

Status: Cancel fallback, English dict (`lang_mode == "en"`), and atomic `output_path` write **fixed** on 2026-12-23. Unused deps in `tools/requirements.txt` remain open.

Updated: 2026-12-23
