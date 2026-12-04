import { Link } from 'react-router-dom';
import { FiCheck, FiGrid } from 'react-icons/fi';
import PropTypes from 'prop-types';
import './access.css';

export default function AccessLayout({ title, description, children, footer }) {
    return (
        <main className="fc-access">
            <section className="fc-access-aside">
                <Link className="fc-access-brand" to="/" aria-label="Fatura Clara, página inicial">
                    <span><FiGrid aria-hidden="true" /></span> fatura clara<strong>.</strong>
                </Link>
                <div className="fc-access-copy">
                    <p>Organize suas faturas e acompanhe os recebimentos.</p>
                    <ul>
                        <li><FiCheck aria-hidden="true" /> Compras e parcelas por responsável</li>
                        <li><FiCheck aria-hidden="true" /> Demonstrativos com Pix</li>
                    </ul>
                </div>
            </section>
            <section className="fc-access-main" aria-labelledby="fc-access-title">
                <div className="fc-access-content">
                    <header>
                        <h1 id="fc-access-title">{title}</h1>
                        <p>{description}</p>
                    </header>
                    {children}
                    <footer>{footer}</footer>
                </div>
            </section>
        </main>
    );
}

AccessLayout.propTypes = {
    title: PropTypes.string.isRequired,
    description: PropTypes.string.isRequired,
    children: PropTypes.node.isRequired,
    footer: PropTypes.node.isRequired
};
