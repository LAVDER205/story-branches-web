import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const files = new Map([
  ['/', ['index.html', 'text/html']], ['/index.html', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']], ['/app.js', ['app.js', 'text/javascript']],
  ['/model.js', ['model.js', 'text/javascript']], ['/templates.js', ['templates.js', 'text/javascript']],
]);

const port = Number(process.env.PORT ?? 5173);
createServer(async (req, res) => {
  const file = files.get(req.url.split('?')[0]);
  if (!file) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const content = await readFile(new URL('../dist/' + file[0], import.meta.url));
    res.writeHead(200, { 'Content-Type': file[1] + '; charset=utf-8' }).end(content);
  } catch {
    res.writeHead(503).end('Run npm run build first.');
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port));
