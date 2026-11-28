import { useState } from 'react';
import { BrowserRouter, Route, Routes, Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { NoticeContext } from './app/Notice';
import { DerivProvider } from './app/DerivContext';
import { WorkspaceLayout } from './app/WorkspaceLayout';
import { DashboardPage, MarketsPage, TradingPage, PortfolioPage, AITradingPage, WalletPage, ActivityPage, SettingsPage, AdminPage } from './pages/WorkspacePages';
import { HomePage, InfoPage, SignInPage } from './pages/PublicPages';
import { DerivCallbackPage, DerivConnectPage } from './pages/DerivPages';

function NotFound() { return <div className="not-found"><b>404</b><h1>That page isn’t on this chart.</h1><Link to="/dashboard">Return to workspace</Link></div>; }
function App() {
  const [toast, setToast] = useState('');
  const showToast = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3800); };
  return <NoticeContext.Provider value={showToast}><BrowserRouter><DerivProvider><Routes>
    <Route path="/" element={<HomePage />} /><Route path="/sign-in" element={<SignInPage />} /><Route path="/deriv/callback" element={<DerivCallbackPage />} />
    <Route path="/terms" element={<InfoPage kind="terms" />} /><Route path="/privacy" element={<InfoPage kind="privacy" />} /><Route path="/fees" element={<InfoPage kind="fees" />} /><Route path="/faq" element={<InfoPage kind="faq" />} /><Route path="/contact" element={<InfoPage kind="contact" />} />
    <Route element={<WorkspaceLayout />}>
      <Route path="/dashboard" element={<DashboardPage />} /><Route path="/markets" element={<MarketsPage />} /><Route path="/trade/:symbol" element={<TradingPage />} /><Route path="/portfolio" element={<PortfolioPage />} /><Route path="/ai-trading" element={<AITradingPage />} /><Route path="/wallet" element={<WalletPage />} /><Route path="/activity" element={<ActivityPage />} /><Route path="/settings" element={<SettingsPage />} /><Route path="/admin" element={<AdminPage />} /><Route path="/connect-deriv" element={<DerivConnectPage />} />
    </Route>
    <Route path="*" element={<NotFound />} />
  </Routes></DerivProvider></BrowserRouter>{toast && <div className="toast"><span><Check size={15} /></span>{toast}</div>}</NoticeContext.Provider>;
}
export default App;
