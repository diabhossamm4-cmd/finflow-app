import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, '..');

test('EAS 1: eas.json exists, is valid JSON, and specifies schema', () => {
  const easPath = path.join(mobileRoot, 'eas.json');
  assert.ok(fs.existsSync(easPath), 'eas.json must exist in mobile root');

  const raw = fs.readFileSync(easPath, 'utf8');
  let config;
  assert.doesNotThrow(() => {
    config = JSON.parse(raw);
  }, 'eas.json must be valid JSON');

  assert.ok(config.$schema, '$schema must be defined');
  assert.ok(config.cli, 'cli configuration must be defined');
  assert.ok(config.cli.version, 'cli.version must be defined');
  assert.ok(config.build, 'build profiles object must be defined');
});

test('EAS 2: Required build profiles (development, preview, production) are defined', () => {
  const easPath = path.join(mobileRoot, 'eas.json');
  const config = JSON.parse(fs.readFileSync(easPath, 'utf8'));

  const profiles = Object.keys(config.build || {});
  assert.ok(profiles.includes('development'), 'build.development profile must be defined');
  assert.ok(profiles.includes('preview'), 'build.preview profile must be defined');
  assert.ok(profiles.includes('production'), 'build.production profile must be defined');
});

test('EAS 3: Build profile properties align with specification and security standards', () => {
  const easPath = path.join(mobileRoot, 'eas.json');
  const config = JSON.parse(fs.readFileSync(easPath, 'utf8'));

  // Development: local dev client with iOS simulator support
  const dev = config.build.development;
  assert.equal(dev.developmentClient, true, 'development profile must specify developmentClient: true');
  assert.equal(dev.distribution, 'internal', 'development profile must specify internal distribution');
  assert.equal(dev.ios?.simulator, true, 'development profile must support iOS simulator without signing credentials');

  // Preview: internal distribution
  const preview = config.build.preview;
  assert.equal(preview.distribution, 'internal', 'preview profile must specify internal distribution');

  // Production: store release with autoIncrement
  const prod = config.build.production;
  assert.equal(prod.autoIncrement, true, 'production profile must enable autoIncrement');
});

test('EAS 4: Alignment with app.json bundle identifiers and slug', () => {
  const appPath = path.join(mobileRoot, 'app.json');
  assert.ok(fs.existsSync(appPath), 'app.json must exist');

  const appConfig = JSON.parse(fs.readFileSync(appPath, 'utf8')).expo;
  assert.equal(appConfig.slug, 'finflow-mobile');
  assert.equal(appConfig.ios?.bundleIdentifier, 'com.finflow.app');
  assert.equal(appConfig.android?.package, 'com.finflow.app');
  assert.equal(appConfig.scheme, 'finflow');
});

test('EAS 5: Zero fake URLs, secrets, or fabricated credentials committed to eas.json', () => {
  const easPath = path.join(mobileRoot, 'eas.json');
  const raw = fs.readFileSync(easPath, 'utf8');

  // Verify no hardcoded secrets or fake domains
  assert.equal(raw.includes('finflow.app'), false, 'eas.json must NOT contain invented domain names');
  assert.equal(raw.includes('secret'), false, 'eas.json must NOT contain secret keys');
  assert.equal(raw.includes('password'), false, 'eas.json must NOT contain passwords');
  assert.equal(raw.includes('token'), false, 'eas.json must NOT contain auth tokens');
  assert.equal(raw.includes('private'), false, 'eas.json must NOT contain private keys');
});
