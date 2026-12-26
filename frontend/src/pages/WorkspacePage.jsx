import {
  useEffect,
  useCallback,
  useRef,
  useState,
} from "react";

import {
  useParams,
  useNavigate,
} from "react-router-dom";

import {
  getWorkspace,
  leaveWorkspace,
  startGestureCamera,
  stopGestureCamera,
} from "../services/api";

import {
  socket,
  connectSocket,
} from "../services/socket";

import FileUploader from "../components/FileUploader";

import SharedFiles from "../components/SharedFiles";

import GestureStatus from "../components/GestureStatus";
import { GestureController } from "../utils/gestureController";

const WorkspacePage = () => {

  const { id } = useParams();

  const navigate = useNavigate();


  // --------------------------------
  // State
  // --------------------------------

  const [workspace, setWorkspace] =
    useState(null);

  const [error, setError] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [onlineUsers, setOnlineUsers] =
    useState([]);

  const [filesRefreshKey, setFilesRefreshKey] = useState(0);
  const [gestureModeEnabled, setGestureModeEnabled] = useState(false);
  const [selectedFileId, setSelectedFileId] = useState(null);
  const [selectedFileName, setSelectedFileName] = useState("");
  const [gestureStatus, setGestureStatus] = useState("Gesture mode is inactive.");
  const [gestureServiceState, setGestureServiceState] = useState("connecting");
  const [gestureServiceError, setGestureServiceError] = useState("");
  const gestureControllerRef = useRef(new GestureController());
  const selectedFileIdRef = useRef(null);
  const fileIdsRef = useRef([]);
  const filesByIdRef = useRef(new Map());

  // --------------------------------
  // Load Workspace
  // --------------------------------

  useEffect(() => {

    const loadWorkspace = async () => {

      try {

        const data =
          await getWorkspace(id);

        setWorkspace(
          data.workspace
        );

      } catch (error) {

        setError(
          error.message
        );

      } finally {

        setLoading(false);

      }

    };


    loadWorkspace();

  }, [id]);


  const handleFilesChange = useCallback((files) => {
    const availableFiles = Array.isArray(files) ? files : [];
    const fileIds = availableFiles.map((file) => file.id);
    const filesById = new Map(
      availableFiles.map((file) => [file.id, file])
    );

    fileIdsRef.current = fileIds;
    filesByIdRef.current = filesById;

    if (
      selectedFileIdRef.current &&
      !fileIds.includes(selectedFileIdRef.current)
    ) {
      selectedFileIdRef.current = null;
      setSelectedFileId(null);
      setSelectedFileName("");
      gestureControllerRef.current.setSelectedFile(null);
    }
  }, []);


  const handleGestureChange = useCallback((gesture) => {
    const action = gestureControllerRef.current.observe(
      gesture,
      Date.now(),
      { fileIds: fileIdsRef.current }
    );

    if (!action) {
      return;
    }

    if (action.type === "mode") {
      setGestureModeEnabled(action.modeEnabled);
      setGestureStatus(action.message);
      return;
    }

    if (action.type === "select") {
      selectedFileIdRef.current = action.fileId;
      setSelectedFileId(action.fileId);
      setSelectedFileName(
        filesByIdRef.current.get(action.fileId)?.originalName || ""
      );
      setGestureStatus(action.message);
      return;
    }

    if (action.type === "share") {
      const file = filesByIdRef.current.get(action.fileId);

      if (!file) {
        setGestureStatus("The selected file is no longer available.");
        selectedFileIdRef.current = null;
        setSelectedFileId(null);
        gestureControllerRef.current.setSelectedFile(null);
        return;
      }

      socket.emit(
        "gesture:file-share",
        {
          workspaceId: id,
          fileId: action.fileId,
        },
        (response) => {
          if (response?.success) {
            setGestureStatus(
              `Shared "${file.originalName}" with the workspace.`
            );
          } else {
            setGestureStatus(
              response?.message || "Gesture sharing failed."
            );
          }
        }
      );
      return;
    }

    setGestureStatus(action.message);
  }, [id]);


  const handleGestureServiceState = useCallback((status, serviceError) => {
    setGestureServiceState(status);
    setGestureServiceError(serviceError || "");

    if (status !== "connected") {
      gestureControllerRef.current.setModeEnabled(false);
      setGestureModeEnabled(false);
      setGestureStatus(
        serviceError || "Waiting for the camera service to become ready."
      );
    }
  }, []);


  useEffect(() => {
    if (!workspace || !id) {
      return undefined;
    }

    const desktopBridge = typeof window === "undefined"
      ? null
      : window.gestureLink;
    if (!desktopBridge?.isDesktop) {
      return undefined;
    }

    const sessionId = crypto.randomUUID();
    let cancelled = false;
    let cameraSessionStarted = false;

    const startPromise = startGestureCamera(id, sessionId)
      .then(() => {
        cameraSessionStarted = true;
      })
      .catch((startError) => {
        if (!cancelled) {
          handleGestureServiceState("offline", startError.message);
        }
      });

    return () => {
      cancelled = true;
      startPromise.then(() => {
        if (cameraSessionStarted) {
          return stopGestureCamera(id, sessionId).catch((stopError) => {
            console.error("Could not stop the workspace camera:", stopError);
          });
        }
        return undefined;
      });
    };
  }, [handleGestureServiceState, id, workspace]);


  const toggleGestureMode = () => {
    const nextMode = !gestureModeEnabled;
    gestureControllerRef.current.setModeEnabled(nextMode);
    setGestureModeEnabled(nextMode);
    setGestureStatus(
      nextMode
        ? "Gesture mode activated."
        : "Gesture mode deactivated."
    );
  };


  // --------------------------------
  // Socket.IO Workspace Room
  // --------------------------------

  useEffect(() => {

    connectSocket();


    // -------------------------------
    // Socket Connected
    // -------------------------------

    const handleConnect = () => {

      console.log(
        "🟢 Socket connected:",
        socket.id
      );


      console.log(
        "🏠 Joining workspace:",
        id
      );


      socket.emit(
        "workspace:join",
        {
          workspaceId: id,
        }
      );

    };


    // -------------------------------
    // Workspace Joined
    // -------------------------------

    const handleWorkspaceJoined = (
      data
    ) => {

      console.log(
        "🏠 Joined workspace room:",
        data
      );

    };
    // -------------------------------
    // Workspace Left
    // -------------------------------


    const handleWorkspaceLeft = (data) => {

      console.log(
        "👋 Left workspace room:",
        data.workspaceId
      );
    
    };


    // -------------------------------
    // User Joined
    // -------------------------------

    const handleUserJoined = (
      data
    ) => {

      console.log(
        "👤 User joined workspace:",
        data.userId
      );

    };

    const handleWorkspacePresence = (data) => {

      console.log(
        "👥 Workspace presence:",
        data.onlineUserIds
      );
    
      setOnlineUsers(
        data.onlineUserIds
      );
    
    };


    // -------------------------------
    // User Online
    // -------------------------------

    const handleUserOnline = (data) => {

      console.log(
        "🟢 User online:",
        data.userId
      );
    
      setOnlineUsers(
        (currentUsers) => {
        
          const userId =
            data.userId.toString();
        
          if (
            currentUsers.includes(userId)
          ) {
            return currentUsers;
          }
        
          return [
            ...currentUsers,
            userId,
          ];
        
        }
      );
    
    };


    // -------------------------------
    // User Offline
    // -------------------------------

    const handleUserOffline = (data) => {

      console.log(
        "⚪ User offline:",
        data.userId
      );
    
      const offlineUserId =
        data.userId.toString();
    
      setOnlineUsers(
        (currentUsers) =>
          currentUsers.filter(
            (userId) =>
              userId !== offlineUserId
          )
      );
    
    };


    // -------------------------------
    // Workspace Error
    // -------------------------------

    const handleWorkspaceError = (
      data
    ) => {

      console.error(
        "❌ Workspace socket error:",
        data.message
      );


      setError(
        data.message
      );

    };


    const handleFileShared = (data) => {
      setGestureStatus(
        `${data.fileName} was shared from gesture mode.`
      );
    };


    // -------------------------------
    // Register Listeners
    // -------------------------------

    socket.on(
      "connect",
      handleConnect
    );

    socket.on(
      "workspace:joined",
      handleWorkspaceJoined
    );

    socket.on(
      "user:joined",
      handleUserJoined
    );

    socket.on(
      "workspace:presence",
      handleWorkspacePresence
    );



    socket.on(
      "user:online",
      handleUserOnline
    );

    socket.on(
      "workspace:left",
      handleWorkspaceLeft
    );

    socket.on(
      "user:offline",
      handleUserOffline
    );

    socket.on(
      "workspace:error",
      handleWorkspaceError
    );
    socket.on(
      "file:shared",
      handleFileShared
    );


    // -------------------------------
    // Socket Already Connected
    // -------------------------------

    if (socket.connected) {

      handleConnect();

    }


    // -------------------------------
    // Cleanup
    // -------------------------------

    return () => {

      socket.off(
        "connect",
        handleConnect
      );

      socket.off(
        "workspace:joined",
        handleWorkspaceJoined
      );

      socket.off(
        "user:joined",
        handleUserJoined
      );

      socket.off(
        "workspace:presence",
        handleWorkspacePresence
      );

      socket.off(
        "user:online",
        handleUserOnline
      );

      socket.off(
        "workspace:left",
        handleWorkspaceLeft
      );

      socket.off(
        "user:offline",
        handleUserOffline
      );

      socket.off(
        "workspace:error",
        handleWorkspaceError
      );
      socket.off(
        "file:shared",
        handleFileShared
      );

    };

  }, [id]);


  // --------------------------------
  // Leave Workspace
  // --------------------------------

const handleLeave = async () => {

  const confirmed =
    window.confirm(
      "Are you sure you want to leave this workspace?"
    );

  if (!confirmed) {
    return;
  }


  try {

    // First remove membership from MongoDB
    await leaveWorkspace(id);


    // Only after successful API response,
    // leave the Socket.IO room
    socket.emit(
      "workspace:leave",
      {
        workspaceId: id,
      }
    );


    // Go back to dashboard
    navigate("/dashboard");

  } catch (error) {

    setError(
      error.message
    );

  }

};


  // --------------------------------
  // Loading
  // --------------------------------

  if (loading) {

    return (
      <p>
        Loading workspace...
      </p>
    );

  }


  // --------------------------------
  // Error
  // --------------------------------

  if (error) {

    return (
      <p>
        {error}
      </p>
    );

  }


  // --------------------------------
  // Workspace Not Found
  // --------------------------------

  if (!workspace) {

    return (
      <p>
        Workspace not found.
      </p>
    );

  }


  // --------------------------------
  // UI
  // --------------------------------

  return (

    <div
      style={{
        padding: "40px",
      }}
    >

      {/* Workspace Name */}

      <h1>
        {workspace.name}
      </h1>


      {/* Workspace ID */}

      <p>
        Workspace ID: {workspace._id}
      </p>


      {/* --------------------------------
          Connection Code
      -------------------------------- */}

      <div
        style={{
          marginTop: "30px",
          padding: "25px",
          background: "#f0f4ff",
          borderRadius: "12px",
          maxWidth: "400px",
        }}
      >

        <p>
          Connection Code
        </p>


        <h1
          style={{
            letterSpacing: "8px",
          }}
        >
          {workspace.code}
        </h1>


        <button
          onClick={() =>
            navigator.clipboard.writeText(
              workspace.code
            )
          }
        >
          Copy Code
        </button>

      </div>


      {/* --------------------------------
          Members
      -------------------------------- */}

      <h2>
        Members
      </h2>


      {workspace.members.map(
        (member) => {

          const isOnline =
            onlineUsers.includes(
              member._id
            );


          return (

            <div
              key={member._id}
              style={{
                padding: "12px",
                marginBottom: "8px",
                background: "#f5f5f5",
                borderRadius: "8px",

                display: "flex",

                justifyContent:
                  "space-between",

                alignItems:
                  "center",
              }}
            >

              {/* Member Name */}

              <span>
                👤 {member.name}
              </span>


              {/* Online Status */}

              <span>

                {isOnline
                  ? "🟢 Online"
                  : "⚪ Offline"}

              </span>

            </div>

          );

        }
      )}


      <FileUploader
        workspaceId={id}
        onUploadSuccess={() => {
          setFilesRefreshKey((previous) => previous + 1);
        }}
      />
      
      <SharedFiles
        workspaceId={id}
        refreshKey={filesRefreshKey}
        selectedFileId={selectedFileId}
        onFilesChange={handleFilesChange}
      />

      
      <GestureStatus
        onGestureChange={handleGestureChange}
        onServiceStateChange={handleGestureServiceState}
      />

      <section
        style={{
          marginTop: 20,
          padding: 20,
          maxWidth: 560,
          border: "1px solid #d1d5db",
          borderRadius: 12,
          background: gestureModeEnabled ? "#eff6ff" : "#ffffff",
        }}
      >
        <h3>Gesture File Controls</h3>

        <p>
          Mode:{" "}
          <strong>
            {gestureModeEnabled ? "ACTIVE" : "INACTIVE"}
          </strong>
        </p>

        <p>
          Camera:{" "}
          <strong>
            {gestureServiceState === "connected"
              ? "Connected"
              : gestureServiceState === "offline"
                ? "Offline"
                : gestureServiceState === "error"
                  ? "Error"
                  : "Connecting"}
          </strong>
        </p>
        {gestureServiceError && (
            <p role="alert" style={{ color: "#b91c1c" }}>
              {gestureServiceError}
            </p>
        )}

        <p>
          Selected file:{" "}
          <strong>
            {selectedFileName || "None"}
          </strong>
        </p>

        <p role="status" aria-live="polite">
          {gestureStatus}
        </p>

        <button
          type="button"
          onClick={toggleGestureMode}
          style={{
            padding: "10px 18px",
            border: "none",
            borderRadius: 8,
            background: gestureModeEnabled ? "#b91c1c" : "#2563eb",
            color: "#ffffff",
            cursor: "pointer",
          }}
        >
          {gestureModeEnabled
            ? "Deactivate Gesture Mode"
            : "Activate Gesture Mode"}
        </button>
      </section>




      {/* --------------------------------
          Online Users Debug Information
      -------------------------------- */}

      <div
        style={{
          marginTop: "20px",
          padding: "15px",
          background: "#fafafa",
          borderRadius: "8px",
          maxWidth: "500px",
        }}
      >

        <p>
          <strong>
            Online Users:
          </strong>
        </p>


        {onlineUsers.length === 0 ? (

          <p>
            No other users online.
          </p>

        ) : (

          onlineUsers.map(
            (userId) => (

              <p key={userId}>
                🟢 {userId}
              </p>

            )
          )

        )}

      </div>


      {/* --------------------------------
          Leave Workspace
      -------------------------------- */}

      <button
        onClick={handleLeave}
        style={{
          marginTop: "20px",
        }}
      >
        Leave Workspace
      </button>

    </div>

  );

};


export default WorkspacePage;