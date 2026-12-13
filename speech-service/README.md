---
title: PrepNest STT
emoji: 🎙️
colorFrom: indigo
colorTo: green
sdk: docker
app_port: 7860
pinned: false
license: mit
short_description: Speech-to-text (EN + Bangla) and interviewer voice
---

# PrepNest speech service (Member 3)

Speech-to-text with word timestamps for interview answers, plus the interviewer voice. It runs on a free
Hugging Face Space (CPU Basic) so the main backend on Render stays light: Render only sends the audio over
HTTP (`backend/app/services/speech.py`) and never installs torch or Whisper.

| Language | Model | Notes |
|---|---|---|
| English | faster-whisper `small`, int8 | filler-friendly prompt so "um" and "uh" are kept |
| Bangla | [BanglaASR](https://huggingface.co/bangla-speech-processing/BanglaASR) (Whisper small fine-tune) | caught 18/20 tech terms on our test clips; word timestamps use Whisper small's alignment heads |
| Voice | Microsoft Edge neural TTS (`edge-tts`) | `en-US-GuyNeural`, `bn-BD-NabanitaNeural`; cached on disk per question |

## Endpoints

```
GET  /health
POST /transcribe   multipart: audio (webm/ogg/wav/mp3/m4a, up to 10 MB), language = en | bn
GET  /tts?text=...&lang=en|bn    -> audio/mpeg
```

`/transcribe` returns

```json
{"text": "Um I would use a list", "words": [{"word": "Um", "start": 0.0, "end": 0.4}],
 "duration": 6.2, "language": "en",
 "quality": {"speech_ratio": 0.71, "noisy": false, "dropped_segments": 0}, "seconds": 3.1}
```

Silent clips (muted microphone, nothing said) come back with no words without running the model.
Whisper's usual "Thank you." on silence and repeated-word loops on noise are removed.

## Deploy

Space: `borna007/prepnest-stt`, URL `https://borna007-prepnest-stt.hf.space`. Push this folder with
`speech-service/deploy_space.ipynb` (Colab, asks for a Hugging Face Write token in a password box), or with
`huggingface-cli upload borna007/prepnest-stt speech-service . --repo-type space`.
Then set `STT_URL=https://borna007-prepnest-stt.hf.space` on Render.

Free Spaces sleep after 48 hours without traffic. The backend pings `/health` when an interview starts so the
Space is awake by the first answer; until it is, answers fall back to the stub transcript.

## Test locally (cloud machine, not a laptop)

```
pip install torch --index-url https://download.pytorch.org/whl/cpu && pip install -r requirements.txt pytest httpx
pytest -q                          # fast tests, no models
uvicorn app:app --port 7860        # first start downloads about 1 GB of models
```
