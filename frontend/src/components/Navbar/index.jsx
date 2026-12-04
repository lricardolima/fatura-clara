import { Link, NavLink } from 'react-router-dom';
import { FiCreditCard, FiFileText, FiGrid, FiHome, FiLogOut, FiSettings, FiUsers, FiDollarSign } from 'react-icons/fi';
import useNavbar from '../../services/Navbar/useNavbar';

const navigation = [
    ['/', FiHome, 'Visão geral'],
    ['/invoices', FiFileText, 'Faturas'],
    ['/receivables', FiDollarSign, 'A receber'],
    ['/cart-card', FiCreditCard, 'Cartões'],
    ['/cart-client', FiUsers, 'Responsáveis'],
    ['/pdf-settings', FiSettings, 'Configuração do PDF']
];

export default function Navbar() {
    const { user, handleLogout } = useNavbar();
    return (
        <aside className="fc-nav">
            <Link className="fc-brand" to="/"><span className="fc-brand-icon"><FiGrid /></span><strong>fatura clara<span>.</span></strong></Link>
            {user ? <>
                <nav aria-label="Menu principal">
                    {navigation.map(([path, Icon, label]) => (
                        <NavLink key={path} to={path} end={path === '/'}><Icon />{label}</NavLink>
                    ))}
                </nav>
                <div className="fc-account">
                    <Link to="/profile" className="fc-account-link">
                        <span>{user.username.trim().slice(0, 1).toUpperCase()}</span><strong>{user.username}</strong>
                    </Link>
                    <button type="button" onClick={handleLogout} aria-label="Sair"><FiLogOut /></button>
                </div>
            </> : <Link className="fc-signin-link" to="/login">Entrar</Link>}
        </aside>
    );
}
