/* The Windows app as a Microsoft Store package (PRD 1.7.0 §17, H3).

   node scripts/desktop-msix.mjs --exe <stackd-minimalist.exe> --version 1.7.0
        --identity <Package/Identity/Name> --publisher <Package/Identity/Publisher>
        --publisher-name <Package/Properties/PublisherDisplayName>

   The last three stand in Partner Center, under Product identity, once the
   owner has reserved the name; they are not secret. Without them the package
   gets a test identity, which the Store refuses and which cannot be mistaken
   for the real app. Nothing is signed here: the Store signs what it takes.
   Writes desktop/target/msix/*.msix. Needs the Windows SDK (makeappx, makepri),
   which GitHub's Windows machines have. */
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const esc = (v) => v.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const { values: o } = parseArgs({ options: {
  exe: { type: 'string', default: 'desktop/target/release/stackd-minimalist.exe' },
  version: { type: 'string' },
  identity: { type: 'string', default: 'StackdMinimalist.Test' },
  publisher: { type: 'string', default: 'CN=Stackd Test' },
  'publisher-name': { type: 'string', default: "Stack'd Development Studio" },
} });
const stop = (why) => { console.error(`desktop-msix: ${why}`); process.exit(1); };
if (!/^[1-9]\d{0,4}\.\d{1,5}\.\d{1,5}$/.test(o.version || '')) stop('--version must be three numbers, such as 1.7.0; the Store keeps the fourth for itself');
if (!/^[A-Za-z0-9.-]{3,50}$/.test(o.identity)) stop('--identity does not look like a package name');
if (!/^CN=/.test(o.publisher)) stop('--publisher must start with CN=');
if (!existsSync(o.exe)) stop(`no program at ${o.exe}`);

const KITS = 'C:/Program Files (x86)/Windows Kits/10/bin';
const kit = (existsSync(KITS) ? readdirSync(KITS) : []).filter((d) => existsSync(join(KITS, d, 'x64/makeappx.exe')))
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop() || stop('the Windows SDK is not installed');
const tool = (name, args, cwd) => execFileSync(join(KITS, kit, 'x64', name), args, { stdio: 'pipe', cwd });

const out = resolve('desktop/target/msix'), dir = join(out, 'files'), images = join(dir, 'Assets');
rmSync(out, { recursive: true, force: true });           // only ever this script's own output
mkdirSync(images, { recursive: true });
copyFileSync(o.exe, join(dir, 'stackd-minimalist.exe'));

/* the icon as agreed (decision 146). The unplated ones are the taskbar's and
   the Start list's: without them Windows puts the tile on a coloured plate */
const tile = (size, file, box = size) => {
  const edge = Math.floor((box - size) / 2), rest = box - size - edge;
  return sharp('desktop/icons/icon.png').resize(size, size).extend({ top: edge, left: edge, bottom: rest, right: rest, background: '#0000' }).png().toFile(join(images, file));
};
await Promise.all([
  tile(50, 'StoreLogo.png'), tile(44, 'Square44x44Logo.png'), tile(100, 'Square150x150Logo.png', 150), tile(200, 'Square150x150Logo.scale-200.png', 300),
  ...[16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256].flatMap((n) => ['', '_altform-unplated', '_altform-lightunplated'].map((alt) => tile(n, `Square44x44Logo.targetsize-${n}${alt}.png`))),
]);

writeFileSync(join(dir, 'AppxManifest.xml'), `<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap rescap">
  <Identity Name="${esc(o.identity)}" Publisher="${esc(o.publisher)}" Version="${o.version}.0" ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>Stack'd Minimalist</DisplayName>
    <PublisherDisplayName>${esc(o['publisher-name'])}</PublisherDisplayName>
    <Logo>Assets\\StoreLogo.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.17763.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Resources><Resource Language="en-us" /></Resources>
  <Applications>
    <Application Id="App" Executable="stackd-minimalist.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="Stack'd Minimalist" Description="Boards, notes and meetings, in sync with your phone" BackgroundColor="transparent" Square150x150Logo="Assets\\Square150x150Logo.png" Square44x44Logo="Assets\\Square44x44Logo.png" />
    </Application>
  </Applications>
  <Capabilities>
    <Capability Name="internetClient" />
    <rescap:Capability Name="runFullTrust" />
    <DeviceCapability Name="microphone" />
  </Capabilities>
</Package>
`);

const config = join(out, 'priconfig.xml'), file = join(out, `Stackd-Minimalist-${o.version}-store.msix`);
try {
  tool('makepri.exe', ['createconfig', '/cf', config, '/dq', 'en-US', '/o']);
  writeFileSync(config, readFileSync(config, 'utf8').replace(/<packaging>[\s\S]*?<\/packaging>/, ''));   // one package, not a bundle: every size in its one index
  tool('makepri.exe', ['new', '/pr', dir, '/cf', config, '/mn', join(dir, 'AppxManifest.xml'), '/of', join(dir, 'resources.pri'), '/o']);
  tool('makeappx.exe', ['pack', '/d', dir, '/p', file, '/o']);      // also checks the manifest
} catch (e) { stop(`${e.message}\n${e.stdout || ''}${e.stderr || ''}`); }
console.log(`${file} (${(statSync(file).size / 1e6).toFixed(1)} MB), ${o.identity === 'StackdMinimalist.Test' ? 'TEST identity: not for the Store' : o.identity}`);
