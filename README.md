# her.

Turn a photo into a grayscale ASCII portrait framed by song lyrics. The default Dusk palette pairs a plum sky with blush lettering. Tide is still available. Moonrise keeps the current lyric together below the portrait. Duet places the current lyric on either side of the portrait or above and below it on narrow screens. Choose Orbit under Style for curved lettering. The included example uses an AI-generated portrait, original lyrics and an instrumental called *One More Stop*.

## Try it

Run `python3 -m http.server 8000 --bind 127.0.0.1` in this directory and open <http://127.0.0.1:8000>. No build or package installation is needed.

- **Photo** opens a live crop preview. Drag the outline to reposition it and the pink dot to resize it. Visible area sets the crop width as a percentage of the longer photo edge. Whole photo includes every edge and switches to a square with no fade. Fill frame centers the largest square that fits inside the photo. Open Position and edges for keyboard controls and feathering.
- **Lyrics** accepts plain text, one line at a time, or timestamped LRC. You can also search by song title alone or add the artist in the same field. Plain lyrics advance evenly over the track. Timed lyrics follow playback.
- **Audio** plays a file from your device. Use the waveform to seek and the arrows to skip between lines. The expand button hides the controls. Escape brings them back.
- **Style** changes the font, text size, line spacing, lyric colors, active line and background. Every layout supports Split Text, Text Type, Shiny Text, Blur Text and Decrypted Text. Choose None for static lyrics. Pixel reveal animates a newly loaded portrait. Replay motion previews both settings without changing playback. Motion follows your reduced-motion setting. Open Composition for tilt, portrait size, underline and stars. Choose Dusk, Tide, Rose or Sepia to start over. Rose brings back the pink Duet layout.
- **Background** in Style previews Dusk, Original, Starfield, Crescent, Nebula, Star map and Solid Color. Use the color picker to switch to a solid fill. Light backgrounds switch to dark lettering and grayscale characters. Galaxy, Aurora and pointer-responsive Threads add optional motion to the celestial themes. Opening Export freezes the sky.
- **Export** previews and saves the current composition as a landscape, square, 4:5 or 9:16 PNG with adjustable margins. PNG exports always use fully revealed lyrics. The text and clipboard options include only the portrait. Use a monospace font to view it.

Editing happens in the browser. Searching sends your query to Apple Music and LRCLIB. Choosing a result requests lyrics from LRCLIB. Reloading restores the demo.

## Propose

On the Realms site, select **Propose** and continue with Google. Fill in **For**, **From**, and the final question. You can add up to six photos and an optional note. Set the portrait edge to Round or Square blur and adjust the softness. Choose 15, 30, or 60 seconds, a format, and a start offset. Set a password and select **Create link**. Send the seven-character link and password separately. The recipient can unlock and play the film as a guest.

Each Google account can have one active link. You can create another after the current link expires or you delete it from **My proposals**. Realms keeps compressed JPEG crops, the selected compressed audio clip, and the proposal for 100 days. Uploads accept up to 100 MB of media per proposal. Download a video before expiry to keep a copy. Video saves through the browser with the tab visible, in MP4 or WebM depending on its recording support. Replies use native Share or Copy. Existing `#film=` links still play and carry their original contents in the URL fragment.

The sample photo is embedded in `sample.js` so the canvas can read pixels even when opened from disk. [Caveat](OFL.txt) and [Cormorant Garamond](Cormorant-OFL.txt) are bundled under the SIL Open Font License.

The renderer adapts [Split Text](https://reactbits.dev/text-animations/split-text), [Text Type](https://reactbits.dev/text-animations/text-type), [Shiny Text](https://reactbits.dev/text-animations/shiny-text), [Pixel Transition](https://reactbits.dev/animations/pixel-transition), [Blur Text](https://reactbits.dev/text-animations/blur-text) and [Decrypted Text](https://reactbits.dev/text-animations/decrypted-text) from React Bits by David Haz. The optional sky effects adapt the visual ideas behind [Threads](https://reactbits.dev/backgrounds/threads), [Galaxy](https://reactbits.dev/backgrounds/galaxy) and [Aurora](https://reactbits.dev/backgrounds/aurora) for Canvas 2D. See the [React Bits license](React-Bits-LICENSE.md).

## Hosting

GitHub Pages serves the static editor at <https://lanofgajanan.github.io/her/> from the root of `main`. The proposal service runs separately on Realms at <https://gajanan.dev/her/>.

Before running `npm run build`, set `FIREBASE_API_KEY` in the Git-ignored `.env` file at the project root or in the build environment. The Firebase Web API key is included in the browser bundle for Google sign-in.

To run the proposal service, install Node.js 22.13 or newer and FFmpeg with `libmp3lame`, then run `npm ci`, `npm run build`, and `npm start`. Open <http://localhost:8787/her/>. Use `HER_ORIGIN` for the canonical public origin, `HER_BIND` and `HER_PORT` for the listen address, and `HER_DATA_DIR` for a persistent private directory outside the static site. Run a single service instance per data directory. Set `HER_TRUST_PROXY=1` only behind a trusted proxy that overwrites `X-Real-IP` and where clients cannot connect directly to the service. The [Realms configuration](deploy/) applies rate and connection limits to `/her/` and caps resources for the proposal service. Firebase Authentication verifies creator identities. Realms stores the media and proposal records.
