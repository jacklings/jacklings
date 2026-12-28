// Small helpers for the page: making elements, and times as text.

export type Content = Node | string | false | null | undefined;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...content: Content[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...content.filter((part): part is Node | string => part !== false && part != null));
  return node;
}

export function button(className: string, title = '', ...content: Content[]): HTMLButtonElement {
  const made = el('button', className, ...content);
  made.type = 'button';
  if (title) made.title = title;
  return made;
}

export const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function started(began: number): string {
  const date = new Date(began), today = date.toDateString() === new Date().toDateString();
  return date.toLocaleString([], today ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export class Drawn {
  private readonly kept = new Map<string, string>();

  changed(key: string, value: string, draw: () => void): void {
    if (this.kept.get(key) === value) return;
    this.kept.set(key, value);
    draw();
  }

  forget(...keys: string[]): void {
    if (!keys.length) this.kept.clear();
    for (const key of keys) this.kept.delete(key);
  }
}
