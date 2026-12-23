"""Nimmt die Stimmen der Coaches auf und packt sie nach public/stimmen.

Modell: Qwen3-TTS 1.7B Base (Apache-2.0). Die Stimmen sind frei erfunden (Beschreibung in stimmen.json, Probe in <coach>.mp3)
und ahmen keinen echten Menschen nach. Jede Aufnahme wird mit einer Spracherkennung gegengeprüft.

Einrichtung: pip install torch qwen-tts faster-whisper, dazu ffmpeg. Aufruf: npm run stimmen
Schon vorhandene Aufnahmen (Ordner STIMMEN_CACHE oder das fertige Paket) bleiben, nur neue Sätze werden gesprochen.
Einen Coach mit neuer Stimme ganz neu aufnehmen: npm run stimmen -- neu hook
"""
import difflib, hashlib, json, os, re, subprocess, sys, time
from pathlib import Path
import numpy as np, soundfile as sf, torch

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
CACHE = Path(os.environ.get('STIMMEN_CACHE', HERE / 'cache'))
TTS = os.environ.get('STIMMEN_TTS', 'Qwen/Qwen3-TTS-12Hz-1.7B-Base')
ASR = os.environ.get('STIMMEN_ASR', 'small')
BATCH, TRIES = 56, 4
VOICES = json.loads((HERE / 'stimmen.json').read_text())
LIST = json.loads(subprocess.check_output(['npx', 'tsx', str(HERE / 'liste.ts')], cwd=ROOT))

INDEX = ROOT / 'src/data/stimmen.json'


def packed(cid):
    """Satz -> mp3 aus dem fertigen Paket. So bleibt alles erhalten, auch wenn der Zwischenspeicher fehlt."""
    entry = json.loads(INDEX.read_text()).get(cid) if INDEX.exists() else None
    file = ROOT / 'public/stimmen' / entry['file'] if entry else None
    if not file or not file.exists():
        return {}
    blob = file.read_bytes()
    return {x: blob[a:a + n] for x, (a, n) in entry['clips'].items()}


key = lambda t: hashlib.sha1(t.encode()).hexdigest()[:12]
norm = lambda t: re.sub(r'[^a-zäöüß]', '', t.lower())


def rate(text, heard, seconds):
    """1 = genau verstanden. Zu lange Aufnahmen (Modell redet weiter) fallen durch."""
    a, b = norm(text), norm(heard)
    if seconds > 2.0 + len(text) / 7 or seconds < len(text) / 32:
        return 0.0
    return difflib.SequenceMatcher(None, a, b).ratio()


def trim(x, sr):
    loud = np.flatnonzero(np.abs(x) > 0.012)
    if not len(loud):
        return x
    x = x[max(0, loud[0] - int(0.04 * sr)): loud[-1] + int(0.12 * sr)].copy()
    n = int(0.03 * sr)
    x[-n:] *= np.linspace(1, 0, n)
    rms = np.sqrt(np.mean(x[np.abs(x) > 0.02] ** 2)) if (np.abs(x) > 0.02).any() else 0.1
    return np.clip(x * min(0.13 / rms, 0.97 / np.abs(x).max()), -1, 1)


def lean_decoder(tts):
    """Entpackt einzeln und ohne die lange Stimmprobe davor: spart Speicher und viel Zeit. Der weggelassene Anfang wird mit Stille aufgefüllt."""
    st, ref = tts.model.speech_tokenizer, [0]
    full = st.decode

    def decode(items):
        out, sr = [], 24000
        for y in items:
            c = y['audio_codes']
            cut = max(0, ref[0] - 15)
            w, sr = full([{'audio_codes': c[cut:]}])
            per = len(w[0]) / (len(c) - cut)
            out.append(np.concatenate([np.zeros(int(round(cut * per)), dtype=w[0].dtype), w[0]]))
        return out, sr
    st.decode = decode
    return ref


def record(ids, fresh=False):
    from faster_whisper import WhisperModel
    from qwen_tts import Qwen3TTSModel
    import librosa
    tts = Qwen3TTSModel.from_pretrained(TTS, device_map='cpu', dtype=torch.bfloat16, attn_implementation='sdpa')
    ref_len = lean_decoder(tts)
    asr = WhisperModel(ASR, device='cpu', compute_type='int8')
    for cid in ids:
        out = CACHE / cid
        out.mkdir(parents=True, exist_ok=True)
        score_file = out / 'noten.json'
        score = json.loads(score_file.read_text()) if score_file.exists() else {}
        have = {} if fresh else packed(cid)
        if fresh:
            score = {}
        lines = [x for x in LIST[cid] if key(x) in score or x not in have]
        ref, sr = librosa.load(HERE / f'{cid}.mp3', sr=24000)
        prompt = tts.create_voice_clone_prompt(ref_audio=(ref, sr), ref_text=VOICES[cid]['sample'])
        ref_len[0] = int(prompt[0].ref_code.shape[0])
        for t in range(TRIES):
            todo = [x for x in lines if score.get(key(x), 0) < (0.9 if len(x) > 14 else 0.75)]
            if not todo:
                break
            todo.sort(key=len)
            for i in range(0, len(todo), BATCH):
                part = todo[i:i + BATCH]
                torch.manual_seed(1000 * t + i)
                t0 = time.time()
                wavs, sr = tts.generate_voice_clone(text=part, language=['German'] * len(part), voice_clone_prompt=prompt, max_new_tokens=int(30 + len(part[-1]) * 1.5))
                for text, w in zip(part, wavs):
                    w = trim(np.asarray(w, dtype=np.float32), sr)
                    seg, _ = asr.transcribe(librosa.resample(w, orig_sr=sr, target_sr=16000), language='de', beam_size=1, condition_on_previous_text=False)
                    heard = ' '.join(s.text for s in seg)
                    r = rate(text, heard, len(w) / sr)
                    if r > score.get(key(text), -1):
                        score[key(text)] = r
                        sf.write(out / f'{key(text)}.wav', w, sr)
                score_file.write_text(json.dumps(score))
                print(cid, f'Versuch {t + 1}', f'{i + len(part)}/{len(todo)}', f'{time.time() - t0:.0f}s', flush=True)
        weak = sorted((round(score[key(x)], 2), x) for x in lines if score[key(x)] < 0.8)
        print(cid, 'fertig, unsicher:', weak, flush=True)


def pack():
    dest = ROOT / 'public/stimmen'
    dest.mkdir(exist_ok=True)
    index = {}
    for cid, texts in LIST.items():
        blob, clips, old_clips = b'', {}, packed(cid)
        for x in texts:
            wav = CACHE / cid / f'{key(x)}.wav'
            if not wav.exists() and x not in old_clips:
                continue
            mp3 = old_clips[x] if not wav.exists() else subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(wav), '-ac', '1', '-ar', '24000', '-b:a', '48k', '-map_metadata', '-1', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'])
            clips[x] = [len(blob), len(mp3)]
            blob += mp3
        if not clips:
            continue
        for old in dest.glob(f'{cid}-*.bin'):
            old.unlink()
        name = f'{cid}-{hashlib.sha1(blob).hexdigest()[:8]}.bin'
        (dest / name).write_bytes(blob)
        index[cid] = {'file': name, 'clips': clips}
        print(cid, len(clips), 'von', len(texts), f'{len(blob) / 1e6:.1f} MB')
    INDEX.write_text(json.dumps(index, ensure_ascii=False, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    args = sys.argv[1:]
    if args[:1] == ['neu']:
        record(args[1:], fresh=True)
    elif args[:1] != ['packen']:
        record(args or list(LIST))
    pack()
