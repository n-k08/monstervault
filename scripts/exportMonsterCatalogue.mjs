import { createServer } from 'vite';

const server = await createServer({
  configFile: 'vite.config.ts',
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'silent',
});

try {
  const { monsterProducts } = await server.ssrLoadModule('/src/data/monsters.ts');
  process.stdout.write(JSON.stringify(monsterProducts));
} finally {
  await server.close();
}
