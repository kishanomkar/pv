import { io } from "socket.io-client";

const SOCKET_URL = "http://localhost:5000";

export const socket = io(SOCKET_URL, {
  autoConnect: false,
  auth: {
    token: null,
  },
});

export const connectSocket = () => {

  const token =
    localStorage.getItem(
      "gesturelink_token"
    );

  if (!token) {

    console.log(
      "⚠️ No authentication token found"
    );

    return;

  }

  socket.auth.token = token;

  if (!socket.connected) {

    socket.connect();

  }

};

export const disconnectSocket = () => {

  if (socket.connected) {

    socket.disconnect();

  }

};