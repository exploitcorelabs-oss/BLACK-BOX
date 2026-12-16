/*
 * BLACK BOX — synthesised sound effects.
 * Every sound is generated live with the Web Audio API: no audio files,
 * no downloads. Sounds start only after the first user interaction and can
 * be muted from the header (the choice is remembered).
 */
(function () {
  'use strict';

  var ctx = null;
  var master = null;
  var echo = null;
  var enabled = true;

  function ensure() {
    if (!enabled) return null;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      try {
        ctx = new AC();
      } catch (e) {
        return null;
      }
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 6;
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(comp);
      comp.connect(ctx.destination);

      // A feedback delay gives the eerie sounds a hollow, distant tail.
      echo = ctx.createDelay(1.5);
      echo.delayTime.value = 0.27;
      var fb = ctx.createGain();
      fb.gain.value = 0.42;
      var tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 2200;
      echo.connect(tone);
      tone.connect(fb);
      fb.connect(echo);
      tone.connect(master);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function now() {
    return ctx.currentTime + 0.01;
  }

  // Envelope helper: attack, hold at peak, exponential release.
  function env(param, t, peak, attack, release) {
    param.cancelScheduledValues(t);
    param.setValueAtTime(0.0001, t);
    param.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    param.exponentialRampToValueAtTime(0.0001, t + attack + release);
  }

  function osc(type, freq, t, dur, peak, opts) {
    opts = opts || {};
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.glide || dur));
    if (opts.detune) o.detune.value = opts.detune;
    env(g.gain, t, peak, opts.attack || 0.01, dur);
    o.connect(g);
    g.connect(opts.dest || master);
    if (opts.wet) {
      var w = ctx.createGain();
      w.gain.value = opts.wet;
      g.connect(w);
      w.connect(echo);
    }
    o.start(t);
    o.stop(t + (opts.attack || 0.01) + dur + 0.05);
    return o;
  }

  function noise(t, dur, peak, filterType, f1, f2, opts) {
    opts = opts || {};
    var len = Math.ceil(ctx.sampleRate * (dur + 0.1));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var f = ctx.createBiquadFilter();
    f.type = filterType;
    f.Q.value = opts.q || 6;
    f.frequency.setValueAtTime(f1, t);
    f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    var g = ctx.createGain();
    env(g.gain, t, peak, opts.attack || 0.02, dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    if (opts.wet) {
      var w = ctx.createGain();
      w.gain.value = opts.wet;
      g.connect(w);
      w.connect(echo);
    }
    src.start(t);
    src.stop(t + dur + 0.1);
  }

  // FM bell: a carrier wobbled by a modulator gives metallic, slightly "wrong" tones.
  function fmBell(freq, t, dur, peak, ratio, index, wet) {
    var car = ctx.createOscillator();
    var mod = ctx.createOscillator();
    var modGain = ctx.createGain();
    var g = ctx.createGain();
    car.frequency.value = freq;
    mod.frequency.value = freq * ratio;
    modGain.gain.setValueAtTime(freq * index, t);
    modGain.gain.exponentialRampToValueAtTime(1, t + dur);
    mod.connect(modGain);
    modGain.connect(car.frequency);
    env(g.gain, t, peak, 0.005, dur);
    car.connect(g);
    g.connect(master);
    if (wet) {
      var w = ctx.createGain();
      w.gain.value = wet;
      g.connect(w);
      w.connect(echo);
    }
    car.start(t);
    mod.start(t);
    car.stop(t + dur + 0.1);
    mod.stop(t + dur + 0.1);
  }

  // Theremin-like voice: sine with wobbling vibrato gliding through odd pitches.
  function theremin(t, points, peak) {
    var o = ctx.createOscillator();
    var lfo = ctx.createOscillator();
    var lfoGain = ctx.createGain();
    var g = ctx.createGain();
    o.type = 'sine';
    lfo.frequency.setValueAtTime(5, t);
    lfo.frequency.linearRampToValueAtTime(9, t + points[points.length - 1][0]);
    lfoGain.gain.value = 14;
    lfo.connect(lfoGain);
    lfoGain.connect(o.frequency);
    o.frequency.setValueAtTime(points[0][1], t);
    for (var i = 1; i < points.length; i++) {
      o.frequency.exponentialRampToValueAtTime(points[i][1], t + points[i][0]);
    }
    var end = points[points.length - 1][0];
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.15);
    g.gain.setValueAtTime(peak, t + end - 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + end);
    o.connect(g);
    g.connect(master);
    var w = ctx.createGain();
    w.gain.value = 0.5;
    g.connect(w);
    w.connect(echo);
    o.start(t);
    lfo.start(t);
    o.stop(t + end + 0.05);
    lfo.stop(t + end + 0.05);
  }

  var sounds = {
    click: function () {
      var t = now();
      osc('triangle', 880, t, 0.05, 0.06, { to: 1320, glide: 0.04 });
    },

    // Short rising data chirps when a stage unlocks.
    unlock: function () {
      var t = now();
      [523, 784, 1046, 1568].forEach(function (f, i) {
        osc('square', f, t + i * 0.055, 0.06, 0.035, { wet: 0.25 });
      });
    },

    // Bright but slightly off-kilter FM chime.
    correct: function () {
      var t = now();
      fmBell(660, t, 0.9, 0.22, 1.41, 3, 0.35);
      fmBell(990, t + 0.09, 1.1, 0.16, 2.76, 2, 0.35);
      osc('sine', 1320, t + 0.18, 0.5, 0.06, { to: 1480, glide: 0.4, wet: 0.4 });
    },

    // Low buzzy glitch with a crackle.
    wrong: function () {
      var t = now();
      osc('sawtooth', 196, t, 0.16, 0.12, { to: 150 });
      osc('square', 185, t + 0.17, 0.22, 0.1, { to: 92 });
      noise(t, 0.12, 0.08, 'highpass', 3000, 6000, { q: 1 });
    },

    // A breathy whisper with a soft bubble.
    hint: function () {
      var t = now();
      noise(t, 0.7, 0.09, 'bandpass', 400, 2600, { q: 9, attack: 0.15, wet: 0.5 });
      osc('sine', 300, t + 0.25, 0.4, 0.08, { to: 620, glide: 0.25, wet: 0.5 });
    },

    // Two-tone pulse for the opening alert scene.
    alarm: function () {
      var t = now();
      for (var i = 0; i < 3; i++) {
        osc('triangle', 740, t + i * 0.42, 0.18, 0.09, { wet: 0.3 });
        osc('triangle', 554, t + i * 0.42 + 0.2, 0.18, 0.09, { wet: 0.3 });
      }
    },

    // Deep pulsing drone for timer milestones.
    warn: function () {
      var t = now();
      [0, 0.55].forEach(function (d) {
        osc('sine', 55, t + d, 0.45, 0.35, { attack: 0.05 });
        osc('sawtooth', 110, t + d, 0.35, 0.05, { detune: 9, attack: 0.05 });
      });
      fmBell(220, t + 1.1, 1.4, 0.1, 3.53, 5, 0.6);
    },

    // The flag capture: deliberately strange. Reverse swell, theremin ghost,
    // detuned tritone arpeggio, ring-mod clang and a dissolving chord.
    flag: function () {
      var t = now();
      // 1. Reverse-cymbal style rising noise swell.
      noise(t, 0.9, 0.18, 'bandpass', 300, 7000, { q: 3, attack: 0.85 });
      // 2. Glitchy tritone arpeggio.
      var notes = [261.6, 370, 523.2, 740, 1046.5, 1480, 932.3, 659.3];
      notes.forEach(function (f, i) {
        osc('square', f, t + 0.85 + i * 0.07, 0.08, 0.05, { detune: (i % 2 ? 25 : -25), wet: 0.4 });
      });
      // 3. Theremin ghost gliding through odd pitches.
      theremin(t + 1.2, [[0, 220], [0.5, 880], [1.0, 415], [1.5, 622], [2.3, 311]], 0.16);
      // 4. Ring-modulated metallic clang.
      var a = ctx.createOscillator();
      var b = ctx.createOscillator();
      var ring = ctx.createGain();
      var out = ctx.createGain();
      a.frequency.value = 587;
      b.frequency.value = 83;
      ring.gain.value = 0;
      b.connect(ring.gain);
      a.connect(ring);
      ring.connect(out);
      env(out.gain, t + 1.45, 0.22, 0.005, 1.6);
      out.connect(master);
      var w = ctx.createGain();
      w.gain.value = 0.6;
      out.connect(w);
      w.connect(echo);
      a.start(t + 1.45);
      b.start(t + 1.45);
      a.stop(t + 3.2);
      b.stop(t + 3.2);
      // 5. Detuned chord that dissolves downward.
      [130.8, 155.6, 196, 233.1].forEach(function (f, i) {
        osc('sawtooth', f, t + 2.2, 1.8, 0.035, { to: f * 0.94, glide: 1.8, detune: i * 7 - 10, attack: 0.3, wet: 0.5 });
      });
      fmBell(1760, t + 3.0, 1.5, 0.08, 1.07, 8, 0.7);
    },

    // Subtle background anomalies played now and then during the investigation.
    anomaly: function () {
      var t = now();
      var pick = Math.floor(Math.random() * 4);
      if (pick === 0) {
        // Distant radio chirps.
        for (var i = 0; i < 4; i++) {
          osc('sine', 1200 + Math.random() * 600, t + i * 0.11, 0.07, 0.025, { to: 2600 + Math.random() * 900, glide: 0.07, wet: 0.7 });
        }
      } else if (pick === 1) {
        // A slow double heartbeat.
        osc('sine', 62, t, 0.18, 0.22, { to: 45 });
        osc('sine', 58, t + 0.26, 0.22, 0.17, { to: 42 });
      } else if (pick === 2) {
        // Metallic ping that echoes away.
        fmBell(1244, t, 0.6, 0.05, 1.77, 4, 0.9);
      } else {
        // Static breath through a narrow filter.
        noise(t, 1.2, 0.04, 'bandpass', 900, 300, { q: 14, attack: 0.4, wet: 0.6 });
      }
    }
  };

  window.BBSound = {
    play: function (name) {
      if (!enabled || !sounds[name]) return;
      if (!ensure()) return;
      try {
        sounds[name]();
      } catch (e) {
        /* sound is decorative; never break the game */
        if (window.console) console.warn('BLACK BOX sound error:', e);
      }
    },
    setEnabled: function (on) {
      enabled = !!on;
      if (!enabled && ctx && ctx.state === 'running') ctx.suspend();
      if (enabled && ctx && ctx.state === 'suspended') ctx.resume();
    },
    isEnabled: function () {
      return enabled;
    },
    unlock: function () {
      ensure();
    }
  };
})();
