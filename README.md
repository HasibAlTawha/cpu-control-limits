# CPU Control Limits — Interactive SPC Telemetry

A zero-dependency interactive HTML5 Canvas visualization applying **Statistical Process Control (SPC)** control charts ($\mu \pm k\sigma$) to a radial multi-core CPU load waveform.

## Statistical Concept
Each sample around the radial lens represents an instantaneous load observation compared against:
- **Center line ($\mu$):** Baseline operating load
- **Upper / Lower Control Limits (UCL / LCL):** $\mu \pm k\sigma$ (default $k = 3.0$)
- **Excursion alerts:** Points exceeding $\mu \pm k\sigma$ flare amber to flag potential anomalous load spikes.

## Interactive Features
- **Cursor scatter repulsion** across all dot particles
- **Threshold slider (`1.8σ` – `4.0σ`)** to adjust SPC sensitivity in real time
- **Inject Spike** button to simulate transient multi-core bursts
- **Pause / Resume / Reset** and **Day / Night** theme toggle
- Live telemetry readout for **Control Limit**, **Peak Excursion ($\sigma$)**, and **Out-of-Control %**

## Run Locally
Open `index.html` directly in any modern browser — no build step or dependencies required.

## Author
**Hasib Al Tawha** — Statistics & Data Science
