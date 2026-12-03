# head-coupled-perspective

> **Status: finished experiment.** This repository is archived as the result
> of an evaluation. It works and the demo stays online, but it is not
> developed further. See [Conclusion](#conclusion).

Head-coupled perspective (HCP) for the browser, written in TypeScript. The
webcam estimates where your eyes are, and the 3D scene is rendered with an
off-axis projection so the monitor behaves like a window into the scene.
An optional red/cyan anaglyph mode adds stereo, so mono head coupling and
stereo head coupling can be compared directly.

## Question and conclusion
<a id="conclusion"></a>

**Question:** is head-coupled perspective with nothing but a desktop webcam
convincing enough to improve a 3D-CAD-style viewer?

**Answer (personal verdict after testing on a MacBook Air M4):** it is fun,
but the real "wow" 3D impression does not appear. The tracking itself is good
enough: with the Kalman filter and latency compensation the image follows the
head smoothly at about 17 ms from capture to result. The CAD model floating in
front of the screen works best; the window scene with bars felt unnatural.
What is missing is not precision but depth cues: with both eyes open, stereo
vision keeps telling the brain that the screen is flat. Closing one eye helps,
but nobody works like that.

The anaglyph mode was added at the end to compare mono and stereo head
coupling (press <kbd>S</kbd>). It is the classic "fish tank VR" setup
(see [Prior art](#prior-art)): head-coupled perspective plus stereo, which
the literature found to work better than either cue alone.

Open idea, not pursued: **calibration with glasses of known geometry**
(for example passive markers at a known distance on a frame). That would
give the eye distance, and with it the viewing distance, without the
tape-measure step below, and could also make tracking more robust. The
library already has the hook for it (`setViewer({ ipd })`).

The repository has two parts:

- [`packages/head-coupled-perspective`](packages/head-coupled-perspective):
  the library (webcam head tracking, smoothing, device presets, off-axis
  projection, optional three.js adapter). Framework-agnostic, prepared for
  npm but not published yet. See its README for the API.
- [`demo`](demo): the evaluation app (target box, CAD model, window scene)
  built on the library. The question it answers: is the effect convincing on
  a desktop with a plain webcam?

## Run it

```sh
npm install
npm run dev
```

Open the printed URL (http://localhost:5173), click **Webcam starten** and
allow camera access. `npm run dev` copies the MediaPipe WASM runtime into
`demo/public/` and downloads the face landmarker model once (about 3.7 MB).

### Online

The demo on `main` is deployed to GitHub Pages:
https://axeljaeger.github.io/head-coupled-perspective/

### On an iPad (or another device on the network)

```sh
npm run dev:lan
```

serves over HTTPS on your local network (cameras need HTTPS). Open the
"Network" URL on the iPad, accept the self-signed certificate warning, and use
the iPad in landscape with the camera at the top. Adding the page to the home
screen gives you a fullscreen view.

## Setup for a fair test

1. Pick your device under **Aufbau → Gerät**. The start screen suggests one
   based on the screen size the browser reports (the exact model is not
   available to web pages). Supported: MacBook Air 13"/15", MacBook Pro
   13"/14"/15"/16", iPad Air 11". Otherwise enter the visible size of your screen (or
   just the diagonal) and how far the camera sits above the top edge.
2. Press **Augenabstand messen (Iris)** and look straight at the camera for
   three seconds. Your eye distance is estimated from its ratio to the iris
   diameter, which is nearly the same for all adults (about 11.7 mm). This
   sets the scale of sideways and vertical parallax and needs no tape measure.
3. For depth, measure the distance from your eyes to the screen once, enter it
   under *Gemessener Abstand* and press **Abstand kalibrieren**. This solves
   for the webcam's field of view. Without a tape measure, use the target box
   (scene 1): lean in and out and adjust *Kamera-FOV* until the targets stay
   put in space instead of swimming towards or away from you.

Why not a purely visual "line up two markers" calibration: everything on the
screen is rendered from the *estimated* eye position, so virtual markers line
up whenever the estimate says they should, right or wrong. Only something
physical (iris size, a measured distance, or your perception of objects
staying still) can reveal the error.
4. Press <kbd>F</kbd> for fullscreen. In windowed mode the window position is
   taken into account, but browser chrome can make it slightly off.
5. Close one eye. With both eyes open, stereo vision tells your brain the
   screen is flat, which weakens the effect a lot. Or switch to the anaglyph
   mode and put on red/cyan glasses (next section).

## Anaglyph mode (stereo)

<kbd>S</kbd> or *Effekt → Darstellung* switches between **Mono** (one
perspective for the tracked eye position) and **Anaglyph Rot/Cyan**. In
anaglyph mode each eye gets its own off-axis projection through the screen,
at ±half the eye distance (*Augenabstand*, default 6.3 cm; better: measure
it with the iris button) around the tracked head position. Head coupling
(<kbd>H</kbd>) works independently, so all four combinations can be compared:
static mono, head-coupled mono, static stereo, head-coupled stereo.

- Red filter on the left eye is the default; *Farben tauschen* is for glasses
  worn the other way round.
- *Farbmischung*: **Dubois** (default, least-squares colour matrices, little
  ghosting), **Halbfarbig** (left eye grey, right eye in colour),
  **Grau** (most comfortable, no colour) and **Farbig** (plain channel split;
  pure red or blue objects are then seen by one eye only).
- The eye offset is always the physical eye distance; *Verstärkung x/y* only
  scales the head movement.
- Cheap paper glasses and monitor colours never match perfectly, so some
  ghosting remains. That is a limit of anaglyph, not of the tracking.

## Camera mode

*Eingabe → Kamera-Modus* requests a resolution and frame rate (default
1280×720 @ 60). The browser may deliver less; the debug overlay shows what the
camera actually runs at. Switching to a different aspect ratio (e.g. 640×480)
changes the field of view, so recalibrate the distance afterwards.

## Keys

| Key | Action |
| --- | --- |
| <kbd>H</kbd> | Head coupling on/off, for A/B comparison with a static view |
| <kbd>S</kbd> | Mono / red-cyan anaglyph stereo |
| <kbd>G</kbd> | Smoothing filter on/off |
| <kbd>K</kbd> | Switch between One Euro and Kalman filter |
| <kbd>F</kbd> | Fullscreen |
| <kbd>D</kbd> | Debug overlay (camera image, eye position, fps, latency, jitter) |
| <kbd>1</kbd> / <kbd>2</kbd> / <kbd>3</kbd> | Target box / CAD-like model floating in front of the screen (drag to rotate; position under *Effekt*) / window onto a landscape |

## What to look at

- **Jitter** (debug overlay): standard deviation of the eye position over the
  last 30 frames, raw and filtered. Depth (z) is usually the noisiest axis.
- **Smoothing** (*Glättung*): One Euro filter. Lower *Min. Grenzfrequenz*
  means a calmer image but more lag; higher *Beta* (Hz per m/s of head speed)
  reduces lag for fast moves. <kbd>G</kbd> turns the filter off for comparison.
  *Latenz kompensieren* extrapolates the head position from the camera's
  capture timestamp to the moment of rendering. This hides camera and
  detection latency and the 30 fps stepping of the webcam. *Zusätzl.
  Vorhersage* adds more on top, e.g. for display latency.
- **Kalman filter** (alternative to One Euro): constant-velocity model per
  axis. *Beschleunigung σ* sets how quickly the head may change speed;
  *Messrauschen* should match the raw jitter. Sit still and press
  *Messrauschen aus Jitter* to take it from the measurement. In simulation it
  tracks continuous motion more closely than One Euro, at the cost of slightly
  more jitter at rest and a little overshoot after abrupt stops.
- **Gain** (*Verstärkung*): 1 is physically correct. Values above 1 exaggerate
  the parallax, which can help or hurt.

## How it works

Library (`packages/head-coupled-perspective/src`):

- `sources/mediapipe.ts`: webcam + MediaPipe Face Landmarker, eye centres
  from the eye-corner landmarks, iris size, head yaw from the face transform.
- `eyePosition.ts`: pinhole back-projection to a metric eye position in screen
  space; depth from the interpupillary distance in pixels (yaw-corrected);
  IPD estimate from the iris size.
- `filters/`: Kalman (constant velocity, default) and One Euro smoothing.
- `tracker.ts`: ties source, estimate, filter and latency compensation together.
- `offAxis.ts`, `three.ts`: asymmetric frustum with the physical screen as the
  window ("generalized perspective projection"), plain and for three.js.
- `stereo.ts`, `AnaglyphRenderer` in `three.ts`: left/right eye positions
  around the tracked head, one off-axis pass per eye into a render target,
  mixed to red/cyan with a colour matrix.

Demo (`demo/src`): settings UI, debug overlay, and scenes in screen space
(metres, screen plane at z = 0).

## Library development

```sh
npm test            # unit tests of the library (node --test)
npm run typecheck   # library and demo
npm run build:lib   # ESM + .d.ts into packages/head-coupled-perspective/dist
```

The demo imports the library from source (Vite alias and TS paths), so edits
to the library hot-reload without a build step.

## Prior art
<a id="prior-art"></a>

Head-coupled perspective is more than 30 years old. The term "fish tank
virtual reality" comes from Ware, Arthur and Booth: a monitor with a
perspective coupled to the head position, optionally with stereo glasses.
In their experiments head coupling helped more than stereo alone, and the
combination of both gave the best results. This project reproduces that setup
with a webcam instead of a mechanical or electromagnetic tracker.

- C. Ware, K. Arthur, K. S. Booth: **Fish tank virtual reality.**
  Proc. INTERCHI '93 (CHI '93 / INTERACT '93), ACM, 1993, pp. 37–42.
  [doi:10.1145/169059.169066](https://doi.org/10.1145/169059.169066)
- K. W. Arthur, K. S. Booth, C. Ware: **Evaluating 3D task performance for
  fish tank virtual worlds.** ACM Transactions on Information Systems 11(3),
  July 1993, pp. 239–265.
  [doi:10.1145/159161.155359](https://doi.org/10.1145/159161.155359)
- M. Deering: **High resolution virtual reality.** Proc. SIGGRAPH '92,
  Computer Graphics 26(2), 1992, pp. 195–202.
  [doi:10.1145/142920.134039](https://doi.org/10.1145/142920.134039)
  Head-tracked stereo on a workstation monitor, including corrections for
  the curved, refracting CRT glass.
- C. Cruz-Neira, D. J. Sandin, T. A. DeFanti: **Surround-screen
  projection-based virtual reality: the design and implementation of the
  CAVE.** Proc. SIGGRAPH '93, ACM, 1993, pp. 135–142. The same off-axis
  projection, applied to several projection walls around the viewer.
- J. C. Lee: **Hacking the Nintendo Wii Remote.** IEEE Pervasive Computing,
  July–September 2008.
  [doi:10.1109/MPRV.2008.53](https://doi.org/10.1109/MPRV.2008.53)
  Covers his widely seen 2007 demo "Head tracking for desktop VR displays
  using the Wii Remote": two IR LEDs on glasses, tracked by the Wii Remote's
  IR camera. This demo was the inspiration for this project.
- E. Dubois: **A projection method to generate anaglyph stereo images.**
  Proc. ICASSP 2001, IEEE, pp. 1661–1664.
  [doi:10.1109/ICASSP.2001.941256](https://doi.org/10.1109/ICASSP.2001.941256)
  Source of the colour matrices used in the anaglyph mode.

## License

MIT, see [LICENSE](LICENSE).
