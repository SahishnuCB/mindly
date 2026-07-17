import "./App.css";
import Network from "./components/Network";
import { FaArrowUpFromBracket } from "react-icons/fa6";

function App() {
  return (
    <div className="screen">
      <Network />

      <div className="content">

        <h1>
          Turn any PDF into a
          <span> concept graph</span>
        </h1>

        <p className="subtitle">
         Turn textbooks, notes, and research papers into connected concepts for faster learning.
        </p>

        <div className="upload-box">

          <div className="upload-icon">
            <FaArrowUpFromBracket />
          </div>

          <h2>Drop a PDF or click to browse</h2>

          <p>Supports .pdf up to 10 MB</p>

        </div>

      </div>
    </div>
  );
}

export default App;