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
      // The system's reduced-motion setting is the default for shake and hit pauses until the player
      // sets that option themselves; only options the player changed are saved.
      if (!test) {
        const saved = localStorage.getItem('kept-wood.options');
        const reduceShake = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
        const chosen = saved ? (JSON.parse(saved) as Partial<Options>) : {};
        // Older builds saved every option. In such a save a default value was never a choice.
        const keys = Object.keys(DEFAULT_OPTIONS) as (keyof Options)[];
        if (keys.every((k) => k in chosen)) for (const k of keys) if (chosen[k] === DEFAULT_OPTIONS[k]) delete chosen[k];
        game.restoreOptions(chosen, { reduceShake });
      }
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
