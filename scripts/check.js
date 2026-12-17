import { spawnSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

let files = 0;
for (const name of ['src', 'scripts', 'test']) {
  const directory = new URL('../' + name + '/', import.meta.url);
  for (const file of await readdir(directory)) {
    if (!/\.(css|html|js)$/.test(file)) continue;
    const url = new URL(file, directory);
    const content = await readFile(url, 'utf8');
    const lines = content.replace(/\r\n/g, '\n').split('\n');
    if (!content.endsWith('\n') || lines.some((line) => /[ \t]+$/.test(line))) {
      console.error(name + '/' + file + ': нарушено оформление строк.');
      process.exitCode = 1;
    }
    if (file.endsWith('.js')) {
      const result = spawnSync(process.execPath, ['--check', fileURLToPath(url)], { stdio: 'inherit' });
      if (result.status !== 0) process.exitCode = 1;
    }
    files++;
  }
}
if (!process.exitCode) console.log('Файлов проверено: ' + files);
