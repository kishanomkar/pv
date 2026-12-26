import { useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  joinWorkspace,
} from "../services/api";


const JoinWorkspacePage = () => {

  const navigate = useNavigate();

  const [code, setCode] = useState("");

  const [error, setError] = useState("");

  const [loading, setLoading] = useState(false);


  const handleSubmit = async (event) => {

    event.preventDefault();

    setError("");

    setLoading(true);

    try {

      const data =
        await joinWorkspace(code);

      navigate(
        `/workspace/${data.workspace.id}`
      );

    } catch (error) {

      setError(error.message);

    } finally {

      setLoading(false);

    }
  };


  return (
    <div className="auth-page">

      <div className="auth-card">

        <h1>
          Join Workspace
        </h1>

        <p>
          Enter the 6-character connection
          code.
        </p>


        {error && (
          <div className="error">
            {error}
          </div>
        )}


        <form onSubmit={handleSubmit}>

          <input
            type="text"
            placeholder="G7K2PX"
            value={code}
            onChange={(event) =>
              setCode(
                event.target.value
                  .toUpperCase()
                  .replace(/[^A-Z0-9]/g, "")
                  .slice(0, 6)
              )
            }
            maxLength={6}
            required
          />


          <button
            type="submit"
            disabled={
              loading ||
              code.length !== 6
            }
          >
            {loading
              ? "Joining..."
              : "Join Workspace"} 
          </button>

        </form>

      </div>

    </div>
  );
};


export default JoinWorkspacePage;