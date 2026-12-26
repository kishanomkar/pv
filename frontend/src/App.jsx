import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import {
  useAuth,
} from "./context/AuthContext";

import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";

import CreateWorkspacePage
  from "./pages/CreateWorkspacePage";

import JoinWorkspacePage
  from "./pages/JoinWorkspacePage";

import WorkspacePage
  from "./pages/WorkspacePage";

 
const ProtectedRoute = ({
  children,
}) => {

  const {
    user,
    loading,
  } = useAuth();


  if (loading) {
    return <p>Loading...</p>;
  }


  if (!user) {
    return <Navigate to="/login" replace />;
  }


  return children;
};


const App = () => {

  return (
    <BrowserRouter>

      <Routes>

        <Route
          path="/"
          element={
            <Navigate
              to="/dashboard"
              replace
            />
          }
        />


        <Route
          path="/login"
          element={<LoginPage />}
        />


        <Route
          path="/register"
          element={<RegisterPage />}
        />

        <Route
          path="/workspace/create"
          element={
            <ProtectedRoute>
              <CreateWorkspacePage />
            </ProtectedRoute>
          }
        />
        
        
        <Route
          path="/workspace/join"
          element={
            <ProtectedRoute>
              <JoinWorkspacePage />
            </ProtectedRoute>
          }
        />
        
        
        <Route
          path="/workspace/:id"
          element={
            <ProtectedRoute>
              <WorkspacePage />
            </ProtectedRoute>
          }
        />


        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />

      </Routes>

    </BrowserRouter>
  );
};


export default App;