// Providers expose a single interruptible turn. No raw audio is persisted.
export interface VoiceTurn {
  stop(): void
  cancel(): void
}
export interface InterviewVoice {
  speak: (question: string) => void
  interrupt: () => void
  listen: (
    answer: (text: string) => void,
    end: (failed: boolean) => void,
  ) => VoiceTurn
}
type Recognition = {
  start(): void
  stop(): void
  abort(): void
  lang: string
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>
      }) => void)
    | null
  onerror: (() => void) | null
  onend: (() => void) | null
}
type SpeechWindow = {
  SpeechRecognition?: new () => Recognition
  webkitSpeechRecognition?: new () => Recognition
}
export function browserVoice(): InterviewVoice | undefined {
  if (typeof window === 'undefined') return
  const w = window as SpeechWindow
  const Recognition = w.SpeechRecognition ?? w.webkitSpeechRecognition
  if (!Recognition) return
  const interrupt = () => window.speechSynthesis?.cancel()
  return {
    speak(q) {
      interrupt()
      window.speechSynthesis?.speak(new SpeechSynthesisUtterance(q))
    },
    interrupt,
    listen(answer, end) {
      interrupt()
      const r = new Recognition()
      r.lang = 'en-US'
      const detach = () => {
        r.onresult = null
        r.onerror = null
        r.onend = null
      }
      r.onresult = (e) => answer(e.results[0][0].transcript)
      r.onend = () => {
        detach()
        end(false)
      }
      r.onerror = () => {
        detach()
        end(true)
      }
      r.start()
      return {
        stop: () => r.stop(),
        cancel: () => {
          detach()
          r.abort()
        },
      }
    },
  }
}
