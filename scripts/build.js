import { copyFile, mkdir } from 'node:fs/promises';

const dist = new URL('../dist/', import.meta.url);
await mkdir(dist, { recursive: true });
const inputs = ['index.html', 'style.css', 'app.js', 'model.js', 'templates.js'];
await Promise.all(inputs.map((name) => copyFile(new URL('../src/' + name, import.meta.url), new URL(name, dist))));
console.log('Готово: dist/');
