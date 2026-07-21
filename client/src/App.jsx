import { useRef, useState } from "react";
import "./App.css";
import Network from "./components/Network";
import { FaArrowUpFromBracket } from "react-icons/fa6";
import { uploadPdf } from "./services/api";
import Graph from "./components/Graph";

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

  
  return <Graph />;
}

export default App;