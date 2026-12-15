# CIS Accounts Login Background Videos

The full-page login video player (`components/auth/BangladeshVideoBackdrop.tsx`) plays all 3 clips sequentially in a continuous loop with a 1000ms zero-flash crossfade (`bd-1.mp4` -> `bd-2.mp4` -> `dhaka-night.mp4` -> repeat):

1. `bd-1.mp4` — Misty green hills & lush terraced fields (5.18 MB, 720p H.264 MP4)
2. `bd-2.mp4` — Aerial sweeping river landscape (4.12 MB, 720p H.264 MP4)
3. `dhaka-night.mp4` — Urban night skyline view (H.264 MP4)

Any missing or unplayable clip is skipped gracefully via the `onError` safeguard.
