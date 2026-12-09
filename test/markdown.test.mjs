import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { markdownToHtml, markdownToText, parseMarkdown, safeHref } from './.build/markdown.mjs';

describe('parseMarkdown', () => {
  it('splits paragraphs and keeps line breaks', () => {
    assert.deepEqual(parseMarkdown('a\nb\n\nc'), [
      { type: 'paragraph', children: [{ type: 'text', text: 'a' }, { type: 'br' }, { type: 'text', text: 'b' }] },
      { type: 'paragraph', children: [{ type: 'text', text: 'c' }] },
    ]);
  });

  it('parses bullet and ordered lists', () => {
    const [ul, ol] = parseMarkdown('- one\n- two\n\n1. x\n2. y');
    assert.equal(ul.type, 'list');
    assert.equal(ul.ordered, false);
    assert.equal(ul.items.length, 2);
    assert.equal(ol.ordered, true);
    assert.deepEqual(ol.items[1], [{ type: 'text', text: 'y' }]);
  });

  it('keeps fenced code verbatim', () => {
    assert.deepEqual(parseMarkdown('```ts\nconst a = **b**;\n```'), [{ type: 'code', lang: 'ts', text: 'const a = **b**;' }]);
  });

  it('parses inline code, bold, italic and links', () => {
    const [p] = parseMarkdown('`x` **b** *i* [d](https://e.test/a)');
    assert.deepEqual(p.children.map((n) => n.type), ['code', 'text', 'strong', 'text', 'em', 'text', 'link']);
    assert.equal(p.children[6].href, 'https://e.test/a');
  });

  it('leaves snake_case alone', () => {
    assert.deepEqual(parseMarkdown('a_b_c'), [{ type: 'paragraph', children: [{ type: 'text', text: 'a_b_c' }] }]);
  });

  it('linkifies bare URLs without trailing punctuation', () => {
    const [p] = parseMarkdown('see https://e.test/x?y=1.');
    assert.equal(p.children[1].href, 'https://e.test/x?y=1');
    assert.deepEqual(p.children[2], { type: 'text', text: '.' });
  });
});

describe('links are restricted', () => {
  it('safeHref', () => {
    assert.equal(safeHref('https://a.test'), 'https://a.test');
    assert.equal(safeHref('/?path=/story/x'), '/?path=/story/x');
    assert.equal(safeHref('javascript:alert(1)'), null);
    assert.equal(safeHref('JaVaScRiPt:alert(1)'), null);
    assert.equal(safeHref('data:text/html,x'), null);
    assert.equal(safeHref('//evil.test'), null);
    assert.equal(safeHref('vbscript:x'), null);
  });

  it('unsafe links stay text', () => {
    const [p] = parseMarkdown('[x](javascript:alert(1))');
    assert.ok(p.children.every((n) => n.type === 'text'));
  });
});

describe('markdownToHtml', () => {
  it('escapes raw HTML everywhere', () => {
    const html = markdownToHtml('<img src=x onerror=alert(1)> **<b>** `<script>` [<i>](https://a.test/"onmouseover=x)\n```\n</pre><script>\n```');
    assert.ok(!/<img|<script|<b>|<i>|"onmouseover/.test(html), html);
    assert.ok(html.includes('&#60;img'));
  });

  it('renders the subset', () => {
    assert.equal(markdownToHtml('**a** [b](/x)\n\n- c'), '<p><strong>a</strong> <a href="/x" rel="noopener noreferrer">b</a></p><ul><li>c</li></ul>');
  });

  it('drops javascript: links to text', () => {
    assert.ok(!markdownToHtml('[x](javascript:alert(1))').includes('href'));
  });
});

it('markdownToText flattens', () => {
  assert.equal(markdownToText('**a**\n\n- b\n- c'), 'a b c');
});
