import { useRef, useState } from "react";
import "./App.css";
import Network from "./components/Network";
import { FaArrowUpFromBracket } from "react-icons/fa6";
import { uploadPdf } from "./services/api";

function App() {
  const fileInputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [message, setMessage] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  function validateFile(file) {
    if (!file) {
      return false;
    }

    if (file.type !== "application/pdf") {
      setMessage("Please select a PDF file.");
      return false;
    }

    const maximumSize = 10 * 1024 * 1024;

    if (file.size > maximumSize) {
      setMessage("The PDF must be smaller than 10 MB.");
      return false;
    }

    return true;
  }

  function selectFile(file) {
    if (!validateFile(file)) {
      return;
    }

    setSelectedFile(file);
    setMessage("");
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    selectFile(file);

    event.target.value = "";
  }

  function handleUploadBoxClick() {
    fileInputRef.current?.click();
  }

  function handleDragOver(event) {
    event.preventDefault();
  }

  function handleDrop(event) {
    event.preventDefault();

    const file = event.dataTransfer.files[0];
    selectFile(file);
  }

  function handleUploadBoxKeyDown(event) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      fileInputRef.current?.click();
    }
  }

  async function handleUpload() {
    if (!selectedFile) {
      setMessage("Please choose a PDF first.");
      return;
    }

    try {
      setIsUploading(true);
      setMessage("Uploading PDF...");

      const result = await uploadPdf(selectedFile);

      setMessage(result.message || "PDF uploaded successfully.");
      console.log("Uploaded document:", result.document);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="screen">
      <Network />

      <div className="content">
        <h1>
          Turn any PDF into a
          <span> concept graph</span>
        </h1>

        <p className="subtitle">
          Turn textbooks, notes, and research papers into connected concepts
          for faster learning.
        </p>

        <div
          className={`upload-box ${selectedFile ? "file-selected" : ""}`}
          onClick={handleUploadBoxClick}
          onKeyDown={handleUploadBoxKeyDown}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          role="button"
          tabIndex={0}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            onChange={handleFileChange}
            hidden
          />

          <div className="upload-icon">
            <FaArrowUpFromBracket />
          </div>

          {selectedFile ? (
            <>
              <h2>{selectedFile.name}</h2>

              <p>
                {(selectedFile.size / 1024 / 1024).toFixed(2)} MB · Click to
                choose another PDF
              </p>
            </>
          ) : (
            <>
              <h2>Drop a PDF or click to browse</h2>
              <p>Supports .pdf files up to 10 MB</p>
            </>
          )}
        </div>

        <button
          className="upload-button"
          onClick={handleUpload}
          disabled={!selectedFile || isUploading}
        >
          {isUploading ? "Uploading..." : "Create Concept Graph"}
        </button>

        <p className="upload-message" role="status" aria-live="polite">
          {message}
        </p>
      </div>
    </div>
  );
}

export default App;