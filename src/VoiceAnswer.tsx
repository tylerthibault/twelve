import React, { useEffect, useRef, useState } from 'react'
import { Platform } from 'react-native'
import { Button, Link, Stack, T } from './ui'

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
export function VoiceAnswer({
  prompt,
  onAnswer,
}: {
  prompt: string
  onAnswer: (text: string) => void
}) {
  const [listening, listen] = useState(false),
    [error, fail] = useState(false)
  const active = useRef<Recognition | null>(null)
  const w =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? (window as SpeechWindow)
      : null
  const Recognition = w?.SpeechRecognition ?? w?.webkitSpeechRecognition
  useEffect(
    () => () => {
      const r = active.current
      if (r) {
        r.onresult = null
        r.onend = null
        r.onerror = null
        r.abort()
      }
      if (w) window.speechSynthesis?.cancel()
    },
    [],
  )
  if (!Recognition || !w)
    return (
      <T size={14}>
        Type your answer or use your keyboard’s dictation if available.
      </T>
    )
  function start() {
    if (listening) {
      active.current?.stop()
      return
    }
    try {
      window.speechSynthesis?.cancel()
      const r = new Recognition!()
      active.current = r
      r.lang = 'en-US'
      r.onresult = (e) => {
        if (r === active.current) onAnswer(e.results[0][0].transcript)
      }
      r.onerror = () => {
        fail(true)
        listen(false)
      }
      r.onend = () => {
        listen(false)
        active.current = null
      }
      fail(false)
      listen(true)
      r.start()
    } catch {
      fail(true)
      listen(false)
    }
  }
  return (
    <Stack gap={8}>
      {!!window.speechSynthesis && (
        <Link
          on={() => {
            window.speechSynthesis.cancel()
            window.speechSynthesis.speak(new SpeechSynthesisUtterance(prompt))
          }}
        >
          Read question aloud
        </Link>
      )}
      <T size={14}>
        Optional dictation uses your browser’s speech service, which may process
        audio externally. Only speak for yourself. Review the text before
        saving. Twelve does not store audio.
      </T>
      <Button tone="outline" on={start}>
        {listening ? 'Listening · Stop' : 'Allow and dictate reply'}
      </Button>
      {error && <T>Dictation unavailable. You can still type your answer.</T>}
    </Stack>
  )
}
