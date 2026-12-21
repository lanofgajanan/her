# her.

Turn a photo into a grayscale ASCII portrait framed by song lyrics. The included example uses an AI-generated portrait, original lyrics and an instrumental called *In Your Orbit*.

## Try it

Run `python3 -m http.server 8000 --bind 127.0.0.1` in this directory and open <http://127.0.0.1:8000>. No build or package installation is needed.

- **Photo** lets you choose an image and adjust its detail, brightness, zoom and position. The center crop fades around the edges.
- **Lyrics** accepts plain text, one line at a time, or timestamped LRC. You can also search [LRCLIB](https://lrclib.net) by track and artist. Plain lyrics advance evenly over the track. Timed lyrics follow playback.
- **Audio** plays a file from your device. Use the waveform to seek and the arrows to skip between lines. The expand button hides the controls. Escape brings them back.
- **Export** saves the current composition as a landscape, square, 4:5 or 9:16 PNG. The text and clipboard options include only the portrait. Use a monospace font to view it.

Photos, audio and pasted lyrics stay in the browser. Searching sends the title and artist to LRCLIB, and selecting a result requests its lyrics by ID. Reloading restores the demo.

The sample photo is embedded in `sample.js` so the canvas can read pixels even when opened from disk. Caveat is bundled under the [SIL Open Font License](OFL.txt).

## GitHub Pages

The site is served from the root of the `main` branch at <https://lanofgajanan.github.io/her/>. Push changes to `main` to publish an update.
