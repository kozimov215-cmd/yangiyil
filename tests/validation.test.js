'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateName } = require('../validation');
const log = require('../logger');
test('names support Uzbek/Cyrillic while rejecting symbol-only names and long input', () => {
  for (const name of ['Oʻktam Gʻaniyev', 'Жасмина Абдуллаева', 'Ali Valiyev']) assert.equal(validateName(name).ok, true);
  for (const name of ['--', '...', '1234', '💥 Ali', 'a'.repeat(51)]) assert.equal(validateName(name).ok, false);
  assert.equal(validateName(' Ali   Valiyev ').name, 'Ali Valiyev');
});
test('MongoDB credentials, Telegram tokens and derived webhook secrets are redacted', () => {
  log.addSecret('derived-secret-for-test');
  const text = log.redact('mongodb+srv://user:password@cluster.test/db 12345678:ABCDEFGHIJKLMNOPQRSTUVWX derived-secret-for-test');
  assert.ok(!text.includes('password')); assert.ok(!text.includes('ABCDEFGHIJKLMNOP')); assert.ok(!text.includes('derived-secret-for-test'));
});
