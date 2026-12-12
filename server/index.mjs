import { createServer } from './server.mjs';

createServer().listen(8787, '127.0.0.1', () => {
  console.log('Product import service listening on http://127.0.0.1:8787');
});
