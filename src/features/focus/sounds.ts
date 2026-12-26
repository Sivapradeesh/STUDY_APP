/**
 * Sounds made with the Web Audio API, so there are no audio files to download
 * or cache. Browsers only allow audio after the user has interacted with the
 * page, so `unlockAudio()` is called from the Start button.
 */
export type CompletionSound = "chime" | "bell" | "soft" | "none";
export type AmbientSound = "none" | "rain" | "white" | "brown" | "pink";

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!context) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
  }
  return context;
}

export function unlockAudio() {
  const ctx = audio();
  if (ctx && ctx.state === "suspended") void ctx.resume();
}

function tone(ctx: AudioContext, out: AudioNode, freq: number, start: number, length: number, type: OscillatorType, peak: number, attack = 0.01) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain).connect(out);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

export function playCompletion(sound: CompletionSound, volume: number) {
  if (sound === "none" || volume <= 0) return;
  const ctx = audio();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume();
  const master = ctx.createGain();
  master.gain.value = Math.min(1, Math.max(0, volume));
  master.connect(ctx.destination);
  const t = ctx.currentTime + 0.02;
  if (sound === "chime") {
    [1046.5, 1318.5, 1568].forEach((f, i) => tone(ctx, master, f, t + i * 0.18, 1.2, "sine", 0.35));
  } else if (sound === "bell") {
    [1, 2.76, 5.4].forEach((ratio, i) => tone(ctx, master, 440 * ratio, t, 2.6 - i * 0.6, "sine", 0.4 / (i + 1)));
  } else {
    tone(ctx, master, 523.25, t, 1.6, "triangle", 0.3, 0.25);
    tone(ctx, master, 659.25, t + 0.35, 1.6, "triangle", 0.22, 0.25);
  }
}

function noiseBuffer(ctx: AudioContext, type: Exclude<AmbientSound, "none">): AudioBuffer {
  const length = ctx.sampleRate * 4;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (type === "white") {
      data[i] = white * 0.5;
    } else if (type === "brown") {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else {
      // Pink noise (Paul Kellet's filter); rain is shaped from it below.
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  }
  return buffer;
}

/** Starts a looping background sound and returns a function that stops it. */
export function startAmbient(type: AmbientSound, volume: number): () => void {
  const ctx = audio();
  if (!ctx || type === "none") return () => {};
  if (ctx.state === "suspended") void ctx.resume();
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx, type);
  source.loop = true;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.5), ctx.currentTime + 1.5);
  let chain: AudioNode = source;
  if (type === "rain") {
    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 500;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 5000;
    chain.connect(highpass);
    highpass.connect(lowpass);
    chain = lowpass;
  }
  chain.connect(gain).connect(ctx.destination);
  source.start();
  return () => {
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    source.stop(now + 0.7);
  };
}

export function vibrate(pattern: number[]) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(pattern);
}

/** Shows a system notification if the user has allowed them. */
export async function notify(title: string, body: string, url = "/focus") {
  if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) {
      await registration.showNotification(title, { body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { url }, tag: "pulsera-focus" });
      return;
    }
    new Notification(title, { body, icon: "/icons/icon-192.png", tag: "pulsera-focus" });
  } catch {
    // Notifications are best effort; the in-app message is always shown.
  }
}
