// Builds one rotating promo reel from the hoodie scenes: captions + voice + music + thumbnail.
// Env: THEME=<index> LANG_REEL=en|hi NOVOICE=1. Writes out/design-reel.mp4, out/cover.jpg, out/design-reel.txt
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
const cfg = JSON.parse(readFileSync('scripts/rotation.json', 'utf8'));
cfg.themes = JSON.parse(readFileSync('scripts/reel-themes.json', 'utf8')).themes;
const brand = JSON.parse(readFileSync('captions.json', 'utf8'));
const day = Math.floor(Date.now() / 864e5);
const nPosted = existsSync('state/posted.json') ? JSON.parse(readFileSync('state/posted.json', 'utf8')).length : day;   // rotate by how many posts went out, so 3 a day never repeat
const T = JSON.parse(readFileSync('scripts/reel-themes.json', 'utf8')).themes.length;
const ti = (process.env.THEME ? Number(process.env.THEME) : nPosted) % T;
const theme = cfg.themes[ti];
const LANGS = ['en', 'hi', 'kn'];   // English, Hindi, Kannada take turns
const LANG = process.env.LANG_REEL || LANGS[Math.floor(nPosted / T) % LANGS.length];
const music = cfg.tracks[ti % cfg.tracks.length];
const FONT = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf'].find(existsSync);
const run = (c, a) => { const r = spawnSync(c, a, { encoding: 'utf8' }); if (r.status !== 0) throw new Error(`${c} failed (${r.status} ${r.error || ''}): ${String(r.stdout || "").slice(-160)} ${String(r.stderr || "").slice(-200)}`); return r.stdout; };
const dur = f => parseFloat(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]));
mkdirSync('out/tmp', { recursive: true });
const [voice, rate] = cfg.voices[LANG];
let haveVoice = process.env.NOVOICE !== '1';
const heroes = JSON.parse(readFileSync('scripts/heroes.json', 'utf8'));
const vi = Math.floor(nPosted / T / LANGS.length);   // a different phrasing each time the theme comes round
const pick = (v, k) => Array.isArray(v) ? v[k % v.length] : v;
const scenes = [{ ...theme.scenes[0], ...heroes[nPosted % heroes.length] }, ...theme.scenes.slice(1), { end: true, say: cfg.endLines }].map(s => ({ ...s, line: pick(s.say[LANG], s.end ? nPosted : vi) }));
run('python3', ['scripts/colorreel.py', String(ti), 'out/tmp', String(nPosted)]);
const parts = []; const vlist = [];
scenes.forEach((s, i) => {
  let d = s.end ? 3 : 2.4, vf = null;
  if (haveVoice) {
    vf = `out/tmp/v${i}.mp3`;
    const r = spawnSync('python3', ['scripts/tts.py', LANG, voice, rate, vf, s.line], { encoding: 'utf8', env: { ...process.env, TTS_PITCH: cfg.pitch || '+0Hz' } });
    const okFile = existsSync(vf) && statSync(vf).size > 1000;
    console.log(`voice ${i}: status ${r.status}, file ${okFile ? statSync(vf).size : 'missing'} ${String(r.stdout || "").slice(-160)} ${String(r.stderr || "").slice(-200)}`);
    if (r.status !== 0 || !okFile) { if (process.env.DRY_RUN === '1' || process.env.ALLOW_SILENT === '1') { console.log('::warning::Voice unavailable, silent preview.'); haveVoice = false; vf = null; } else throw new Error('Voice unavailable: not posting a silent reel, next run will retry.'); }
    else d = Math.max(d, dur(vf) + 0.15);
  }
  const fr = Math.round(d * 30); const out = `out/tmp/s${i}.mp4`;
  const dirs = [`min(1.0+0.07*on/${fr},1.07)`, `max(1.07-0.07*on/${fr},1.0)`];
  const args = ['-loop', '1', '-t', String(d), '-i', `out/tmp/scene-${i}.png`];
  const vfx = `scale=1620:2880,zoompan=z='${dirs[i % 2]}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=${fr}:s=1080x1920:fps=30`;
  run('ffmpeg', ['-v', 'error', '-y', ...args, '-vf', vfx, '-t', String(d), '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-an', out]);
  parts.push(out); vlist.push({ vf, d });
});
writeFileSync('out/tmp/v.txt', parts.map(p => `file '${p.replace('out/tmp/', '')}'`).join('\n'));
run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', 'out/tmp/v.txt', '-c', 'copy', 'out/tmp/video.mp4']);
const total = dur('out/tmp/video.mp4');
const inputs = ['-i', 'out/tmp/video.mp4', '-stream_loop', '-1', '-i', music]; const filt = []; const labels = []; let start = 0; let n = 2;
vlist.forEach(v => { if (v.vf) { inputs.push('-i', v.vf); const ms = Math.round(start * 1000 + 200); filt.push(`[${n}:a]adelay=${ms}|${ms},volume=2.0[v${n}]`); labels.push(`[v${n}]`); n++; } start += v.d; });
filt.push(`[1:a]volume=${cfg.musicVolume},afade=t=out:st=${(total - 1.2).toFixed(2)}:d=1.2,atrim=0:${total.toFixed(2)}[m]`);
filt.push(`[m]${labels.join('')}amix=inputs=${labels.length + 1}:duration=first:normalize=0[a]`);
run('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', filt.join(';'), '-map', '0:v', '-map', '[a]', '-t', total.toFixed(2), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', 'out/design-reel.mp4']);
run('ffmpeg', ['-v', 'error', '-y', '-ss', '0.9', '-i', 'out/design-reel.mp4', '-frames:v', '1', '-q:v', '2', 'out/cover.jpg']);   // thumbnail = the hook frame (used as thumb_offset 900 ms)
writeFileSync('out/design-reel.txt', theme.caption);
console.log(`Done: theme ${theme.name}, ${total.toFixed(1)}s, voice: ${haveVoice ? LANG + ' ' + voice : 'none (preview)'}`);
