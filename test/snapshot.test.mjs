import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FakeElement, withRoot } from './helpers/fake-dom.mjs';
import { sanitizeRecalledTree } from './.build/snapshot.mjs';

describe('sanitizeRecalledTree', () => {
  it('drops frames, scripts, styles, links and base with their subtree', () => {
    const tags = ['IFRAME', 'FRAME', 'OBJECT', 'EMBED', 'SCRIPT', 'STYLE', 'LINK', 'BASE', 'META', 'TEMPLATE', 'NOSCRIPT'];
    const doomed = tags.map((tagName) => new FakeElement({ tagName, children: [new FakeElement({ tagName: 'P' })] }));
    const keep = new FakeElement({ tagName: 'P' });
    const root = withRoot([...doomed, keep]);
    sanitizeRecalledTree(root);
    assert.deepEqual(root.children, [keep]);
  });

  it('turns forms and custom elements into divs that keep their children', () => {
    const inner = new FakeElement({ tagName: 'INPUT', attrs: { type: 'text', formaction: 'https://evil.test' } });
    const form = new FakeElement({ tagName: 'FORM', attrs: { action: 'https://evil.test', class: 'f' }, children: [inner] });
    const custom = new FakeElement({ tagName: 'MY-WIDGET', attrs: { id: 'w' }, children: [new FakeElement({ tagName: 'SPAN' })] });
    const root = withRoot([form, custom]);
    sanitizeRecalledTree(root);
    const [a, b] = root.children;
    assert.equal(a.tagName, 'DIV');
    assert.deepEqual(a.attrs, { class: 'f' }, 'action dropped, class kept');
    assert.equal(a.children[0], inner, 'children move into the replacement');
    assert.deepEqual(inner.attrs, { type: 'text' }, 'formaction dropped');
    assert.equal(b.tagName, 'DIV');
    assert.equal(b.attrs.id, 'w');
    assert.equal(b.children[0].tagName, 'SPAN');
  });

  it('keeps only allowlisted attributes', () => {
    const a = new FakeElement({ tagName: 'A', attrs: { href: 'https://evil.test', class: 'link', 'aria-label': 'x', 'data-k': '1' } });
    const btn = new FakeElement({ tagName: 'BUTTON', attrs: { onclick: 'alert(1)', formaction: 'https://evil.test', id: 'keep-me' } });
    const img = new FakeElement({ tagName: 'IMG', attrs: { src: 'https://evil.test/p.png', srcset: 'https://evil.test/p.png 1x', alt: 'p' } });
    const dataImg = new FakeElement({ tagName: 'IMG', attrs: { src: 'data:image/png;base64,AAAA' } });
    const styled = new FakeElement({ attrs: { style: 'background:url(https://evil.test/leak)' } });
    const okStyle = new FakeElement({ attrs: { style: 'color:red;background:url("data:image/png;base64,AA")' } });
    const use = new FakeElement({ tagName: 'USE', attrs: { href: '#icon', 'xlink:href': 'https://evil.test/s.svg#x' } });
    const path = new FakeElement({ tagName: 'PATH', attrs: { d: 'M0 0', fill: 'url(https://evil.test/#g)', stroke: 'url(#grad)' } });
    const root = withRoot([a, btn, img, dataImg, styled, okStyle, use, path]);
    sanitizeRecalledTree(root);
    assert.deepEqual(a.attrs, { class: 'link', 'aria-label': 'x', 'data-k': '1' });
    assert.deepEqual(btn.attrs, { id: 'keep-me' });
    assert.deepEqual(img.attrs, { alt: 'p' }, 'cross-origin src and srcset dropped');
    assert.equal(dataImg.attrs.src, 'data:image/png;base64,AAAA');
    assert.equal(styled.attrs.style, undefined);
    assert.ok(okStyle.attrs.style.includes('color:red'));
    assert.deepEqual(use.attrs, { href: '#icon' });
    assert.deepEqual(path.attrs, { d: 'M0 0', stroke: 'url(#grad)' });
  });

  it('drops our overlay and strips secret input values', () => {
    const ghost = new FakeElement({ attrs: { 'data-communicado-overlay': '1' }, children: [new FakeElement({})] });
    const pw = new FakeElement({ tagName: 'INPUT', attrs: { type: 'password', value: 'hunter2' } });
    const hidden = new FakeElement({ tagName: 'INPUT', attrs: { type: 'hidden', value: 'csrf' } });
    const text = new FakeElement({ tagName: 'INPUT', attrs: { type: 'text', value: 'visible' } });
    const marked = new FakeElement({ attrs: { 'data-communicado-snap': '1' } });
    const root = withRoot([ghost, pw, hidden, text, marked]);
    sanitizeRecalledTree(root);
    assert.ok(!root.children.includes(ghost));
    assert.equal(pw.getAttribute('value'), null);
    assert.equal(hidden.getAttribute('value'), null);
    assert.equal(text.getAttribute('value'), 'visible');
    assert.equal(marked.getAttribute('data-communicado-snap'), '1', 'the pin marker survives');
  });
});
