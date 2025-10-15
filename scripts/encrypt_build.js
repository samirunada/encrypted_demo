// scripts/encrypt_build.js
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (process.argv.length < 5) {
  console.error('Usage: node scripts/encrypt_build.js <build_dir> <out_dir> <key_json>');
  process.exit(1);
}

const buildDir = path.resolve(process.argv[2]);
const outDir = path.resolve(process.argv[3]);
const keyJsonPath = path.resolve(process.argv[4]);

if (!fs.existsSync(buildDir)) { console.error('Build dir not found:', buildDir); process.exit(1); }
if (!fs.existsSync(keyJsonPath)) { console.error('Key file not found:', keyJsonPath); process.exit(1); }

const keyData = JSON.parse(fs.readFileSync(keyJsonPath, 'utf8'));
const KEY = Buffer.from(keyData.key_base64, 'base64');
if (KEY.length !== 32) { console.error('Key must be 32 bytes'); process.exit(1); }

function ensureDir(d) { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); }

function encryptBuffer(buf) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv, { authTagLength: 16 });
  const ct = Buffer.concat([cipher.update(buf), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ct]); // iv|tag|ciphertext
}

function walkAndEncrypt(srcDir, dstDir) {
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const ent of entries) {
    const srcPath = path.join(srcDir, ent.name);
    const dstPath = path.join(dstDir, ent.name + (ent.isFile() ? '.enc' : ''));
    if (ent.isDirectory()) {
      ensureDir(dstPath);
      walkAndEncrypt(srcPath, dstPath);
    } else if (ent.isFile()) {
      const buf = fs.readFileSync(srcPath);
      const enc = encryptBuffer(buf);
      fs.writeFileSync(dstPath, enc);
      console.log('Encrypted', srcPath, '->', dstPath);
    }
  }
}

ensureDir(outDir);
walkAndEncrypt(buildDir, outDir);
console.log('Encryption complete. Encrypted build in', outDir);
