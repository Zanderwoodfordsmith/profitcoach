import type { RealtimeConnection } from "@elevenlabs/react";

import { pauseSpeech, playSpeech, primeCallAudio, resumeSpeech, stopSpeech } from "@/components/practice/ava/callAudio";
import type { AgentDisplayItem } from "@/lib/agent/types";
import { microphoneProblem } from "@/lib/speech/microphone";
import { isGoodbye, isInterrupting, replySoFar, speechPieces } from "@/lib/speech/spoken";

/**
 * Talking with Ava. ElevenLabs listens live: your words come back as you say
 * them, and it notices when you've stopped. They go to her chat as an ordinary
 * message, so what she can see and do is exactly what it is when you type. Her
 * reply is read out as she writes it, and talking over her stops her.
 */

export type TalkState = "off" | "connecting" | "listening" | "hearing" | "thinking" | "speaking";

export type TalkView = {
  state: TalkState;
  /** What you're saying, as it's heard. */
  heard: string;
  muted: boolean;
  note: string | null;
  /** The microphones this computer has, and the one in use. */
  mics: { id: string; label: string }[];
  mic: string | null;
};

export const TALK_OFF: TalkView = { state: "off", heard: "", muted: false, note: null, mics: [], mic: null };

export type TalkDeps = {
  /** A one-use pass to listen. Throws with words to show. */
  listenToken: () => Promise<string>;
  /** False when the chat can't take a message now. */
  send: (text: string) => boolean;
  speak: (text: string) => Promise<Blob | null>;
};

/** A pause this long means you've finished. Shorter cuts people off mid-thought. */
const PAUSE_SECONDS = 1.2;
/** Nobody talking for this long: the microphone closes itself. */
const GIVE_UP_MS = 180_000;
/** This long with a completely silent microphone: it's the wrong one, or switched off. */
const DEAD_MIC_MS = 5_000;
const DEAD_MIC_LEVEL = 0.0004;
const TICK_MS = 100;
/** She paused for a sound that came to nothing: she carries on after this long. */
const FALSE_ALARM_MS = 2_500;
/** The microphone picked last time, on this computer. */
const MIC_STORE = "ava-talk-mic";

function pickedMic(): string | null {
  try {
    return window.localStorage.getItem(MIC_STORE);
  } catch {
    return null;
  }
}

const BROKEN = "Talking isn't working right now. Please type instead.";

export class TalkEngine {
  private view: TalkView = TALK_OFF;
  private connection: RealtimeConnection | null = null;
  private connectedAt = 0;
  private audio: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private wave = new Float32Array(1024);
  private loudness = 0;
  private loudest = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastWords = 0;
  /** Each press of Talk is one session: late answers from the last one check it. */
  private session = 0;
  /** Goes up when she is cut off: sentences already on their way check it. */
  private voice = 0;
  private streaming = false;
  private turn = { from: 0, used: 0, waiting: 0, muted: false };
  private saying: Promise<void> = Promise.resolve();
  private hers = "";
  /** Said while she was still working: sent when she's done. */
  private pending = "";
  /** She is holding mid-answer because someone may be talking. Null when she isn't. */
  private holding: { state: "thinking" | "speaking"; timer: ReturnType<typeof setTimeout> | null } | null = null;
  private openMic: MediaStream | null = null;
  /** They pressed Start again: what's being heard now is thrown away, until this time. */
  private dropUntil = 0;

  constructor(
    private deps: TalkDeps,
    private onView: (view: TalkView) => void
  ) {}

  update(deps: TalkDeps) {
    this.deps = deps;
  }

  private set(change: Partial<TalkView>) {
    const next = { ...this.view, ...change };
    if ((Object.keys(next) as (keyof TalkView)[]).every((k) => next[k] === this.view[k])) return;
    this.view = next;
    this.onView(next);
  }

  /** How loud you are, 0 to 1, for the Halo. Null when it isn't you talking. */
  level = (): number | null => {
    if (this.view.state !== "listening" && this.view.state !== "hearing") return null;
    return this.view.muted ? 0 : Math.min(1, this.loudness * 9);
  };

