import type { Instance } from '../engine/template';

export interface Response {
  correct: boolean;
  given: string;
}

export interface InputProps {
  inst: Instance;
  /** True while feedback is showing; input is read-only. */
  locked: boolean;
  onAnswer: (r: Response) => void;
  onSkip: (given: string) => void;
}
