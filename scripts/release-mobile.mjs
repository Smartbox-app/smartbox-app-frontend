#!/usr/bin/env node
/**
 * Build one tenant and upload it.
 * iOS goes to TestFlight. Android goes to the Play production track.
 * Does not submit the App Store version for review.
 *
 * ponytail: pakstak is the only listing with English. Per-app locales
 * if a second app adds a language.
 */
import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import minimist from 'minimist';

const args = minimist(process.argv.slice(2), {
  string: ['app', 'track'],
  boolean: ['self-check', 'resume', 'promote', 'notes'],
});

const PLAY_LANG = { pl: 'pl-PL', en: 'en-US' };
const UNRELEASED = new Set(['testowa', 'rentbox']);
const RELEASES_PATH = 'mobile-releases.json';

function fail(message) {
  throw new Error(message);
}

function parseChangelog(markdown) {
  const sections = markdown.split(/^## /m).slice(1);
  if (!sections.length) fail('CHANGELOG.md has no version section');
  return sections.map((section) => {
    const [head, ...rest] = section.split('\n');
    const body = rest.join('\n');
    const block = (lang) => {
      const match = body.match(new RegExp(`### ${lang}\\n([\\s\\S]*?)(?=\\n### |$)`));
      return (match?.[1] || '').trim();
    };
    return { version: head.trim(), pl: block('pl'), en: block('en') };
  });
}

function notesFor(app, sections, releasedVersion, releaseNotes) {
  if (releaseNotes) {
    if (releaseNotes.length > 500) fail("release notes are longer than Play's 500 characters");
    return { pl: releaseNotes };
  }
  // ponytail: pakstak is the only app with an English store listing
  const langs = app === 'pakstak' ? ['pl', 'en'] : ['pl'];
  const newest = sections[0].version;
  const pending = sections
    .filter((section) => {
      if (!releasedVersion) return true;
      if (cmpVersion(section.version, releasedVersion) > 0) return true;
      return newest === releasedVersion && section.version === newest;
    })
    .sort((a, b) => cmpVersion(a.version, b.version));
  const notes = {};
  for (const lang of langs) {
    const text = pending.map((section) => section[lang]).filter(Boolean).join('\n');
    if (!text) fail(`${app} needs ${lang} notes under ## ${newest}`);
    if (text.length > 500) fail(`${lang} notes are longer than Play's 500 characters`);
    notes[lang] = text;
  }
  return notes;
}

function cmpVersion(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff) return diff;
  }
  return 0;
}

function stampAndroid(source, version, code) {
  if (!/versionCode \d+/.test(source)) fail('versionCode missing from android/app/build.gradle');
  let next = source
    .replace(/versionCode \d+/, `versionCode ${code}`)
    .replace(/versionName "[^"]*"/, `versionName "${version}"`);
  if (!next.includes('signingConfig signingConfigs.release')) {
    const signing = `signingConfigs {
        release {
            storeFile file(System.getenv("SMARTBOX_KEYSTORE"))
            storePassword System.getenv("SMARTBOX_KEYSTORE_PASSWORD")
            keyAlias System.getenv("SMARTBOX_KEY_ALIAS")
            keyPassword System.getenv("SMARTBOX_KEY_PASSWORD")
        }
    }
    `;
    next = next.replace('buildTypes {', `${signing}buildTypes {`);
    const signed = next.replace(
      /release \{\n(\s*)minifyEnabled false/,
      'release {\n$1signingConfig signingConfigs.release\n$1minifyEnabled false',
    );
    if (signed === next) fail('Could not attach the Android release signing config');
    next = signed;
  }
  return next;
}

function stampIos(source, { version, build, team }) {
  let hits = 0;
  const updated = source.replace(
    /buildSettings = \{([\s\S]*?)\n\t\t\t\};/g,
    (block, body) => {
      if (!body.includes('PRODUCT_BUNDLE_IDENTIFIER')) return block;
      hits += 1;
      let next = body
        .replace(/MARKETING_VERSION = [^;]+;/, `MARKETING_VERSION = ${version};`)
        .replace(/CURRENT_PROJECT_VERSION = [^;]+;/, `CURRENT_PROJECT_VERSION = ${build};`);
      if (!next.includes('DEVELOPMENT_TEAM')) {
        next = next.replace(
          /CODE_SIGN_STYLE = Automatic;/,
          `CODE_SIGN_STYLE = Automatic;\n\t\t\t\tDEVELOPMENT_TEAM = ${team};`,
        );
      }
      return `buildSettings = {${next}\n\t\t\t};`;
    },
  );
  if (!hits) fail('No iOS app target to stamp');
  return updated;
}

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) fail(`Missing ${name} in .env`);
  return value;
}

