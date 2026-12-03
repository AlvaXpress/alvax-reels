# Free voiceover with fallbacks. Usage: tts.py <lang en|hi> <voice> <rate> <out.mp3> <text...>
import sys, asyncio, time, os
lang, voice, rate, out = sys.argv[1:5]; text = ' '.join(sys.argv[5:])
def ok(): return os.path.exists(out) and os.path.getsize(out) > 1000
async def edge():
    import edge_tts
    await edge_tts.Communicate(text, voice, rate=rate, pitch=os.environ.get('TTS_PITCH', '+0Hz')).save(out)
for attempt in range(3):
    try:
        asyncio.run(edge())
        if ok(): print('edge-tts ok'); sys.exit(0)
    except Exception as e: print('edge-tts try', attempt + 1, 'failed:', str(e)[:120])
    time.sleep(4 * (attempt + 1))
try:
    from gtts import gTTS
    gTTS(text, lang=lang, tld='co.in' if lang == 'en' else 'com').save(out)
    if ok(): print('gtts ok'); sys.exit(0)
except Exception as e: print('gtts failed:', str(e)[:160])
sys.exit(1)
