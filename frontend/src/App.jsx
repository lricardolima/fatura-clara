import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import PropTypes from 'prop-types';
import Navbar from './components/Navbar';
import Login from './components/Auth/Login';
import Register from './components/Auth/Register';
import ForgotPassword from './components/Auth/ForgotPassword';
import ResetPassword from './components/Auth/ResetPassword';
import NoMatch from './pages/NoMatch';
import Home from './pages/Home';
import { isAccessPath } from './services/Auth/accessPath';
import UserProvider from './services/UserProvider';
import './style/reset.css';
import './style/faturaClara.css';

const Profile = lazy(() => import('./pages/Profile'));
const Directory = lazy(() => import('./pages/Directory'));
const Invoices = lazy(() => import('./pages/Invoices'));
const PdfSettings = lazy(() => import('./pages/PdfSettings'));
const ConsolidatedReceivables = lazy(() => import('./pages/ConsolidatedReceivables'));

const PrivateRoute = ({ children }) => {
    const token = localStorage.getItem('token');
    return token ? children : <Navigate to="/login" />;
};

PrivateRoute.propTypes = {
    children: PropTypes.node.isRequired,
};

function AppRoutes() {
    const { pathname } = useLocation();
    const standalone = isAccessPath(pathname);
    return (
        <div className={standalone ? 'fc-shell fc-shell-standalone' : 'fc-shell'}>
            {!standalone && <>
                <a className="fc-skip-link" href="#conteudo">Ir para o conteúdo</a>
                <Navbar />
            </>}
            <div className="fc-main" id="conteudo" tabIndex={-1}>
                <Suspense fallback={<p className="fc-dashboard" role="status">Carregando…</p>}>
                    <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/login" element={<Login />} />
                        <Route path="/register" element={<Register />} />
                        <Route path="/forgot-password" element={<ForgotPassword />} />
                        <Route path="/reset-password/:token?" element={<ResetPassword />} />
                        <Route path="/invoices/:invoiceId?" element={<PrivateRoute><Invoices /></PrivateRoute>} />
                        <Route path="/receivables" element={<PrivateRoute><ConsolidatedReceivables /></PrivateRoute>} />
                        <Route path="/pdf-settings" element={<PrivateRoute><PdfSettings /></PrivateRoute>} />
                        <Route path="/profile" element={<PrivateRoute><Profile /></PrivateRoute>} />
                        <Route path="/cart-check/*" element={<Navigate to="/invoices" replace />} />
                        <Route path="/cart-card/:mode?/:id?" element={<PrivateRoute><Directory key="cards" kind="cards" /></PrivateRoute>} />
                        <Route path="/cart-client/:mode?/:id?" element={<PrivateRoute><Directory key="clients" kind="clients" /></PrivateRoute>} />
                        <Route path="*" element={<NoMatch />} />
                    </Routes>
                </Suspense>
            </div>
        </div>
    );
}

export default function App() {
    return <UserProvider><Router><AppRoutes /></Router></UserProvider>;
}
