import React, { useEffect, useRef, useState } from 'react'
import { AppState, Platform } from 'react-native'
import { Button, Link, Stack, T } from './ui'
import { browserVoice, type InterviewVoice, type VoiceTurn } from './voice'

export function VoiceAnswer({
  prompt,
  onAnswer,
  provider,
}: {
  prompt: string
  onAnswer: (text: string) => void
  provider?: InterviewVoice
}) {
  const [voice] = useState(
    () => provider ?? (Platform.OS === 'web' ? browserVoice() : undefined),
  )
  const active = useRef<VoiceTurn | null>(null)
  const [listening, listen] = useState(false),
    [error, fail] = useState(false)
  const [transcript, review] = useState('')
  useEffect(() => {
    function cancel() {
      active.current?.cancel()
      active.current = null
      voice?.interrupt()
    }
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') {
        cancel()
        listen(false)
      }
    })
    return () => {
      sub.remove()
      cancel()
    }
  }, [voice])
  if (!voice)
    return (
      <T>Type your answer or use your keyboard’s dictation if available.</T>
    )
  function toggle() {
    try {
      if (active.current) {
        active.current.stop()
        return
      }
      listen(true)
      fail(false)
      active.current = voice!.listen(review, (failed) => {
        active.current = null
        listen(false)
        fail(failed)
      })
    } catch {
      active.current = null
      fail(true)
      listen(false)
    }
  }
  return (
    <Stack gap={8}>
      <Link on={() => voice.speak(prompt)}>Read question aloud</Link>
      <T size={14}>
        Optional speech may send audio to your browser’s speech service. Speak
        only for yourself. Twelve saves no audio. Review the text before adding
        it to your private draft.
      </T>
      <Button tone="outline" on={toggle}>
        {listening ? 'Listening · Stop' : 'Allow and dictate reply'}
      </Button>
      {!!transcript && (
        <>
          <T>{transcript}</T>
          <Button
            on={() => {
              onAnswer(transcript)
              review('')
            }}
          >
            Use this answer
          </Button>
          <Link on={() => review('')}>Discard transcript</Link>
        </>
      )}
      {error && <T>Dictation unavailable. You can still type your answer.</T>}
    </Stack>
  )
}
