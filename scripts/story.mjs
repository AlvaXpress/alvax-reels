// Posts one colourful story (7 s video from a product scene + music) to the AlvaX Instagram and Facebook Page.
// Env: IG_USER_ID, IG_TOKEN, FB_PAGE_ID, FB_PAGE_TOKEN. DRY_RUN=1 renders only.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
const GRAPH = 'https://graph.facebook.com/v21.0', E = process.env, DRY = E.DRY_RUN === '1';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (c, a) => { const r = spawnSync(c, a, { encoding: 'utf8' }); if (r.status !== 0) throw new Error(`${c} failed: ${String(r.stderr || '').slice(-400)}`); return r.stdout; };
const cfg = JSON.parse(readFileSync('scripts/rotation.json', 'utf8'));
const themes = JSON.parse(readFileSync('scripts/reel-themes.json', 'utf8')).themes;
const done = existsSync('state/stories.json') ? JSON.parse(readFileSync('state/stories.json', 'utf8')) : [];
const SKIP_MIN = 100;   // a backup timer exits if something already went out in the last 100 minutes
const recent = (list) => { const l = list[list.length - 1]; return l && l.at && (Date.now() - Date.parse(l.at)) < SKIP_MIN * 60000; };
if (E.GITHUB_EVENT_NAME === 'schedule' && recent(done)) { console.log('A story already went out in the last 100 minutes - nothing to do.'); process.exit(0); }
const n = done.length, ti = (E.THEME ? Number(E.THEME) : n) % themes.length;
const sceneCount = themes[ti].scenes.length, si = Math.floor(n / themes.length) % sceneCount;
mkdirSync('out/tmp', { recursive: true });
run('python3', ['scripts/colorreel.py', String(ti), 'out/tmp', String(n)]);
const music = cfg.tracks[(n + 1) % cfg.tracks.length], D = 7;
run('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-t', String(D), '-i', `out/tmp/scene-${si}.png`, '-stream_loop', '-1', '-i', music, '-filter_complex',
  `[0:v]scale=1620:2880,zoompan=z='min(1.0+0.06*on/${D * 30},1.06)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=${D * 30}:s=1080x1920:fps=30,format=yuv420p[v];[1:a]volume=0.5,afade=t=in:d=0.3,afade=t=out:st=${D - 0.8}:d=0.8,atrim=0:${D}[a]`,
  '-map', '[v]', '-map', '[a]', '-t', String(D), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', 'out/story.mp4']);
const size = statSync('out/story.mp4').size;
console.log(`Story rendered: theme ${themes[ti].name}, scene ${si}, ${(size / 1e6).toFixed(1)} MB`);
if (DRY) { console.log('DRY_RUN: nothing posted.'); process.exit(0); }
const need = ['IG_USER_ID', 'IG_TOKEN', 'FB_PAGE_ID', 'FB_PAGE_TOKEN'].filter(k => !E[k]);
if (need.length) throw new Error('Missing secrets: ' + need.join(', '));
const bytes = readFileSync('out/story.mp4');
async function api(url, opts) { const r = await fetch(url, opts); const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(`${url.split('?')[0]} -> ${r.status} ${JSON.stringify(j).slice(0, 400)}`); return j; }
const form = o => new URLSearchParams(o);
async function igStory() {
  const c = await api(`${GRAPH}/${E.IG_USER_ID}/media`, { method: 'POST', body: form({ media_type: 'STORIES', upload_type: 'resumable', access_token: E.IG_TOKEN }) });
  await api(c.uri, { method: 'POST', headers: { Authorization: `OAuth ${E.IG_TOKEN}`, offset: '0', file_size: String(size) }, body: bytes });
  for (let i = 0; i < 40; i++) { const s = await api(`${GRAPH}/${c.id}?fields=status_code&access_token=${E.IG_TOKEN}`); if (s.status_code === 'FINISHED') break; if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('IG story processing failed: ' + JSON.stringify(s)); await sleep(5000); }
  return (await api(`${GRAPH}/${E.IG_USER_ID}/media_publish`, { method: 'POST', body: form({ creation_id: c.id, access_token: E.IG_TOKEN }) })).id;
}
async function fbStory() {
  const s = await api(`${GRAPH}/${E.FB_PAGE_ID}/video_stories`, { method: 'POST', body: form({ upload_phase: 'start', access_token: E.FB_PAGE_TOKEN }) });
  await api(s.upload_url, { method: 'POST', headers: { Authorization: `OAuth ${E.FB_PAGE_TOKEN}`, offset: '0', file_size: String(size) }, body: bytes });
  const f = await api(`${GRAPH}/${E.FB_PAGE_ID}/video_stories`, { method: 'POST', body: form({ upload_phase: 'finish', video_id: s.video_id, access_token: E.FB_PAGE_TOKEN }) });
  return f.post_id || s.video_id;
}
const rec = { at: new Date().toISOString(), theme: themes[ti].name, scene: si };
if (E.ONLY !== 'fb') try { rec.ig = await igStory(); console.log('Instagram story posted', rec.ig); } catch (e) { rec.igErr = String(e.message).slice(0, 300); console.log('::error::Instagram story failed: ' + rec.igErr); }
if (E.ONLY !== 'ig') try { rec.fb = await fbStory(); console.log('Facebook story posted', rec.fb); } catch (e) { rec.fbErr = String(e.message).slice(0, 300); console.log('::error::Facebook story failed: ' + rec.fbErr); }
if (rec.ig || rec.fb) { done.push(rec); writeFileSync('state/stories.json', JSON.stringify(done, null, 1) + '\n'); }
if (rec.igErr || rec.fbErr) process.exitCode = 1;
