# Pod Companion Extension (Podmitra)

All-in-one Google Chrome Extension (Manifest V3) for Pod.ai: Real-Time Attendance Tracker, Multi-Format Document Converter, Under-10MB PDF Compressor, and Automated In-Page Lab Submitter.

---

## 1. Project Overview

Students using the Pod.ai academic portal frequently face three repetitive friction points:
1. Attendance tracking across multiple lecture cohorts requires manually opening each classroom and calculating attendance shortages manually.
2. Lab assignment submissions enforce a strict 10 MB upload ceiling and reject non-PDF formats (such as direct mobile camera photos or Word documents).
3. The web portal requires multiple navigation clicks (opening classroom, locating activity, finding the Submission tab, opening the upload modal, uploading, and clicking Submit).

**Pod Companion Extension** solves all these issues entirely on the client side without storing passwords or routing traffic through third-party servers.

---

## 2. Key Features

### A. Real-Time Attendance Intelligence
- Displays subject-wise attended classes, total classes, and current percentage.
- Categorizes status:
  - **Safe**: Attendance at or above 75%.
  - **At-Risk**: Calculates the exact number of consecutive classes required to reach the mandatory 75% threshold.

### B. Universal Multi-Format Converter
- Accepts multiple files at once:
  - Mobile camera photos / images (`.jpg`, `.jpeg`, `.png`, `.webp`)
  - Word documents (`.docx`)
  - Text files (`.txt`)
  - Existing PDF documents (`.pdf`)
- Automatically converts and merges all selected files into a single unified PDF document.

### C. Client-Side Heavy PDF Compressor (< 10 MB)
- If the generated or selected PDF exceeds the 10 MB server limit, an in-memory multi-pass canvas compression engine dynamically scales and optimizes image resolution and JPEG quality.
- Guarantees the output file stays strictly under 10 MB before submission.
- Zero server-side processing: all conversions happen locally inside your browser memory using `pdf.js` and `pdf-lib`.

### D. Instant Cache Loading (0ms Startup)
- Classrooms and activities are cached locally in `chrome.storage.local`.
- When opening the popup, assignments load instantly with zero waiting time.
- A non-blocking background process verifies updates across active subjects in parallel using `Promise.all`.

### E. Human-Like In-Page Auto-Submitter
- Solves server-side 405/session validation errors by automating the real browser interface.
- Automatically navigates to the target assignment page.
- Finds and switches to the **Submission** tab automatically.
- Attaches the prepared PDF to the file input via `DataTransfer`.
- Monitors the upload progress until it reaches 100% and clicks the **Submit** button automatically.

### F. Local PDF Download Option
- Provides a dedicated **Download PDF** button so users can save the converted and compressed PDF locally to their machine before or after submission.

---

## 3. What the Extension Does vs. Does Not Do

| What It Does | What It Does NOT Do |
| :--- | :--- |
| Reads existing logged-in session cookies (`user_auth_token`) via Chrome APIs | Does NOT ask for or store student usernames or passwords |
| Processes and compresses all documents locally inside your browser | Does NOT upload files to any external proxy or third-party servers |
| Submits files directly to official Pod.ai endpoints and Cloudflare R2 | Does NOT bypass attendance or tamper with academic grades |
| Automatically navigates and clicks the Submission tab like a user | Does NOT alter college database records directly |

---

## 4. Installation and Setup Guide

Follow these steps to install and run the extension on your computer.

### Prerequisites
- Google Chrome, Microsoft Edge, Brave, or any Chromium-based desktop browser.
- An active student login on your college Pod.ai portal (e.g., `medicaps.pod.ai`).

---

### Step 1: Download or Clone the Repository

#### Option A: Using Git (Recommended)
Open your terminal (PowerShell or Command Prompt) and run:
```bash
git clone https://github.com/Ayushpatidar08/pod-companion-extension.git
```

#### Option B: Download as ZIP
1. Go to the GitHub repository page: `https://github.com/Ayushpatidar08/pod-companion-extension`
2. Click the green **Code** button and select **Download ZIP**.
3. Extract the downloaded ZIP file to a folder on your computer (for example: `D:\pod-companion-extension`).

---

### Step 2: Load the Extension into Google Chrome

1. Open Google Chrome and enter this address in the URL bar:
   ```text
   chrome://extensions/
   ```
2. Enable **Developer mode** by toggling the switch in the top-right corner.
3. Click the **Load unpacked** button in the top-left corner.
4. Select the project folder (the folder containing `manifest.json`, e.g., `d:\pod-auto-submit-extension` or your cloned folder).
5. The extension card titled **Pod Auto-Submit** will now appear in your extensions list.
6. Click the Extensions (puzzle piece) icon on the top-right toolbar of Chrome and pin the extension for quick access.

---

## 5. User Workflow (How to Use)

### Checking Attendance
1. Ensure you are logged into your Pod.ai portal in Chrome.
2. Click the extension icon in your toolbar.
3. Click the **Attendance** tab at the bottom.
4. View your subject-wise percentages and required classes calculation. Click **Refresh Attendance** if needed.

### Submitting a Lab Assignment or Project
1. Open the extension popup and stay on the **Activity** tab.
2. Select your subject and assignment from the dropdown list.
   - Activities marked `[Pending]` need submission.
   - Activities marked `[Submitted]` are already completed.
3. In the upload area, click **Select Files** or drag and drop your files:
   - You can drop multiple lab photos, Word document (`.docx`), text notes, or existing PDFs.
4. The extension automatically:
   - Merges all inputs into one PDF.
   - Checks the file size and compresses it under 10 MB if required.
   - Enables the **Download PDF** button if you want to keep a local copy.
5. Click **Upload to Pod.ai**:
   - The extension opens the exact assignment portal page in your browser.
   - The script switches to the **Submission** tab automatically.
   - The file is attached, uploaded to Cloudflare storage, and the **Submit** button is clicked automatically.
   - A confirmation banner appears confirming completion.

---

## 6. Project Structure

```text
pod-companion-extension/
├── manifest.json       # Chrome Extension Manifest V3 configuration
├── popup.html          # Extension popup user interface
├── popup.css           # Styling for popup and tabs
├── popup.js            # UI logic, caching, multi-format merger & compression
├── content.js          # In-page DOM automation script for Pod.ai portal
├── background.js       # Background service worker, cookie handling & API proxy
├── libs/               # Local vendored client libraries (MV3 CSP compliant)
│   ├── browser-image-compression.js
│   ├── jspdf.umd.min.js
│   ├── mammoth.browser.min.js
│   ├── pdf-lib.min.js
│   ├── pdf.min.js
│   └── pdf.worker.min.js
└── README.md           # Documentation and setup guide
```

---

## 7. Troubleshooting

- **No subjects found / Auth error:**  
  Make sure you are logged in to `medicaps.pod.ai` on the same Chrome browser profile. Then click **Refresh Labs**.
- **Extension changes not updating:**  
  Go to `chrome://extensions/` and click the circular **Reload** icon on the extension card.
- **Large file taking time to process:**  
  When selecting high-resolution camera photos, client-side canvas re-encoding may take 3 to 5 seconds to ensure the file stays under 10 MB. Wait for the green progress bar before clicking submit.

---

## 8. License & Author

- **Developer:** Ayush Patidar (`Ayushpatidar08`)
- **Institution:** Medi-Caps University
- **License:** MIT License. Free for academic and educational usage.