function existingFile(envName) {
  const file = path.resolve(requiredEnv(envName));
  if (!fs.existsSync(file)) fail(`${envName} does not exist: ${file}`);
  return file;
}

function run(bin, argv, options = {}) {
  console.log(`\n$ ${bin} ${argv.join(' ')}`);
  execFileSync(bin, argv, { stdio: 'inherit', ...options });
}

function curlJson(url, { token, file }) {
  let stdout = '';
  try {
    stdout = execFileSync('curl', [
      '-sS', '--retry', '3', '--retry-all-errors', '-X', 'POST',
      '-H', `Authorization: Bearer ${token}`,
      '-H', 'Content-Type: application/octet-stream',
      '--data-binary', `@${file}`,
      '-w', '\n%{http_code}',
      url,
    ], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  } catch (error) {
    fail(String(error.stderr || error.message).replaceAll(token, '***').slice(0, 800));
  }
  const lines = stdout.trimEnd().split('\n');
  const status = Number(lines.pop());
  const body = lines.join('\n');
  if (status < 200 || status >= 300) fail(`${status} ${body.replaceAll(token, '***').slice(0, 800)}`);
  return body ? JSON.parse(body) : {};
}

function b64url(value) {
  const buffer = Buffer.isBuffer(value) ? value : Buffer.from(value);
  return buffer.toString('base64url');
}

async function request(url, options) {
  let last;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await fetch(url, options);
    } catch (error) {
      last = error;
      if (attempt === 3) throw error;
    }
  }
  throw last;
}

async function readJson(response) {
  const text = await response.text();
  if (!response.ok) fail(`${response.status} ${text.slice(0, 800)}`);
  return text ? JSON.parse(text) : {};
}

function appleToken(p8Path) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({
    alg: 'ES256',
    kid: requiredEnv('APPLE_API_KEY_ID'),
    typ: 'JWT',
  }));
  const payload = b64url(JSON.stringify({
    iss: requiredEnv('APPLE_API_ISSUER_ID'),
    iat: now,
    exp: now + 60 * 10,
    aud: 'appstoreconnect-v1',
  }));
  const data = `${header}.${payload}`;
  const signature = crypto.sign('SHA256', Buffer.from(data), {
    key: fs.readFileSync(p8Path),
    dsaEncoding: 'ieee-p1363',
  });
  return `${data}.${b64url(signature)}`;
}

async function apple(p8Path, pathname, options = {}) {
  const response = await request(`https://api.appstoreconnect.apple.com${pathname}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${appleToken(p8Path)}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  return readJson(response);
}

async function googleAccessToken(serviceAccount) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const data = `${header}.${payload}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(data), serviceAccount.private_key);
  const assertion = `${data}.${b64url(signature)}`;
  const response = await request('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const json = await readJson(response);
  return json.access_token;
}

function matchesLocale(storeLocale, lang) {
  return storeLocale === lang || storeLocale.startsWith(`${lang}-`);
}

async function assertStoreAccess({ bundleId, p8Path, serviceAccount }) {
  const apps = await apple(p8Path, `/v1/apps?filter[bundleId]=${encodeURIComponent(bundleId)}&limit=1`);
  if (!apps.data?.length) fail(`App Store Connect has no app ${bundleId}`);

  const token = await googleAccessToken(serviceAccount);
  const edit = await readJson(await request(
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${bundleId}/edits`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: '{}',
    },
  ));
  await readJson(await request(
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${bundleId}/edits/${edit.id}`,
    { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } },
  ));
  console.log(`Store access ok for ${bundleId}`);
}

