import katex from 'katex';

/** Render a full LaTeX expression; returns null on a parse error. */
export function texToHtml(src: string, display = false): string | null {
  try {
    return katex.renderToString(src, { throwOnError: true, displayMode: display });
  } catch {
    return null;
  }
}
