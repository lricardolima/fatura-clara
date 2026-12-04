import { useState } from 'react';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import PropTypes from 'prop-types';

export default function PasswordField({ name, label, value, onChange, autoComplete, hint, visibilityLabel = label.toLowerCase(), invalid = false }) {
    const [visible, setVisible] = useState(false);

    return (
        <div className="fc-access-field">
            <label htmlFor={name}>{label}</label>
            <div className="fc-access-password">
                <input id={name} name={name} value={value} onChange={onChange} required
                    type={visible ? 'text' : 'password'} autoComplete={autoComplete}
                    aria-describedby={hint ? `${name}-hint` : undefined} aria-invalid={invalid || undefined} />
                <button type="button" onClick={() => setVisible(current => !current)}
                    aria-label={visible ? `Ocultar ${visibilityLabel}` : `Mostrar ${visibilityLabel}`}
                    aria-pressed={visible}>
                    {visible ? <FiEyeOff aria-hidden="true" /> : <FiEye aria-hidden="true" />}
                </button>
            </div>
            {hint && <small id={`${name}-hint`}>{hint}</small>}
        </div>
    );
}

PasswordField.propTypes = {
    name: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    value: PropTypes.string.isRequired,
    onChange: PropTypes.func.isRequired,
    autoComplete: PropTypes.string.isRequired,
    hint: PropTypes.string,
    visibilityLabel: PropTypes.string,
    invalid: PropTypes.bool
};
