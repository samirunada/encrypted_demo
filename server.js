// server.js
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import express from 'express';
import mime from 'mime';
import minimist from 'minimist';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const argv = minimist(process.argv.slice(2));
const KEY_FILE = argv.key || process.env.KEY_FILE || './key.json';
const ENC_DIR = path.join(__dirname, 'build_enc');
const PORT = process.env.PORT || 3000;

// Expected App ID
const EXPECTED_APP_ID = 'unada_frontend_v1';

// Optional: read client code from file
const CLIENT_CODE_FILE = path.join(__dirname, 'client_code.txt');
let clientCode = null;
if (fs.existsSync(CLIENT_CODE_FILE)) {
  clientCode = fs.readFileSync(CLIENT_CODE_FILE, 'utf8').trim();
}

// ------------------ LICENSE CHECK ------------------
let KEY;
let expiry;

try {
  if (!fs.existsSync(KEY_FILE)) throw new Error('Key file missing');

  const keyData = JSON.parse(fs.readFileSync(KEY_FILE, 'utf8'));

  // AES key
  KEY = Buffer.from(keyData.key_base64, 'base64');
  if (KEY.length !== 32) throw new Error('Invalid key length');

  // Expiry
  expiry = new Date(keyData.expires_iso);
  if (isNaN(expiry.getTime())) throw new Error('Invalid expiry in key');

  // App binding
  if (keyData.app_id !== EXPECTED_APP_ID) throw new Error(`Key is for ${keyData.app_id}, not ${EXPECTED_APP_ID}`);

  // Optional client code binding
  if (keyData.client_id) {
    if (!clientCode || keyData.client_id !== clientCode) {
      throw new Error(`Key bound to ${keyData.client_id}, but client code is ${clientCode || 'missing'}`);
    }
  }

  if (new Date() > expiry) throw new Error(`Key expired at ${expiry.toISOString()}`);

  console.log('License valid until', expiry.toISOString());
  if (keyData.client_id) console.log('Client code verified:', clientCode);
} catch (err) {
  console.error('License error:', err.message);
  console.error('Please contact support for a new license key.');
  process.exit(1);
}

// ------------------ DECRYPT FUNCTION ------------------
function decryptBuffer(encBuf) {
  try {
    const iv = encBuf.slice(0, 12);
    const tag = encBuf.slice(12, 28);
    const ct = encBuf.slice(28);
    const dec = crypto.createDecipheriv('aes-256-gcm', KEY, iv, { authTagLength: 16 });
    dec.setAuthTag(tag);
    return Buffer.concat([dec.update(ct), dec.final()]);
  } catch (err) {
    throw new Error('Decryption failed: ' + err.message);
  }
}

// ------------------ EXPRESS APP ------------------
const app = express();

// Optional route for frontend license check
app.get('/license_check', (req, res) => {
  if (new Date() > expiry) return res.status(403).send('EXPIRED');
  res.send('OK');
});

// Serve encrypted React app
app.use((req, res) => {
  try {
    let urlPath = req.path;
    if (urlPath.endsWith('/')) urlPath += 'index.html';
    if (!path.extname(urlPath)) urlPath = urlPath + '/index.html';
    const rel = urlPath.replace(/^\//, '');
    let encPath = path.join(ENC_DIR, rel + '.enc');

    // fallback to index.html.enc
    if (!fs.existsSync(encPath)) {
      const fallback = path.join(ENC_DIR, 'index.html.enc');
      if (fs.existsSync(fallback)) encPath = fallback;
      else { 
        res.status(404).send('<h1>404 Not Found</h1>'); 
        return; 
      }
    }

    const encBuf = fs.readFileSync(encPath);
    const decBuf = decryptBuffer(encBuf);

    const mimeType = mime.getType(path.basename(rel.replace(/\.enc$/, ''))) || 'application/octet-stream';
    res.set('Content-Type', mimeType);
    res.set('Cache-Control', 'no-store');
    res.send(decBuf);
  } catch (err) {
    console.error('Serve error:', err.message);
    res.status(500).send(`
      <h1>Application Error</h1>
      <p>${err.message}</p>
      <ul>
        <li>License key expired or invalid</li>
        <li>Encrypted files corrupted</li>
        <li>Client code missing or invalid</li>
      </ul>
      <p>Please contact support for a new license key.</p>
    `);
  }
});

// ------------------ START SERVER ------------------
app.listen(PORT, () => console.log(`Encrypted static server listening on port ${PORT}`));
