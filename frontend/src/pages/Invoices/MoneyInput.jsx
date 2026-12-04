import { useState } from 'react';
import PropTypes from 'prop-types';
import { formatAmount, maxAmountCents } from './format';

function isAllowed(cents, allowNegative, maxCents) {
    return Number.isInteger(cents) && cents >= (allowNegative ? -2147483648 : 0) && cents <= maxCents;
}

function pastedCents(text) {
    const value = text.trim().replace(/R\$\s?/gi, '').replace(/\s/g, '');
    const match = /^(-?)(\d{1,3}(?:\.\d{3})+|\d+)(?:[,.](\d{1,2}))?$/.exec(value);
    if (!match) return null;

    const cents = Number(match[2].replace(/\./g, '')) * 100 + Number((match[3] || '').padEnd(2, '0'));
    return match[1] ? -cents : cents;
}

export default function MoneyInput({ value, onChange, allowNegative = false, required = false, name, maxCents = maxAmountCents }) {
    const [pendingSign, setPendingSign] = useState(false);

    function change(event) {
        const text = event.target.value;
        const digits = text.replace(/\D/g, '');
        const negative = allowNegative && text.includes('-');

        if (!digits || (value === 0 && event.nativeEvent.inputType?.startsWith('delete'))) {
            setPendingSign(negative && !digits);
            onChange(null);
            return;
        }

        const cents = Number(digits);
        const signed = negative && cents !== 0 ? -cents : cents;
        if (isAllowed(signed, allowNegative, maxCents)) {
            setPendingSign(negative && cents === 0);
            onChange(signed);
        }
    }

    function paste(event) {
        const cents = pastedCents(event.clipboardData.getData('text'));
        event.preventDefault();
        if (!isAllowed(cents, allowNegative, maxCents)) return;

        setPendingSign(false);
        onChange(cents);
    }

    let display = value === null ? '' : formatAmount(value);
    if (pendingSign) display = '-' + display;

    return <input name={name} value={display} onChange={change} onPaste={paste}
        inputMode={allowNegative ? 'decimal' : 'numeric'} placeholder="R$ 0,00"
        autoComplete="off" required={required} />;
}

MoneyInput.propTypes = {
    value: PropTypes.number,
    onChange: PropTypes.func.isRequired,
    allowNegative: PropTypes.bool,
    required: PropTypes.bool,
    name: PropTypes.string,
    maxCents: PropTypes.number
};
