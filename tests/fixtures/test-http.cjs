'use strict';
const http = require('node:http');
// Each test request consumes its response and closes its connection explicitly.
function requestStatus(url, { method = 'GET', headers = {}, body, timeout = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method, agent: false,
      headers: { ...headers, Connection: 'close', ...(body === undefined ? {} : { 'Content-Length': Buffer.byteLength(body) }) },
    }, res => {
      res.on('error', reject);
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode }));
    });
    req.on('error', reject);
    req.setTimeout(timeout, () => req.destroy(new Error('Test HTTP request timed out')));
    req.end(body);
  });
}
function closeServer(server, timeout = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Test HTTP server did not close within deadline')), timeout);
    server.close(err => { clearTimeout(timer); err && err.code !== 'ERR_SERVER_NOT_RUNNING' ? reject(err) : resolve(); });
    server.closeAllConnections();
  });
}
module.exports = { requestStatus, closeServer };
