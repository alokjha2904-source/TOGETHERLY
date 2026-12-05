import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeAmbienceProvider } from './context/ThemeAmbienceContext';
import { RoomProvider } from './context/RoomContext';
import { AppShell } from './components/layout/AppShell';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { WatchRoomPage } from './pages/WatchRoomPage';
import { ChatPage } from './pages/ChatPage';
import { DateNightPage } from './pages/DateNightPage';
import { MemoriesPage } from './pages/MemoriesPage';
import { SettingsPage } from './pages/SettingsPage';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fff7fa] text-rose-700">
        <div className="glass-panel rounded-3xl px-8 py-5 text-sm font-semibold">
          Preparing your private sanctuary...
        </div>
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/auth" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <BrowserRouter>
      <ThemeAmbienceProvider>
        <AuthProvider>
          <RoomProvider>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route
                element={
                  <RequireAuth>
                    <AppShell />
                  </RequireAuth>
                }
              >
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/room" element={<WatchRoomPage initialView="auto" />} />
                <Route path="/room/movie" element={<WatchRoomPage initialView="movie" />} />
                <Route path="/room/youtube" element={<WatchRoomPage initialView="youtube" />} />
                <Route path="/room/online" element={<WatchRoomPage initialView="online" />} />
                <Route path="/room/call" element={<WatchRoomPage initialView="call" />} />
                <Route path="/room/music" element={<WatchRoomPage initialView="music" />} />
                <Route path="/room/games" element={<WatchRoomPage initialView="games" />} />
                <Route path="/chat" element={<ChatPage />} />
                <Route path="/date-night" element={<DateNightPage />} />
                <Route path="/memories" element={<MemoriesPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </RoomProvider>
        </AuthProvider>
      </ThemeAmbienceProvider>
    </BrowserRouter>
  );
}

export default App;
