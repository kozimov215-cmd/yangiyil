'use strict';
function validateName(raw) {
  const name = String(raw || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const length = [...name].length;
  if (length < 2) return { ok: false, errorKey: 'nameTooShort', vars: { min: 2 } };
  if (length > 50) return { ok: false, errorKey: 'nameTooLong', vars: { max: 50 } };
  if (!/\p{L}/u.test(name) || !/^[\p{L}\p{M}\s'’‘ʻʼ`.\-]+$/u.test(name)) return { ok: false, errorKey: 'nameInvalid', vars: {} };
  return { ok: true, name };
}
module.exports = { validateName };
