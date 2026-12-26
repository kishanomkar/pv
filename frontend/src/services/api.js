const API_URL = import.meta.env.VITE_API_URL;
const GESTURE_SERVICE_URL = "http://127.0.0.1:8001";


const apiRequest = async (endpoint, options = {}) => {
  const token = localStorage.getItem("gesturelink_token");

  const headers = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(
    `${API_URL}${endpoint}`,
    {
      ...options,
      headers,
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Something went wrong"
    );
  }

  return data;
};

const gestureCameraRequest = async (action, workspaceId, sessionId) => {
  const response = await fetch(
    `${GESTURE_SERVICE_URL}/camera/${action}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ workspaceId, sessionId }),
    }
  );

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || `Could not ${action} the camera.`);
  }

  return data;
};

export const startGestureCamera = (workspaceId, sessionId) =>
  gestureCameraRequest("start", workspaceId, sessionId);

export const stopGestureCamera = (workspaceId, sessionId) =>
  gestureCameraRequest("stop", workspaceId, sessionId);


export const registerUser = async (
  name,
  email,
  password
) => {
  return apiRequest("/auth/register", {
    method: "POST",

    body: JSON.stringify({
      name,
      email,
      password,
    }),
  });
};


export const loginUser = async (
  email,
  password
) => {
  return apiRequest("/auth/login", {
    method: "POST",

    body: JSON.stringify({
      email,
      password,
    }),
  });
};


export const getCurrentUser = async () => {
  return apiRequest("/auth/me");
};



// ==========================================
// WORKSPACE APIs
// ==========================================

export const createWorkspace = async (name) => {
  return apiRequest("/workspaces", {
    method: "POST",

    body: JSON.stringify({
      name,
    }),
  });
};


export const joinWorkspace = async (code) => {
  return apiRequest("/workspaces/join", {
    method: "POST",

    body: JSON.stringify({
      code,
    }),
  });
};


export const getWorkspace = async (id) => {
  return apiRequest(`/workspaces/${id}`);
};


export const getMyWorkspaces = async () => {

  const token =
    localStorage.getItem(
      "gesturelink_token"
    );


  const response =
    await fetch(
      "http://localhost:5000/api/workspaces/my",
      {
        method: "GET",

        headers: {
          Authorization:
            `Bearer ${token}`,
        },
      }
    );


  const data =
    await response.json();


  if (!response.ok) {

    throw new Error(
      data.message ||
      "Failed to load workspaces"
    );

  }


  return data;

};

export const leaveWorkspace = async (id) => {
  return apiRequest(
    `/workspaces/${id}/leave`,
    {
      method: "POST",
    }
  );
};


export const uploadFile = async (workspaceId, selectedFile) => {
  const token = localStorage.getItem("gesturelink_token");

  if (!token) {
    throw new Error("Please log in again.");
  }

  const formData = new FormData();
  formData.append("workspaceId", workspaceId);
  formData.append("file", selectedFile);

  const response = await fetch(
    "http://localhost:5000/api/files/upload",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "File upload failed."
    );
  }

  return data;
};



// File Related APIs

export const getWorkspaceFiles = async (workspaceId) => {
  const token = localStorage.getItem("gesturelink_token");

  if (!token) {
    throw new Error("Please log in again.");
  }

  const response = await fetch(
    `http://localhost:5000/api/files/workspace/${workspaceId}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch files.");
  }

  return data.files;
};


export const downloadSharedFile = async (fileId, originalName) => {
  const token = localStorage.getItem("gesturelink_token");

  if (!token) {
    throw new Error("Please log in again.");
  }

  const response = await fetch(
    `http://localhost:5000/api/files/${encodeURIComponent(fileId)}/download`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || "Download failed.");
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = originalName;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

