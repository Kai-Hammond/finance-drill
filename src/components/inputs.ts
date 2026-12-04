import type { MutableRefObject } from 'react';
import type { Instance } from '../engine/template';
import type { GradeResult } from '../engine/written';

export interface Response {
  correct: boolean;
  given: string;
  /** written only: the AI grader's breakdown. */
  grade?: GradeResult;
}

/** Imperative handle each answer input exposes, so on-screen (touch) controls can drive it. */
export interface InputApi {
  submit: () => void;
  skip: () => void;
  /** Insert text at the caret of the active field. `caretBack` moves the caret left afterwards (e.g. inside `{}`). */
  insert: (text: string, caretBack?: number) => void;
  /** Numeric only: flip the sign of the typed value. */
  negate?: () => void;
}

export interface InputProps {
  inst: Instance;
  /** True while feedback is showing; input is read-only. */
  locked: boolean;
  onAnswer: (r: Response) => void;
  onSkip: (given: string) => void;
  api: MutableRefObject<InputApi | null>;
}

/**
 * Splice `text` into a field's value at its selection. Returns the new value and the caret
 * position to restore once React has re-rendered the controlled input.
 */
export function spliceAt(el: HTMLInputElement | HTMLTextAreaElement | null, value: string, text: string, caretBack = 0): { next: string; caret: number } {
  const focused = !!el && document.activeElement === el;
  const start = focused ? (el.selectionStart ?? value.length) : value.length;
  const end = focused ? (el.selectionEnd ?? value.length) : value.length;
  return { next: value.slice(0, start) + text + value.slice(end), caret: start + text.length - caretBack };
}

/** True on phones and tablets (no hover, coarse pointer). */
export const isTouch = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

export const KEEPER_ID = 'kb-keeper';

/**
 * iOS only opens the on-screen keyboard when focus happens inside a tap. When an answer
 * box is replaced (next question), park focus on a hidden input first so the keyboard
 * stays up, and the new box can take focus from it.
 */
export function keepKeyboard() {
  const el = document.getElementById(KEEPER_ID) as HTMLInputElement | null;
  el?.focus({ preventScroll: true });
}
