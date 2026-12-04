import PropTypes from 'prop-types';

import { entryTypes } from './entryDraft';
import MoneyInput from './MoneyInput';
import { maxAmountCents } from './format';

export default function EntryFields({ draft, clients, onChange }) {
    const change = event => onChange(event.target.name, event.target.value);

    return (
        <div className="invoice-entry-fields">
            <label className="invoice-description">Descrição
                <input name="description" value={draft.description} onChange={change} required maxLength={255} placeholder="Ex.: Mercado" />
            </label>
            <label><span id={`${draft.key}-type`}>Tipo</span>
                <select aria-labelledby={`${draft.key}-type`} name="type" value={draft.type} onChange={change} disabled={Boolean(draft.sourceEntryId)}>
                    {Object.entries(entryTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
            </label>
            <label>Valor (R$)
                <MoneyInput name="amount" value={draft.amount} onChange={value => onChange('amount', value)}
                    maxCents={draft.type === 'refund' ? maxAmountCents + 1 : maxAmountCents} required />
            </label>
            <label><span id={`${draft.key}-responsible`}>Responsável</span>
                <select aria-labelledby={`${draft.key}-responsible`} name="cartClientId" value={draft.cartClientId} onChange={change}>
                    <option value="">Sem responsável</option>
                    {clients.map(client => <option value={client.id} key={client.id}>{client.name}</option>)}
                </select>
            </label>
            <label>Data da compra
                <input name="transactionDate" type="date" value={draft.transactionDate} onChange={change} />
            </label>
            {draft.type === 'purchase' && (
                <div className="invoice-parcel-inputs">
                    <label>Parcela
                        <input name="installmentNumber" type="number" min="1" max="32767" value={draft.installmentNumber}
                            onChange={change} disabled={Boolean(draft.sourceEntryId)} placeholder="À vista" />
                    </label>
                    <label>Total de parcelas
                        <input name="installmentQuantity" type="number" min="1" max="32767" value={draft.installmentQuantity}
                            onChange={change} disabled={Boolean(draft.sourceEntryId)} placeholder="Total" />
                    </label>
                </div>
            )}
        </div>
    );
}

EntryFields.propTypes = {
    draft: PropTypes.object.isRequired, clients: PropTypes.array.isRequired, onChange: PropTypes.func.isRequired
};
