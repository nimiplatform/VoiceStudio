export type FileIntent = { key: string; accept: string; multiple: boolean; route: string };
type Binding = { target: string; view: string; signal: AbortSignal; send: (value: unknown) => void };
type Selection = { id: string; target: string; intent: FileIntent; files: File[]; state: 'selected' | 'delivering' | 'unconfirmed' };

/** Identity-owned user choices and UI drafts. It never stores an SDK client or a PC Job. */
export class IdentityFiles {
  private binding?: Binding;
  private ready = new Set<string>();
  private choosing?: { target: string; intent: FileIntent };
  private selection?: Selection;
  private drafts = new Map<string, Record<string, unknown>>();
  private listeners = new Set<() => void>();
  private revision = 0;
  private timer?: ReturnType<typeof setTimeout>;
  constructor(private identity: AbortSignal, private open: (intent: FileIntent) => void) {
    identity.addEventListener('abort', () => {
      this.binding = undefined; this.choosing = undefined; this.selection = undefined;
      this.drafts.clear(); this.ready.clear(); if (this.timer) clearTimeout(this.timer); this.notify();
    }, { once: true });
  }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener); };
  getRevision = () => this.revision;
  getSelection = () => this.selection;
  private notify() { this.revision++; for (const listener of this.listeners) listener(); }
  bind(binding: Binding) {
    if (this.identity.aborted || binding.signal.aborted) return;
    this.binding = binding; this.ready.clear();
    binding.signal.addEventListener('abort', () => {
      if (this.binding !== binding) return;
      this.binding = undefined; this.ready.clear();
      if (this.selection?.state === 'delivering') this.selection = { ...this.selection, state: 'unconfirmed' };
      this.notify();
    }, { once: true });
    this.notify();
  }
  input(key: string, enabled: boolean, view: string) {
    if (this.binding?.view !== view || this.binding.signal.aborted) return;
    if (enabled) this.ready.add(key); else this.ready.delete(key); this.notify();
  }
  snapshot(target: string) { return structuredClone(this.drafts.get(target) || {}); }
  draft(key: string, value: unknown, view: string) {
    const binding = this.binding;
    if (!binding || binding.signal.aborted || binding.view !== view || this.identity.aborted) return;
    this.drafts.set(binding.target, { ...this.drafts.get(binding.target), [key]: structuredClone(value) });
  }
  choose(intent: FileIntent, view: string) {
    if (this.identity.aborted || !this.binding || this.binding.signal.aborted || this.binding.view !== view)
      throw new Error('Reconnect the PC before choosing a file');
    if (this.selection) throw new Error('Continue or discard the current file selection first');
    this.choosing = { target: this.binding.target, intent };
    this.draft('route', intent.route, view); this.open(intent);
  }
  selected(files: File[]) {
    const choice = this.choosing; this.choosing = undefined;
    if (this.identity.aborted || !choice || !files.length) return;
    this.selection = { ...choice, files, id: crypto.randomUUID(), state: 'selected' }; this.notify();
  }
  canceled() { this.choosing = undefined; }
  canDeliver() {
    return !!this.selection && this.selection.state === 'selected' && !this.identity.aborted &&
      !!this.binding && !this.binding.signal.aborted && this.binding.target === this.selection.target && this.ready.has(this.selection.intent.key);
  }
  deliver() {
    if (!this.canDeliver()) throw new Error('Reconnect the original PC and reopen the original file input');
    const binding = this.binding!, selection = this.selection!;
    this.selection = { ...selection, state: 'delivering' }; this.notify();
    binding.send({ type: 'selected-files', id: selection.id, key: selection.intent.key, files: selection.files });
    this.timer = setTimeout(() => {
      if (this.selection?.id !== selection.id || this.selection.state !== 'delivering') return;
      binding.send({ type: 'cancel-file-delivery', id: selection.id });
      this.selection = { ...this.selection, state: 'unconfirmed' }; this.notify();
    }, 10000);
  }
  accepted(id: string, view: string, error?: string) {
    if (this.identity.aborted || this.binding?.view !== view || this.selection?.id !== id) return;
    if (this.timer) clearTimeout(this.timer);
    this.selection = error ? { ...this.selection, state: 'unconfirmed' } : undefined; this.notify();
  }
  discard() { if (this.selection?.state === 'delivering') return; this.selection = undefined; this.notify(); }
}
