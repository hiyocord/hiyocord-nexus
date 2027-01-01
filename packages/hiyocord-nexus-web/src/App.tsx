import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';
import { Login } from './routes/Login';
import { Callback } from './routes/Callback';
import { Home } from './routes/Home';
import { Manifests } from './routes/Manifests';
import { AddService } from './routes/AddService';
import { ManifestDetail } from './routes/ManifestDetail';
import { Updater } from './routes/Updater';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/callback" element={<Callback />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Home />} />
            <Route path="manifests" element={<Manifests />} />
            <Route path="services/new" element={<AddService />} />
            <Route path="manifests/:id" element={<ManifestDetail />} />
            <Route path="updater" element={<Updater />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
