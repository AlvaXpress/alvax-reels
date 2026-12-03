// Draws original AlvaX hoodie mockups (own artwork, no third-party images) as 1080x1920 PNGs.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const colours = [
  { name: 'black', body: '#171717', shade: '#0d0d0d', line: '#2c2c2c', bg1: '#d9d3c5', bg2: '#bdb5a2', a: '#F4F1EA', x: '#C9A66B' },
  { name: 'bone', body: '#E9E4D8', shade: '#cfc8b8', line: '#b9b2a2', bg1: '#2a2a2a', bg2: '#0f0f0f', a: '#171717', x: '#8F6F3A' },
  { name: 'navy', body: '#22304f', shade: '#162038', line: '#33466e', bg1: '#e7e2d6', bg2: '#c9c2b0', a: '#F4F1EA', x: '#C9A66B' },
];
const svg = c => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000">
 <ellipse cx="500" cy="905" rx="300" ry="24" fill="#000" opacity=".18"/>
 <path d="M300 360 L168 470 L120 770 Q118 796 142 800 L236 810 Q262 812 268 786 L304 560 Z" fill="${c.body}" stroke="${c.line}" stroke-width="3"/>
 <path d="M700 360 L832 470 L880 770 Q882 796 858 800 L764 810 Q738 812 732 786 L696 560 Z" fill="${c.body}" stroke="${c.line}" stroke-width="3"/>
 <path d="M118 748 L236 790 L240 818 Q240 830 228 830 L142 822 Q116 818 118 792 Z" fill="${c.shade}" opacity=".55"/>
 <path d="M882 748 L764 790 L760 818 Q760 830 772 830 L858 822 Q884 818 882 792 Z" fill="${c.shade}" opacity=".55"/>
 <path d="M300 350 C300 332 332 314 380 306 L620 306 C668 314 700 332 700 350 L722 790 Q722 818 696 818 L304 818 Q278 818 278 790 Z" fill="${c.body}" stroke="${c.line}" stroke-width="3"/>
 <path d="M278 780 L722 780 L722 818 Q722 826 696 826 L304 826 Q278 826 278 818 Z" fill="${c.shade}" opacity=".5"/>
 <path d="M350 330 C336 170 664 170 650 330 C624 296 376 296 350 330 Z" fill="${c.body}" stroke="${c.line}" stroke-width="3"/>
 <path d="M384 318 C396 232 604 232 616 318 C590 350 410 350 384 318 Z" fill="${c.shade}"/>
 <path d="M452 352 Q448 440 454 520" stroke="${c.line}" stroke-width="9" fill="none" stroke-linecap="round"/>
 <path d="M548 352 Q552 440 546 520" stroke="${c.line}" stroke-width="9" fill="none" stroke-linecap="round"/>
 <rect x="447" y="516" width="14" height="30" rx="5" fill="${c.line}"/><rect x="539" y="516" width="14" height="30" rx="5" fill="${c.line}"/>
 <path d="M372 650 L628 650 L652 772 L348 772 Z" fill="${c.shade}" opacity=".32" stroke="${c.line}" stroke-width="3"/>
 <path d="M500 590 L500 650" stroke="${c.line}" stroke-width="0"/>
 <text x="568" y="478" font-family="Space Grotesk, Inter, sans-serif" font-weight="700" font-size="58" letter-spacing="-3" fill="${c.a}">A<tspan fill="${c.x}">X</tspan></text>
</svg>`;
const page = c => `<html><body style="margin:0;width:1080px;height:1920px;background:radial-gradient(circle at 50% 42%, ${c.bg1}, ${c.bg2});display:flex;align-items:center;justify-content:center;overflow:hidden"><link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&display=swap" rel="stylesheet"><div style="width:1180px;height:1180px;margin-top:-120px">${svg(c)}</div></body></html>`;
mkdirSync('designs', { recursive: true });
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
for (const c of colours) { await p.setContent(page(c)); await p.waitForTimeout(200); await p.screenshot({ path: `designs/hoodie-${c.name}.png` }); }
await b.close(); console.log('mockups done');
