"""Convert BanglaASR (a Hugging Face Whisper small fine-tune) to CTranslate2 int8 for faster-whisper.

Run once by modal_app.py's prepare_models (needs torch + transformers, which the service image does not have):
    python convert_bn.py /data/models/banglaasr-ct2

Why: on our synthetic test clips the transformers pipeline took about 4 seconds per second of audio on 4 CPU
threads; the converted model took about 1 second per second on 2 threads, with very similar transcripts.
"""
import sys

import ctranslate2
from transformers import WhisperForConditionalGeneration, WhisperProcessor

BN_MODEL_ID = "bangla-speech-processing/BanglaASR"
# The fine-tune keeps Whisper small's architecture but its config lacks the attention heads used for
# word timestamps, so borrow openai/whisper-small's.
WHISPER_SMALL_ALIGNMENT_HEADS = [[5, 3], [5, 9], [8, 0], [8, 4], [8, 7], [8, 8],
                                 [9, 0], [9, 7], [9, 9], [10, 5]]


def main(out_dir: str) -> None:
    tmp = "/tmp/banglaasr-hf"
    model = WhisperForConditionalGeneration.from_pretrained(BN_MODEL_ID)
    model.generation_config.alignment_heads = WHISPER_SMALL_ALIGNMENT_HEADS
    model.save_pretrained(tmp)
    WhisperProcessor.from_pretrained(BN_MODEL_ID).save_pretrained(tmp)
    ctranslate2.converters.TransformersConverter(
        tmp, copy_files=["tokenizer.json", "preprocessor_config.json"]
    ).convert(out_dir, quantization="int8", force=True)
    print("converted to", out_dir)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "/data/models/banglaasr-ct2")