  // ------------------------------------------------------------ start and end

  /** Called from the press itself, so the browser lets her speak later. */
  async start() {
    if (this.view.state !== "off") return;
    const session = ++this.session;
    primeCallAudio();
    this.audio = new AudioContext();
    void this.audio.resume();
    this.loudest = 0;
    this.pending = "";
    this.set({ ...TALK_OFF, state: "connecting" });
    try {
      // Asked for here first, so being blocked is said plainly. Held until the live one
      // is open: closing and reopening makes Bluetooth headphones switch twice.
      const mic = pickedMic();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: mic ? { deviceId: { ideal: mic } } : true });
      if (session !== this.session) return stream.getTracks().forEach((t) => t.stop());
      this.openMic = stream;
    } catch (err) {
      if (session === this.session) this.end(microphoneProblem(err));
      return;
    }
    if (session === this.session) await this.connect(session);
  }

  private async connect(session: number) {
    this.connectedAt = Date.now();
    try {
      const [{ Scribe, CommitStrategy, RealtimeEvents }, token] = await Promise.all([import("@elevenlabs/react"), this.deps.listenToken()]);
      if (session !== this.session) return;
      const mic = pickedMic();
      const connection = Scribe.connect({
        token,
        modelId: "scribe_v2_realtime",
        languageCode: "en",
        commitStrategy: CommitStrategy.VAD,
        vadSilenceThresholdSecs: PAUSE_SECONDS,
        microphone: { deviceId: mic ? { ideal: mic } : undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      this.connection = connection;
      const mine = () => session === this.session && connection === this.connection;
      connection.on(RealtimeEvents.PARTIAL_TRANSCRIPT, (d) => mine() && this.hear(d.text));
      connection.on(RealtimeEvents.COMMITTED_TRANSCRIPT, (d) => mine() && this.heardAll(d.text));
      connection.on(RealtimeEvents.QUOTA_EXCEEDED, () => mine() && this.end("Voice has reached its limit for now. Please type instead."));
      connection.on(RealtimeEvents.CLOSE, () => {
        if (!mine()) return;
        this.connection = null;
        // Long calls are closed by the service: carry on. Closed straight away: something's wrong.
        if (Date.now() - this.connectedAt > 15_000) void this.connect(session);
        else this.end(BROKEN);
      });
      this.watch(session, connection);
    } catch (err) {
      if (session === this.session) this.end(err instanceof Error && err.message ? err.message : BROKEN);
    }
  }

  /** Waits for the microphone, then keeps its level and notices silence. */
  private watch(session: number, connection: RealtimeConnection) {
    if (this.timer) clearInterval(this.timer);
    const began = Date.now();
    let openedAt = 0;
    let track: MediaStreamTrack | undefined;
    this.timer = setInterval(() => {
      if (session !== this.session || connection !== this.connection) return;
      const now = Date.now();
      if (!track) {
        track = connection._mediaStreamTrack;
        if (!track) {
          if (now - began > 12_000) this.end(BROKEN);
          return;
        }
        openedAt = now;
        this.loudest = 0;
        this.lastWords = now;
        this.letGo();
        void this.listMics(session, track);
        if (this.view.muted) connection.mute();
        try {
          this.analyser = this.audio?.createAnalyser() ?? null;
          if (this.audio && this.analyser) {
            this.analyser.fftSize = this.wave.length;
            this.audio.createMediaStreamSource(new MediaStream([track])).connect(this.analyser);
          }
        } catch {
          // Only the Halo's movement needs it.
          this.analyser = null;
        }
        if (this.view.state === "connecting") this.rest();
      }
      if (this.analyser) {
        this.analyser.getFloatTimeDomainData(this.wave);
        let sum = 0;
        for (const v of this.wave) sum += v * v;
        const level = Math.sqrt(sum / this.wave.length);
        this.loudness = Math.max(level, this.loudness * 0.7);
        this.loudest = Math.max(this.loudest, level);
      }
      const { state, muted, note } = this.view;
      const dead = state === "listening" && !muted && this.analyser && this.audio?.state === "running" && now - openedAt > DEAD_MIC_MS && this.loudest < DEAD_MIC_LEVEL;
      if (dead && !note) this.set({ note: `No sound is coming from ${track.label || "your microphone"}. Check it isn't switched off, or pick another below.` });
      if (state === "listening" && now - this.lastWords > GIVE_UP_MS) this.end("I stopped listening because it went quiet.");
    }, TICK_MS);
  }

  private letGo() {
    this.openMic?.getTracks().forEach((t) => t.stop());
    this.openMic = null;
  }

  private async listMics(session: number, track: MediaStreamTrack) {
    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    if (session !== this.session) return;
    // Chrome lists the default one twice.
    const mics = devices.filter((d) => d.kind === "audioinput" && d.label && d.deviceId !== "default" && d.deviceId !== "communications").map((d) => ({ id: d.deviceId, label: d.label }));
    const used = track.getSettings().deviceId;
    const mic = mics.find((m) => m.id === used) ?? mics.find((m) => track.label.endsWith(m.label));
    this.set({ mics, mic: mic?.id ?? null });
  }

  /** Listen through another microphone, now and next time. */
  pickMic(id: string) {
    if (this.view.state === "off" || id === this.view.mic) return;
    try {
      window.localStorage.setItem(MIC_STORE, id);
    } catch {
      // Just for now, then.
    }
    const old = this.connection;
    this.connection = null;
    old?.close();
    this.hush();
    this.set({ state: "connecting", heard: "", note: null, mic: id });
    void this.connect(this.session);
  }

  end(note: string | null = null) {
    this.session++;
    this.letGo();
    this.hush();
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const connection = this.connection;
    this.connection = null;
    connection?.close();
    void this.audio?.close().catch(() => {});
    this.audio = null;
    this.analyser = null;
    this.set({ ...TALK_OFF, note });
  }

  // ------------------------------------------------------------ you

  /** Back to whatever is true when nobody is mid-sentence. */
  private rest() {
    this.set({ state: this.streaming ? "thinking" : "listening", heard: "" });
  }

  private hear(raw: string) {
    const text = raw.trim();
    if (!text || Date.now() < this.dropUntil) return;
    const { state } = this.view;
    if (state === "speaking" || state === "thinking") {
      if (!isInterrupting(text, this.hers)) return;
      // Hold, don't stop: it's only an interruption once there are whole words.
      this.holding = { state, timer: null };
      pauseSpeech();
    }
    if (this.holding) {
      if (this.holding.timer) clearTimeout(this.holding.timer);
      this.holding.timer = setTimeout(() => this.carryOn(), FALSE_ALARM_MS);
    }
    this.lastWords = Date.now();
    this.set({ state: "hearing", heard: text, note: null });
  }

  /** It wasn't them talking: she picks up where she was. */
  private carryOn() {
    const { holding } = this;
    if (!holding) return;
    if (holding.timer) clearTimeout(holding.timer);
    this.holding = null;
    // Nothing left to say: back to listening.
    const idle = holding.state === "thinking" && !this.streaming;
    this.set({ state: idle ? "listening" : holding.state, heard: "" });
    resumeSpeech();
  }

  /** You stopped, or pressed Send: that's the whole of it. */
  private heardAll(raw: string) {
    const text = raw.replace(/[([][^)\]]*[)\]]/g, " ").replace(/\s+/g, " ").trim();
    if (Date.now() < this.dropUntil) {
      this.dropUntil = 0;
      return;
    }
    const { state } = this.view;
    if (this.holding || state === "speaking" || state === "thinking") {
      if (!isInterrupting(text, this.hers)) return this.carryOn();
      this.cutOff();
    } else if (!/[\p{L}\p{N}]/u.test(text)) {
      if (state === "hearing") this.rest();
      return;
    }
    if (isGoodbye(text)) return this.end();
    this.lastWords = Date.now();
    this.pending = this.pending ? `${this.pending} ${text}` : text;
    this.set({ state: "thinking", heard: this.pending, note: null });
    if (!this.streaming) this.sendPending();
  }

  private sendPending() {
    const text = this.pending;
    this.pending = "";
    if (this.deps.send(text)) this.set({ state: "thinking", heard: "" });
    else this.rest();
  }

  /** Don't wait for the pause. */
  sendNow() {
    if (this.view.state !== "hearing") return;
    try {
      this.connection?.commit();
    } catch {
      // The pause sends it.
    }
  }

  /** Throw away what's been said so far and listen afresh. */
  startAgain() {
    if (this.view.state !== "hearing") return;
    this.dropUntil = Date.now() + 1_500;
    try {
      this.connection?.commit();
    } catch {
      // It's dropped either way.
    }
    if (this.holding) this.cutOff();
    this.rest();
  }

  mute(on: boolean) {
    this.set({ muted: on, note: null });
    this.lastWords = Date.now();
    try {
      if (on) this.connection?.mute();
      else this.connection?.unmute();
    } catch {
      // Not open yet: watch() does it.
    }
    if (on && this.holding) this.carryOn();
    else if (on && this.view.state === "hearing") this.rest();
  }

  // ------------------------------------------------------------ her

  private hush() {
    if (this.holding?.timer) clearTimeout(this.holding.timer);
    this.holding = null;
    this.voice++;
    this.saying = Promise.resolve();
    stopSpeech();
  }

  private cutOff() {
    this.turn.muted = true;
    this.hush();
  }

  /** The Stop button while she's speaking. */
  stopHer() {
    if (this.view.state !== "speaking") return;
    this.cutOff();
    this.lastWords = Date.now();
    this.rest();
  }

  /** The chat moved on: a reply started, grew or finished. Called whether or not you're talking. */
  chat(items: AgentDisplayItem[], streaming: boolean) {
    const started = streaming && !this.streaming;
    const finished = !streaming && this.streaming;
    this.streaming = streaming;
    if (started) {
      this.turn = { from: items.length, used: 0, waiting: 0, muted: false };
      this.hers = "";
    }
    if (this.view.state === "off" || this.view.state === "connecting") return;
    if (started) {
      // Spoken, typed, or a card was pressed: either way she's answering now.
      this.hush();
      this.set({ state: "thinking", heard: "" });
      return;
    }
    if (!streaming && !finished) return;
    if (!this.turn.muted) {
      this.hers = replySoFar(items.slice(this.turn.from));
      const { pieces, used } = speechPieces(this.hers.slice(this.turn.used), finished);
      this.turn.used += used;
      pieces.forEach((piece) => this.say(piece));
    }
    if (!finished) return;
    if (this.pending) return this.sendPending();
    const voice = this.voice;
    void this.saying.then(() => {
      if (voice !== this.voice || this.view.state === "off" || this.view.state === "connecting") return;
      // She finished while holding for a sound: if it's them, their words are still coming.
      if (this.holding) this.holding.state = "thinking";
      if (this.view.state === "hearing") return;
      this.lastWords = Date.now();
      this.rest();
    });
  }

  /** In order, each fetched while the one before it plays. */
  private say(piece: string) {
    const voice = this.voice;
    const turn = this.turn;
    turn.waiting++;
    const sound = this.deps.speak(piece).catch(() => null);
    this.saying = this.saying.then(async () => {
      if (voice !== this.voice) return;
      const blob = await sound;
      if (voice !== this.voice) return;
      if (blob) {
        if (this.holding) this.holding.state = "speaking";
        else this.set({ state: "speaking", heard: "" });
        await playSpeech(blob, 1);
      } else this.set({ note: "My voice isn't working right now, so read me here instead." });
      turn.waiting--;
      if (voice !== this.voice || !this.streaming || turn.waiting) return;
      if (this.holding) this.holding.state = "thinking";
      else this.set({ state: "thinking" });
    });
  }
}
