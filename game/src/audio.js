// Ember Isle — all sound is synthesized with WebAudio. No audio files
// are shipped, so the game loads nothing over the network and nothing
// from disk beyond its own code.

export function createAudio() {
  const audio = {
    context: null,
    enabled: false,
    fireTimer: 0,
  };

  // The browser only lets sound start after a gesture, so the first
  // click or keypress unlocks the context. Headless screenshots never
  // unlock it, which is fine: the game must render with no sound at all.
  audio.unlock = function unlockAudio() {
    if (audio.context) {
      if (audio.context.state === 'suspended') audio.context.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      audio.context = new Ctor();
      audio.enabled = true;
    } catch (err) {
      audio.enabled = false;
    }
  };

  function tone(frequency, duration, type, volume, slideTo) {
    if (!audio.enabled || !audio.context) return;
    try {
      const now = audio.context.currentTime;
      const osc = audio.context.createOscillator();
      const gain = audio.context.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(frequency, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
      gain.gain.setValueAtTime(volume || 0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(audio.context.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (err) {
      // Sound is garnish; a failure here must never break the game.
    }
  }

  function noiseBurst(duration, volume, lowpass) {
    if (!audio.enabled || !audio.context) return;
    try {
      const now = audio.context.currentTime;
      const length = Math.max(1, Math.floor(audio.context.sampleRate * duration));
      const buffer = audio.context.createBuffer(1, length, audio.context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = audio.context.createBufferSource();
      source.buffer = buffer;
      const filter = audio.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass || 900;
      const gain = audio.context.createGain();
      gain.gain.setValueAtTime(volume || 0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(audio.context.destination);
      source.start(now);
    } catch (err) {
      // Sound is garnish; a failure here must never break the game.
    }
  }

  audio.playChop = function playChop() {
    noiseBurst(0.09, 0.25, 700);
    tone(140, 0.08, 'triangle', 0.15, 70);
  };

  audio.playPickup = function playPickup() {
    tone(660, 0.09, 'sine', 0.12);
    setTimeout(() => tone(880, 0.12, 'sine', 0.12), 70);
  };

  audio.playEat = function playEat() {
    tone(300, 0.07, 'square', 0.06, 180);
    setTimeout(() => tone(260, 0.07, 'square', 0.06, 160), 110);
  };

  audio.playBuild = function playBuild() {
    tone(220, 0.08, 'triangle', 0.16, 160);
    setTimeout(() => tone(180, 0.08, 'triangle', 0.16, 120), 120);
    setTimeout(() => tone(260, 0.1, 'triangle', 0.16, 180), 240);
  };

  audio.playSwing = function playSwing() {
    noiseBurst(0.12, 0.1, 2400);
  };

  audio.playHit = function playHit() {
    noiseBurst(0.12, 0.28, 500);
    tone(90, 0.14, 'sawtooth', 0.14, 45);
  };

  audio.playHurt = function playHurt() {
    tone(220, 0.2, 'sawtooth', 0.14, 90);
  };

  audio.playGrowl = function playGrowl() {
    tone(70, 0.7, 'sawtooth', 0.1, 48);
    setTimeout(() => tone(62, 0.5, 'sawtooth', 0.08, 44), 180);
  };

  audio.playWolfDie = function playWolfDie() {
    tone(320, 0.25, 'sawtooth', 0.1, 60);
  };

  audio.playCook = function playCook() {
    tone(520, 0.1, 'sine', 0.12);
    setTimeout(() => tone(780, 0.14, 'sine', 0.12), 90);
  };

  audio.playDawn = function playDawn() {
    tone(392, 0.4, 'sine', 0.08);
    setTimeout(() => tone(523, 0.4, 'sine', 0.08), 160);
    setTimeout(() => tone(659, 0.5, 'sine', 0.08), 320);
  };

  audio.playDusk = function playDusk() {
    tone(330, 0.4, 'sine', 0.08);
    setTimeout(() => tone(247, 0.5, 'sine', 0.08), 180);
  };

  // A soft random crackle while a campfire burns nearby.
  audio.updateFireCrackle = function updateFireCrackle(dt, nearFire) {
    if (!audio.enabled || !nearFire) return;
    audio.fireTimer -= dt;
    if (audio.fireTimer <= 0) {
      audio.fireTimer = 0.4 + Math.random() * 1.4;
      noiseBurst(0.05, 0.05, 1800);
    }
  };

  return audio;
}
