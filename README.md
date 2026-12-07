<h1 align="center">Find &amp; Replace Tracks</h1>
<p align="center"><em>for Navidrome</em></p>
<h3 align="center">Swap a track, or a whole album, for another release in all your Navidrome playlists, right from your browser.</h3>

<p align="center">
  <img src="https://img.shields.io/github/license/lehenandmartin/navidrome-find-replace" alt="License">
  <img src="https://img.shields.io/badge/TypeScript%20%2B%20Preact-static%20site-3178C6?logo=typescript&logoColor=white" alt="TypeScript + Preact, static site">
</p>

<p align="center">
  <a href="https://lehenandmartin.github.io/navidrome-find-replace/"><strong>Open Find &amp; Replace Tracks</strong></a> — runs in your browser, nothing to install
</p>

<p align="center">
  <img src="docs/screenshots/album.jpg" alt="Singles and compilations replaced by their albums, listed on the left; Dido's Greatest Hits paired with tracks from No Angel and Life for Rent">
</p>

---

When a single gets replaced by the album it ends up on, a best-of by the studio albums, or an old rip by a remaster, Navidrome gives the new files new track ids, and your playlists keep pointing at the old ones. This tool finds every playlist that uses the old tracks and swaps them for the new ones, in place, after showing you exactly what will change. Do it **before purging missing files** in Navidrome: purging removes the old entries from your playlists.

Everything happens in your browser: the page talks directly to your Navidrome server. There is no backend, no analytics, nothing loaded from a CDN. Your password is never stored, and the session ends when you sign out or close the tab.

## Features

- Track → track, or album → album with automatic track pairing (disc and track number, checked against the title) and manual corrections
- For administrators, albums with missing files are listed on the left, with the most likely replacement already found: one click opens the pairing
- Replacements spread over several albums are found track by track (a compilation replaced by the studio albums, or the other way round), preferring studio versions and avoiding live ones
- Preview of every affected playlist, with duplicate detection
- Exact order kept, result verified, backup to download, undo
- Favorite tracks stay favorites: their new versions are added to your favorites (optional, undone with the rest)
- Only touches your own playlists; smart playlists are never modified
- English and French, light and dark themes, works on mobile

### Screenshots

<table>
  <tr>
    <td><img src="docs/screenshots/search.jpg" alt="Replacing the radio edit of Starlight: the search lists the single and the album version, with album, year, format and duration"></td>
    <td><img src="docs/screenshots/impact.jpg" alt="The preview: each affected playlist, the old and new version of every entry, and the favorites carried over"></td>
  </tr>
  <tr>
    <td align="center"><em>Every version of a track, with album, format and duration</em></td>
    <td align="center"><em>What changes in each playlist, before anything is written</em></td>
  </tr>
</table>

## Server requirements

- Navidrome served over **HTTPS**: browsers block requests from this HTTPS page to an `http://` server.
- If Navidrome is behind a reverse proxy, it must keep Navidrome's CORS headers and let `/auth`, `/api` and `/rest` through.
- Tested with Navidrome 0.64.2.

## Development

```bash
npm install
npm test
npm run dev
```

`docker compose up -d` starts a local Navidrome with generated test music; `node dev/dev.mjs seed`, then `node dev/dev.mjs replace`, set up playlists and simulate a replaced album.

## About

This project was built with the assistance of [Claude](https://claude.ai), under the author's direction and review.

## License

[MIT](LICENSE) — © 2026 Martin Le Hénand
