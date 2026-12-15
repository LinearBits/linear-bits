# Historical voice model notices

The current service provides a compatibility API and a development stub.
The OpenVoice runtime and weight downloader have been retired. The record
below describes the former implementation. Its five license notices remain
in the wheel alongside this document for recipients of earlier versions.

## Archived OpenVoice implementation

LinearBits uses the English OpenVoice base speaker and tone-color converter as
local machine-learning components. The integration performs VITS speech
synthesis followed by tone-color conversion. A small local adapter uses the
Gruut English dictionary and CRF grapheme-to-phoneme assets to replace
OpenVoice's default English cleaner. The runtime does not use MeloTTS, BERT,
Whisper, an LLM, or a hosted inference API. Model downloads occur only during
the explicit bootstrap step; voice samples and inference remain local.

### Provenance

- Source: [`myshell-ai/OpenVoice`](https://github.com/myshell-ai/OpenVoice)
- Pinned source commit:
  [`74a1d147b17a8c3092dd5430504bd83ef6c7eb23`](https://github.com/myshell-ai/OpenVoice/tree/74a1d147b17a8c3092dd5430504bd83ef6c7eb23)
- Model repository:
  [`myshell-ai/OpenVoice`](https://huggingface.co/myshell-ai/OpenVoice)
- Pinned model revision:
  [`c70fc8b939bd1d8213994ff7c88e32be39708271`](https://huggingface.co/myshell-ai/OpenVoice/tree/c70fc8b939bd1d8213994ff7c88e32be39708271)
- License: MIT; upstream permits commercial and research use. The verbatim
  license is retained at
  [`licenses/OpenVoice-MIT.txt`](licenses/OpenVoice-MIT.txt).
- English phonemizer assets:
  [`gruut-lang-en==2.0.1`](https://pypi.org/project/gruut-lang-en/2.0.1/),
  published from the MIT-licensed
  [`rhasspy/gruut`](https://github.com/rhasspy/gruut) repository. The local
  adapter uses `python-crfsuite` (MIT) for unknown words and `inflect` (MIT)
  for numbers. The Gruut license is retained at
  [`licenses/Gruut-MIT.txt`](licenses/Gruut-MIT.txt). The `gruut` runtime
  package and its LGPL `num2words` dependency are not installed.
- Dictionary provenance caveat: Gruut documents its packaged pronunciation
  lexicons as being built from the open-source
  [`Kyubyong/pron_dictionaries`](https://github.com/Kyubyong/pron_dictionaries)
  collection, which identifies
  [CMUdict](https://github.com/cmusphinx/cmudict) as its English source.
  `gruut-lang-en` does not record the exact CMUdict input revision used to
  produce its binary dictionary and G2P model, so that part of the data lineage
  cannot be reconstructed exactly. LinearBits conservatively retains the
  CMUdict redistribution notice at
  [`licenses/CMUdict-BSD.txt`](licenses/CMUdict-BSD.txt).

The English package data is also bound to exact bytes at runtime:

| Installed `gruut_lang_en` path | SHA-256 |
|---|---|
| `lexicon.db` | `f736287913499c93b493b42963b66f74d59e0c083d9bc6d914c1096bc27658fc` |
| `g2p/model.crf` | `7942e8f8968b1bd5b322fd58d78b947f5fd305c9d4aeb6a8be1d0ea96227bbad` |

### Runtime library licenses

The locked OpenVoice extra includes these material audio libraries:

- `librosa==0.11.0` depends on `soxr==1.1.0`. Python-SoXR and libsoxr are
  licensed under LGPL-2.1-or-later. Its notice is retained at
  [`licenses/SoXR-NOTICE.txt`](licenses/SoXR-NOTICE.txt).
- `soundfile==0.13.1` is BSD-3-Clause, but its binary wheels bundle
  `libsndfile==1.2.2`, which is LGPL-2.1-or-later. Its notice and corresponding
  source link are retained at
  [`licenses/libsndfile-NOTICE.txt`](licenses/libsndfile-NOTICE.txt).

The LGPL components permit commercial use, but distributing binaries requires
preserving their notices and license terms, making the applicable corresponding
library source available, and preserving the recipient's ability to replace or
relink the LGPL library. A final application or container distributor must
retain the license files already shipped by the dependency wheels and review
its exact linking and distribution method. All notices listed in this document
are embedded under `linearml_voice/licenses/` in the built service wheel.
