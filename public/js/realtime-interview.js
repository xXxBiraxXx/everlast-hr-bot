/**
 * Azure/OpenAI Realtime — Browser-Session (WebSocket-Proxy via Server).
 */
(function () {
  const REALTIME_SAMPLE_RATE = 24000;

  function resampleToPcm16(float32, fromRate, toRate = REALTIME_SAMPLE_RATE) {
    if (fromRate === toRate) {
      const out = new Int16Array(float32.length);
      for (let i = 0; i < float32.length; i++) {
        const s = Math.max(-1, Math.min(1, float32[i]));
        out[i] = s < 0 ? s * 32768 : s * 32767;
      }
      return out;
    }
    const ratio = fromRate / toRate;
    const newLen = Math.round(float32.length / ratio);
    const out = new Int16Array(newLen);
    for (let i = 0; i < newLen; i++) {
      const srcIdx = i * ratio;
      const idx = Math.floor(srcIdx);
      const frac = srcIdx - idx;
      const s0 = float32[idx] ?? 0;
      const s1 = float32[idx + 1] ?? s0;
      const s = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));
      out[i] = s < 0 ? s * 32768 : s * 32767;
    }
    return out;
  }

  class PcmPlayer {
    constructor() {
      this.ctx = null;
      this.nextTime = 0;
    }

    async ensure() {
      if (!this.ctx) {
        this.ctx = new AudioContext({ sampleRate: REALTIME_SAMPLE_RATE });
      }
      if (this.ctx.state === "suspended") await this.ctx.resume();
      return this.ctx;
    }

    async playBase64(b64) {
      if (!b64) return;
      const ctx = await this.ensure();
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;
      const buf = ctx.createBuffer(1, float32.length, REALTIME_SAMPLE_RATE);
      buf.copyToChannel(float32, 0);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      const now = ctx.currentTime;
      const start = Math.max(now, this.nextTime);
      src.start(start);
      this.nextTime = start + buf.duration;
    }

    stop() {
      this.nextTime = 0;
      if (this.ctx) {
        this.ctx.close().catch(() => {});
        this.ctx = null;
      }
    }
  }

  window.RealtimeInterview = {
    REALTIME_SAMPLE_RATE,

    /**
     * @param {object} opts
     * @param {string} opts.wsUrl
     * @param {string} opts.jobId
     * @param {string} opts.sessionId
     * @param {string} [opts.micId]
     * @param {(state: string) => void} opts.setState
     * @param {(role: string, text: string) => void} opts.onTranscript
     * @param {(text: string) => void} [opts.onAssistantDelta]
     * @param {() => void} opts.onEndCall
     * @param {(msg: string) => void} opts.onError
     * @param {() => void} [opts.onReady]
     */
    async start(opts) {
      const player = new PcmPlayer();
      let ws = null;
      let micStream = null;
      let audioCtx = null;
      let processor = null;
      let source = null;
      let micEnabled = false;
      let micStarting = false;
      let assistantDraft = "";
      const messages = [];

      let stopResolve = null;
      let finished = false;

      const cleanup = () => {
        try {
          processor?.disconnect();
        } catch (_) {}
        try {
          source?.disconnect();
        } catch (_) {}
        micStream?.getTracks().forEach((t) => t.stop());
        audioCtx?.close().catch(() => {});
        player.stop();
        ws = null;
      };

      const mergeServerTranscript = (serverTranscript) => {
        if (!Array.isArray(serverTranscript) || serverTranscript.length === 0) return;
        if (messages.length >= serverTranscript.length) return;
        for (const entry of serverTranscript) {
          pushMessage(entry.role, entry.content);
        }
      };

      const finishStop = (serverTranscript) => {
        if (finished) return;
        finished = true;
        mergeServerTranscript(serverTranscript);
        if (stopResolve) {
          stopResolve([...messages]);
          stopResolve = null;
        }
        cleanup();
      };

      const pushMessage = (role, text) => {
        const trimmed = String(text || "").trim();
        if (!trimmed) return;
        const last = messages[messages.length - 1];
        if (last?.role === role && last.content === trimmed) return;
        messages.push({ role, content: trimmed });
        opts.onTranscript(role, trimmed);
      };

      const ensureMic = async () => {
        if (micStream || micStarting) return;
        micStarting = true;
        try {
          const constraints = {
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
              ...(opts.micId ? { deviceId: { ideal: opts.micId } } : {}),
            },
          };
          micStream = await navigator.mediaDevices.getUserMedia(constraints);
          audioCtx = new AudioContext();
          if (audioCtx.state === "suspended") await audioCtx.resume();
          const nativeRate = audioCtx.sampleRate;
          source = audioCtx.createMediaStreamSource(micStream);
          processor = audioCtx.createScriptProcessor(4096, 1, 1);
          processor.onaudioprocess = (e) => {
            if (!ws || ws.readyState !== WebSocket.OPEN || !micEnabled) return;
            const input = e.inputBuffer.getChannelData(0);
            const pcm = resampleToPcm16(input, nativeRate);
            ws.send(pcm.buffer);
          };
          source.connect(processor);
          const silentGain = audioCtx.createGain();
          silentGain.gain.value = 0;
          processor.connect(silentGain);
          silentGain.connect(audioCtx.destination);
        } finally {
          micStarting = false;
        }
      };

      return new Promise((resolve, reject) => {
        ws = new WebSocket(opts.wsUrl);
        ws.binaryType = "arraybuffer";

        ws.onopen = () => {
          opts.setState("connecting");
          ws.send(JSON.stringify({ type: "start", jobId: opts.jobId, sessionId: opts.sessionId }));
        };

        ws.onmessage = async (ev) => {
          if (typeof ev.data !== "string") return;
          let msg;
          try {
            msg = JSON.parse(ev.data);
          } catch {
            return;
          }

          if (msg.type === "ready") {
            opts.onReady?.();
            opts.setState("speak");
            ensureMic().catch((e) => {
              opts.onError(e.message || "Mikrofon fehlgeschlagen");
            });
            resolve({
              stop: () => finishStop(),
              stopWithTranscript: () =>
                new Promise((resolveStop) => {
                  stopResolve = resolveStop;
                  if (ws?.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({ type: "stop" }));
                    setTimeout(() => finishStop(), 1500);
                  } else {
                    resolveStop([...messages]);
                  }
                }),
              getMessages: () => [...messages],
            });
            return;
          }

          if (msg.type === "mic_enabled") {
            micEnabled = true;
            ensureMic().catch((e) => {
              opts.onError(e.message || "Mikrofon fehlgeschlagen");
            });
            return;
          }

          if (msg.type === "status" && msg.message) {
            opts.onStatus?.(msg.message);
            return;
          }

          if (msg.type === "state" && msg.state) {
            opts.setState(msg.state);
          }

          if (msg.type === "audio" && msg.delta) {
            await player.playBase64(msg.delta);
          }

          if (msg.type === "assistant_delta" && msg.text) {
            assistantDraft += msg.text;
            opts.onAssistantDelta?.(assistantDraft);
          }

          if (msg.type === "transcript") {
            if (msg.role === "assistant") assistantDraft = "";
            pushMessage(msg.role, msg.text);
          }

          if (msg.type === "end_call") {
            opts.onEndCall?.();
          }

          if (msg.type === "closed") {
            mergeServerTranscript(msg.transcript);
            opts.onClosed?.(msg.transcript || [...messages]);
            finishStop(msg.transcript);
          }

          if (msg.type === "stopped") {
            mergeServerTranscript(msg.transcript);
            finishStop(msg.transcript);
          }

          if (msg.type === "error") {
            opts.onError(msg.message || "Realtime-Fehler");
          }
        };

        ws.onerror = () => {
          cleanup();
          reject(new Error("WebSocket-Verbindung fehlgeschlagen"));
        };

        ws.onclose = () => {
          if (!finished) finishStop();
        };
      });
    },
  };
})();
