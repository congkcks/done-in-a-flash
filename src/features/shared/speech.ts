import type { PronunciationAccent, VocabularyEntry } from "@/features/shared/types";

export interface SpeakResult {
  supported: boolean;
  provider: "audio" | "tts" | "none";
  message: string;
}

export interface PlaybackState {
  isPlaying: boolean;
  activeKey: string | null;
  accent: PronunciationAccent;
}

let currentAudio: HTMLAudioElement | null = null;
let playbackState: PlaybackState = {
  isPlaying: false,
  activeKey: null,
  accent: "en-US",
};
const playbackListeners = new Set<() => void>();

function notifyPlayback(): void {
  for (const listener of playbackListeners) {
    listener();
  }
}

function setPlaybackState(next: Partial<PlaybackState>): void {
  playbackState = { ...playbackState, ...next };
  notifyPlayback();
}

export function subscribePlaybackState(listener: () => void): () => void {
  playbackListeners.add(listener);
  return () => {
    playbackListeners.delete(listener);
  };
}

export function getPlaybackState(): PlaybackState {
  return playbackState;
}

export function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function isAudioPlaybackSupported(): boolean {
  if (typeof window === "undefined") return false;
  return isSpeechSupported() || typeof Audio !== "undefined";
}

export function hasAvailableVoices(accent?: PronunciationAccent): boolean {
  if (!isSpeechSupported()) return false;
  const voices = window.speechSynthesis.getVoices?.() ?? [];
  if (voices.length === 0) {
    // Many browsers populate getVoices() asynchronously while speechSynthesis still works.
    return true;
  }
  if (!accent) return voices.some((v) => v.lang.toLowerCase().startsWith("en"));
  const prefix = accent.toLowerCase();
  return (
    voices.some((v) => v.lang.toLowerCase() === prefix) ||
    voices.some((v) => v.lang.toLowerCase().startsWith("en"))
  );
}

function pickBestVoice(accent: PronunciationAccent): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices?.() ?? [];
  if (voices.length === 0) return null;

  const targetLower = accent.toLowerCase();
  const exact = voices.find((v) => v.lang.toLowerCase() === targetLower);
  if (exact) return exact;

  const regionPrefix = accent === "en-GB" ? "en-gb" : "en-us";
  const prefixMatch = voices.find((v) => v.lang.toLowerCase().startsWith(regionPrefix));
  if (prefixMatch) return prefixMatch;

  return voices.find((v) => v.lang.toLowerCase().startsWith("en")) ?? null;
}

export function stopPronunciation(): void {
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // Ignore cleanup errors
    }
    currentAudio = null;
  }
  if (isSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cleanup errors
    }
  }
  setPlaybackState({ isPlaying: false, activeKey: null });
}

function sanitizeTextForSpeech(text: string): string {
  return text.replace(/[()]/g, "").replace(/\s+/g, " ").trim();
}

export function speakText(
  text: string,
  options: {
    accent?: PronunciationAccent;
    rate?: number;
    activeKey?: string;
  } = {},
): SpeakResult {
  const accent = options.accent ?? "en-US";
  const cleanText = sanitizeTextForSpeech(text);
  const activeKey = options.activeKey ?? cleanText;

  if (!cleanText) {
    return {
      supported: false,
      provider: "none",
      message: "Không có nội dung văn bản để phát âm.",
    };
  }

  if (!isSpeechSupported()) {
    return {
      supported: false,
      provider: "none",
      message: "Trình duyệt này chưa hỗ trợ phát âm tự động (Web Speech API).",
    };
  }

  stopPronunciation();

  try {
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = accent;
    utterance.rate = options.rate ?? 0.92;
    const voice = pickBestVoice(accent);
    if (voice) {
      utterance.voice = voice;
    }

    utterance.onend = () => {
      if (playbackState.activeKey === activeKey) {
        setPlaybackState({ isPlaying: false, activeKey: null });
      }
    };
    utterance.onerror = () => {
      if (playbackState.activeKey === activeKey) {
        setPlaybackState({ isPlaying: false, activeKey: null });
      }
    };

    setPlaybackState({ isPlaying: true, activeKey, accent });
    window.speechSynthesis.speak(utterance);

    return {
      supported: true,
      provider: "tts",
      message: `Đang phát âm tổng hợp (${accent}): "${cleanText}".`,
    };
  } catch {
    setPlaybackState({ isPlaying: false, activeKey: null });
    return {
      supported: false,
      provider: "none",
      message: "Không thể phát âm trên thiết bị này.",
    };
  }
}

export function speakVocabularyEntry(
  entry: Pick<VocabularyEntry, "id" | "word" | "pronunciation">,
  accent: PronunciationAccent = "en-US",
): SpeakResult {
  const audioUrl = accent === "en-GB" ? entry.pronunciation.audioUk : entry.pronunciation.audioUs;
  const activeKey = `word:${entry.id}:${accent}`;

  if (audioUrl && typeof Audio !== "undefined") {
    stopPronunciation();
    try {
      const audio = new Audio(audioUrl);
      currentAudio = audio;
      setPlaybackState({ isPlaying: true, activeKey, accent });
      audio.onended = () => {
        if (currentAudio === audio) currentAudio = null;
        if (playbackState.activeKey === activeKey) {
          setPlaybackState({ isPlaying: false, activeKey: null });
        }
      };
      audio.onerror = () => {
        if (currentAudio === audio) currentAudio = null;
        setPlaybackState({ isPlaying: false, activeKey: null });
      };
      void audio.play();
      return {
        supported: true,
        provider: "audio",
        message: `Đang phát âm (${accent}): "${entry.word}".`,
      };
    } catch {
      // Fall back to Web Speech API
    }
  }

  return speakText(entry.word, { accent, rate: 0.92, activeKey });
}

export function speakExampleSentence(
  sentence: string,
  accent: PronunciationAccent = "en-US",
): SpeakResult {
  return speakText(sentence, {
    accent,
    rate: 0.94,
    activeKey: `example:${sentence}`,
  });
}

export function speakEnglishWord(
  word: string,
  accent: PronunciationAccent = "en-US",
): SpeakResult {
  return speakText(word, { accent, rate: 0.95, activeKey: `word:${word}` });
}
