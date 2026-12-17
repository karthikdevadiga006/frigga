import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.jsx';
import { ResponderProvider } from './context/ResponderContext.jsx';
import { ConsolePage } from './pages/ConsolePage.jsx';
import { IncidentDetailPage } from './pages/IncidentDetailPage.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { ServicesPage } from './pages/ServicesPage.jsx';
import { StatusPage } from './pages/StatusPage.jsx';

export default function App() {
  return (
    <ResponderProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/console" element={<ConsolePage />} />
            <Route path="/incidents/:id" element={<IncidentDetailPage />} />
            <Route path="/services" element={<ServicesPage />} />
            <Route path="/status" element={<StatusPage />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </ResponderProvider>
  );
}
