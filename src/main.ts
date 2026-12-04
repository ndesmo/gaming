import './ui/style.css';
import { loadContent } from './content/load';
import { initPhysics } from './engine/physics';
import { Game } from './game/game';
import { migrate } from './game/save';
import { DEFAULT_OPTIONS, type Options } from './ui/hud';

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const test = __TEST_HOOKS__ && params.has('test');
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const overlay = document.getElementById('overlay') as HTMLElement;
  try {
    await initPhysics();
    const content = loadContent();
    const game = new Game({
      canvas, overlay, content,
      manual: test,
      storage: test ? null : window.localStorage,
      quality: params.get('quality') === 'low' ? 'low' : 'high',
    });
    try {
      const saved = localStorage.getItem('kept-wood.options');
      // With no saved choice, the system's reduced-motion setting picks the default for shake and hit pauses.
      const reduceShake = !test && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
      if (saved && !test) game.setOptions({ ...DEFAULT_OPTIONS, reduceShake, ...(JSON.parse(saved) as Partial<Options>) });
      else if (reduceShake) game.setOptions({ ...DEFAULT_OPTIONS, reduceShake });
    } catch { /* ignore unreadable options */ }
    if (__TEST_HOOKS__) {
      const { installHooks } = await import('./dev/hooks');
      installHooks(game, migrate);
    }
    document.body.classList.add('loaded');
    setTimeout(() => document.getElementById('loading')?.remove(), 900);
    game.loop.start();
  } catch (e) {
    console.error(e);
    overlay.innerHTML = `<div class="fatal"><h2>The glade could not be opened.</h2><p>${String((e as Error).message ?? e).replace(/</g, '&lt;')}</p><p>This game needs WebGL 2. Try a current Chrome, Edge, Firefox or Safari.</p></div>`;
  }
}

void boot();
