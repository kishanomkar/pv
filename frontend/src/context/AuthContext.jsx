import {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";

import {
  registerUser,
  loginUser,
  getCurrentUser,
} from "../services/api";


const AuthContext = createContext();


export const AuthProvider = ({ children }) => {

  const [user, setUser] = useState(null);

  const [loading, setLoading] = useState(
    () => Boolean(localStorage.getItem("gesturelink_token"))
  );


  // ==============================
  // CHECK LOGIN ON PAGE LOAD
  // ==============================

  useEffect(() => {

    const token = localStorage.getItem(
      "gesturelink_token"
    );

    if (!token) return;

    getCurrentUser()
      .then((data) => {
        setUser(data.user);
      })
      .catch(() => {
        localStorage.removeItem(
          "gesturelink_token"
        );

        setUser(null);
      })
      .finally(() => {
        setLoading(false);
      });

  }, []);


  // ==============================
  // REGISTER
  // ==============================

  const register = async (
    name,
    email,
    password
  ) => {

    const data = await registerUser(
      name,
      email,
      password
    );

    localStorage.setItem(
      "gesturelink_token",
      data.token
    );

    setUser(data.user);

    return data;
  };


  // ==============================
  // LOGIN
  // ==============================

  const login = async (
    email,
    password
  ) => {

    const data = await loginUser(
      email,
      password
    );

    localStorage.setItem(
      "gesturelink_token",
      data.token
    );

    setUser(data.user);

    return data;
  };


  // ==============================
  // LOGOUT
  // ==============================

  const logout = () => {

    localStorage.removeItem(
      "gesturelink_token"
    );

    setUser(null);
  };


  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        register,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};


// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  return useContext(AuthContext);
};