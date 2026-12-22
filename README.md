# her.

Turn a photo into a grayscale ASCII portrait framed by song lyrics. The default Tide palette pairs midnight blue with seafoam. Moonrise keeps the current lyric together below the portrait. Duet places the current lyric on either side of the portrait or above and below it on narrow screens. Choose Orbit under Style for curved lettering. The included example uses an AI-generated portrait, original lyrics and an instrumental called *One More Stop*.

## Try it

Run `python3 -m http.server 8000 --bind 127.0.0.1` in this directory and open <http://127.0.0.1:8000>. No build or package installation is needed.

- **Photo** opens a live crop preview. Drag the outline to reposition it and the mint dot to resize it. Visible area sets the crop width as a percentage of the longer photo edge. Whole photo includes every edge and switches to a square with no fade. Fill frame centers the largest square that fits inside the photo. Open Position and edges for keyboard controls and feathering.
- **Lyrics** accepts plain text, one line at a time, or timestamped LRC. You can also search by song title alone or add the artist in the same field. Plain lyrics advance evenly over the track. Timed lyrics follow playback.
- **Audio** plays a file from your device. Use the waveform to seek and the arrows to skip between lines. The expand button hides the controls. Escape brings them back.
- **Style** changes the font, text size, line spacing, lyric colors, active line and background. Every layout supports Split Text, Text Type, Shiny Text, Blur Text and Decrypted Text. Choose None for static lyrics. Pixel reveal animates a newly loaded portrait. Replay motion previews both settings without changing playback. Motion follows your reduced-motion setting. Open Composition for tilt, portrait size, underline and stars. Choose Tide, Rose or Sepia to start over. Rose brings back the pink Duet layout.
- **Background** in Style previews Original, Starfield, Crescent, Nebula, Star map and Solid Color. Use the color picker to switch to a solid fill. Light backgrounds switch to dark lettering and grayscale characters. Galaxy, Aurora and pointer-responsive Threads add optional motion to the celestial themes. Opening Export freezes the sky.
- **Export** previews and saves the current composition as a landscape, square, 4:5 or 9:16 PNG with adjustable margins. PNG exports always use fully revealed lyrics. The text and clipboard options include only the portrait. Use a monospace font to view it.

Photos, audio and pasted lyrics stay in the browser. Searching sends your query to Apple Music and LRCLIB. Choosing a result requests lyrics from LRCLIB. Reloading restores the demo.

The sample photo is embedded in `sample.js` so the canvas can read pixels even when opened from disk. [Caveat](OFL.txt) and [Cormorant Garamond](Cormorant-OFL.txt) are bundled under the SIL Open Font License.

The renderer adapts [Split Text](https://reactbits.dev/text-animations/split-text), [Text Type](https://reactbits.dev/text-animations/text-type), [Shiny Text](https://reactbits.dev/text-animations/shiny-text), [Pixel Transition](https://reactbits.dev/animations/pixel-transition), [Blur Text](https://reactbits.dev/text-animations/blur-text) and [Decrypted Text](https://reactbits.dev/text-animations/decrypted-text) from React Bits by David Haz. The optional sky effects adapt the visual ideas behind [Threads](https://reactbits.dev/backgrounds/threads), [Galaxy](https://reactbits.dev/backgrounds/galaxy) and [Aurora](https://reactbits.dev/backgrounds/aurora) for Canvas 2D. See the [React Bits license](React-Bits-LICENSE.md).

## GitHub Pages

The site is served from the root of the `main` branch at <https://lanofgajanan.github.io/her/>. Push changes to `main` to publish an update.