async function publishPlay({ bundleId, aab, version, notes, serviceAccount, track }) {
  const token = await googleAccessToken(serviceAccount);
  const auth = { Authorization: `Bearer ${token}` };
  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${bundleId}`;
  const edit = await readJson(await request(`${base}/edits`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: '{}',
  }));
  const uploaded = curlJson(
    `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${bundleId}/edits/${edit.id}/bundles?uploadType=media`,
    { token, file: aab },
  );
  console.log(`Play bundle versionCode ${uploaded.versionCode}`);
  const releaseBody = (status) => JSON.stringify({
    track,
    releases: [{
      name: version,
      status,
      versionCodes: [String(uploaded.versionCode)],
      releaseNotes: Object.entries(notes).map(([lang, text]) => ({
        language: PLAY_LANG[lang],
        text,
      })),
    }],
  });
  const putTrack = async (targetTrack, status) => {
    const body = releaseBody(status).replace(
      `"track":${JSON.stringify(track)}`,
      `"track":${JSON.stringify(targetTrack)}`,
    );
    console.log(`Play put ${targetTrack} ${status}`);
    const response = await request(`${base}/edits/${edit.id}/tracks/${targetTrack}`, {
      method: 'PUT',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body,
    });
    if (response.ok) return null;
    return `${response.status} ${await response.text()}`;
  };
  let savedTrack = track;
  let releaseStatus = 'completed';
  const updateTrack = async () => {
    const error = await putTrack(savedTrack, releaseStatus);
    if (error) fail(error.slice(0, 800));
  };
  const commitEdit = async () => {
    const response = await request(`${base}/edits/${edit.id}:commit`, {
      method: 'POST',
      headers: auth,
    });
    if (response.ok) return null;
    return `${response.status} ${await response.text()}`;
  };
  await updateTrack();
  let commitError = await commitEdit();
  if (commitError?.includes('draft app')) {
    releaseStatus = 'draft';
    await updateTrack();
    commitError = await commitEdit();
  }
  if (commitError) fail(commitError.slice(0, 800));
  console.log(`Play ${savedTrack} ${version} (${uploaded.versionCode}, ${releaseStatus})`);
}

async function promotePlay({ bundleId, version, versionCode, notes, serviceAccount }) {
  const token = await googleAccessToken(serviceAccount);
  const auth = { Authorization: `Bearer ${token}` };
  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${bundleId}`;
  const edit = await readJson(await request(`${base}/edits`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: '{}',
  }));
  await readJson(await request(`${base}/edits/${edit.id}/tracks/production`, {
    method: 'PUT',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      track: 'production',
      releases: [{
        name: version,
        status: 'completed',
        versionCodes: [String(versionCode)],
        releaseNotes: Object.entries(notes).map(([lang, text]) => ({
          language: PLAY_LANG[lang],
          text,
        })),
      }],
    }),
  }));
  await readJson(await request(`${base}/edits/${edit.id}:commit`, {
    method: 'POST',
    headers: auth,
  }));
  console.log(`Play production ${version} (${versionCode})`);
}

async function publishAppleNotes({ bundleId, version, notes, p8Path }) {
  const apps = await apple(p8Path, `/v1/apps?filter[bundleId]=${encodeURIComponent(bundleId)}&limit=1`);
  const appId = apps.data[0].id;
  const existing = await apple(p8Path, `/v1/apps/${appId}/appStoreVersions?filter[platform]=IOS&limit=10`);
  const editable = new Set([
    'PREPARE_FOR_SUBMISSION',
    'DEVELOPER_REJECTED',
    'REJECTED',
    'METADATA_REJECTED',
    'INVALID_BINARY',
  ]);
  let versionRecord = existing.data.find((item) => item.attributes.versionString === version);
  if (!versionRecord) {
    versionRecord = existing.data.find((item) => editable.has(item.attributes.appStoreState));
    if (versionRecord) {
      await apple(p8Path, `/v1/appStoreVersions/${versionRecord.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          data: {
            type: 'appStoreVersions',
            id: versionRecord.id,
            attributes: { versionString: version },
          },
        }),
      });
    } else {
      const created = await apple(p8Path, '/v1/appStoreVersions', {
        method: 'POST',
        body: JSON.stringify({
          data: {
            type: 'appStoreVersions',
            attributes: { platform: 'IOS', versionString: version },
            relationships: { app: { data: { type: 'apps', id: appId } } },
          },
        }),
      });
      versionRecord = created.data;
    }
  }
  const versionId = versionRecord.id;

  const localizations = await apple(
    p8Path,
    `/v1/appStoreVersions/${versionId}/appStoreVersionLocalizations?limit=20`,
  );
  for (const [lang, text] of Object.entries(notes)) {
    const localization = localizations.data.find((item) => matchesLocale(item.attributes.locale, lang));
    if (!localization) {
      await apple(p8Path, '/v1/appStoreVersionLocalizations', {
        method: 'POST',
        body: JSON.stringify({
          data: {
            type: 'appStoreVersionLocalizations',
            attributes: { locale: lang === 'en' ? 'en-US' : lang, whatsNew: text },
            relationships: {
              appStoreVersion: { data: { type: 'appStoreVersions', id: versionId } },
            },
          },
        }),
      });
      continue;
    }
    await apple(p8Path, `/v1/appStoreVersionLocalizations/${localization.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        data: {
          type: 'appStoreVersionLocalizations',
          id: localization.id,
          attributes: { whatsNew: text },
        },
      }),
    });
  }
  console.log(`App Store version ${version} notes saved. Not submitted for review.`);
}

