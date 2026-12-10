// Build/dev de demonstração (SITE_DEMO=1): finge que os 2 primeiros fatos de cada
// espécie já saíram. Só para ver o layout. Sai em dist-demo/ e nunca é publicado.
import { spawnSync } from 'node:child_process';
const modo = process.argv[2] === 'dev' ? 'dev' : 'build';
const args = modo === 'build' ? ['astro', 'build', '--outDir', 'dist-demo'] : ['astro', 'dev'];
const r = spawnSync('npx', args, { stdio: 'inherit', shell: true, env: { ...process.env, SITE_DEMO: '1' } });
process.exit(r.status ?? 1);
