const express = require('express');
const { UniqueConstraintError, ForeignKeyConstraintError } = require('sequelize');
const authenticateToken = require('../middleware/authMiddleware');
const controller = require('../controllers/cardInvoiceController');
const receipts = require('../controllers/invoiceReceiptController');
const { getOverview } = require('../controllers/invoiceOverviewController');
const { getConsolidatedReceivables } = require('../controllers/consolidatedReceivablesController');

const { InstallmentPlanConflict } = require('../services/installmentPlanning');

const router = express.Router();
router.use(authenticateToken);

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
for (const [parameter, label] of [['invoiceId', 'Fatura não encontrada.'],
    ['entryId', 'Lançamento não encontrado.'], ['receiptId', 'Recebimento não encontrado.']]) {
    router.param(parameter, (_req, res, next, value) =>
        uuidPattern.test(value) ? next() : res.status(404).json({ message: label }));
}

function handle(action) {
    return async (req, res) => {
        try {
            await action(req, res);
        } catch (error) {
            if (error instanceof InstallmentPlanConflict) return res.status(409).json({ message: error.message });
            if (error instanceof UniqueConstraintError) {
                return res.status(409).json({ message: 'Já existe um registro com estes dados.' });
            }
            if (error instanceof ForeignKeyConstraintError) {
                return res.status(409).json({ message: 'Um registro relacionado foi alterado. Atualize a página e tente novamente.' });
            }

            console.error('Falha na operação de fatura:', error.name);
            res.status(500).json({ message: 'Não foi possível concluir a operação de fatura.' });
        }
    };
}

router.get('/', handle(controller.listInvoices));
router.post('/', handle(controller.createInvoice));
router.get('/overview', handle(getOverview));
router.get('/receivables/consolidated/:cartClientId', handle(getConsolidatedReceivables));
router.get('/cycle', handle(controller.getCycle));
router.get('/unlinked-purchases', handle(controller.listUnlinkedPurchases));
router.get('/:invoiceId', handle(controller.getInvoice));
router.put('/:invoiceId', handle(controller.updateInvoice));
router.put('/:invoiceId/review', handle(controller.reviewInvoice));
router.get('/:invoiceId/receivables', handle(receipts.listReceivables));
router.post('/:invoiceId/receipts', handle(receipts.createReceipt));
router.put('/:invoiceId/receipts/:receiptId/cancel', handle(receipts.cancelReceipt));
router.get('/:invoiceId/installment-suggestions', handle(controller.listSuggestions));
router.post('/:invoiceId/entries/batch', handle(controller.saveEntries));
router.post('/:invoiceId/entries', handle(controller.saveEntry));
router.put('/:invoiceId/entries/:entryId', handle(controller.saveEntry));
router.delete('/:invoiceId/entries/:entryId', handle(controller.deleteEntry));

module.exports = router;
