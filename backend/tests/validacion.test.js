const test = require('node:test');
const assert = require('node:assert/strict');
const { validarId } = require('../src/middlewares');

test('la validación de identificadores permite ObjectId hexadecimales sin modificarlos', () => {
  for (const id of ['000000000000000000000001', 'abcdef1234567890abcdef12', 'ABCDEF1234567890ABCDEF12']) {
    const req = { params: { id } };
    const llamadas = [];
    validarId(req, {}, (error) => llamadas.push(error));
    assert.deepEqual(llamadas, [undefined]);
    assert.equal(req.params.id, id);
  }
});

test('la validación rechaza identificadores inválidos con un error 400 claro', () => {
  for (const id of [undefined, null, '', '123456789012', 'a'.repeat(23), 'a'.repeat(25), 'g'.repeat(24), ['a'.repeat(24)], { $ne: null }]) {
    const llamadas = [];
    validarId({ params: { id } }, {}, (error) => llamadas.push(error));
    assert.equal(llamadas.length, 1);
    assert.equal(llamadas[0].status, 400);
    assert.match(llamadas[0].message, /identificador.*24 caracteres hexadecimales/);
  }
});
