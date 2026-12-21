# her.

Turn a photo into a grayscale ASCII portrait framed by song lyrics. The default Orbit layout wraps lyrics around the portrait. The active line follows the lower arc. Narrow screens and longer verses show fewer neighboring lines. The included example uses an AI-generated portrait, original lyrics and an instrumental called *One More Stop*.

## Try it

Run `python3 -m http.server 8000 --bind 127.0.0.1` in this directory and open <http://127.0.0.1:8000>. No build or package installation is needed.

- **Photo** lets you choose an image and adjust character density, contrast, brightness, round or square edge fade, zoom and position. The center crop fades around the edges.
- **Lyrics** accepts plain text, one line at a time, or timestamped LRC. You can also search by song title alone or add the artist in the same field. Plain lyrics advance evenly over the track. Timed lyrics follow playback.
- **Audio** plays a file from your device. Use the waveform to seek and the arrows to skip between lines. The expand button hides the controls. Escape brings them back.
- **Style** changes the font, text size, line spacing, lyric colors, active line and background. Open Composition to change the arrangement, portrait size, underline or stars. Choose Note, Midnight or Sepia to start over with a preset.
- **Export** previews and saves the current composition as a landscape, square, 4:5 or 9:16 PNG with adjustable margins. The text and clipboard options include only the portrait. Use a monospace font to view it.

Photos, audio and pasted lyrics stay in the browser. Searching sends your query to Apple Music and LRCLIB. Choosing a result requests lyrics from LRCLIB. Reloading restores the demo.

The sample photo is embedded in `sample.js` so the canvas can read pixels even when opened from disk. [Caveat](OFL.txt) and [Cormorant Garamond](Cormorant-OFL.txt) are bundled under the SIL Open Font License.

## GitHub Pages

The site is served from the root of the `main` branch at <https://lanofgajanan.github.io/her/>. Push changes to `main` to publish an update.
