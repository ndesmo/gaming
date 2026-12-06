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
      rigFigure: params.get('rig') === '1',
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
      // With the rig on, tests see the player on it, never a frame of the stand-in.
      if (test) await game.figureLoaded;
      const { installHooks } = await import('./dev/hooks');
      installHooks(game, migrate);
    }
    document.body.classList.add('loaded');
    setTimeout(() => document.getElementById('loading')?.remove(), 900);
    game.loop.start();
  } catch (e) {
    console.error(e);
    const message = String((e as Error)?.message ?? e);
    // Blame the browser only when it is the browser: no WebGL 2 at all, or three.js failing to make
    // a context. Any other failure is ours, and saying "WebGL" would send the player the wrong way.
    const noWebGL = /webgl/i.test(message) || !document.createElement('canvas').getContext('webgl2');
    const hint = noWebGL
      ? 'This game needs WebGL 2. Try a current Chrome, Edge, Firefox or Safari.'
      : 'Something in the game failed while starting. Reloading may help; if it keeps happening, please report it with the message above.';
    overlay.innerHTML = `<div class="fatal"><h2>The glade could not be opened.</h2><p>${message.replace(/</g, '&lt;')}</p><p>${hint}</p></div>`;
  }
}

void boot();
