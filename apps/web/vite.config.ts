import { defineConfig } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';

const cesiumBuild = 'node_modules/cesium/Build/Cesium';

export default defineConfig(({ command, isPreview }) => {
  // GitHub Pages serves the site from /<repo>/; override with BASE_PATH for other hosts.
  const base = process.env.BASE_PATH ?? (command === 'build' || isPreview ? '/theGreatWar/' : '/');
  return {
    base,
    plugins: [
      viteStaticCopy({
        targets: ['Workers', 'ThirdParty', 'Assets', 'Widgets'].map((dir) => ({
          src: `${cesiumBuild}/${dir}`,
          dest: 'cesium',
          rename: { stripBase: 4 },
        })),
      }),
    ],
    build: { chunkSizeWarningLimit: 6000, target: 'es2022' },
  };
});
