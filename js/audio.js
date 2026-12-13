window.AetherAudio = (function () {
  let ctx = null;
  let enabled = true;
  let masterGain = null;
  let beatTimer = null;
  let beatStep = 0;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.28;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, endFreq, duration, type, volume, delay = 0) {
    const c = ensureContext();
    if (!c || !masterGain) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(Math.max(30, freq), now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noiseBurst(duration, volume, highpassFreq = 600) {
    const c = ensureContext();
    if (!c || !masterGain) return;
    const length = Math.max(1, Math.floor(c.sampleRate * duration));
    const buffer = c.createBuffer(1, length, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = highpassFreq;
    const gain = c.createGain();
    gain.gain.setValueAtTime(volume, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start();
  }

  const API = {
    unlock() {
      ensureContext();
    },
    isEnabled() {
      return enabled;
    },
    toggle() {
      enabled = !enabled;
      if (!enabled) {
        this.stopPulse();
      }
      return enabled;
    },
    shoot(polarity) {
      if (polarity === "solar") {
        tone(680, 240, 0.065, "triangle", 0.09);
      } else {
        tone(540, 190, 0.07, "sawtooth", 0.075);
      }
    },
    polaritySwitch(polarity) {
      if (polarity === "solar") {
        tone(340, 680, 0.11, "sine", 0.18);
        tone(510, 920, 0.09, "triangle", 0.1, 0.02);
      } else {
        tone(640, 300, 0.11, "sine", 0.18);
        tone(420, 210, 0.09, "triangle", 0.1, 0.02);
      }
    },
    absorb(combo) {
      const pentatonic = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
      const note = pentatonic[Math.min(pentatonic.length - 1, Math.floor((combo - 1) * 0.8))];
      tone(note, note * 1.18, 0.14, "sine", 0.18);
      tone(note * 1.5, note * 1.5, 0.09, "triangle", 0.08, 0.02);
    },
    dash() {
      tone(280, 860, 0.14, "sawtooth", 0.15);
      noiseBurst(0.14, 0.14, 1200);
    },
    slashDetonate() {
      tone(920, 180, 0.18, "sawtooth", 0.22);
      noiseBurst(0.16, 0.18, 900);
    },
    burst() {
      tone(130, 520, 0.45, "sawtooth", 0.25);
      tone(261.63, 783.99, 0.42, "triangle", 0.2, 0.03);
      tone(392, 1046.5, 0.38, "sine", 0.18, 0.06);
      noiseBurst(0.32, 0.2, 500);
    },
    hit(isCrit) {
      if (isCrit) {
        tone(980, 420, 0.06, "triangle", 0.11);
      } else {
        tone(420, 190, 0.045, "sine", 0.065);
      }
    },
    kill(isBoss) {
      if (isBoss) {
        tone(160, 45, 0.65, "sawtooth", 0.35);
        tone(320, 70, 0.55, "square", 0.22, 0.05);
        noiseBurst(0.55, 0.32, 200);
      } else {
        tone(220, 65, 0.16, "triangle", 0.18);
        noiseBurst(0.11, 0.14, 450);
      }
    },
    hurt() {
      tone(170, 55, 0.28, "sawtooth", 0.32);
      noiseBurst(0.22, 0.25, 300);
    },
    upgrade() {
      tone(440, 440, 0.1, "triangle", 0.16, 0);
      tone(554.37, 554.37, 0.12, "triangle", 0.16, 0.07);
      tone(659.25, 880, 0.22, "sine", 0.2, 0.14);
    },
    bossWarning() {
      tone(180, 260, 0.22, "sawtooth", 0.22, 0);
      tone(180, 260, 0.22, "sawtooth", 0.22, 0.28);
      tone(220, 330, 0.3, "sawtooth", 0.25, 0.56);
    },
    startPulse(getIntensity) {
      if (beatTimer) return;
      const bassNotes = [55, 55, 65.41, 73.42, 55, 55, 82.41, 65.41];
      beatTimer = setInterval(() => {
        if (!enabled) return;
        const intensity = getIntensity ? getIntensity() : 0.4;
        if (intensity <= 0) return;
        const note = bassNotes[beatStep % bassNotes.length];
        if (beatStep % 2 === 0) {
          tone(note, note * 0.92, 0.18, "triangle", 0.07 * intensity);
        } else {
          tone(note * 2, note * 1.9, 0.09, "sine", 0.04 * intensity);
        }
        beatStep++;
      }, 240);
    },
    stopPulse() {
      if (beatTimer) {
        clearInterval(beatTimer);
        beatTimer = null;
      }
    },
  };
  return API;
})();
