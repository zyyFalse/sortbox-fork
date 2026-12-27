/**
 * 确保 Electron 30 运行时所需的 better-sqlite3 预编译二进制存在。
 * 在系统 Node 版本高于 Electron 内置 Node 时，避免触发本地 C++ 编译失败。
 */
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const pkgJsonPath = require.resolve('better-sqlite3/package.json');
const pkgDir = path.dirname(pkgJsonPath);
const nativeAddon = path.join(pkgDir, 'build', 'Release', 'better_sqlite3.node');

if (existsSync(nativeAddon)) {
  process.exit(0);
}

const electronPkg = require('electron/package.json');
const prebuildBin = path.resolve(pkgDir, '..', 'prebuild-install', 'bin.js');

execFileSync(
  process.execPath,
  [
    prebuildBin,
    '--runtime=electron',
    `--target=${electronPkg.version}`,
    `--arch=${process.arch}`,
    `--platform=${process.platform}`
  ],
  { cwd: pkgDir, stdio: 'inherit' }
);
