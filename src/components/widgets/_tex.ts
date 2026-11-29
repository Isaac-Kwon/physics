/** Inline TeX in widget strings: text between $...$ is rendered with KaTeX (HTML output), the rest is escaped. */
import katex from 'katex';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function rich(s: string): string {
  return s
    .split('$')
    .map((part, i) => (i % 2 ? katex.renderToString(part, { throwOnError: false, output: 'html' }) : esc(part)))
    .join('');
}
