import { useRef, useState } from "react";
import "./App.css";
import Network from "./components/Network";
import { FaArrowUpFromBracket } from "react-icons/fa6";
import { uploadPdf } from "./services/api";
import Graph from "./components/graph";

function App() {
  const fileInputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [message, setMessage] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [extraction, setExtraction] = useState(null);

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
    setExtraction(null);
    setMessage("");
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];

    selectFile(file);

    event.target.value = "";
  }

  function handleUploadBoxClick() {
    if (isUploading) {
      return;
    }

    fileInputRef.current?.click();
  }

  function handleDragOver(event) {
    event.preventDefault();
  }

  function handleDrop(event) {
    event.preventDefault();

    if (isUploading) {
      return;
    }

    const file = event.dataTransfer.files?.[0];

    selectFile(file);
  }

  function handleUploadBoxKeyDown(event) {
    if (isUploading) {
      return;
    }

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
      setExtraction(null);
      setMessage("Uploading and processing PDF...");

      const result = await uploadPdf(selectedFile);

      if (!result.extraction) {
        throw new Error("The server did not return extraction data.");
      }

      setExtraction(result.extraction);

      setMessage(
        result.message ||
          "PDF uploaded and processed successfully.",
      );

      console.log("Uploaded document:", result.document);
      console.log(
        "Processed text:",
        result.extraction.processedText,
      );
      console.log(
        "Extracted concepts:",
        result.extraction.concepts,
      );
    } catch (error) {
      setExtraction(null);

      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while uploading the PDF.",
      );
    } finally {
      setIsUploading(false);
    }
  }



  const concepts = extraction?.concepts ?? [];

  return (
    <div className="screen">
      <Network />

      <main className="content">
        <h1>
          Turn any PDF into a
          <span> concept graph</span>
        </h1>

        <p className="subtitle">
          Turn textbooks, notes, and research papers into connected concepts
          for faster learning.
        </p>

        <div
          className={`upload-box ${
            selectedFile ? "file-selected" : ""
          } ${isUploading ? "uploading" : ""}`}
          onClick={handleUploadBoxClick}
          onKeyDown={handleUploadBoxKeyDown}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          role="button"
          tabIndex={0}
          aria-label="Choose a PDF file"
          aria-disabled={isUploading}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            onChange={handleFileChange}
            disabled={isUploading}
            hidden
          />

          <div className="upload-icon">
            <FaArrowUpFromBracket />
          </div>

          {selectedFile ? (
            <>
              <h2>{selectedFile.name}</h2>

              <p>
                {(selectedFile.size / 1024 / 1024).toFixed(2)} MB ┬╖ Click to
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
          type="button"
          onClick={handleUpload}
          disabled={!selectedFile || isUploading}
        >
          {isUploading
            ? "Creating Concept Graph..."
            : "Create Concept Graph"}
        </button>

        <p
          className="upload-message"
          role="status"
          aria-live="polite"
        >
          {message}
        </p>

        {extraction && (
          <section className="extraction-summary">
            <h2>Extraction Summary</h2>

            <p>Pages extracted: {extraction.pageCount}</p>

            <p>
              Characters extracted:{" "}
              {extraction.totalCharacterCount.toLocaleString()}
            </p>

            <p>
              Sentences extracted:{" "}
              {extraction.processedText?.totalSentenceCount ?? 0}
            </p>

            <div className="concepts-preview">
              <h3>Top Concepts</h3>

              {concepts.length > 0 ? (
                <div className="concept-list">
                  {concepts.slice(0, 10).map((concept) => (
                    <div
                      className="concept-item"
                      key={concept.id}
                    >
                      <span className="concept-name">
                        {concept.name}
                      </span>

                      <span className="concept-frequency">
                        {concept.frequency}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p>No concepts were found in this PDF.</p>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;
