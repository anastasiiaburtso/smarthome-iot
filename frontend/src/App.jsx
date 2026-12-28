import { Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "./components/Layout.jsx";
import { PageLoader } from "./components/ui.jsx";
import { ROLES, homePathFor, useAuth } from "./lib/auth.jsx";
import Access from "./pages/Access.jsx";
import Admin from "./pages/Admin.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import DeviceDetail from "./pages/DeviceDetail.jsx";
import Devices from "./pages/Devices.jsx";
import Energy from "./pages/Energy.jsx";
import Events from "./pages/Events.jsx";
import Landing from "./pages/Landing.jsx";
import Login from "./pages/Login.jsx";
import NewHome from "./pages/NewHome.jsx";
import NotFound from "./pages/NotFound.jsx";
import Register from "./pages/Register.jsx";
import Rooms from "./pages/Rooms.jsx";
import Scenarios from "./pages/Scenarios.jsx";
import Settings from "./pages/Settings.jsx";

// Захищений маршрут: лише для користувачів, що увійшли, і (за потреби) з певною роллю
function RequireAuth({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homePathFor(user)} replace />;
  return children;
}

const HOME_USERS = [ROLES.OWNER, ROLES.FAMILY, ROLES.GUEST];

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route path="/app" element={<RequireAuth roles={HOME_USERS}><AppLayout /></RequireAuth>}>
        <Route index element={<Dashboard />} />
        <Route path="rooms" element={<RequireAuth roles={[ROLES.OWNER]}><Rooms /></RequireAuth>} />
        <Route path="devices" element={<Devices />} />
        <Route path="devices/:deviceId" element={<DeviceDetail />} />
        <Route path="scenarios" element={<RequireAuth roles={[ROLES.OWNER, ROLES.FAMILY]}><Scenarios /></RequireAuth>} />
        <Route path="energy" element={<Energy />} />
        <Route path="events" element={<Events />} />
        <Route path="access" element={<RequireAuth roles={[ROLES.OWNER]}><Access /></RequireAuth>} />
        <Route path="settings" element={<RequireAuth roles={[ROLES.OWNER]}><Settings /></RequireAuth>} />
        <Route path="new-home" element={<RequireAuth roles={[ROLES.OWNER]}><NewHome /></RequireAuth>} />
      </Route>

      <Route path="/admin" element={<RequireAuth roles={[ROLES.ADMIN]}><Admin /></RequireAuth>} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
