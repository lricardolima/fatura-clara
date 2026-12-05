import PropTypes from 'prop-types';

import { entryTypes, maxPlannedInstallments, plansInstallments } from './entryDraft';
import MoneyInput from './MoneyInput';
import { formatAmount, maxAmountCents } from './format';

export default function EntryFields({ draft, clients, onChange }) {
    const change = event => onChange(event.target.name, event.target.value);

    const installmentCount = Number(draft.installmentQuantity);
    const canChooseMode = !draft.id && !draft.sourceEntryId && !draft.legacyPurchaseId;
    const automatic = draft.parcelMode === 'automatic';
    const plannedPurchase = plansInstallments(draft);
    const lockedTerms = Boolean(draft.sourceEntryId || draft.purchaseTotalCents);
    const preview = plannedPurchase && Number.isInteger(installmentCount) && installmentCount <= maxPlannedInstallments &&
        draft.amount >= installmentCount;

    return (
        <div className="invoice-entry-fields">
            <div className="invoice-entry-primary">
                <label className="invoice-description">Descrição
                    <input name="description" value={draft.description} onChange={change} required maxLength={255} placeholder="Ex.: Mercado" />
                </label>
                <label><span id={`${draft.key}-type`}>Tipo</span>
                    <select aria-labelledby={`${draft.key}-type`} name="type" value={draft.type} onChange={change} disabled={lockedTerms}>
                        {Object.entries(entryTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                </label>
                <label>{plannedPurchase ? 'Valor total da compra (R$)' : draft.installmentNumber ? 'Valor desta parcela (R$)' : 'Valor (R$)'}
                    <MoneyInput name="amount" value={draft.amount} onChange={value => onChange('amount', value)}
                        maxCents={draft.type === 'refund' ? maxAmountCents + 1 : maxAmountCents} required />
                </label>
                <label><span id={`${draft.key}-responsible`}>Responsável</span>
                    <select aria-labelledby={`${draft.key}-responsible`} name="cartClientId" value={draft.cartClientId} onChange={change} required>
                        <option value="">Selecionar</option>
                        {clients.map(client => <option value={client.id} key={client.id}>{client.name}</option>)}
                    </select>
                </label>
            </div>
            <div className="invoice-entry-options">
                <label>Data da compra
                    <input name="transactionDate" type="date" value={draft.transactionDate} onChange={change} />
                </label>
                {draft.type === 'purchase' && <>
                    {canChooseMode && <label className="invoice-entry-mode"><span id={`${draft.key}-parcel-mode`}>Forma de lançamento</span>
                        <select aria-labelledby={`${draft.key}-parcel-mode`} name="parcelMode" value={draft.parcelMode} onChange={change}>
                            <option value="automatic">Compra inteira</option>
                            <option value="manual">Parcela da fatura</option>
                        </select>
                    </label>}
                    {!automatic && <label>Parcela
                        <input name="installmentNumber" type="number" min="1" max="32767" value={draft.installmentNumber}
                            onChange={change} disabled={lockedTerms} placeholder="À vista" />
                    </label>}
                    <label>Total de parcelas
                        <input name="installmentQuantity" type="number" min="1" max={automatic ? maxPlannedInstallments : 32767}
                            value={draft.installmentQuantity} onChange={change} disabled={lockedTerms} placeholder="À vista" />
                    </label>
                </>}
            </div>
            {preview && <p className="invoice-muted" role="status">
                {formatAmount(Math.ceil(draft.amount / installmentCount))} nesta fatura · {installmentCount - 1}
                {installmentCount === 2 ? ' parcela futura' : ' parcelas futuras'}
            </p>}
        </div>
    );
}

EntryFields.propTypes = {
    draft: PropTypes.object.isRequired, clients: PropTypes.array.isRequired, onChange: PropTypes.func.isRequired
};
