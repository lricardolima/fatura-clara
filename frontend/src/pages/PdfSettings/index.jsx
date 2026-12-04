import { useEffect, useState } from 'react';
import { FiCheck, FiFileText, FiGrid, FiSave } from 'react-icons/fi';
import QRCode from 'qrcode';
import PropTypes from 'prop-types';
import api from '../../services/api';
import { defaultPdfSettings, validatePdfSettings } from '../../../../shared/pdfSettings.mjs';
import { createPixCode, pixKeyLabels } from '../../../../shared/pix.mjs';
import './pdfSettings.css';

const placeholders = {
    email: 'exemplo@email.com', cpf: '000.000.000-00', cnpj: '00.000.000/0000-00',
    phone: '+5585999999999', evp: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'
};

function SheetPreview({ settings }) {
    const [image, setImage] = useState(null);
    const pix = createPixCode(settings, 18000);
    const payload = pix?.payload;

    useEffect(() => {
        let current = true;
        if (payload) {
            QRCode.toDataURL(payload, { width: 220, margin: 4, errorCorrectionLevel: 'M' })
                .then(url => { if (current) setImage({ url, payload }); })
                .catch(() => { if (current) setImage(null); });
        }
        return () => { current = false; };
    }, [payload]);

    return (
        <section className="fc-preview-pane" aria-label="Prévia do demonstrativo">
            <div className="fc-preview-head"><div><FiFileText /><strong>Prévia do PDF</strong></div><span>Dados de exemplo</span></div>
            <article className="fc-paper">
                <p className="fc-paper-brand">fatura clara<span>.</span></p>
                <h2>{settings.title || defaultPdfSettings.title}</h2>
                <p>Marina Alves · Cartão principal</p>
                <p>Vencimento 25/12/2026</p>
                <dl>
                    <div><dt>Total</dt><dd>R$ 250,00</dd></div>
                    <div><dt>Recebido</dt><dd>R$ 70,00</dd></div>
                    <div><dt>Saldo a receber</dt><dd>R$ 180,00</dd></div>
                </dl>
                {settings.showEntries && <div className="fc-paper-row"><strong>Lançamentos</strong><span>Compra parcelada · 2/3</span></div>}
                {settings.showReceipts && <div className="fc-paper-row"><strong>Recebimentos</strong><span>02/12/2026 · R$ 70,00</span></div>}
                {settings.pixEnabled && <div className="fc-paper-pix">
                    <strong>Pague com Pix</strong>
                    {payload && image?.payload === payload ? <img src={image.url} alt="QR Code Pix da prévia" /> :
                        <div className="fc-qr-placeholder"><FiGrid /><span>Preencha os dados do Pix</span></div>}
                    {pix && <><small>Chave Pix</small><span className="fc-paper-key">{pix.key}</span></>}
                </div>}
                {settings.message && <p className="fc-paper-message">{settings.message}</p>}
            </article>
        </section>
    );
}

export default function PdfSettings() {
    const [settings, setSettings] = useState({ ...defaultPdfSettings });
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        api.get('/pdf-settings', { signal: controller.signal })
            .then(({ data }) => { setSettings(data); setLoading(false); })
            .catch(err => {
                if (!controller.signal.aborted) setError(err.response?.data?.message || 'Não foi possível carregar as configurações. Recarregue a página.');
            });
        return () => controller.abort();
    }, []);

    function change(event) {
        const { name, type, checked, value } = event.target;
        setSaved(false);
        setError('');
        setSettings(current => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
    }

    async function submit(event) {
        event.preventDefault();
        const validation = validatePdfSettings(settings);
        if (validation.error) { setError(validation.error); return; }

        setBusy(true);
        setError('');
        try {
            const { data } = await api.put('/pdf-settings', validation.settings);
            setSettings(data);
            setSaved(true);
        } catch (err) {
            setError(err.response?.data?.message || 'Não foi possível salvar. Tente novamente.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <main className="fc-settings">
            <header className="fc-page-title">
                <div><h1>Configuração do PDF</h1><p>Escolha o conteúdo do demonstrativo e como seus clientes podem pagar.</p></div>
            </header>
            {error && <p className="fc-form-error" role="alert">{error}</p>}
            <div className="fc-settings-grid">
                <form className="fc-settings-form" onSubmit={submit}>
                    <fieldset disabled={loading || busy}>
                        <section className="fc-settings-card">
                            <header><h2>Conteúdo do demonstrativo</h2></header>
                            <label>Título<input name="title" value={settings.title} onChange={change} maxLength={80} required /></label>
                            <label>Mensagem no rodapé <small>Opcional</small>
                                <textarea name="message" value={settings.message} onChange={change} maxLength={400} rows={3}
                                    placeholder="Ex.: Obrigado! Envie o comprovante após o pagamento." />
                            </label>
                            <label className="fc-toggle-row"><span><strong>Detalhar lançamentos</strong><small>Inclui compras, tarifas e estornos.</small></span>
                                <input type="checkbox" name="showEntries" checked={settings.showEntries} onChange={change} />
                            </label>
                            <label className="fc-toggle-row"><span><strong>Mostrar recebimentos</strong><small>Inclui os pagamentos já registrados.</small></span>
                                <input type="checkbox" name="showReceipts" checked={settings.showReceipts} onChange={change} />
                            </label>
                        </section>
                        <section className="fc-settings-card">
                            <header><h2>Pagamento via Pix</h2></header>
                            <label className="fc-toggle-row"><span><strong>Incluir Pix no PDF</strong><small>Exibe o QR Code e a chave quando houver saldo a receber.</small></span>
                                <input type="checkbox" name="pixEnabled" checked={settings.pixEnabled} onChange={change} />
                            </label>
                            {settings.pixEnabled && <>
                                <div className="fc-settings-fields">
                                    <label>Tipo de chave<select name="pixKeyType" value={settings.pixKeyType} onChange={change}>
                                        {Object.entries(pixKeyLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                                    </select></label>
                                    <label>Chave Pix<input name="pixKey" value={settings.pixKey} onChange={change}
                                        placeholder={placeholders[settings.pixKeyType]} maxLength={100} required autoComplete="off" /></label>
                                    <label>Nome do recebedor<input name="receiverName" value={settings.receiverName} onChange={change} maxLength={25} required /></label>
                                    <label>Cidade do recebedor<input name="receiverCity" value={settings.receiverCity} onChange={change} maxLength={15} required /></label>
                                </div>
                                <label className="fc-toggle-row"><span><strong>Incluir o saldo no QR Code</strong><small>Desative para o pagador digitar o valor no banco.</small></span>
                                    <input type="checkbox" name="pixIncludeAmount" checked={settings.pixIncludeAmount} onChange={change} />
                                </label>
                            </>}
                        </section>
                        <div className="fc-settings-actions">
                            <button className="fc-button" type="submit"><FiSave /> {busy ? 'Salvando…' : 'Salvar configuração'}</button>
                            {saved && <span role="status"><FiCheck /> Configuração salva</span>}
                        </div>
                    </fieldset>
                </form>
                <SheetPreview settings={settings} />
            </div>
        </main>
    );
}

SheetPreview.propTypes = { settings: PropTypes.object.isRequired };
