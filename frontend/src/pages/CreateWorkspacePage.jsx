import { useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  createWorkspace,
} from "../services/api";


const CreateWorkspacePage = () => {

  const navigate = useNavigate();

  const [name, setName] = useState("");

  const [error, setError] = useState("");

  const [loading, setLoading] = useState(false);


  const handleSubmit = async (event) => {

    event.preventDefault();

    setError("");

    setLoading(true);

    try {

      const data =
        await createWorkspace(name);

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
          Create Workspace
        </h1>

        <p>
          Create a workspace and invite
          another device.
        </p>


        {error && (
          <div className="error">
            {error}
          </div>
        )}


        <form onSubmit={handleSubmit}>

          <input
            type="text"
            placeholder="Workspace name"
            value={name}
            onChange={(event) =>
              setName(event.target.value)
            }
            required
          />


          <button
            type="submit"
            disabled={loading}
          >
            {loading
              ? "Creating..."
              : "Create Workspace"}
          </button>

        </form>

      </div>

    </div>
  );
};


export default CreateWorkspacePage;