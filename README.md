# ANTASHri

**Music that reads the room**
[Try the live demo](https://smfatima3.github.io/Antashri-system/) · [Read the paper](https://openreview.net/pdf?id=82CXDxaUp1) · [Future work](#future-work)

![Aurora above a moonlit mountain lake](docs/night.png)

ANTASHri uses the listener’s words, surroundings and listening goal to suggest music or leave space for quiet. It separates the feeling someone describes from the sound they want next. A person who feels tense can ask to wind down, focus, lift their mood or match it.

This is a runnable follow-up to Maryam Fatima’s *LLM-Enhanced Contextual Music Triggering with Explainable AI*, presented at the LLM4MA workshop at ISMIR 2025. The [original prototype](https://github.com/anonymous-gihub99/Antash-system) is preserved separately. This release replaces the synthetic-title playback search with six original Web Audio instrumentals and an optional local recording. It does not reproduce the paper’s evaluation or establish a therapeutic benefit.

## Try a session

1. Open the [listening room](https://smfatima3.github.io/Antashri-system/#listen) and try “My mind is racing.” Pick **Wind down** and **Find my music**.
2. Change the goal to **Match my mood** and compare the scores. Choose another feeling manually if the interpretation is wrong.
3. Press play. The player fades in and stops after three minutes. You can choose another track, give feedback or press **Stop & stay quiet** at any point.
4. To test automatic starts, reset and opt in. Send “I’m anxious” followed by “I'm overwhelmed.” A duplicate submission does not count. Try “I’m in a meeting” or “No music please” to test abstention.

In **Try a track from your device**, choose a supported MP3 or WAV under 16 MB with at least five seconds of audio. The browser analyzes up to 45 seconds from the middle of the first channel, using amplitude attacks, a pulse autocorrelation and a first-difference brightness proxy. Pulse estimates may be missing or off by a factor of two. Energy and brightness are approximate and are not emotional labels. Imported music always requires manual play. Reset removes the track from the session.

## Run locally

The static site in `docs/` needs no build, keys or server for basic playback. For the full interface, use a modern browser and Python 3.10 or later. Standard 64-bit Windows CPython 3.13 is the tested configuration for all optional features.

```sh
git clone https://github.com/smfatima3/Antashri-system.git
cd Antashri-system
python antashiri_main.py run
```

On Windows you can also double-click **Start ANTASHri.cmd**. The server binds only to [127.0.0.1:8765](http://127.0.0.1:8765/). Use `--no-browser` to suppress automatic opening or `--port 8766` to choose another port. Stop with Ctrl+C.

### Optional models

Stop the server, run the installer for each feature you want, then restart. Each installer downloads public files into an ignored runtime folder inside this checkout. No key or global package installation is required. For Python commands on Windows, `py -3.13` can replace `python`.

| Feature | Command | Processing |
| --- | --- | --- |
| Dictation | `python install_speech.py` | Whisper tiny.en INT8 via sherpa-onnx. Requires Windows x64 CPython 3.13. About 125 MB to download. |
| Text retrieval | `python install_semantic.py` | MiniLM matches a check-in with six English track descriptions. Requires pip, compatible CPU wheels and AVX2 for the supplied model. |
| Contextual reading | `python antashiri_main.py run --mistral` | Optional [Ollama](https://ollama.com/library/mistral) running locally with `ollama pull mistral` completed separately. Sends text and up to four earlier labels to the local model only. |

**Speak** appears after the speech installer succeeds. Record up to 15 seconds, press Done, review the transcript and submit. **Check room** samples three seconds of microphone level locally. It stops playback and disarms automatic starts to avoid feedback. The meter uses a median RMS threshold of −35 dBFS. It is uncalibrated, depends on microphone gain and cannot identify a room, people or conversations. A shared-space selection takes precedence. You can decline microphone access and use manual controls.

MiniLM and Whisper run on the CPU after installation. Mistral is optional. The adapter requires a cue copied from the text, abstains on conflicting non-neutral labels and falls back to rules if unavailable. The browser demo uses the English rules alone. They can miss sarcasm, indirect language and switches between speakers. Check the interface for the active mode.

## How a choice is made

- **Evidence.** English phrase rules consider negation, recent contrasts, quoted speech and speaker references. Rule strength is heuristic. An explicit correction wins over inferred mood. The browser rules are synchronized with the Python source.
- **Timing.** The policy waits for two consecutive, distinct, non-neutral check-ins with the same interpretation before automatic playback. It also requires opt-in, a 30-second cooldown, no active track and a non-shared space. A clear stop request takes precedence. Manual previews are available even when no track is recommended.
- **Ranking.** The score sums 0.50 × energy fit, 0.30 × brightness fit and 0.20 × setting fit. Optional MiniLM cosine contributes 0.16 × similarity for built-in tracks. A positive or negative response adds or subtracts 0.13 per track, using its latest rating. A matching instrument adds 0.22, or an explicit title request adds 2 instead. The catalog uses composer annotations. A personal recording uses measured proxies. These choices are hypotheses. They differ from the paper’s equation.
- **Explanation.** Expand **See the ranking** to compare each track’s actual additive contributions. The scores are neither calibrated probabilities nor LIME attributions.

The app keeps session labels, feedback and an optional recording in tab memory. Reset or reload to clear them. No analytics, automatic cloud inference, or server-side session database is included. The public page loads its files from GitHub Pages. Typed check-ins and imported tracks stay in the tab there. Local mode passes submitted text and opt-in speech to the loopback server. Avoid recording other people without permission.

## Tests

Use Python and Node.js 20 or newer. No live service is required for the policy tests.

```sh
python -m unittest discover -s tests -v
python scripts/sync_detector.py --check
node --test tests/music.test.js tests/policy.test.js tests/library.test.js
```

The Python suite skips real MiniLM inference unless installed. The Mistral adapter uses a mocked response in tests. The JavaScript suite checks play/hold decisions, musical scheduling, score changes and signal measurements. These are engineering checks, not listener-study results. After changing phrases in `models/emotion_detector.py`, run `python scripts/sync_detector.py`.

## Future work

1. **Listener comfort and timing.** Compare gentler music, matching music, listener-selected music and silence in a counterbalanced, consented study. Measure within-listener changes in reported ease and unwanted interruptions. Do not infer benefit from playback frequency.
2. **Surroundings and conversation.** Study pauses, prosody and acoustic context with diverse everyday settings, multilingual speech and code-switching. Test abstention during conversation and uncertainty.
3. **Musical understanding.** Evaluate licensed recordings, richer audio embeddings and listener-defined associations alongside the current descriptors. Allow several valid tracks per prompt.
4. **Reproducibility.** Use held-out speakers and tracks. Measure false starts, missed requests, latency and graded retrieval relevance. Compare rules, embedding retrieval and language-model variants. Ablate history, timing and score weights, and verify explanations against decision traces.

## Credits

[Paper on OpenReview](https://openreview.net/forum?id=82CXDxaUp1) · [Workshop poster](https://m-a-p.ai/LLM4Music/papers/poster%20-%20SYEDA%20FATIMA.pdf)

Code is distributed under the [MIT license](LICENSE), retaining the original notice. The site bundles [DM Sans](docs/fonts/OFL-DMSans.txt) and [Instrument Serif](docs/fonts/OFL-InstrumentSerif.txt) under their SIL Open Font Licenses. The night landscape is AI-generated for this project. The synthesizer renders the original arrangements in the browser. Optional models and runtimes have separate licenses linked from their installers.

- [Whisper tiny.en conversion](https://huggingface.co/csukuangfj/sherpa-onnx-whisper-tiny.en) and [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx)
- [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) and [ONNX Runtime](https://github.com/microsoft/onnxruntime)
