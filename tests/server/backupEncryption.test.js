'use strict';
// Runs the real scripts of deploy/backup/ with the real gpg, and stand-ins for docker and rsync.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const SCRIPTS = path.join(__dirname, '..', '..', 'deploy', 'backup');
const SECRET = 'JWT_SECRET=not-for-other-eyes';
const DUMP = 'PGDMP Ada, born 1992-04-18';
const ROLES = 'CREATE ROLE somebody';

const DOCKER = `#!/usr/bin/env bash
echo "$*" >>"$CALLS"
case "$*" in
  *pg_dumpall*) echo "${ROLES}" ;;
  *"pg_restore --list"*) grep -q PGDMP ;;
  *pg_dump*) echo "${DUMP}" ;;
  *pg_restore*) cat >"$RESTORED" ;;
esac
`;
// Copies $SOURCE to the last argument, keeps what is there, and honours --exclude.
const RSYNC = `#!/usr/bin/env bash
excludes=()
for arg in "$@"; do [[ "$arg" == --exclude=* ]] && excludes+=("$arg"); done
tar -C "$SOURCE" "\${excludes[@]}" -cf - . | tar -C "\${@: -1}" --skip-old-files -xf -
`;

const linuxTest = (name, run) => test(name, { skip: process.platform === 'win32' && 'needs flock and gpg on Linux' }, run);

function sandbox(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-'));
  const at = (...parts) => path.join(root, ...parts);
  for (const folder of ['bin', 'home', 'keys', 'backups']) fs.mkdirSync(at(folder), { mode: 0o700 });
  fs.writeFileSync(at('bin', 'docker'), DOCKER, { mode: 0o755 });
  fs.writeFileSync(at('bin', 'rsync'), RSYNC, { mode: 0o755 });
  fs.writeFileSync(at('site.env'), SECRET);
  fs.writeFileSync(at('calls'), '');
  const env = {
    PATH: `${at('bin')}:${process.env.PATH}`, HOME: at('home'), CALLS: at('calls'), RESTORED: at('restored'),
    BACKUP_DIR: at('backups'), DATABASES: 'tarawing', CONFIG_FILES: at('site.env'),
    SOURCE: at('backups', 'daily'), DEST: at('offsite'),
  };
  const run = (command, args, extra = {}) => spawnSync(command, args, { env: { ...env, ...extra }, encoding: 'utf8' });
  const script = (name, args = [], extra = {}) => run('bash', [path.join(SCRIPTS, name), ...args], extra);
  t.after(() => {
    run('gpgconf', ['--kill', 'all'], { GNUPGHOME: at('keys') });
    fs.rmSync(root, { recursive: true, force: true });
  });
  /** Makes a key pair in keys/ and returns the file with its public half. */
  const makeKey = () => {
    const gpg = (...args) => {
      const result = run('gpg', ['--batch', '--pinentry-mode', 'loopback', '--passphrase', '', ...args], { GNUPGHOME: at('keys') });
      assert.equal(result.status, 0, result.stderr);
    };
    gpg('--quick-generate-key', 'tarawing-backup', 'default', 'default', 'never');
    gpg('--armor', '--output', at('public.asc'), '--export', 'tarawing-backup');
    gpg('--armor', '--output', at('private.asc'), '--export-secret-keys', 'tarawing-backup');
    return at('public.asc');
  };
  const days = (folder = at('backups', 'daily')) => (fs.existsSync(folder) ? fs.readdirSync(folder).filter((n) => !n.startsWith('.')).sort() : []);
  return { at, run, script, makeKey, days, calls: () => fs.readFileSync(at('calls'), 'utf8') };
}

const ok = (result) => { assert.equal(result.status, 0, result.stderr); return result; };

linuxTest('with a public key, nothing in the backup can be read without the private one', (t) => {
  const s = sandbox(t);
  ok(s.script('backup.sh', [], { BACKUP_PUBLIC_KEY: s.makeKey() }));

  const day = s.at('backups', 'daily', s.days()[0]);
  assert.deepEqual(fs.readdirSync(day).filter((n) => n !== 'commit.txt').sort(),
    ['SHA256SUMS', 'config.tar.gz.gpg', 'globals.sql.gz.gpg', 'images.txt', 'tarawing.dump.gpg']);
  for (const file of fs.readdirSync(day)) {
    const bytes = fs.readFileSync(path.join(day, file));
    for (const text of ['PGDMP', '\u001f\u008b\u0008']) assert.equal(bytes.subarray(0, 8).includes(Buffer.from(text, 'latin1')), false, file);
    assert.equal(bytes.includes('Ada'), false, file);
  }
  ok(s.run('bash', ['-c', `cd '${day}' && sha256sum --check --quiet SHA256SUMS`]));

  const open = (file, then) => ok(s.run('bash', ['-c', `gpg --batch --quiet --decrypt '${path.join(day, file)}' | ${then}`], { GNUPGHOME: s.at('keys') })).stdout;
  assert.equal(open('tarawing.dump.gpg', 'cat').trim(), DUMP);
  assert.equal(open('config.tar.gz.gpg', 'tar -xzOPf -').trim(), SECRET);
  assert.equal(open('globals.sql.gz.gpg', 'gunzip').trim(), ROLES);
});