function exportOptions(team) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>method</key>
	<string>app-store-connect</string>
	<key>destination</key>
	<string>export</string>
	<key>signingStyle</key>
	<string>automatic</string>
	<key>teamID</key>
	<string>${team}</string>
	<key>uploadSymbols</key>
	<true/>
</dict>
</plist>
`;
}

function selfCheck() {
  const sections = parseChangelog('## 1.2.1\n\n### pl\n- new\n\n### en\n- new en\n\n## 1.2.0\n\n### pl\n- old\n\n### en\n- old en\n');
  if (notesFor('aplikacja', sections, '1.2.0').pl !== '- new') fail('shipped app should get only the new notes');
  if (notesFor('superbox', sections).pl !== '- old\n- new') fail('unshipped app should get both notes');
  if (notesFor('pakstak', sections).en !== '- old en\n- new en') fail('pakstak notes should include English');
  if (notesFor('megabox', sections, undefined, 'Pierwsza wersja aplikacji').pl !== 'Pierwsza wersja aplikacji') {
    fail('an app release note should replace the changelog');
  }

  const gradle = stampAndroid(
    'android {\n    defaultConfig {\n        versionCode 1\n        versionName "1.0"\n    }\n    buildTypes {\n        release {\n            minifyEnabled false\n        }\n    }\n}\n',
    '1.2.0',
    20,
  );
  if (!gradle.includes('versionCode 20') || !gradle.includes('versionName "1.2.0"') || !gradle.includes('signingConfig signingConfigs.release')) {
    fail(`android stamp failed:\n${gradle}`);
  }

  const ios = stampIos(
    '\t\t\tbuildSettings = {\n\t\t\t\tCODE_SIGN_STYLE = Automatic;\n\t\t\t\tCURRENT_PROJECT_VERSION = 2;\n\t\t\t\tMARKETING_VERSION = 1.1.10;\n\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = com.smartbox.aplikacja.app;\n\t\t\t};\n',
    { version: '1.2.0', build: 10, team: 'TEAM' },
  );
  if (!ios.includes('MARKETING_VERSION = 1.2.0;') || !ios.includes('CURRENT_PROJECT_VERSION = 10;') || !ios.includes('DEVELOPMENT_TEAM = TEAM;')) {
    fail(`ios stamp failed:\n${ios}`);
  }
  console.log('self-check ok');
}

async function main() {
  if (args['self-check']) {
    selfCheck();
    return;
  }

  const app = args.app;
  if (!app) fail('Pass --app=<folder>, for example --app=aplikacja');
  if (UNRELEASED.has(app)) fail(`${app} is not released`);
  const track = args.track || 'production';

  const releases = JSON.parse(fs.readFileSync(RELEASES_PATH, 'utf8'));
  const entry = releases.apps[app];
  if (!entry) fail(`${app} is not in ${RELEASES_PATH}`);

  const sections = parseChangelog(fs.readFileSync('CHANGELOG.md', 'utf8'));
  const version = sections[0].version;
  if (cmpVersion(version, releases.version) < 0) {
    fail(`Changelog ${version} is behind ${RELEASES_PATH} ${releases.version}`);
  }
  const notes = notesFor(app, sections, entry.version, entry.releaseNotes);
  const bundleId = `com.smartbox.${app}.app`;

  if (args.notes) {
    await publishAppleNotes({ bundleId, version, notes, p8Path: existingFile('P8_PATH') });
    return;
  }

  if (args.promote) {
    const serviceAccount = JSON.parse(fs.readFileSync(existingFile('SERVICE_ACCOUNT'), 'utf8'));
    await promotePlay({
      bundleId,
      version: entry.version || releases.version,
      versionCode: entry.androidCode,
      notes: notesFor(app, sections.filter((section) => section.version === (entry.version || releases.version))),
      serviceAccount,
    });
    return;
  }

  for (const bin of ['xcodebuild', 'java']) {
    try {
      execFileSync(bin, ['-version'], { stdio: 'ignore' });
    } catch {
      fail(`${bin} is not available`);
    }
  }

  const p8Path = existingFile('P8_PATH');
  const keystore = existingFile('JKS_PATH');
  const serviceAccount = JSON.parse(fs.readFileSync(existingFile('SERVICE_ACCOUNT'), 'utf8'));
  const team = requiredEnv('APPLE_TEAM_ID');
  requiredEnv('APPLE_API_KEY_ID');
  requiredEnv('APPLE_API_ISSUER_ID');
  requiredEnv('JKS_ALIAS');
  requiredEnv('JKS_PASSWORD');
  const keyPassword = process.env.JKS_KEYCHAIN_PASSWORD || process.env.JKS_KEY_PASSWORD;
  if (!keyPassword) fail('Missing JKS_KEYCHAIN_PASSWORD in .env');

  await assertStoreAccess({ bundleId, p8Path, serviceAccount });

  if (!args.resume) {
    releases.version = version;
    entry.version = version;
    entry.iosBuild += 1;
    entry.androidCode += 1;
    fs.writeFileSync(RELEASES_PATH, `${JSON.stringify(releases, null, 2)}\n`);
  }
  console.log(`${app} ${version} iOS build ${entry.iosBuild}, Android code ${entry.androidCode}`);

  if (!args.resume) {
    run('node', ['./build-mobile-app.mjs', '--mode=prod', `--app=${app}`]);

    const gradlePath = 'android/app/build.gradle';
    fs.writeFileSync(gradlePath, stampAndroid(fs.readFileSync(gradlePath, 'utf8'), version, entry.androidCode));
    const projectPath = 'ios/App/App.xcodeproj/project.pbxproj';
    fs.writeFileSync(projectPath, stampIos(fs.readFileSync(projectPath, 'utf8'), {
      version: version,
      build: entry.iosBuild,
      team,
    }));

    run('./gradlew', ['bundleRelease'], {
      cwd: path.resolve('android'),
      env: {
        ...process.env,
        SMARTBOX_KEYSTORE: keystore,
        SMARTBOX_KEYSTORE_PASSWORD: process.env.JKS_PASSWORD,
        SMARTBOX_KEY_ALIAS: process.env.JKS_ALIAS,
        SMARTBOX_KEY_PASSWORD: keyPassword,
      },
    });
  }

  const outDir = path.resolve('release', app);
  fs.mkdirSync(outDir, { recursive: true });
  const aab = path.resolve('android/app/build/outputs/bundle/release/app-release.aab');
  if (!fs.existsSync(aab)) fail(`AAB missing at ${aab}`);

  const ipa = path.join(outDir, 'ipa', 'App.ipa');
  if (!(args.resume && fs.existsSync(ipa))) {
    const archive = path.join(outDir, 'App.xcarchive');
    const auth = [
      '-allowProvisioningUpdates',
      '-authenticationKeyPath', p8Path,
      '-authenticationKeyID', process.env.APPLE_API_KEY_ID,
      '-authenticationKeyIssuerID', process.env.APPLE_API_ISSUER_ID,
    ];
    run('xcodebuild', [
      '-workspace', 'ios/App/App.xcworkspace',
      '-scheme', 'App',
      '-configuration', 'Release',
      '-destination', 'generic/platform=iOS',
      '-archivePath', archive,
      'archive',
      ...auth,
      `DEVELOPMENT_TEAM=${team}`,
      'CODE_SIGN_STYLE=Automatic',
      `MARKETING_VERSION=${version}`,
      `CURRENT_PROJECT_VERSION=${entry.iosBuild}`,
    ]);

    const plist = path.join(outDir, 'ExportOptions.plist');
    fs.writeFileSync(plist, exportOptions(team));
    run('xcodebuild', ['-exportArchive', '-archivePath', archive, '-exportPath', path.dirname(ipa), '-exportOptionsPlist', plist, ...auth]);
  }
  if (!fs.existsSync(ipa)) fail(`IPA missing at ${ipa}`);

  await publishPlay({ bundleId, aab, version: version, notes, serviceAccount, track });

  const keyDir = path.resolve('release/private_keys');
  fs.mkdirSync(keyDir, { recursive: true });
  fs.copyFileSync(p8Path, path.join(keyDir, `AuthKey_${process.env.APPLE_API_KEY_ID}.p8`));
  run('xcrun', [
    'altool', '--upload-app', '-f', ipa, '-t', 'ios',
    '--apiKey', process.env.APPLE_API_KEY_ID,
    '--apiIssuer', process.env.APPLE_API_ISSUER_ID,
  ], { cwd: path.resolve('release') });

  await publishAppleNotes({ bundleId, version: version, notes, p8Path });
  if (entry.releaseNotes) {
    delete entry.releaseNotes;
    fs.writeFileSync(RELEASES_PATH, `${JSON.stringify(releases, null, 2)}\n`);
  }
  console.log(`\n${app} ${version} uploaded.`);
}

main().catch((error) => {
  console.error('\nRelease failed');
  console.error(error.cause || error.message || error);
  process.exit(1);
});
