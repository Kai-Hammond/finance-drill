import katex from 'katex';
import { useMemo } from 'react';

/** Render text with \( inline \) LaTeX segments. A bare $ stays literal so money amounts are safe. */
export function RichText({ text }: { text: string }) {
  const parts = useMemo(() => {
    return text.split(/(\\\(.+?\\\))/g).map((seg, i) => {
      if (seg.startsWith('\\(') && seg.endsWith('\\)')) {
        const html = katex.renderToString(seg.slice(2, -2), { throwOnError: false });
        return <span key={i} dangerouslySetInnerHTML={{ __html: html }} />;
      }
      return <span key={i}>{seg}</span>;
    });
  }, [text]);
  return <>{parts}</>;
}
