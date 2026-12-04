/**
 * The interface, as plain DOM over the canvas: hearts, the context prompt, dialogue, subtitles,
 * fades, title cards, the lock-on marker and the pause menu. Text is real text (readable by screen
 * readers, sharp at any scale); the look follows design/ART_DIRECTION.md, "Interface".
 */
export interface Options { volume: number; invertY: boolean; lockToggle: boolean; reduceShake: boolean; textScale: number }

export const DEFAULT_OPTIONS: Options = { volume: 0.8, invertY: false, lockToggle: true, reduceShake: false, textScale: 1 };

const el = (tag: string, cls: string, parent: HTMLElement) => {
  const e = document.createElement(tag);
  e.className = cls;
  parent.appendChild(e);
  return e;
};

export class Hud {
  readonly root: HTMLElement;
  private hearts: HTMLElement;
  private prompt: HTMLElement;
  private dialogue: HTMLElement;
  private speaker: HTMLElement;
  private text: HTMLElement;
  private subtitle: HTMLElement;
  private fade: HTMLElement;
  private card: HTMLElement;
  private reticle: HTMLElement;
  private menu: HTMLElement;
  private toast: HTMLElement;
  private toastUntil = 0;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud', parent);
    this.hearts = el('div', 'hearts', this.root);
    this.hearts.setAttribute('aria-label', 'health');
    this.prompt = el('div', 'prompt', this.root);
    this.reticle = el('div', 'reticle', this.root);
    this.dialogue = el('div', 'dialogue', this.root);
    this.dialogue.setAttribute('role', 'dialog');
    this.speaker = el('div', 'speaker', this.dialogue);
    this.text = el('div', 'text', this.dialogue);
    el('div', 'more', this.dialogue).textContent = '▾';
    this.subtitle = el('div', 'subtitle', this.root);
    this.subtitle.setAttribute('aria-live', 'polite');
    this.toast = el('div', 'toast', this.root);
    this.fade = el('div', 'fade', this.root);
    this.card = el('div', 'card', this.root);
    this.menu = el('div', 'menu', this.root);
  }

  setHealth(h: number, max: number): void {
    const want = `${h}/${max}`;
    if (this.hearts.dataset.v === want) return;
    this.hearts.dataset.v = want;
    this.hearts.innerHTML = '';
    for (let i = 0; i < max; i++) el('span', i < h ? 'heart full' : 'heart', this.hearts);
  }

  setPrompt(text: string | null): void {
    this.prompt.textContent = text ?? '';
    this.prompt.classList.toggle('show', !!text);
  }

  setDialogue(speaker: { name: string; color: string } | null, text: string, done: boolean): void {
    this.dialogue.classList.toggle('show', !!speaker);
    this.dialogue.classList.toggle('done', done);
    if (!speaker) return;
    this.speaker.textContent = speaker.name;
    this.speaker.style.color = speaker.color;
    this.speaker.style.display = speaker.name ? '' : 'none';
    this.text.textContent = text;
  }

  setSubtitle(speaker: { name: string; color: string } | null, text: string): void {
    this.subtitle.classList.toggle('show', !!text);
    this.subtitle.innerHTML = '';
    if (!text) return;
    if (speaker?.name) {
      const s = el('span', 'who', this.subtitle);
      s.textContent = speaker.name;
      s.style.color = speaker.color;
    }
    el('span', 'line', this.subtitle).textContent = text;
  }

  setFade(a: number): void { this.fade.style.opacity = String(a); }

  setCard(text: string | null): void {
    this.card.textContent = text ?? '';
    this.card.classList.toggle('show', !!text);
  }

  setReticle(screen: { x: number; y: number } | null): void {
    this.reticle.classList.toggle('show', !!screen);
    if (screen) this.reticle.style.transform = `translate(${screen.x}px, ${screen.y}px)`;
  }

  showToast(text: string, now: number): void {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    this.toastUntil = now + 3.5;
  }

  tick(now: number): void {
    if (this.toastUntil && now > this.toastUntil) { this.toast.classList.remove('show'); this.toastUntil = 0; }
  }

  showMenu(options: Options, onChange: (o: Options) => void, onResume: () => void, onRestart: () => void): void {
    this.menu.innerHTML = '';
    this.menu.classList.add('show');
    el('h2', '', this.menu).textContent = 'Paused';
    const row = (label: string, input: HTMLElement) => {
      const r = el('label', 'row', this.menu);
      el('span', '', r).textContent = label;
      r.appendChild(input);
    };
    const check = (key: 'invertY' | 'lockToggle' | 'reduceShake') => {
      const i = document.createElement('input');
      i.type = 'checkbox'; i.checked = options[key];
      i.onchange = () => onChange({ ...options, [key]: i.checked });
      return i;
    };
    const range = (key: 'volume' | 'textScale', min: number, max: number) => {
      const i = document.createElement('input');
      i.type = 'range'; i.min = String(min); i.max = String(max); i.step = '0.05'; i.value = String(options[key]);
      i.oninput = () => onChange({ ...options, [key]: Number(i.value) });
      return i;
    };
    row('Volume', range('volume', 0, 1));
    row('Text size', range('textScale', 0.8, 1.6));
    row('Invert camera vertically', check('invertY'));
    row('Target lock toggles (off: hold)', check('lockToggle'));
    row('Reduce camera shake', check('reduceShake'));
    const controls = el('div', 'controls', this.menu);
    controls.innerHTML = '<b>WASD</b> move · <b>mouse / arrows</b> camera · <b>J / click</b> attack · <b>Space</b> dodge · <b>Shift / right-click</b> guard (tap just before a hit to parry) · <b>Q</b> target · <b>E</b> interact · <b>Esc</b> pause';
    const b = el('button', '', this.menu) as HTMLButtonElement;
    b.textContent = 'Resume';
    b.onclick = onResume;
    const r = el('button', 'secondary', this.menu) as HTMLButtonElement;
    r.textContent = 'Start over';
    r.onclick = onRestart;
  }

  hideMenu(): void { this.menu.classList.remove('show'); }

  applyOptions(o: Options): void { this.root.style.setProperty('--text-scale', String(o.textScale)); }
}
