# Strobe Tuner

[Open the tuner](https://dmitryb-dev.github.io/tuner/)

Play a note and see your tuning change as you adjust it. The stripes move fast when you're far off and creep when you're close, making the last tiny adjustment easy to see.

## About strobe tuners

A classic strobe tuner uses a spinning striped disc and a flashing light. The disc spins at a speed set by the target note, and your instrument sets the pace of the flashes. When those rates match, the stripes appear to stand still. A small mismatch makes them drift. [Peterson's mechanical strobe tuner manual](https://www.petersontuners.com/media/pdf/Instruction%20manual%20for%20490ST.pdf#page=31)

This app brings that effect to your screen. Each panel compares the incoming sound directly with its own reference pitch, so every note is ready to respond as soon as you play. In a test with a steady A4 tone, even a **0.01-cent** difference produced slow drift. One cent is one hundredth of the pitch step between neighboring piano keys.

## How to tune

1. Press **▶** and allow microphone access.
2. Play one note at a time and let it ring. Turn on **Guitar** to show the six standard guitar strings.
3. Watch the panel for the note you want. **Left** means flat, so raise the pitch. **Right** means sharp, so lower it. **Still** means you're in tune.

Other panels may light up from the same note. A little wobble is normal. Watch whether the stripes keep drifting in one direction.

## Install on your phone

Open the tuner in your phone's browser.

- **Android (Chrome)** — Tap **⋮ → Install and create shortcut → Install**. [Chrome Help](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en)
- **iOS (Safari)** — Tap **Share → Add to Home Screen**, enable **Open as Web App** if shown, then tap **Add**. [Apple Support](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/27/ios/27)

Open it once while online so it can work offline later.

## Screenshots

![Desktop view with the full note grid responding to an A4 tone](docs/screenshots/desktop.png)

<img src="docs/screenshots/mobile.png" alt="Phone view in Guitar mode with strobe stripes on the A string" width="280">
