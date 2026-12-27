# Pulse Stack

An interactive teaching model of temporal summation: three equal excitatory inputs can produce different outputs when their timing changes. Compare close and spaced inputs, then add matched inhibition.

## Run locally
Open `index.html` in a modern browser. No install, account, build step, backend, network service, or API key is needed. The app is self-contained HTML, CSS and JavaScript.

## Explore and verify
1. Start with inhibition off. The Close outcome is one spike (peak 1.05 displayed); Spaced is zero spikes (peak 0.54).
2. Select Spaced, then Close. The selected trace changes while both outcome cards remain comparable.
3. Turn inhibition on: both conditions produce zero spikes; Close peaks at 0.88 and Spaced at 0.51.
4. Expand **Tick-by-tick values (rounded to 2 decimals)**. With inhibition off and Close selected, tick 4 shows candidate 1.05 and stored value 0.00 after reset. Ticks 5 and 6 are held at zero.
5. Turn inhibition off again to restore the initial comparison.

Private browser QA exercised these controls and the real 18-row table. The following expected deterministic values enable independent verification. These are private app checks, not public/guest deployment, physical mobile, or assistive-technology validation:

| Inhibition | Schedule | Peak candidate potential | Spikes |
|---|---|---:|---:|
| Off | Close: 2, 3, 4 | 1.0512 | 1 |
| Off | Spaced: 2, 8, 14 | 0.54311533785648 | 0 |
| On | Close: 2, 3, 4 | 0.8762 | 0 |
| On | Spaced: 2, 8, 14 | 0.51370308785648 | 0 |

The model runs for 18 ticks from zero. On a nonrefractory tick, the candidate potential is 0.7 times the prior stored potential plus the scheduled inputs. Each excitation adds 0.48; optional inhibition subtracts 0.25 at the second excitation of each schedule. The threshold is 1. Crossing it produces a spike and resets stored potential to zero; the following two ticks hold zero. Decisions use unrounded values. The table rounds to two decimal places.

## Reproduce the source checks
With Python 3 and Node.js installed, run from the project directory (normal Python, without `-O`):

```sh
python verify.py index.html
```

The verifier checks the exact source hash before evaluating the app’s model. It compares all 72 rows across four conditions against an independently computed recurrence, promotes no rounded value into a decision, and checks the spike at tick 4 and refractory hold at ticks 5–6. No Python packages are required. The selected source passed these checks; run the page separately to verify rendering and interaction.

## Source integrity and layout
- `index.html` — complete standalone app, 17,263 bytes. SHA-256: `a110334b715e5d138a4384503b96a906481daeb55f734105d73fb45c246641a0`.
- `verify.py` — deterministic source-model verifier, extracted from the already verified illustrated-explainer model check.
- `README.md` — this guide.

Check the exact app bytes with `sha256sum index.html` (Linux), `shasum -a 256 index.html` (macOS), or `Get-FileHash index.html -Algorithm SHA256` (PowerShell). The selected source was independently restored from a verified private archive. No public host is asserted.

## Educational scope
The retention factor, input increments, threshold, reset, and fixed refractory hold are illustrative normalized constants, not fitted neuronal measurements. Ticks are not measured milliseconds. This is not an ion-channel, waveform, network, or clinical model. It uses no patient or empirical data and does not establish biological outcomes, treatment guidance, or learning gains.

Scientific background:
- Gerstner, Kistler, Naud and Paninski, *Neuronal Dynamics*, [§1.3](https://neuronaldynamics.epfl.ch/online/Ch1.S3.html) and [§1.4](https://neuronaldynamics.epfl.ch/online/Ch1.S4.html).
- OpenStax, *Anatomy and Physiology 2e*, [§12.5 Communication Between Neurons](https://openstax.org/books/anatomy-and-physiology-2e/pages/12-5-communication-between-neurons) and [§12.4 The Action Potential](https://openstax.org/books/anatomy-and-physiology-2e/pages/12-4-the-action-potential).

These sources inform the concepts, not the chosen numerical constants. No copied figures or external assets are included. OpenAI ChatGPT/Codex assisted with concept, original code, explanatory text, synthetic scenarios, tests and documentation. The app is deterministic and does not call an AI model at runtime.
