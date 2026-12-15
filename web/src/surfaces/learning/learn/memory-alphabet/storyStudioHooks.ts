import { useCallback, useEffect, useRef, useState } from 'react';
import type { MemoryAlphabetLanguage } from '@/store/user-prefs/memoryAlphabetPrefs';
import type { MemoryAlphabetStory } from '@/store/user-prefs/memoryAlphabetStories';
import { useNarrationEnabled } from '@/hooks/useNarration';

/** Owns one speech utterance at a time; cancels it when the tab hides or the panel unmounts. */
export function useStorySpeech(active: boolean) {
  const [speaking, setSpeaking] = useState(false);
  const speechRef = useRef<SpeechSynthesisUtterance | null>(null);
  const narrationEnabled = useNarrationEnabled();
  const speechSupported =
    narrationEnabled &&
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window;

  const stopSpeech = useCallback(() => {
    if (speechRef.current) {
      speechRef.current = null;
      window.speechSynthesis?.cancel();
    }
    setSpeaking(false);
  }, []);
  useEffect(() => {
    if (!active) stopSpeech();
  }, [active, stopSpeech]);
  useEffect(() => stopSpeech, [stopSpeech]);

  function speak(text: string, language: MemoryAlphabetLanguage) {
    stopSpeech();
    if (!speechSupported) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = 0.9;
    const finish = () => {
      if (speechRef.current === utterance) {
        speechRef.current = null;
        setSpeaking(false);
      }
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    speechRef.current = utterance;
    setSpeaking(true);
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finish();
    }
  }

  return { speechSupported, speaking, stopSpeech, speak };
}

/**
 * Marks the body so print CSS isolates this panel's print sheet, opens the
 * print dialog on the next frame, and clears the story once printing ends.
 * `setPrintStory` must be stable (a state setter).
 */
export function useStoryPrint(
  printStory: MemoryAlphabetStory | null,
  printId: string,
  setPrintStory: (story: null) => void,
) {
  useEffect(() => {
    if (!printStory) return;
    const previous = document.body.dataset.memoryStoryPrint;
    document.body.dataset.memoryStoryPrint = printId;
    const restore = () => {
      if (document.body.dataset.memoryStoryPrint === printId) {
        if (previous === undefined) delete document.body.dataset.memoryStoryPrint;
        else document.body.dataset.memoryStoryPrint = previous;
      }
    };
    const done = () => {
      restore();
      setPrintStory(null);
    };
    window.addEventListener('afterprint', done);
    const request = window.requestAnimationFrame(() => {
      try {
        window.print();
      } catch {
        done();
      }
    });
    return () => {
      window.cancelAnimationFrame(request);
      window.removeEventListener('afterprint', done);
      restore();
    };
  }, [printStory, printId, setPrintStory]);
}
