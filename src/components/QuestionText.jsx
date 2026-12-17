// A question's text. Code-reading questions have the first line as the question and the rest as code:
// the code is shown in a monospace block that scrolls sideways (no wrapping).
const split = (text = '') => {
  const [first, ...rest] = String(text).split('\n');
  return { first, code: rest.join('\n').replace(/^\n+|\s+$/g, '') };
};

/** Only the code part of a question (shown even when subtitles are off: the code cannot be heard). */
export function CodeBlock({ text }) {
  const { code } = split(text);
  return code ? <pre className="code-block"><code>{code}</code></pre> : null;
}

export const hasCode = (text) => split(text).code.length > 0;

/** What the browser voice reads for a question: only the first line of a code question, plus a note that the code is on screen. */
export const spokenText = (text, note) => {
  const { first, code } = split(text);
  return code ? `${first} ${note}` : String(text || '');
};

export default function QuestionText({ text, className, as: Tag = 'span' }) {
  const { first } = split(text);
  return (
    <>
      <Tag className={className}>{first}</Tag>
      <CodeBlock text={text} />
    </>
  );
}
