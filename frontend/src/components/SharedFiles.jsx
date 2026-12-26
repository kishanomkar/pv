
import { useEffect, useState } from "react";
import { getWorkspaceFiles } from "../services/api";
import { socket } from "../services/socket";
import { downloadSharedFile } from "../services/api";

const SharedFiles = ({
  workspaceId,
  refreshKey = 0,
  selectedFileId = null,
  onFilesChange,
}) => {
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [eventRefreshKey, setEventRefreshKey] = useState(0);

  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    let active = true;

    const loadFiles = async () => {
      setLoading(true);
      setError("");

      try {
        const data = await getWorkspaceFiles(workspaceId);

        if (active) {
          setFiles(data);
          onFilesChange?.(data);
        }
      } catch (err) {
        if (active) {
          setError(err.message || "Could not load files.");
          onFilesChange?.([]);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadFiles();

    return () => {
      active = false;
    };
  }, [workspaceId, refreshKey, eventRefreshKey, onFilesChange]);

  useEffect(() => {
  const handleFileAvailable = (payload) => {
    if (payload?.workspaceId === workspaceId) {
      setEventRefreshKey((previous) => previous + 1);
    }
  };

  socket.on("file:available", handleFileAvailable);

  return () => {
    socket.off("file:available", handleFileAvailable);
  };
}, [workspaceId]);

  const formatSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <section
      style={{
        marginTop: 30,
        padding: 24,
        maxWidth: 700,
        border: "1px solid #d1d5db",
        borderRadius: 14,
      }}
    >
      <h2>Shared Files ({files.length})</h2>

      {loading && <p>Loading shared files...</p>}

      {!loading && error && (
        <p role="alert" style={{ color: "#b91c1c" }}>
          {error}
        </p>
      )}

      {!loading && !error && files.length === 0 && (
        <p>No shared files yet. Upload a file to get started.</p>
      )}

      {!loading && !error && files.length > 0 && (
        <div>
          {files.map((file) => (
            <article
              key={file.id}
              style={{
                padding: 16,
                marginTop: 12,
                border: selectedFileId === file.id
                  ? "3px solid #2563eb"
                  : "1px solid #e5e7eb",
                borderRadius: 10,
                overflowWrap: "anywhere",
                background: selectedFileId === file.id ? "#eff6ff" : "#ffffff",
              }}
            >
              <h3 style={{ marginTop: 0 }}>
                {file.originalName}
              </h3>

              <p>Size: {formatSize(file.fileSize)}</p>

              <p>Type: {file.fileType || "Unknown"}</p>

              <p>
                Uploaded:{" "}
                {new Date(file.uploadedAt).toLocaleString()}
              </p>

              <p>
                Expires at:{" "}
                {new Date(file.expiresAt).toLocaleString()}
              </p>

              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <a href={file.imageKitUrl} target="_blank" rel="noreferrer">
                  Open file
                </a>

                <button
                  type="button"
                  disabled={downloadingId === file.id}
                  onClick={async () => {
                    setDownloadingId(file.id);
                    setDownloadError("");

                    try {
                      await downloadSharedFile(file.id, file.originalName);
                    } catch (error) {
                      setDownloadError(error?.message || "Download failed.");
                    } finally {
                      setDownloadingId(null);
                    }
                  }}
                >
                  {downloadingId === file.id ? "Downloading..." : "Download file"}
                </button>
              </div>

              {downloadError && (
                <p role="alert" style={{ color: "#b91c1c", marginTop: 8 }}>
                  {downloadError}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
};

export default SharedFiles;
