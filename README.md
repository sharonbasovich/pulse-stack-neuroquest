# Pulse Stack

A 3D neuron you can fire. Three equal pulses that arrive close together add up and make it spike; spread out, they fade. Drag the pulses, or press Together or Apart, then add matched inhibition.

## Run locally
Open `index.html` in a modern browser. No install, account, build step, backend, network service, or API key is needed. Everything it loads is in this folder. If WebGL is unavailable the first screen shows still pictures of the same scene, and with reduced motion on it shows the finished state without moving.

## Explore and verify
1. The page opens with inhibition off and plays both timings by itself: Together is one spike (peak 1.05 displayed), Apart is zero spikes (peak 0.54). Any touch or key press hands the controls over.
2. Drag the pulses on the fibre, tap the cell, or press **Together** or **Apart**. The glow in the cell body is the model state: at 1.00 it fills the ring exactly.
3. Turn inhibition on: both timings produce zero spikes; Together peaks at 0.88 and Apart at 0.51.
4. Scroll to **The same run, tick by tick** and expand **Tick-by-tick values (rounded to 2 decimals)**. With inhibition off and Together selected, tick 4 shows candidate 1.05 and stored value 0.00 after reset. Ticks 5 and 6 are held at zero.
5. Turn inhibition off again to restore the initial comparison.

The glow size, ring, pulse spacing and whether the cell fires come from the model. The cell's shape, the sparks and the flash along the axon are illustration.

Private browser QA exercised these controls and the real 18-row table. The following expected deterministic values enable independent verification. These are private app checks, not public/guest deployment, physical mobile, or assistive-technology validation:

| Inhibition | Schedule | Peak candidate potential | Spikes |
|---|---|---:|---:|
| Off | Together: 2, 3, 4 | 1.0512 | 1 |
| Off | Apart: 2, 8, 14 | 0.54311533785648 | 0 |
| On | Together: 2, 3, 4 | 0.8762 | 0 |
| On | Apart: 2, 8, 14 | 0.51370308785648 | 0 |

The model runs for 18 ticks from zero. On a nonrefractory tick, the candidate potential is 0.7 times the prior stored potential plus the scheduled inputs. Each excitation adds 0.48; optional inhibition subtracts 0.25 at the second excitation of each schedule. The threshold is 1. Crossing it produces a spike and resets stored potential to zero; the following two ticks hold zero. Decisions use unrounded values. The table rounds to two decimal places.

## Reproduce the source checks
With Python 3 and Node.js installed, run from the project directory (normal Python, without `-O`):

```sh
python verify.py index.html
```

The verifier checks the exact source hash before evaluating the app’s model. It compares all 72 rows across four conditions against an independently computed recurrence, promotes no rounded value into a decision, and checks the spike at tick 4 and refractory hold at ticks 5–6. No Python packages are required. The selected source passed these checks; run the page separately to verify rendering and interaction.

## Source integrity and layout
- `index.html` — the page and the model, 22,176 bytes. SHA-256: `e4a68818fd02c3497869d59eab7a528f9374e60a99a8413e4a143dac45b38323`.
- `scene.js` — the 3D neuron. It draws the rows returned by `simulate()` in `index.html`.
- `stills/` — pictures of the 3D scene. `rest.webp` and `rest-tall.webp` are its first frame, shown for about a second while the live scene gets ready. The other four are the four cases, used when WebGL is unavailable (and `together.jpg` while loading with reduced motion on).
- `vendor/` — three.js 0.188.0 (MIT) bundled with its bloom passes into one file, and the Archivo typeface (SIL Open Font License), each with its licence.
- `verify.py` — deterministic source-model verifier, extracted from the already verified illustrated-explainer model check.
- `README.md` — this guide.

Check the exact app bytes with `sha256sum index.html` (Linux), `shasum -a 256 index.html` (macOS), or `Get-FileHash index.html -Algorithm SHA256` (PowerShell). Run `verify.py` again after any edit to `index.html`: it pins the page's length and hash.

## Educational scope
The retention factor, input increments, threshold, reset, and fixed refractory hold are illustrative normalized constants, not fitted neuronal measurements. Ticks are not measured milliseconds. This is not an ion-channel, waveform, network, or clinical model. It uses no patient or empirical data and does not establish biological outcomes, treatment guidance, or learning gains.

Scientific background:
- Gerstner, Kistler, Naud and Paninski, *Neuronal Dynamics*, [§1.3](https://neuronaldynamics.epfl.ch/online/Ch1.S3.html) and [§1.4](https://neuronaldynamics.epfl.ch/online/Ch1.S4.html).
- OpenStax, *Anatomy and Physiology 2e*, [§12.5 Communication Between Neurons](https://openstax.org/books/anatomy-and-physiology-2e/pages/12-5-communication-between-neurons) and [§12.4 The Action Potential](https://openstax.org/books/anatomy-and-physiology-2e/pages/12-4-the-action-potential).

These sources inform the concepts, not the chosen numerical constants. No copied figures are included. OpenAI ChatGPT/Codex assisted with concept, original code, explanatory text, synthetic scenarios, tests and documentation; Anthropic Claude assisted with the 3D first screen. The app is deterministic and does not call an AI model at runtime.
