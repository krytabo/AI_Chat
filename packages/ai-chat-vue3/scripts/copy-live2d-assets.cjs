#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const destIndex = argv.findIndex((arg) => arg === '--dest' || arg === '-d');
const destOverride = destIndex >= 0 ? argv[destIndex + 1] : null;

if (process.env.AI_CHAT_VUE3_ASSETS_DISABLE === '1') {
  process.exit(0);
}

const initCwd = process.env.INIT_CWD;
const envDest = process.env.AI_CHAT_VUE3_ASSETS_DEST;
const defaultRoot = initCwd || process.cwd();
const monorepoVue3 = path.resolve(defaultRoot, 'apps/vue3');
const inferredRoot = fs.existsSync(path.join(monorepoVue3, 'public'))
  ? monorepoVue3
  : defaultRoot;
const targetRoot = destOverride
  ? path.resolve(destOverride)
  : path.resolve(envDest || inferredRoot);
const publicRoot = path.join(targetRoot, 'public');
const srcDir = path.resolve(__dirname, '../public/Live2D');
const destDir = path.join(publicRoot, 'Live2D');

const ensureDir = (dirPath) => {
  fs.mkdirSync(dirPath, { recursive: true });
};

const copyDirFallback = (src, dest) => {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    ensureDir(dest);
    const entries = fs.readdirSync(src);
    for (const entry of entries) {
      copyDirFallback(path.join(src, entry), path.join(dest, entry));
    }
    return;
  }
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
};

const copyDir = (src, dest) => {
  if (typeof fs.cpSync === 'function') {
    fs.cpSync(src, dest, { recursive: true, force: true });
    return;
  }
  copyDirFallback(src, dest);
};

if (!fs.existsSync(srcDir)) {
  console.error('[ai-chat-vue3] Live2D assets not found at:', srcDir);
  process.exitCode = 1;
  return;
}

ensureDir(publicRoot);
copyDir(srcDir, destDir);
console.log('[ai-chat-vue3] Live2D assets copied to:', destDir);
