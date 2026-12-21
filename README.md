# her

A tiny, local-first ASCII portrait viewer with lyrics in orbit. Add an image, choose an audio file, search LRCLIB for a track, and watch synced lyrics float around your portrait. You can also paste or edit lyrics yourself.

## Run locally

Open `index.html` in a modern browser, or serve this folder with `python3 -m http.server 8000` and visit `http://localhost:8000`.

Images are rendered in your browser, and audio files are played locally; neither is uploaded. Lyrics search sends the track title and artist name to [LRCLIB](https://lrclib.net), which supplies matching lyrics when available. Synced lyrics follow the selected local audio player's playback time. You can edit fetched lyrics or paste your own, and manual lyrics stay on your device.

The app does not identify a song from its audio. Enter a track title and artist to search; choosing a result loads its lyrics. If a track or lyrics are unavailable, paste lyrics manually.

## GitHub Pages

The site is published from the root of the `main` branch at <https://lanofgajanan.github.io/her/>. Push changes to `main` to publish an update; GitHub Pages may take a few minutes to finish building.
