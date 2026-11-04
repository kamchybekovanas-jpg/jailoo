import { test } from 'node:test';
import assert from 'node:assert/strict';
import { t, formatNumber, monthName, formatUsd, messages } from '../../src/lib/i18n.js';

test('Russian plurals use Intl.PluralRules (I18N-05)', () => {
  assert.equal(t('ru', 'common.days', { count: 1 }), '1 день');
  assert.equal(t('ru', 'common.days', { count: 2 }), '2 дня');
  assert.equal(t('ru', 'common.days', { count: 5 }), '5 дней');
  assert.equal(t('ru', 'common.days', { count: 21 }), '21 день');
});

test('numbers and months follow locale rules (I18N-04)', () => {
  assert.equal(formatNumber('en', 1250), '1,250');
  assert.match(formatNumber('ru', 1250), /^1\s250$/u);
  assert.equal(monthName('en', 7), 'July');
  assert.equal(monthName('ru', 7), 'июль');
  assert.match(formatUsd('en', 396000), /USD\s3,960/u);
});

test('missing keys fall back to English, never to a raw key', () => {
  messages.ky['__test.only_en'] = undefined;
  messages.en['__test.only_en'] = 'English text';
  assert.equal(t('ky', '__test.only_en'), 'English text');
  assert.equal(t('en', 'nothing.here_at_all'), 'here at all');
});

test('every English key exists in Russian and Kyrgyz (NFR-13)', () => {
  const plural = /\.(one|few|many|other|zero)$/;
  for (const lang of ['ru', 'ky']) {
    const missing = Object.keys(messages.en).filter((k) => !k.startsWith('__') && !plural.test(k) && messages[lang][k] === undefined);
    assert.deepEqual(missing, [], `${lang} missing keys`);
  }
});

test('placeholders survive translation', () => {
  for (const [key, en] of Object.entries(messages.en)) {
    if (typeof en !== 'string' || key.startsWith('__')) continue;
    const ph = (en.match(/\{\w+\}/g) || []).filter((p) => p !== '{count}').sort();
    for (const lang of ['ru', 'ky']) {
      const v = messages[lang][key];
      if (typeof v !== 'string') continue;
      assert.deepEqual((v.match(/\{\w+\}/g) || []).filter((p) => p !== '{count}').sort(), ph, `${lang}:${key}`);
    }
  }
});
