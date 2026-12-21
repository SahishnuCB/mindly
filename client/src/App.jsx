import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import LandingPage from "./pages/LandingPage";
import AuthPage from "./pages/AuthPage";
import PdfUpload from "./PdfUpload";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />

        <Route
          path="/login"
          element={<AuthPage key="login" initialMode="login" />}
        />

        <Route
          path="/signup"
          element={<AuthPage key="signup" initialMode="signup" />}
        />

        {import.meta.env.DEV && (
          <Route path="/pdf-upload" element={<PdfUpload />} />
        )}

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;