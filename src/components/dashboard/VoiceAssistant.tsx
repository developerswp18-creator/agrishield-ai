"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, MicOff, Volume2 } from "lucide-react";
import { voiceQuery, type VoiceReply } from "./client";

interface RecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: RecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => RecognitionLike;

interface Props {
  crop: string;
  latitude: number;
  longitude: number;
  daysToHarvest: number;
  acreage: number;
  prevHash?: string;
  variant?: "compact" | "giant";
  onReply: (r: VoiceReply) => void;
}

const SAMPLES = [
  { text: "Meri fasal ke pattay peele ho rahe hain", label: "Meri fasal ke pattay peele ho rahe hain" },
  { text: "Kya aaj spray karna safe hai?", label: "Kya aaj spray karna safe hai?" },
  { text: "Mandi ka bhao kya hai?", label: "Mandi ka bhao kya hai?" },
];

export default function VoiceAssistant({ crop, latitude, longitude, daysToHarvest, acreage, prevHash, variant = "compact", onReply }: Props) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lang, setLang] = useState<"ur-PK" | "en-US">("ur-PK");
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState<VoiceReply | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<RecognitionLike | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    setSupported(Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition));
    return () => recRef.current?.stop();
  }, []);

  function speak(r: VoiceReply) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const hasUrdu = window.speechSynthesis.getVoices().some((v) => v.lang.toLowerCase().startsWith("ur"));
    const u = new SpeechSynthesisUtterance(hasUrdu ? r.urdu : r.english);
    u.lang = hasUrdu ? "ur-PK" : "en-US";
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  }

  async function ask(text: string) {
    setHeard(text);
    setBusy(true);
    setError(null);
    try {
      const r = await voiceQuery({ text, crop, latitude, longitude, daysToHarvest, acreage, prevHash });
      setReply(r);
      onReply(r);
      speak(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Voice query failed");
    } finally {
      setBusy(false);
    }
  }

  function toggleMic() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = lang;
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      const t = e.results[0]?.[0]?.transcript;
      if (t) void ask(t);
    };
    rec.onerror = (e) => {
      setError(e.error === "not-allowed" ? "Microphone permission denied." : `Mic error: ${e.error ?? "unknown"}`);
      setListening(false);
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setError(null);
    setListening(true);
    rec.start();
  }

  const giant = variant === "giant";

  return (
    <div className={giant ? "flex flex-col items-center gap-4" : "space-y-3"}>
      <div className={`flex items-center ${giant ? "flex-col gap-3" : "gap-3"}`}>
        <button
          type="button"
          onClick={toggleMic}
          disabled={!supported || busy}
          aria-label={listening ? "Stop listening" : "Start voice assistant"}
          className={`relative flex items-center justify-center rounded-full bg-emerald-500 text-black shadow-[0_0_40px_rgba(16,185,129,0.6)] transition hover:bg-emerald-400 disabled:opacity-40 ${giant ? "h-28 w-28" : "h-12 w-12"}`}
        >
          {(listening || giant) && <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/40" />}
          {busy ? <Loader2 className={`animate-spin ${giant ? "h-12 w-12" : "h-5 w-5"}`} /> : listening ? <MicOff className={giant ? "h-12 w-12" : "h-5 w-5"} /> : <Mic className={giant ? "h-12 w-12" : "h-5 w-5"} />}
        </button>
        <div>
          <p className={`font-semibold ${giant ? "font-urdu text-3xl" : "text-sm"}`}>{giant ? "بولیں" : "Kisan Awaaz"}</p>
          <p className="text-xs text-white/50">
            {supported ? (listening ? "Listening…" : "Tap the mic or use a sample") : "Mic not supported here; use the samples"}
          </p>
        </div>
        <div className={`flex overflow-hidden rounded-full border border-white/15 text-[11px] ${giant ? "" : "ml-auto"}`}>
          {(["ur-PK", "en-US"] as const).map((l) => (
            <button key={l} type="button" onClick={() => setLang(l)} className={`px-2.5 py-1 ${lang === l ? "bg-white/20 text-white" : "text-white/50"}`}>
              {l === "ur-PK" ? "اردو" : "EN"}
            </button>
          ))}
        </div>
      </div>

      <div className={`flex flex-wrap gap-2 ${giant ? "justify-center" : ""}`}>
        {SAMPLES.map((s) => (
          <button
            key={s.text}
            type="button"
            disabled={busy}
            onClick={() => void ask(s.text)}
            className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-xs text-emerald-100 hover:bg-emerald-400/20 disabled:opacity-40"
          >
            “{s.label}”
          </button>
        ))}
      </div>

      {error && <p className="text-xs text-red-300">{error}</p>}
      {reply && (
        <div className={`w-full rounded-xl border border-white/15 bg-black/40 p-3 ${giant ? "max-w-2xl text-center" : ""}`}>
          <p className="text-[11px] text-white/40">You: {heard}</p>
          <p dir="rtl" className={`font-urdu leading-loose text-white ${giant ? "text-2xl" : "text-base"}`}>{reply.urdu}</p>
          <p className="text-xs text-white/60">{reply.english}</p>
          <button type="button" onClick={() => speak(reply)} className="mt-1 inline-flex items-center gap-1 text-[11px] text-emerald-300">
            <Volume2 className="h-3.5 w-3.5" /> Speak again
          </button>
        </div>
      )}
    </div>
  );
}
