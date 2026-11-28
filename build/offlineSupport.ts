import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { normalizePath, type Plugin } from 'vite';

type AssetContent = string | Uint8Array;

export function offlineSupportPlugin(): Plugin {
  return {
    name: 'strobe-tuner-offline',
    apply: 'build',
    generateBundle: {
      // Run after Vite emits the HTML and the bundled audio worklet.
      order: 'post',
      handler(_, bundle) {
        const { root, publicDir, build } = this.environment.config;
        const workerTemplatePath = join(root, 'src/port/out/serviceWorker.js');
        this.addWatchFile(workerTemplatePath);
        const workerTemplate = readFileSync(workerTemplatePath, 'utf8');

        const assets = publicDir && build.copyPublicDir
          ? readPublicAssets(publicDir)
          : new Map<string, AssetContent>();
        for (const output of Object.values(bundle)) {
          const content = output.type === 'chunk' ? output.code : output.source;
          assets.set(output.fileName, content);
        }

        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: renderServiceWorker(workerTemplate, assets),
        });
      },
    },
  };
}

function readPublicAssets(publicDir: string): Map<string, AssetContent> {
  const assets = new Map<string, AssetContent>();
  for (const entry of readdirSync(publicDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const absolutePath = join(entry.parentPath, entry.name);
    const assetPath = normalizePath(relative(publicDir, absolutePath));
    if (assetPath.split('/').some((segment) => segment.startsWith('.'))) continue;
    assets.set(assetPath, readFileSync(absolutePath));
  }
  return assets;
}

function renderServiceWorker(workerTemplate: string, assets: ReadonlyMap<string, AssetContent>): string {
  const sortedAssets = [...assets].sort(([firstPath], [secondPath]) => firstPath.localeCompare(secondPath, 'en'));
  const precacheFiles = sortedAssets.map(([path]) => path);

  const revision = createHash('sha256').update(workerTemplate);
  for (const [path, content] of sortedAssets) {
    const contentHash = createHash('sha256').update(content).digest('hex');
    revision.update(JSON.stringify([path, contentHash]));
  }

  return [
    `const BUILD_REVISION = ${JSON.stringify(revision.digest('hex'))};`,
    `const PRECACHE_FILES = ${JSON.stringify(precacheFiles, null, 2)};`,
    workerTemplate,
  ].join('\n');
}
