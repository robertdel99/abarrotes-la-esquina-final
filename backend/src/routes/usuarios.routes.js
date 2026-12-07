const router = require('express').Router();
const { autenticar, autorizar, validarId } = require('../middlewares');
const ctrl = require('../controllers/usuarios.controller');

const soloAdmin = [autenticar, autorizar('administrador')];

router.get('/', ...soloAdmin, ctrl.listar);
router.get('/:id', ...soloAdmin, validarId, ctrl.obtener);
router.post('/', ...soloAdmin, ctrl.crear);
router.put('/:id', ...soloAdmin, validarId, ctrl.actualizar);
router.delete('/:id', ...soloAdmin, validarId, ctrl.eliminar);

module.exports = router;
