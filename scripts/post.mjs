// AlvaX reel poster. Picks the next unposted clip, adds the end text, posts to Instagram + Facebook Page.
// Env: IG_USER_ID, IG_TOKEN, FB_PAGE_ID, FB_PAGE_TOKEN (secrets). DRY_RUN=1 renders only. CLIP=<file> forces a clip.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';

const GRAPH = 'https://graph.facebook.com/v21.0';
const E = process.env;
const DRY = E.DRY_RUN === '1';
const FONT = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf'].find(existsSync);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sh = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: 'utf8' }); if (r.status !== 0) throw new Error(`${cmd} failed: ${(r.stderr || '').slice(-600)}`); return r.stdout; };

const missing = ['IG_USER_ID', 'IG_TOKEN', 'FB_PAGE_ID', 'FB_PAGE_TOKEN'].filter(k => !E[k]);
if (!DRY && missing.length) { console.log('Not set up yet (missing secrets: ' + missing.join(', ') + '). Nothing posted.'); process.exit(0); }
const posted = JSON.parse(readFileSync('state/posted.json', 'utf8'));
const SKIP_MIN = 100;   // a backup timer exits if something already went out in the last 100 minutes
const recent = (list) => { const l = list[list.length - 1]; return l && l.at && (Date.now() - Date.parse(l.at)) < SKIP_MIN * 60000; };
if (E.GITHUB_EVENT_NAME === 'schedule' && recent(posted)) { console.log('A reel already went out in the last 100 minutes - nothing to do.'); process.exit(0); }
const clips = readdirSync('clips').filter(f => /\.(mp4|mov)$/i.test(f)).sort();
const todo = clips.filter(f => !posted.some(p => p.clip === f));
const pick = E.CLIP || todo[0];
console.log(`Clips: ${clips.length} total, ${todo.length} waiting.`);
const fallback = !pick;   // no clip waiting: make a promo reel from the hoodie scenes so the page never goes quiet
if (fallback) { console.log('No clip waiting: making a promo reel from the hoodie scenes.'); const dr = spawnSync('node', ['scripts/designreel.mjs'], { stdio: 'inherit' }); if (dr.status !== 0) throw new Error('Promo reel builder failed (see the log above)'); }
const name = pick || 'promo-' + new Date().toISOString().slice(0, 13);
if (todo.length <= 3) console.log(`::warning::Only ${todo.length} clip(s) left. Upload more soon.`);

// Caption: clips/<name>.txt if present, otherwise rotate through captions.json
const cfg = JSON.parse(readFileSync('captions.json', 'utf8'));
const txt = fallback ? 'out/design-reel.txt' : path.join('clips', pick.replace(/\.[^.]+$/, '.txt'));
const body = existsSync(txt) ? readFileSync(txt, 'utf8').trim() : cfg.captions[posted.length % cfg.captions.length];
const caption = `${body}\n\n${cfg.footer}\n\n${cfg.hashtags}`.trim();

