"""맥북의 원본 효과음에서 필요한 구간만 잘라 assets/sfx/*.mp3를 만든다.

  python tools/sounds.py <원본 mp3 폴더>

(게임 이름, 원본 파일명 일부, 시작 초, 길이 초, 최대 음량, 추가 ffmpeg 필터)"""
import pathlib, subprocess, sys
import numpy as np

SRC, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parent.parent / "assets/sfx"
SR = 32000
down = lambda r: f"asetrate={int(SR * r)},aresample={SR}"
BANK = [
    # 추격자
    ("click", "light-switch-turn-on", 0.04, 0.45, 0.5, ""),
    ("jump", "whish-104656", 0.25, 0.8, 0.5, ""),
    ("jump2", "simple-whoosh-02", 0.75, 0.7, 0.45, down(1.35)),
    ("roll", "simple-whoosh-02", 0.6, 1.1, 0.5, ""),
    ("swing", "swing3-94210", 0.08, 0.6, 0.5, ""),
    ("swing2", "whoosh-cinematic", 0.25, 0.9, 0.5, down(1.2)),
    ("head", "hit-metal-pipe", 0.0, 1.0, 0.75, down(0.78)),
    ("hit", "hit-94706", 0.08, 0.5, 0.8, ""),
    ("gore", "squishy-gore", 20.75, 0.6, 0.7, ""),
    ("hurt", "gasp-sfx-351568", 0.05, 0.6, 0.75, ""),
    ("ult", "bass-drop-3", 0.0, 2.05, 0.95, ""),
    ("loot", "bell-sound-effect", 0.0, 1.2, 0.4, down(1.26)),
    ("heal", "bell-sound-effect", 0.0, 2.2, 0.45, ""),
    ("ring", "ear-ringing", 0.15, 5.0, 0.4, ""),
    ("heart", "heartbeat-sound", 0.36, 1.45, 0.85, ""),
    # 괴물: 숨을 들이쉬는 소리(warn), 내뱉는 소리(spit), 떨어지는 소리(land), 쓰러지는 소리(die)
    ("warn0", "whispering-wake-up", 2.9, 1.5, 0.7, down(0.88)),
    ("spit0", "glassy-stone-windchime", 62.25, 1.4, 0.6, down(1.2)),
    ("land0", "glass-shatter-7", 0.05, 1.1, 0.6, ""),
    ("die0", "glass-shattering-511316", 0.0, 1.9, 0.7, ""),
    ("warn1", "creepy-moan", 9.6, 1.7, 0.85, down(0.8)),
    ("spit1", "earthquake-remix", 0.34, 1.9, 0.9, "highpass=45"),
    ("land1", "boom-impact", 0.0, 1.3, 0.75, down(1.15)),
    ("die1", "boom-impact", 0.0, 3.2, 0.95, down(0.7)),
    ("warn2", "groaning-metal", 2.95, 1.7, 0.75, ""),
    ("spit2", "metal-sfx-651865", 0.0, 1.2, 0.7, ""),
    ("land2", "glass-shattering-511316", 1.6, 0.8, 0.55, down(0.8)),
    ("die2", "groaning-metal", 3.0, 2.8, 0.85, down(0.72)),
    ("warn3", "random-monster-sounds-2", 0.3, 1.3, 0.9, down(0.85)),
    ("spit3", "short-monster-scream", 0.35, 1.6, 0.95, down(0.85)),
    ("land3", "shotgun-03", 0.0, 1.1, 0.7, "lowpass=2600"),
    ("die3", "scary-scream", 0.15, 2.0, 0.85, down(0.62)),
    ("warn4", "metal-scraping", 1.2, 1.1, 0.7, ""),
    ("spit4", "sword-slash", 0.05, 0.75, 0.75, ""),
    ("land4", "knife-slice", 0.15, 0.6, 0.6, ""),
    ("die4", "lightsaber-clash", 0.05, 1.4, 0.8, down(0.72)),
    ("warn5", "processed-cello", 0.15, 2.2, 0.8, down(0.8)),
    ("spit5", "water-splash", 0.0, 1.0, 0.8, down(0.9)),
    ("land5", "water-splash", 0.0, 0.9, 0.55, down(1.25)),
    ("die5", "processed-cello", 0.9, 3.4, 0.9, down(0.55)),
    ("warn6", "cathedral-organ", 2.2, 2.4, 0.9, down(0.62)),
    ("spit6", "laser-41805", 0.0, 2.3, 0.7, down(0.6)),
    ("land6", "boom-impact", 0.0, 2.4, 0.95, down(0.85)),
    ("die6", "big-bell-128552", 0.0, 5.2, 0.95, down(0.6)),
    ("appear", "scary-riser", 0.3, 1.6, 0.45, ""),
    ("train", "subway-train-enters", 3.0, 11.0, 0.5, ""),
    # 방송
    ("tvon", "tv-television-on-off", 0.05, 0.6, 0.7, ""),
    ("tvoff", "tv-off-91795", 1.05, 0.7, 0.7, ""),
    ("chime", "ding-dong", 0.0, 2.4, 0.55, ""),
    ("glitch1", "glitch-effect-1", 0.1, 1.0, 0.45, ""),
    ("glitch2", "glitch-sound-effect-443130", 0.0, 1.5, 0.45, ""),
    ("glitch3", "glitch-effect-3", 4.0, 1.4, 0.45, ""),
    ("glitch4", "glitch-sfx-479202", 7.2, 1.6, 0.45, ""),
    ("feedback", "microphone-feedback", 0.1, 2.3, 0.35, ""),
    ("feedback2", "strange-feedback", 0.1, 1.3, 0.45, ""),
    ("riser", "riser-hole", 1.9, 2.9, 0.6, ""),
]
# 이음매가 들리지 않게 끝을 처음에 겹쳐 반복한다
LOOPS = [
    ("tape", "tape-noisy", 1.0, 7.0, 0.35, ""),
    ("wind", "wind-blowing", 8.0, 12.0, 0.5, ""),
    ("sea", "deep-sea-underwater", 40.0, 12.0, 0.6, ""),
]


