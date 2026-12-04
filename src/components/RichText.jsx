import { useEffect, useState } from 'react';
import { splitRich } from '../utils/rich';

let engine; // KaTeX is only downloaded when a question actually contains math
const loadKatex = () => { engine ||= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([m]) => m.default).catch((e) => { engine = null; throw e; }); return engine; };

function Formula({ src, block }) {
  const [html, setHtml] = useState(null);
  useEffect(() => {
    let on = true;
    loadKatex().then((k) => on && setHtml(k.renderToString(src, { displayMode: block, throwOnError: false }))).catch(() => {});
    return () => { on = false; };
  }, [src, block]);
  const cls = block ? 'math block' : 'math';
  return html ? <span className={cls} dangerouslySetInnerHTML={{ __html: html }} /> : <span className={cls}>{src}</span>;
}

/** Question text with `code`, ``` code blocks ```, $math$ and $$display math$$ (FR-5.4). */
export default function RichText({ children }) {
  return (
    <span className="rich">
      {splitRich(String(children ?? '')).map((p, i) => {
        if (p.type === 'block') return <code key={i} className="codeblock">{p.value}</code>;
        if (p.type === 'code') return <code key={i} className="inline">{p.value}</code>;
        if (p.type === 'math' || p.type === 'display') return <Formula key={i} src={p.value} block={p.type === 'display'} />;
        return p.value;
      })}
    </span>
  );
}
