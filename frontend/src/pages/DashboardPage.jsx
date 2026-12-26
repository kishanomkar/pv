import { Link } from "react-router-dom";
import { useEffect, useState} from "react";

import {
  socket,
  connectSocket,
} from "../services/socket";

import { useAuth } from "../context/AuthContext";

import {
  getMyWorkspaces,
} from "../services/api";


const DashboardPage = () => {

  const {
    user,
    logout,
  } = useAuth();

  const [workspaces, setWorkspaces] =
  useState([]);

    const [workspaceLoading, setWorkspaceLoading] =
      useState(true);


  useEffect(() => {

  const loadWorkspaces = async () => {

    try {

      const data =
        await getMyWorkspaces();

      setWorkspaces(
        data.workspaces
      );

    } catch (error) {

      console.error(
        "Failed to load workspaces:",
        error
      );

    } finally {

      setWorkspaceLoading(false);

    }

  };


  loadWorkspaces();

}, []);


  // --------------------------------
  // Socket.IO Connection
  // --------------------------------

  useEffect(() => {

    connectSocket();


    const handleConnect = () => {

      console.log(
        "🟢 Socket connected:",
        socket.id
      );

    };


    const handleDisconnect = () => {

      console.log(
        "🔴 Disconnected from Socket.IO"
      );

    };


    socket.on(
      "connect",
      handleConnect
    );

    socket.on(
      "disconnect",
      handleDisconnect
    );


    return () => {

      socket.off(
        "connect",
        handleConnect
      );

      socket.off(
        "disconnect",
        handleDisconnect
      );

    };

  }, []);


  // --------------------------------
  // UI
  // --------------------------------

  return (

    <div
      style={{
        padding: "40px",
      }}
    >

      <h1>
        GestureLink
      </h1>


      <h2>
        Welcome, {user?.name} 👋
      </h2>


      <p>
        {user?.email}
      </p>

      <div
  style={{
    display: "flex",
    gap: "20px",
    marginTop: "25px",
    marginBottom: "30px",
  }}
>

  <div
    style={{
      padding: "20px",
      background: "#f0f4ff",
      borderRadius: "12px",
      minWidth: "180px",
    }}
  >

    <h2>
      {workspaces.length}
    </h2>

    <p>
      My Workspaces
    </p>

  </div>


  <div
    style={{
      padding: "20px",
      background: "#f0fff4",
      borderRadius: "12px",
      minWidth: "180px",
    }}
  >

    <h2>
      {
        workspaces.filter(
          (workspace) =>
            workspace.isOwner
        ).length
      }
    </h2>

    <p>
      Owned by Me
    </p>

  </div>

</div>


      <div
        style={{
          display: "flex",
          gap: "15px",
          marginTop: "30px",
        }}
      >

        <Link to="/workspace/create">

          <button>
            + Create Workspace
          </button>

        </Link>


        <Link to="/workspace/join">

          <button>
            Join Workspace
          </button>

        </Link>

      </div>


      <br />

      <h2
  style={{
    marginTop: "40px",
  }}
>
  My Workspaces
</h2>


{workspaceLoading ? (

  <p>
    Loading workspaces...
  </p>

) : workspaces.length === 0 ? (

  <p>
    You haven't joined any workspace yet.
  </p>

) : (

  <div
    style={{
      display: "grid",
      gap: "15px",
      marginTop: "15px",
      maxWidth: "700px",
    }}
  >

    {workspaces.map(
      (workspace) => (

        <div
          key={workspace.id}
          style={{
            padding: "20px",
            background: "#f5f5f5",
            borderRadius: "12px",
          }}
        >

          <h3>
            {workspace.name}
          </h3>


          <p>
            Code:{" "}
            <strong>
              {workspace.code}
            </strong>
          </p>


          <p>
            👥{" "}
            {workspace.memberCount}
            {" "}
            Members
          </p>


          <p>

            {workspace.isOwner
              ? "👑 Owner"
              : "👤 Member"}

          </p>


          <Link
            to={`/workspace/${workspace.id}`}
          >

            <button>
              Open Workspace
            </button>

          </Link>

        </div>

      )
    )}

  </div>

)}

<br />

      <button onClick={logout}>
        Logout
      </button>

    </div>

  );

};


export default DashboardPage;
