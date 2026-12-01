// Minimal DOM helpers. UI only; the engine never imports this.

type Attrs = Record<string, string | number | boolean | undefined>;
type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  setAttrs(el, attrs);
  children.forEach((c) => c && el.append(c));
  return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
export function s(tag: string, attrs: Attrs = {}, ...children: Child[]): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  setAttrs(el, attrs);
  children.forEach((c) => c && el.append(c));
  return el;
}

function setAttrs(el: Element, attrs: Attrs) {
  Object.entries(attrs).forEach(([k, v]) => {
    if (v === undefined || v === false) return;
    el.setAttribute(k, v === true ? '' : String(v));
  });
}

export const fmt = (v: number) => v.toFixed(2);

/** Set an input's value unless the user is typing in it. */
export function setValue(input: HTMLInputElement | HTMLSelectElement, value: string) {
  if (document.activeElement !== input && input.value !== value) input.value = value;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = h('textarea', { style: 'position:fixed;opacity:0' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/** Show a short status message next to a button. */
export function flash(el: HTMLElement, msg: string, ms = 1500) {
  el.textContent = msg;
  window.setTimeout(() => {
    if (el.textContent === msg) el.textContent = '';
  }, ms);
}
