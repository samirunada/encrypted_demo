// tools/generate_key.js
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import minimist from 'minimist';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const argv = minimist(process.argv.slice(2));

// Command-line options: output path, expiry days, client ID
const outPath = argv.out || path.join(__dirname, 'key.json');
const days = parseInt(argv.days || '30', 10);
const appId = argv.app || 'unada_frontend_v1';
const clientId = argv.client || null;

const key = crypto.randomBytes(32); // AES-256
const expires = new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();

const out = {
  key_base64: key.toString('base64'),
  expires_iso: expires,
  app_id: appId,
  client_id: clientId
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf8');

console.log('Generated key file:', outPath);
console.log('Expires:', expires);
if (clientId) console.log('Bound to client:', clientId);
console.log('App ID:', appId);
