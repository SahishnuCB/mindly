const API_BASE_URL = "http://localhost:5000/api";

export async function uploadPdf(file) {
    const formData = new FormData();
    formData.append("pdf", file);

    const response = await fetch(`${API_BASE_URL}/upload`, {
        method: "POST",
        body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Failed to upload PDF");
    }

    return data;
}