// End text overlay for the last seconds (like the reference reels)
mkdirSync('out', { recursive: true });
const out = fallback ? 'out/design-reel.mp4' : path.join('out', pick.replace(/\.[^.]+$/, '') + '-final.mp4');
if (!fallback) {
  const src = path.join('clips', pick);
  const dur = parseFloat(sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src]));
  const t0 = Math.max(0, dur - 2.8).toFixed(2);
  const fade = `alpha='min(1,(t-${t0})/0.5)'`;
  const en = `enable='gte(t,${t0})'`;
  const dt = (text, size, y, color) => `drawtext=fontfile=${FONT}:text='${text}':fontsize=${size}:fontcolor=${color}:x=(w-text_w)/2:y=${y}:${fade}:${en}`;
  const vf = [
    'scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2',
    `drawbox=x=0:y=800:w=iw:h=330:color=black@0.45:t=fill:${en}`,
    dt(cfg.brand, 92, 835, 'white'),
    `drawbox=x=(iw-120)/2:y=950:w=120:h=6:color=0xC9A66B:t=fill:${en}`,
    dt(cfg.cta1, 54, 985, 'white'),
    dt(cfg.cta2, 34, 1060, '0xC9A66B'),
  ].join(',');
  sh('ffmpeg', ['-v', 'error', '-y', '-i', src, '-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out]);
}
const size = statSync(out).size;
console.log(`Rendered ${out} (${(size / 1e6).toFixed(1)} MB)\nCaption:\n${caption}`);
if (DRY) { console.log('DRY_RUN: nothing posted.'); process.exit(0); }

const need = ['IG_USER_ID', 'IG_TOKEN', 'FB_PAGE_ID', 'FB_PAGE_TOKEN'].filter(k => !E[k]);
if (need.length) throw new Error('Missing secrets: ' + need.join(', '));
const bytes = readFileSync(out);

async function api(url, opts) {
  const r = await fetch(url, opts); const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`${url.split('?')[0]} -> ${r.status} ${JSON.stringify(j).slice(0, 400)}`);
  return j;
}
const form = o => new URLSearchParams(o);

async function postInstagram() {
  const c = await api(`${GRAPH}/${E.IG_USER_ID}/media`, { method: 'POST', body: form({ media_type: 'REELS', upload_type: 'resumable', caption, share_to_feed: 'true', thumb_offset: '900', access_token: E.IG_TOKEN }) });
  await api(c.uri, { method: 'POST', headers: { Authorization: `OAuth ${E.IG_TOKEN}`, offset: '0', file_size: String(size) }, body: bytes });
  for (let i = 0; i < 40; i++) {
    const s = await api(`${GRAPH}/${c.id}?fields=status_code,status&access_token=${E.IG_TOKEN}`);
    if (s.status_code === 'FINISHED') break;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('Instagram processing failed: ' + JSON.stringify(s));
    await sleep(6000);
  }
  const p = await api(`${GRAPH}/${E.IG_USER_ID}/media_publish`, { method: 'POST', body: form({ creation_id: c.id, access_token: E.IG_TOKEN }) });
  return p.id;
}

async function postFacebook() {
  const s = await api(`${GRAPH}/${E.FB_PAGE_ID}/video_reels`, { method: 'POST', body: form({ upload_phase: 'start', access_token: E.FB_PAGE_TOKEN }) });
  await api(s.upload_url, { method: 'POST', headers: { Authorization: `OAuth ${E.FB_PAGE_TOKEN}`, offset: '0', file_size: String(size) }, body: bytes });
  const f = await api(`${GRAPH}/${E.FB_PAGE_ID}/video_reels`, { method: 'POST', body: form({ upload_phase: 'finish', video_id: s.video_id, video_state: 'PUBLISHED', description: caption, access_token: E.FB_PAGE_TOKEN }) });
  return f.post_id || s.video_id;
}

const rec = { clip: name, at: new Date().toISOString() };
if (E.ONLY !== 'fb') try { try { rec.ig = await postInstagram(); } catch (e1) { console.log('Instagram first try failed, retrying: ' + String(e1.message).slice(0, 200)); await sleep(20000); rec.ig = await postInstagram(); } console.log('Instagram posted', rec.ig); } catch (e) { rec.igErr = String(e.message).slice(0, 300); console.log('::error::Instagram failed: ' + rec.igErr); }
if (E.ONLY !== 'ig') try { rec.fb = await postFacebook(); console.log('Facebook posted', rec.fb); } catch (e) { rec.fbErr = String(e.message).slice(0, 300); console.log('::error::Facebook failed: ' + rec.fbErr); }
// Mark as done only if at least one platform worked, so a total failure retries next run
if (rec.ig || rec.fb) { posted.push(rec); writeFileSync('state/posted.json', JSON.stringify(posted, null, 1) + '\n'); }
if (rec.igErr || rec.fbErr) process.exitCode = 1;
