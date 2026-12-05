/**
 * The interface, as plain DOM over the canvas: the health shield, the context prompt, dialogue, subtitles,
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
  private shield: HTMLElement;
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
    this.shield = el('div', 'shield', this.root);
    this.shield.setAttribute('role', 'img');
    this.shield.setAttribute('aria-label', 'shield');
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

  setHealth(h: number, max: number, ward = false): void {
    const want = `${h}/${max}/${ward}`;
    if (this.shield.dataset.v === want) return;
    this.shield.dataset.v = want;
    this.shield.setAttribute('aria-label', `shield: ${h} of ${max} quarters whole${ward ? ', warded' : ''}`);
    this.shield.classList.toggle('warded', ward);
    this.shield.innerHTML = shieldSvg(h, max, ward);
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

  /** Each change builds on the last, so changing two options in one visit keeps both. */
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
      i.onchange = () => onChange(options = { ...options, [key]: i.checked });
      return i;
    };
    const range = (key: 'volume' | 'textScale', min: number, max: number) => {
      const i = document.createElement('input');
      i.type = 'range'; i.min = String(min); i.max = String(max); i.step = '0.05'; i.value = String(options[key]);
      i.oninput = () => onChange(options = { ...options, [key]: Number(i.value) });
      return i;
    };
    row('Volume', range('volume', 0, 1));
    row('Text size', range('textScale', 0.8, 1.6));
    row('Invert camera vertically', check('invertY'));
    row('Target lock toggles (off: hold)', check('lockToggle'));
    row('Reduce camera shake and hit pauses', check('reduceShake'));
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

/**
 * Health as heraldry: a blank heater shield quartered by a cross. Each hit cracks one quarter,
 * losing the base before the chief (the top) so the last quarter left is the dexter chief, the
 * place of honour. Whose arms the shield will bear is a story question, so for now it is blank.
 * Lost quarters change shape (a crack) as well as colour, so the state never relies on colour alone.
 */
export function shieldSvg(h: number, max: number, ward = false): string {
  // Quarters in the order they are kept: dexter chief, sinister chief, dexter base, sinister base.
  const quarters = [
    'M4 4 H24 V24 H4 Z',
    'M24 4 H44 V24 H24 Z',
    'M4 24 H24 V52 C14 49 6 42 4 30 Z',
    'M24 24 H44 V30 C42 42 34 49 24 52 Z',
  ];
  const crack = ['M9 9 L15 15 L12 19 L19 22', 'M39 9 L33 14 L36 18 L29 22', 'M9 29 L15 33 L12 38 L18 44', 'M39 29 L33 34 L36 38 L30 45'];
  const n = Math.min(quarters.length, Math.max(1, max));
  let body = '';
  for (let i = 0; i < n; i++) {
    const whole = i < h;
    body += `<path class="q ${whole ? 'whole' : 'lost'}" d="${quarters[i]}"/>`;
    if (!whole) body += `<path class="crack" d="${crack[i]}"/>`;
  }
  return `<svg viewBox="0 0 48 58" aria-hidden="true"><defs><clipPath id="shield-clip"><path d="M4 4 H44 V30 C42 44 32 51 24 54 C16 51 6 44 4 30 Z"/></clipPath></defs>` +
    `<g clip-path="url(#shield-clip)">${body}<path class="cross" d="M24 4 V54 M4 24 H44"/></g>` +
    (ward ? `<path class="ward" d="M1 1 H47 V30 C45 46 33 54 24 57 C15 54 3 46 1 30 Z"/>` : '') +
    `<path class="rim" d="M4 4 H44 V30 C42 44 32 51 24 54 C16 51 6 44 4 30 Z"/></svg>`;
}
