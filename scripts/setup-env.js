'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..'); const file = path.join(root, '.env');
if (!fs.existsSync(file)) fs.copyFileSync(path.join(root, '.env.example'), file);
let text = fs.readFileSync(file, 'utf8');
for (const [key, value] of Object.entries({ MONGODB_URI: '', MONGODB_DB: 'newyear_bot', ADMIN_USERNAME: 'kozimovx', ADMIN_PASSWORD_HASH: '', ADMIN_SESSION_SECRET: '', APP_URL: '' })) {
  if (!new RegExp(`^${key}=`, 'm').test(text)) text += `\n${key}=${value}\n`;
}
fs.writeFileSync(file, text);
const saved = path.join(root, 'backup', 'db.json'); const target = path.join(root, 'data', 'db.json');
if (!fs.existsSync(target) && fs.existsSync(saved)) {
  fs.mkdirSync(path.dirname(target), { recursive: true }); fs.copyFileSync(saved, target);
}
console.log('.env is ready. Set BOT_TOKEN, ADMIN_IDS, MONGODB_URI. Existing values/data were preserved.');
