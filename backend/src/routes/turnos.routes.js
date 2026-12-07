const router = require('express').Router();
const { autenticar, autorizar, validarId } = require('../middlewares');
const ctrl = require('../controllers/turnos.controller');

const caja = autorizar('cajero', 'administrador');

router.get('/actual', autenticar, caja, ctrl.actual);
router.post('/abrir', autenticar, caja, ctrl.abrir);
router.put('/:id/cerrar', autenticar, caja, validarId, ctrl.cerrar);
router.get('/', autenticar, caja, ctrl.listar);
router.get('/:id', autenticar, caja, validarId, ctrl.obtener);

module.exports = router;