def find(part):
    hit = sorted(SRC.glob(f"*{part}*.mp3"))
    assert hit, part
    return hit[0]


def pcm(part, at, sec, flt):
    chain = f"aresample={SR}" + ("," + flt if flt else "")
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(at), "-t", str(sec), "-i", find(part), "-ac", "1",
                          "-af", chain, "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def write(name, x, peak, rate="48k"):
    x = x / (np.abs(x).max() + 1e-6) * peak
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-b:a", rate,
                    str(OUT / f"{name}.mp3")], input=x.astype(np.float32).tobytes(), check=True)


OUT.mkdir(parents=True, exist_ok=True)
used = {}
for name, part, at, sec, peak, flt in BANK:
    x = pcm(part, at, sec, flt)
    n = min(len(x) // 3, int(0.25 * SR))
    x[:64] *= np.linspace(0, 1, 64)
    x[-n:] *= np.linspace(1, 0, n) ** 1.5
    assert np.abs(x).max() > 0.004, f"{name}: 무음"
    write(name, x, peak)
    used.setdefault(find(part).name, []).append(name)
for name, part, at, sec, peak, flt in LOOPS:
    x = pcm(part, at, sec + 1.0, flt)
    n = SR
    k = np.linspace(0, 1, n)
    y = x[:-n].copy()
    y[:n] = y[:n] * np.sqrt(k) + x[-n:] * np.sqrt(1 - k)
    write(name, y, peak, "40k")
    used.setdefault(find(part).name, []).append(name)
# 발소리: 가장 또렷한 네 걸음
x = pcm("concrete-footsteps", 0, 60, "")
env = np.array([np.abs(x[i:i + 320]).max() for i in range(0, len(x) - 320, 320)])
on = [i for i in range(12, len(env) - 40) if env[i] == env[i - 12:i + 25].max() and env[i - 6:i - 2].mean() < env[i] * 0.18]
for k, i in enumerate(sorted(sorted(on, key=lambda i: -env[i])[:4])):
    s = x[i * 320 - 500: i * 320 + 6400].copy()
    s[-3200:] *= np.linspace(1, 0, 3200)
    write(f"step{k + 1}", s, 0.5)
used.setdefault(find("concrete-footsteps").name, []).append("step1–4")
(OUT / "SOURCES.md").write_text("# 효과음 출처\n\n맥북에 보관된 원본에서 필요한 구간만 잘라 음높이와 음량을 조정했다. "
    "원본의 이용 조건은 각 배포처(Pixabay의 SoundReality, freesound_community, DRAGON-STUDIO)를 따른다. 효과음만 따로 떼어 배포하지 않는다.\n\n"
    "| 원본 파일 | 게임에서 쓰는 이름 |\n| --- | --- |\n" + "".join(f"| {k} | {', '.join(v)} |\n" for k, v in sorted(used.items())))
print(len(list(OUT.glob("*.mp3"))), "개,", sum(f.stat().st_size for f in OUT.glob("*.mp3")) // 1024, "KB, 원본", len(used), "개, 발소리 후보", len(on))
