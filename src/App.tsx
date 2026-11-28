import { useState } from 'react';
import { BrowserRouter, Route, Routes, Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { NoticeContext } from './app/Notice';
import { DerivProvider } from './app/DerivContext';
import { WorkspaceLayout } from './app/WorkspaceLayout';
import { HomePage, InfoPage } from './pages/PublicPages';
import { SignInPage } from './pages/SignInPage';
import { DerivCallbackPage, DerivConnectPage } from './pages/DerivPages';
import { LiveActivityPage, LiveAIPage, LiveCashierPage, LiveDashboardPage, LiveMarketsPage, LivePortfolioPage, LiveSettingsPage, LiveTradingPage } from './pages/LiveTradingPages';
import { AdminPortalPage } from './pages/AdminPortalPage';

function NotFound() { return <div className="not-found"><b>404</b><h1>That page isn’t on this chart.</h1><Link to="/dashboard">Return to workspace</Link></div>; }
function App() {
  const [toast, setToast] = useState('');
  const showToast = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3800); };
  return <NoticeContext.Provider value={showToast}><BrowserRouter><DerivProvider><Routes>
    <Route path="/" element={<HomePage />} /><Route path="/sign-in" element={<SignInPage />} /><Route path="/sign-up" element={<SignInPage />} /><Route path="/deriv/callback" element={<DerivCallbackPage />} />
    <Route path="/terms" element={<InfoPage kind="terms" />} /><Route path="/privacy" element={<InfoPage kind="privacy" />} /><Route path="/fees" element={<InfoPage kind="fees" />} /><Route path="/faq" element={<InfoPage kind="faq" />} /><Route path="/contact" element={<InfoPage kind="contact" />} />
    <Route element={<WorkspaceLayout />}>
      <Route path="/dashboard" element={<LiveDashboardPage />} /><Route path="/markets" element={<LiveMarketsPage />} /><Route path="/trade/:symbol" element={<LiveTradingPage />} /><Route path="/portfolio" element={<LivePortfolioPage />} /><Route path="/ai-trading" element={<LiveAIPage />} /><Route path="/wallet" element={<LiveCashierPage />} /><Route path="/activity" element={<LiveActivityPage />} /><Route path="/settings" element={<LiveSettingsPage />} /><Route path="/connect-deriv" element={<DerivConnectPage />} /><Route path="/admin" element={<AdminPortalPage />} />
    </Route>
    <Route path="*" element={<NotFound />} />
  </Routes></DerivProvider></BrowserRouter>{toast && <div className="toast"><span><Check size={15} /></span>{toast}</div>}</NoticeContext.Provider>;
}
export default App;
