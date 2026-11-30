// The event tests exercise the app in Node, not CSS or browser pixels.
import { registerHooks } from 'node:module';
const main=new URL('../../src/main.ts',import.meta.url).href;
const game=new URL('../../src/game.ts',import.meta.url).href;
const css=new URL('../../src/style.css',import.meta.url).href;
registerHooks({
  resolve(spec, context, next) {
    if (context.parentURL === main && spec === './style.css') return { url: css, shortCircuit: true };
    if (context.parentURL === main && spec === './game') return next(game, context);
    return next(spec, context);
  },
  load(url, context, next) {
    if (url === css) return { format: 'module', source: '', shortCircuit: true };
    return next(url, context);
  },
});
