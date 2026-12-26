import { io } from "socket.io-client";
import { API_BASE_URL } from "./api";

const SOCKET_URL = new URL(API_BASE_URL).origin;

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