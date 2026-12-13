# PrepNest speech service (Member 3)

Speech-to-text with word timestamps for interview answers, plus the interviewer voice. It runs on
[Modal](https://modal.com) (CPU only, paid from the Starter plan's monthly credit) so the main backend on Render
stays light: Render only sends the audio over HTTP (`backend/app/services/stt.py`) and never installs torch or Whisper.

| Language | Model | Notes |
|---|---|---|
| English | faster-whisper `small`, int8 | filler-friendly prompt so "um" and "uh" are kept |
| Bangla | [BanglaASR](https://huggingface.co/bangla-speech-processing/BanglaASR) (Whisper small fine-tune), converted to CTranslate2 int8 by `convert_bn.py` | word timestamps use Whisper small's alignment heads |
| Voice | Microsoft Edge neural TTS (`edge-tts`) | `en-US-GuyNeural`, `bn-BD-NabanitaNeural`; each question's MP3 is cached |

## Files

| File | What it is |
|---|---|
| `server.py` | the FastAPI app: `/health`, `/transcribe`, `/tts` |
| `stt.py` | decoding (ffmpeg), silence and noise checks, both models |
| `tts.py`, `tts_check.py` | Edge TTS and a manual listening check |
| `convert_bn.py` | BanglaASR to CTranslate2 (needs torch, run once on Modal) |
| `modal_app.py` | Modal deployment: images, the Volume `prepnest-speech` (models + TTS cache), CPU and scaling |
| `deploy_modal.ipynb` | Colab notebook: asks for the Modal token, deploys, tests your recordings, prints `STT_URL` |

## Endpoints

```
GET  /health
POST /transcribe   multipart: audio (webm/ogg/wav/mp3/m4a, up to 10 MB), language = en | bn
GET  /tts?text=...&lang=en|bn    -> audio/mpeg
```

`/transcribe` returns

```json
{"text": "Um I would use a list", "words": [{"word": "Um", "start": 0.0, "end": 0.4}],
 "duration": 6.2, "language": "en", "silences": [[1.3, 4.0]],
 "quality": {"speech_ratio": 0.71, "noisy": false, "dropped_segments": 0}, "seconds": 3.1}
```

`silences` are quiet stretches of 0.3 s or more measured from the audio; the backend counts pauses over 2 s from
them, because Whisper often stretches the word before a pause over the gap. Silent clips (muted microphone,
nothing said) come back with no words without running the model; constant background noise sets `quality.noisy`.
Whisper's usual "Thank you." on silence and repeated-word loops on noise are removed.

If the Modal secret `prepnest-stt` holds a non-empty `STT_TOKEN`, `/transcribe` needs
`Authorization: Bearer <STT_TOKEN>`; set the same value as `STT_TOKEN` on Render. `/tts` stays open so an
`<audio>` tag can play it.

## Deploy

Open `deploy_modal.ipynb` in Colab and run all. It asks for a Modal token id and secret (Modal → Settings →
API Tokens) in password boxes, then runs:

```
modal secret create prepnest-stt STT_TOKEN=<random> --force
modal run modal_app.py::prepare_models    # once: Whisper small + BanglaASR into the Volume
modal deploy modal_app.py                 # URL: https://<workspace>--prepnest-stt.modal.run
```

and tests the URL with your Bangla and English recordings. Put the printed `STT_URL` (and `STT_TOKEN`) on Render.

## Cost and speed

Modal bills per second while a container runs (pricing page, Dec 13 2026: $0.0000131 per physical core-second,
$0.00000222 per GiB-second, Starter includes $30 of credit a month). The service asks for 2 cores and 4 GiB, so
a running container costs about $0.126 an hour. It scales to zero 5 minutes after the last request, so a
20-minute interview keeps it up about 25 minutes (about $0.05). The notebook prints the measured cold start and
per-answer latency.

Measured on Modal on Dec 13 (Borna's recordings, round trip from Colab): English 0.24 s per second of audio;
Bangla 1.15 to 1.9 s per second for three clips and 7.4 s per second for one (bn4: Whisper's temperature fallback
re-decoding, now capped at two tries; to be re-measured). Cold start about 8 s.

One clip is transcribed at a time per container, at most 2 containers. Requests over 150 s get a 303 redirect
from Modal; the backend follows it and gives up after `STT_TIMEOUT_SEC` (240 s), then uses the stub transcript.

## Test locally (cloud machine, not a laptop)

```
pip install fastapi python-multipart faster-whisper numpy edge-tts pytest httpx
pytest -q                          # fast tests, no models
```
