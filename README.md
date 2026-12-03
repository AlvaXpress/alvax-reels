# AlvaX reels

Posts one reel twice a day to the AlvaX Instagram and Facebook Page.

1. Upload 8-second clips (.mp4) into the `clips` folder. They post in file-name order (01-, 02-, ...).
2. Optional: add a caption file with the same name (`01-black-hoodie.txt`). Without it, a caption from `captions.json` is used.
3. The workflow adds the AlvaX end text, posts, and records the clip in `state/posted.json`.
4. Test without posting: Actions > Post AlvaX reel > Run workflow > dry_run = 1, then open the log.

Secrets needed (Settings > Secrets and variables > Actions): IG_USER_ID, IG_TOKEN, FB_PAGE_ID, FB_PAGE_TOKEN.
This project is separate from AlvaXpress and shares nothing with it.