linuxTest('without a key the backup is made as before, and says that it is not encrypted', (t) => {
  const s = sandbox(t);
  const { stderr } = ok(s.script('backup.sh'));
  assert.match(stderr, /not encrypted/i);
  assert.ok(fs.existsSync(s.at('backups', 'daily', s.days()[0], 'tarawing.dump')));
});

linuxTest('a key that cannot be used stops the backup instead of leaving a readable one', (t) => {
  const s = sandbox(t);
  s.makeKey();
  fs.writeFileSync(s.at('garbage.asc'), 'not a key');
  // Gets past the first look, so gpg itself refuses it after the dump was written.
  fs.writeFileSync(s.at('broken.asc'), '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nAAAA\n-----END PGP PUBLIC KEY BLOCK-----\n');
  for (const key of ['missing.asc', 'garbage.asc', 'private.asc', 'broken.asc']) {
    const result = s.script('backup.sh', [], { BACKUP_PUBLIC_KEY: s.at(key) });
    assert.notEqual(result.status, 0, key);
    assert.match(result.stderr, /BACKUP FAILED/, key);
    assert.deepEqual(s.days(), [], key);
  }
});

linuxTest('the off-site copy takes encrypted backups, without the accounts of other projects', (t) => {
  const s = sandbox(t);
  ok(s.script('backup.sh', [], { BACKUP_PUBLIC_KEY: s.makeKey() }));
  ok(s.script('pull-offsite.sh'));

  const [day] = s.days(s.at('offsite'));
  const files = fs.readdirSync(s.at('offsite', day));
  assert.ok(files.includes('tarawing.dump.gpg') && files.includes('config.tar.gz.gpg'));
  assert.equal(files.some((n) => n.startsWith('globals')), false);
});

linuxTest('the off-site copy reports a readable backup that follows an encrypted one', (t) => {
  const s = sandbox(t);
  ok(s.script('backup.sh', [], { BACKUP_PUBLIC_KEY: s.makeKey() }));
  const [encrypted] = s.days();
  const earlier = new Date(Date.now() - 3600_000).toISOString().replace(/[-:]/g, '').replace('T', '-').replace(/\.\d+/, '');
  fs.renameSync(s.at('backups', 'daily', encrypted), s.at('backups', 'daily', earlier));
  ok(s.script('pull-offsite.sh'));

  ok(s.script('backup.sh'));
  const result = s.script('pull-offsite.sh');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /not encrypted/);
});

linuxTest('an encrypted backup restores with the private key, and creates nothing without it', (t) => {
  const s = sandbox(t);
  ok(s.script('backup.sh', [], { BACKUP_PUBLIC_KEY: s.makeKey() }));
  const file = s.at('backups', 'daily', s.days()[0], 'tarawing.dump.gpg');
  const restore = (from, home) => s.script('restore-database.sh', [from, 'tarawing_restored', 'tarawing'], { GNUPGHOME: home });

  fs.mkdirSync(s.at('nokeys'), { mode: 0o700 });
  assert.notEqual(restore(file, s.at('nokeys')).status, 0);
  const damaged = fs.readFileSync(file);
  damaged[damaged.length - 12] ^= 1;
  fs.writeFileSync(s.at('damaged.dump.gpg'), damaged);
  assert.notEqual(restore(s.at('damaged.dump.gpg'), s.at('keys')).status, 0);
  assert.doesNotMatch(s.calls(), /createdb/);

  ok(restore(file, s.at('keys')));
  assert.equal(fs.readFileSync(s.at('restored'), 'utf8').trim(), DUMP);
});

linuxTest('a backup from before still restores', (t) => {
  const s = sandbox(t);
  ok(s.script('backup.sh'));
  ok(s.script('restore-database.sh', [s.at('backups', 'daily', s.days()[0], 'tarawing.dump'), 'tarawing_restored', 'tarawing']));
  assert.equal(fs.readFileSync(s.at('restored'), 'utf8').trim(), DUMP);
});
