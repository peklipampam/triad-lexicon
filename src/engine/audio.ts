import type { AudioSpriteRef } from '../types/schema';

class AudioSpriteEngine {
  private ctx: AudioContext | null = null;
  private bufferCache = new Map<string, AudioBuffer>();
  private activeSource: AudioBufferSourceNode | null = null;
  private activeHtmlAudio: HTMLAudioElement | null = null;
  private activeHtmlTimer: number | null = null;
  private mediaRecorder: MediaRecorder | null = null;

  private getContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private async loadSpriteBuffer(spriteUrl: string): Promise<AudioBuffer> {
    const cached = this.bufferCache.get(spriteUrl);
    if (cached) return cached;

    const res = await fetch(spriteUrl);
    if (!res.ok) {
      throw new Error(`Failed to fetch audio sprite: ${spriteUrl}`);
    }
    const arrayBuf = await res.arrayBuffer();
    const ctx = this.getContext();
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    this.bufferCache.set(spriteUrl, decoded);
    return decoded;
  }

  stop(): void {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
      } catch {
        // Ignore already stopped source
      }
      this.activeSource.disconnect();
      this.activeSource = null;
    }
    if (this.activeHtmlTimer !== null) {
      window.clearTimeout(this.activeHtmlTimer);
      this.activeHtmlTimer = null;
    }
    if (this.activeHtmlAudio) {
      try {
        this.activeHtmlAudio.pause();
        this.activeHtmlAudio.src = '';
      } catch {
        // Ignore cleanup errors
      }
      this.activeHtmlAudio = null;
    }
  }

  /**
   * Plays exact [start_ms, duration_ms] slice from pack Opus Audio Sprite Sheet.
   * For 0.75x slow playback, uses dedicated slow_sprite_ref if present,
   * otherwise pitch-preserved HTMLMediaElement or Web Audio playback.
   */
  async playSprite(
    packBaseUrl: string,
    ref: AudioSpriteRef,
    rate: 1.0 | 0.75 = 1.0
  ): Promise<void> {
    this.stop();

    const slice = rate === 0.75 && ref.slow_sprite_ref ? ref.slow_sprite_ref : ref;
    const effectiveRate = rate === 0.75 && ref.slow_sprite_ref ? 1.0 : rate;
    const spriteUrl = `${packBaseUrl}/${slice.sprite_file}`;

    // For 0.75x pitch-preserved playback, HTMLAudioElement preservesPitch avoids chipmunk/deep distortion
    if (effectiveRate === 0.75 && typeof Audio !== 'undefined') {
      return this.playViaHtmlAudio(spriteUrl, slice.start_ms, slice.duration_ms, 0.75);
    }

    const buffer = await this.loadSpriteBuffer(spriteUrl);
    const ctx = this.getContext();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = effectiveRate;
    source.connect(ctx.destination);
    this.activeSource = source;

    const offsetSec = Math.max(0, slice.start_ms / 1000);
    const durationSec = Math.max(0.05, slice.duration_ms / 1000);

    return new Promise((resolve) => {
      source.onended = () => {
        if (this.activeSource === source) this.activeSource = null;
        resolve();
      };
      source.start(0, offsetSec, durationSec);
    });
  }

  private playViaHtmlAudio(
    spriteUrl: string,
    startMs: number,
    durationMs: number,
    rate: number
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const audio = new Audio(spriteUrl);
      audio.playbackRate = rate;
      // Modern Android Chrome & Safari support preservesPitch
      const pitched = audio as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      pitched.preservesPitch = true;
      pitched.webkitPreservesPitch = true;

      const startSec = startMs / 1000;
      const playDurationMs = Math.ceil(durationMs / rate);

      this.activeHtmlAudio = audio;
      const startPlayback = () => {
        void audio.play().catch(reject);
        this.activeHtmlTimer = window.setTimeout(() => {
          audio.pause();
          if (this.activeHtmlAudio === audio) this.activeHtmlAudio = null;
          this.activeHtmlTimer = null;
          resolve();
        }, playDurationMs);
      };
      audio.onloadedmetadata = () => {
        if (startSec > 0) {
          audio.onseeked = () => {
            audio.onseeked = null;
            startPlayback();
          };
          audio.currentTime = startSec;
        } else {
          startPlayback();
        }
      };
      audio.onerror = () => reject(new Error(`Audio playback error for ${spriteUrl}`));
    });
  }

  /**
   * 1-Tap Shadow-Record & Instant Replay (RAM-only MediaRecorder):
   * Records up to 3.0 seconds into memory, plays [Native] -> 250ms pause -> [User Voice],
   * then immediately discards the Blob from RAM.
   */
  async shadowRecordAndCompare(
    packBaseUrl: string,
    nativeRef: AudioSpriteRef,
    maxRecordMs = 3000,
    onStage?: (stage: 'recording' | 'replaying_native' | 'replaying_user' | 'done') => void
  ): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('Microphone recording is not supported on this browser.');
    }

    onStage?.('recording');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(stream);
    this.mediaRecorder = recorder;

    const recordedBlob = await new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onerror = () => reject(new Error('MediaRecorder error'));
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        this.mediaRecorder = null;
        resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
      };
      recorder.start();
      window.setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, maxRecordMs);
    });

    const objectUrl = URL.createObjectURL(recordedBlob);
    try {
      onStage?.('replaying_native');
      await this.playSprite(packBaseUrl, nativeRef, 1.0);
      await new Promise((r) => window.setTimeout(r, 250));

      onStage?.('replaying_user');
      await new Promise<void>((resolve) => {
        const userAudio = new Audio(objectUrl);
        userAudio.onended = () => resolve();
        userAudio.onerror = () => resolve();
        void userAudio.play().catch(() => resolve());
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
      onStage?.('done');
    }
  }

  stopRecordingEarly(): void {
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.stop();
    }
  }
}

export const audioEngine = new AudioSpriteEngine();
