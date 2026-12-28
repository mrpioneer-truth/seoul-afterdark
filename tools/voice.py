"""대본(tools/script.py)을 음성으로 바꿔 assets/news/*.mp3와 src/news.js를 만든다.

  pip install sherpa-onnx numpy scipy
  python tools/voice.py <sherpa-onnx-supertonic-3-tts-int8 모델 폴더>

음성 합성: Supertonic 3 (Supertone Inc., MIT). 뒤로 갈수록 방송 신호가 무너진다."""
import json, pathlib, subprocess, sys
import numpy as np
import sherpa_onnx
from scipy.signal import butter, fftconvolve, sosfilt
from script import A, BULLETINS, R

ROOT = pathlib.Path(__file__).resolve().parent.parent
M = pathlib.Path(sys.argv[1])
SR = 44100
S = sherpa_onnx
tts = S.OfflineTts(S.OfflineTtsConfig(model=S.OfflineTtsModelConfig(num_threads=2, supertonic=S.OfflineTtsSupertonicModelConfig(
    duration_predictor=str(M / "duration_predictor.int8.onnx"), text_encoder=str(M / "text_encoder.int8.onnx"),
    vector_estimator=str(M / "vector_estimator.int8.onnx"), vocoder=str(M / "vocoder.int8.onnx"),
    tts_json=str(M / "tts.json"), unicode_indexer=str(M / "unicode_indexer.bin"), voice_style=str(M / "voice.bin")))))
rng = np.random.default_rng(217)


def say(text, voice, speed):
    g = S.GenerationConfig()
    g.sid, g.num_steps, g.speed = {A: 4, R: 7}[voice], 12, speed
    g.extra["lang"] = "ko"
    x = np.array(tts.generate(text, g).samples, np.float32)
    loud = np.where(np.abs(x) > 0.012)[0]
    x = x[max(0, loud[0] - 900): loud[-1] + 2600]
    return x / (np.abs(x).max() + 1e-6) * 0.8


def band(x, lo, hi):
    return sosfilt(butter(3, [lo, hi], "band", fs=SR, output="sos"), x)


def warp(x, rate):
    """rate: 표본마다의 재생 속도. 테이프처럼 속도와 음높이가 함께 변한다."""
    pos = np.cumsum(np.broadcast_to(rate, len(x) * 2).astype(np.float64))
    pos = pos[pos < len(x) - 1]
    return np.interp(pos, np.arange(len(x)), x)


def wow(x, base, depth, hz):
    t = np.arange(len(x) * 2) / SR
    return warp(x, base * (1 + depth * np.sin(2 * np.pi * hz * t)))


def room(x, sec, wet):
    n = int(sec * SR)
    ir = rng.normal(size=n) * np.exp(-np.linspace(0, 7, n))
    ir /= np.sqrt((ir ** 2).sum())
    y = fftconvolve(np.pad(x, (0, n // 2)), band(ir, 200, 5200))[: len(x) + n // 2]
    return np.pad(x, (0, n // 2)) * (1 - wet * 0.4) + y * wet


def add(x, y, at=0):
    out = np.zeros(max(len(x), len(y) + at))
    out[: len(x)] += x
    out[at: at + len(y)] += y
    return out


def treat(z, c, i, x, voice, last):
    """구역이 바뀔수록 정상 뉴스에서 멀어진다."""
    if z < 2:
        return band(x, 130, 9500)
    if z == 2:
        return wow(band(x, 150, 7600), 1 - 0.012 * c, 0.004 * c, 0.7)
    if z == 3:
        x = band(x, 170, 7000)
        if c == 1 and i == 1:  # 프롬프터가 조금 미끄럽습니다
            return warp(x, np.interp(np.arange(len(x) * 2), [0, len(x) * 0.45, len(x) * 1.3], [1, 0.97, 0.66]))
        return wow(x, 0.975, 0.006 + 0.003 * c, 0.9)
    if z == 4:
        y = wow(band(x, 180, 6400), 0.95, 0.008, 0.6)
        return add(y, wow(band(x, 180, 3000), 0.935, 0.012, 1.3) * 0.34, 700)
    if z == 5:
        if voice == R:
            return np.tanh(band(x, 480, 2900) * 2.6) * 0.62
        if last:  # 귀하의 안방입니다: 잡음도 울림도 없이 바로 곁에서
            return x * 0.72
        return room(wow(band(x, 190, 5600), 0.935, 0.012, 0.5), 1.1, 0.3)
    if last:
        return x * 0.62
    y = wow(band(x, 190, 5200), 0.89, 0.018, 0.4)
    ghost = room(wow(band(x, 260, 2400), 0.70, 0.02, 0.8), 1.6, 0.8)
    return room(add(y, ghost * 0.3, 1500), 1.3, 0.28)


out = []
total = 0
for z, b in enumerate(BULLETINS):
    cues = []
    for c, cue in enumerate(b["cues"]):
        track, marks = np.zeros(int(0.06 * SR)), []
        for i, (text, spoken, voice) in enumerate(cue):
            last = z >= 5 and c == len(b["cues"]) - 1 and i == len(cue) - 1
            speed = 1.12 if voice == R else [1.2, 1.2, 1.16, 1.14, 1.1, 1.08, 1.02][z]
            x = treat(z, c, i, say(spoken or text, voice, speed), voice, last)
            marks.append([text, round(len(track) / SR, 2)] + ([1] if voice == R else []))
            gap = 0.75 if last else 0.3
            track = np.concatenate([track, x, np.zeros(int((0.7 if z >= 5 and i == len(cue) - 2 else gap) * SR))])
        name = f"{z + 1}-{c + 1}"
        quiet = z >= 5 and c == len(b["cues"]) - 1
        level = "volume=0.95" if quiet else "acompressor=threshold=0.08:ratio=3:attack=6:release=120:makeup=2.4,alimiter=limit=0.85"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-af", level,
                        "-ar", "24000", "-b:a", "40k", str(ROOT / f"assets/news/{name}.mp3")],
                       input=track.astype(np.float32).tobytes(), check=True)
        d = round(len(track) / SR, 2)
        total += d
        cues.append(dict(id=name, d=d, lines=marks))
        print(name, d, flush=True)
    out.append(dict(tag=b["tag"], time=b["time"], place=b["place"], cues=cues))
print("합계", round(total, 1), "초")
(ROOT / "src/news.js").write_text(
    "'use strict';\n// tools/voice.py가 tools/script.py에서 생성한다. 직접 고치지 않는다.\n"
    "// lines: [자막, 시작 초, 1이면 현장 기자]\nconst NEWS = " + json.dumps(out, ensure_ascii=False, indent=1) + ";\n"
    "if (typeof module !== 'undefined') module.exports = { NEWS };\n")
