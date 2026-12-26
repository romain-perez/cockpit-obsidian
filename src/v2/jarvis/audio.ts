// Microphone and loudspeaker of the page (no React here). One sound graph for both: the ring draws what is heard.
//
// Rules learned on the iPhone: sound only starts from an AudioContext resumed by a tap, never from an <audio>
// element; and an open microphone sends Jarvis's voice to the earpiece, so it is closed before he speaks.

/** iOS 17+: "playback" is heard even with the silent switch on. Nothing elsewhere. */
function audioSession(type: "playback" | "play-and-record") {
  const { audioSession: session } = navigator as { audioSession?: { type: string } };
  if (session) session.type = type;
}

export class Recording {
  private readonly chunks: Blob[] = [];
  private readonly startedAt = performance.now();
  private readonly recorder: MediaRecorder;
  private readonly close: () => void;

  constructor(stream: MediaStream, close: () => void) {
    this.close = close;
    this.recorder = new MediaRecorder(stream);
    this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.recorder.start();
  }

  /** The recording, or null when it is too short to hold a word. */
  finish(): Promise<Blob | null> {
    const long = performance.now() - this.startedAt > 400;
    return new Promise((resolve) => {
      this.recorder.onstop = () => {
        this.close();
        const type = (this.recorder.mimeType || "audio/ogg").split(";")[0].replace("video/", "audio/");
        const blob = new Blob(this.chunks, { type });
        resolve(long && blob.size > 1000 ? blob : null);
      };
      if (this.recorder.state === "inactive") this.close();
      else this.recorder.stop();
    });
  }

  cancel(): void {
    this.recorder.onstop = null;
    if (this.recorder.state !== "inactive") this.recorder.stop();
    this.close();
  }
}

export class Sound {
  private context: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private stopPlaying: (() => void) | null = null;

  /** To call from a tap or a key: browsers refuse any sound before. */
  unlock(): { context: AudioContext; analyser: AnalyserNode } {
    if (!this.context || !this.analyser) {
      this.context = new AudioContext();
      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.6;
    }
    void this.context.resume();
    return { context: this.context, analyser: this.analyser };
  }

  /** Loudness of each frequency band right now, 0 to 255. */
  readLevels(into: Uint8Array<ArrayBuffer>): void {
    if (this.analyser) this.analyser.getByteFrequencyData(into);
    else into.fill(0);
  }

  async record(): Promise<Recording> {
    const { context, analyser } = this.unlock();
    // Absent outside https and localhost
    if (!navigator.mediaDevices) throw new Error("le micro demande une adresse sécurisée (https)");
    audioSession("play-and-record");
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const source = context.createMediaStreamSource(stream);
    source.connect(analyser);
    return new Recording(stream, () => {
      source.disconnect();
      stream.getTracks().forEach((track) => track.stop()); // the "microphone in use" sign goes away at once
      audioSession("playback");
    });
  }

  /** Plays a sentence; resolves at its end, or when it is interrupted. */
  async play(wav: ArrayBuffer): Promise<void> {
    const { context, analyser } = this.unlock();
    const buffer = await context.decodeAudioData(wav);
    await new Promise<void>((resolve) => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(analyser);
      source.connect(context.destination);
      const done = () => {
        source.onended = null;
        source.disconnect();
        this.stopPlaying = null;
        resolve();
      };
      this.stopPlaying = () => {
        source.stop();
        done();
      };
      source.onended = done;
      source.start();
    });
  }

  hush(): void {
    this.stopPlaying?.();
  }

  close(): void {
    this.hush();
    void this.context?.close();
    this.context = this.analyser = null;
  }
}
