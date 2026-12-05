import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const isRailwayMode = process.argv.includes('--railway');
const isLinux = process.platform === 'linux';

function runNpm(prefix, args) {
  const fullArgs = ['--prefix', prefix, ...args];
  const opts = {
    stdio: 'inherit',
    env: {
      ...process.env,
      // Ensure devDependencies (vite, typescript, @tailwindcss/vite, etc.) always install during build
      NODE_ENV: 'development',
      npm_config_include: 'dev',
    },
  };

  if (process.platform === 'win32') {
    execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm', ...fullArgs], opts);
  } else {
    execFileSync('npm', fullArgs, opts);
  }
}

function tryRequireClientPkg(pkgName) {
  try {
    const req = createRequire(path.resolve('client', 'package.json'));
    const loaded = req(pkgName);
    if (pkgName === 'esbuild' && typeof loaded.transformSync === 'function') {
      loaded.transformSync('const ok = 1;', { loader: 'js' });
    }
    return true;
  } catch (err) {
    console.warn(`[install-all] Warning loading ${pkgName}:`, err instanceof Error ? err.message : err);
    return false;
  }
}

function readInstalledVersion(pkgName) {
  const pkgPath = path.resolve('client', 'node_modules', ...pkgName.split('/'), 'package.json');
  if (!fs.existsSync(pkgPath)) return null;
  const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  return parsed.version || null;
}

function detectLinuxBindingSuffix() {
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
  let isMusl = false;
  try {
    const lddOut = fs.existsSync('/usr/bin/ldd') ? fs.readFileSync('/usr/bin/ldd', 'utf8') : '';
    if (lddOut.includes('musl')) isMusl = true;
  } catch {
    // Ignore
  }
  return { arch, suffix: `linux-${arch}-${isMusl ? 'musl' : 'gnu'}` };
}

console.log(`[install-all] Installing server dependencies (platform=${process.platform}, railway=${isRailwayMode})...`);
runNpm('server', ['install', '--include=dev', '--no-audit', '--no-fund']);

if (isRailwayMode && isLinux) {
  // Windows-generated lockfiles can cause npm to skip Linux native optional binaries (@tailwindcss/oxide-linux-*, lightningcss-linux-*)
  const lockPath = path.resolve('client', 'package-lock.json');
  if (fs.existsSync(lockPath)) {
    fs.rmSync(lockPath, { force: true });
    console.log('[install-all] Removed Windows-generated client/package-lock.json for clean Linux optional binary resolution.');
  }
}

console.log('[install-all] Installing client dependencies...');
runNpm('client', ['install', '--include=dev', '--no-audit', '--no-fund']);

if (isLinux) {
  const oxideOk = tryRequireClientPkg('@tailwindcss/oxide');
  const lightningOk = tryRequireClientPkg('lightningcss');
  const esbuildOk = tryRequireClientPkg('esbuild');

  if (!oxideOk || !lightningOk || !esbuildOk) {
    const { arch, suffix } = detectLinuxBindingSuffix();
    const extraPkgs = [];
    if (!oxideOk) {
      const oxideVer = readInstalledVersion('@tailwindcss/oxide');
      if (oxideVer) {
        extraPkgs.push(`@tailwindcss/oxide-${suffix}@${oxideVer}`);
        extraPkgs.push(`@tailwindcss/oxide-wasm32-wasi@${oxideVer}`);
      }
    }
    if (!lightningOk) {
      const lVer = readInstalledVersion('lightningcss');
      if (lVer) {
        extraPkgs.push(`lightningcss-${suffix}@${lVer}`);
      }
    }
    if (!esbuildOk) {
      const eVer = readInstalledVersion('esbuild');
      if (eVer) {
        extraPkgs.push(`@esbuild/linux-${arch}@${eVer}`);
      }
    }
    if (extraPkgs.length > 0) {
      console.log(`[install-all] Installing missing Linux native bindings: ${extraPkgs.join(', ')}`);
      runNpm('client', ['install', '--no-save', '--include=dev', '--force', '--no-audit', '--no-fund', ...extraPkgs]);
    }
  }
}

console.log('[install-all] Dependencies ready.');
