
import { useRef, useState } from "react";
import { uploadFile } from "../services/api";

const FileUploader = ({ workspaceId, onUploadSuccess }) => {
  const inputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState({
    type: "",
    message: "",
  });
  const [uploadedFile, setUploadedFile] = useState(null);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0] || null;

    setSelectedFile(file);
    setUploadedFile(null);
    setStatus({
      type: "",
      message: file ? `Selected: ${file.name}` : "",
    });
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setStatus({
        type: "error",
        message: "Please select a file first.",
      });
      return;
    }

    setUploading(true);
    setUploadedFile(null);
    setStatus({
      type: "loading",
      message: `Uploading ${selectedFile.name}...`,
    });

    console.log("GestureLink: starting upload", {
      workspaceId,
      fileName: selectedFile.name,
      size: selectedFile.size,
    });

    try {
      const data = await uploadFile(workspaceId, selectedFile);

      console.log("GestureLink: upload response", data);

      if (!data?.file) {
        throw new Error(
          data?.message || "Upload response did not contain file details."
        );
      }

      setUploadedFile(data.file);
      onUploadSuccess?.(data.file);
      setSelectedFile(null);

      if (inputRef.current) {
        inputRef.current.value = "";
      }

      setStatus({
        type: "success",
        message: `Upload successful! ${data.file.originalName} is uploaded.`,
      });
    } catch (error) {
      console.error("GestureLink upload failed:", error);

      setStatus({
        type: "error",
        message: error.message || "Upload failed. Please try again.",
      });
    } finally {
      setUploading(false);
    }
  };

  const formatSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const statusColors = {
    loading: "#1d4ed8",
    success: "#166534",
    error: "#b91c1c",
    "": "#374151",
  };

  return (
    <section
      style={{
        marginTop: 30,
        padding: 24,
        maxWidth: 560,
        border: "1px solid #d1d5db",
        borderRadius: 14,
        color: "inherit",
      }}
    >
      <h2>Share a File</h2>

      <p>
        Maximum file size: 50 MB. Automatic deletion after one hour
        has not been implemented yet.
      </p>

      <input
        ref={inputRef}
        type="file"
        onChange={handleFileChange}
        disabled={uploading}
      />

      {selectedFile && (
        <div style={{ marginTop: 12 }}>
          <p><strong>File:</strong> {selectedFile.name}</p>
          <p><strong>Size:</strong> {formatSize(selectedFile.size)}</p>
          <p><strong>Type:</strong> {selectedFile.type || "Unknown"}</p>
        </div>
      )}

      <button
        type="button"
        onClick={handleUpload}
        disabled={!selectedFile || uploading}
        style={{
          marginTop: 16,
          padding: "10px 18px",
          border: "none",
          borderRadius: 8,
          background: uploading ? "#9ca3af" : "#2563eb",
          color: "#ffffff",
          cursor: uploading ? "wait" : "pointer",
        }}
      >
        {uploading ? "Uploading..." : "Upload File"}
      </button>

      {/* Always reserve space for the status message */}
      <div
        role="status"
        aria-live="polite"
        style={{
          display: "block",
          marginTop: 18,
          padding: "12px",
          minHeight: 24,
          borderRadius: 8,
          background: status.type === "success"
            ? "#dcfce7"
            : status.type === "error"
              ? "#fee2e2"
              : status.type === "loading"
                ? "#dbeafe"
                : "#f3f4f6",
          color: statusColors[status.type] || "#374151",
          overflowWrap: "anywhere",
        }}
      >
        {status.message || "Choose a file to begin."}
      </div>

      {uploadedFile && (
        <div style={{ marginTop: 16, overflowWrap: "anywhere" }}>
          <h3>Uploaded File Details</h3>
          <p><strong>Name:</strong> {uploadedFile.originalName}</p>
          <p>
            <strong>Expiry timestamp:</strong>{" "}
            {new Date(uploadedFile.expiresAt).toLocaleString()}
          </p>
          <a
            href={uploadedFile.imageKitUrl}
            target="_blank"
            rel="noreferrer"
          >
            Open uploaded file
          </a>
        </div>
      )}
    </section>
  );
};

export default FileUploader;
