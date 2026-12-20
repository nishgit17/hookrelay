import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ProtectedRoute, PublicOnlyRoute } from "./components/RouteGuards";
import { AppLayout } from "./components/AppLayout";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { PlaceholderPage } from "./pages/PlaceholderPage";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public Auth Routes */}
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          {/* Protected Dashboard Routes */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route
                path="/"
                element={
                  <PlaceholderPage
                    title="Overview"
                    description="Delivery KPIs, latency metrics, and endpoint health."
                    milestone="Scheduled for Day 11"
                  />
                }
              />
              <Route
                path="/endpoints"
                element={
                  <PlaceholderPage
                    title="Endpoints"
                    description="Create ingest URLs, rotate HMAC secrets, and toggle pause/resume."
                    milestone="Scheduled for Day 12"
                  />
                }
              />
              <Route
                path="/events"
                element={
                  <PlaceholderPage
                    title="Events"
                    description="Filter webhook traffic, inspect payloads, and trace delivery attempts."
                    milestone="Scheduled for Day 13"
                  />
                }
              />
              <Route
                path="/dlq"
                element={
                  <PlaceholderPage
                    title="Dead Letter Queue"
                    description="Inspect permanently failed deliveries and trigger single or bulk replays."
                    milestone="Scheduled for Day 13"
                  />
                }
              />
            </Route>
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}