// Builds one rotating promo reel from the hoodie scenes: captions + voice + music + thumbnail.
// Env: THEME=<index> LANG_REEL=en|hi NOVOICE=1. Writes out/design-reel.mp4, out/cover.jpg, out/design-reel.txt
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
const cfg = JSON.parse(readFileSync('scripts/rotation.json', 'utf8'));
const brand = JSON.parse(readFileSync('captions.json', 'utf8'));
const day = Math.floor(Date.now() / 864e5);
const ti = (process.env.THEME !== undefined ? Number(process.env.THEME) : day) % cfg.themes.length;
const theme = cfg.themes[ti];
const LANG = process.env.LANG_REEL || (day % 2 ? 'hi' : 'en');
const music = cfg.tracks[ti % cfg.tracks.length];
const FONT = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf'].find(existsSync);
const run = (c, a) => { const r = spawnSync(c, a, { encoding: 'utf8' }); if (r.status !== 0) throw new Error(`${c} failed (${r.status} ${r.error || ''}): ${String(r.stderr || '').slice(-400)} ${String(r.stdout || '').slice(-200)}`); return r.stdout; };
const dur = f => parseFloat(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]));
mkdirSync('out/tmp', { recursive: true });
const [voice, rate] = cfg.voices[LANG];
let haveVoice = process.env.NOVOICE !== '1';
const scenes = [...theme.scenes, { end: true, say: { en: 'Cash on Delivery across India. DM to order.', hi: 'पूरे भारत में कैश ऑन डिलीवरी। ऑर्डर के लिए DM करें।' } }];
const parts = []; const vlist = [];
scenes.forEach((s, i) => {
  let d = s.end ? 4 : 3.4, vf = null;
  if (haveVoice) {
    vf = `out/tmp/v${i}.mp3`;
    const r = spawnSync('python3', ['-m', 'edge_tts', '--voice', voice, `--rate=${rate}`, '--text', s.say[LANG], '--write-media', vf], { encoding: 'utf8' });
    const okFile = existsSync(vf) && statSync(vf).size > 1000;
    console.log(`voice ${i}: status ${r.status}, file ${okFile ? statSync(vf).size : 'missing'} ${String(r.stderr || '').slice(-200)}`);
    if (r.status !== 0 || !okFile) { console.log('::warning::Voice unavailable, silent reel.'); haveVoice = false; vf = null; }
    else d = Math.max(d, dur(vf) + 0.6);
  }
  const fr = Math.round(d * 30); const out = `out/tmp/s${i}.mp4`;
  const fade = `alpha='min(1,t/0.4)'`;
  const t = (txt, size, y, col, box) => { const sz = Math.min(size, Math.floor(980 / (txt.length * 0.69))); return `drawtext=fontfile=${FONT}:text='${txt}':fontsize=${sz}:fontcolor=${col}:x=(w-text_w)/2:y=${y}:${fade}` + (box ? ':box=1:boxcolor=0xF4F1EA@0.9:boxborderw=26' : ''); };
  let args, vfx;
  if (s.end) {
    args = ['-f', 'lavfi', '-i', `color=c=0x111111:s=1080x1920:r=30:d=${d}`];
    vfx = [t('ALVAX', 190, 640, 'white'), 'drawbox=x=420:y=880:w=240:h=8:color=0xC9A66B:t=fill', t('DM TO ORDER', 84, 960, 'white'), t('CASH ON DELIVERY', 54, 1090, '0xC9A66B'), t('WhatsApp +91 89715 92040', 42, 1230, 'white')].join(',');
  } else {
    const z = s.zoom || { max: 1.12, cx: 0.5, cy: 0.5 };
    args = ['-loop', '1', '-t', String(d), '-i', `designs/scene-${s.img}.png`];
    vfx = `scale=1620:2880,zoompan=z='min(1.0+${z.max - 1}*on/${fr},${z.max})':x='max(0,min(iw-iw/zoom,iw*${z.cx}-iw/zoom/2))':y='max(0,min(ih-ih/zoom,ih*${z.cy}-ih/zoom/2))':d=${fr}:s=1080x1920:fps=30,` + [t(s.big, 88, 230, '0x171717', 1), t(s.sub, 56, 1560, '0x171717', 1)].join(',');
  }
  run('ffmpeg', ['-v', 'error', '-y', ...args, '-vf', vfx, '-t', String(d), '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-an', out]);
  parts.push(out); vlist.push({ vf, d });
});
writeFileSync('out/tmp/v.txt', parts.map(p => `file '${p.replace('out/tmp/', '')}'`).join('\n'));
run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', 'out/tmp/v.txt', '-c', 'copy', 'out/tmp/video.mp4']);
const total = dur('out/tmp/video.mp4');
const inputs = ['-i', 'out/tmp/video.mp4', '-stream_loop', '-1', '-i', music]; const filt = []; const labels = []; let start = 0; let n = 2;
vlist.forEach(v => { if (v.vf) { inputs.push('-i', v.vf); const ms = Math.round(start * 1000 + 200); filt.push(`[${n}:a]adelay=${ms}|${ms},volume=1.7[v${n}]`); labels.push(`[v${n}]`); n++; } start += v.d; });
filt.push(`[1:a]volume=${cfg.musicVolume},afade=t=out:st=${(total - 1.2).toFixed(2)}:d=1.2,atrim=0:${total.toFixed(2)}[m]`);
filt.push(`[m]${labels.join('')}amix=inputs=${labels.length + 1}:duration=first:normalize=0[a]`);
run('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', filt.join(';'), '-map', '0:v', '-map', '[a]', '-t', total.toFixed(2), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', 'out/design-reel.mp4']);
run('ffmpeg', ['-v', 'error', '-y', '-ss', '0.9', '-i', 'out/design-reel.mp4', '-frames:v', '1', '-q:v', '2', 'out/cover.jpg']);   // thumbnail = the hook frame (used as thumb_offset 900 ms)
writeFileSync('out/design-reel.txt', theme.caption);
console.log(`Done: theme ${theme.name}, ${total.toFixed(1)}s, voice: ${haveVoice ? LANG + ' ' + voice : 'none (preview)'}`);
