# Software Requirements Specification (SRS)
## for Podmitra: Auto-Submitter & Attendance Viewer

### 1. Introduction
#### 1.1 Purpose
This Software Requirements Specification (SRS) document provides a comprehensive overview of the "Podmitra" Chrome Extension. Podmitra is designed to streamline academic workflows for students using the Pod.ai platform. It automates the submission of lab activities, provides a unified subject-wise dashboard for all academic activities (assignments, quizzes, tests), and offers a smart attendance tracking system that calculates the required classes to maintain a 75% threshold. 

#### 1.2 Document Conventions
This document follows the IEEE 830-1998 standard for SRS structuring [1]. Important terms and system states are highlighted in **bold**. API references and technical components are written in `monospace`. Priority of requirements is indicated as High, Medium, or Low.

#### 1.3 Intended Audience and Reading Suggestions
The intended audience for this document includes:
- **Lead Developers & Software Engineers:** For architectural planning and implementation.
- **Quality Assurance (QA) Testers:** For developing test cases and verification.
- **Project Managers & Stakeholders:** For tracking project scope and milestones.

Readers are suggested to begin with Section 2 (Overall Description) to understand the high-level architecture before proceeding to Section 3 for specific functional requirements.

#### 1.4 Project Scope
Podmitra operates as a client-side browser extension compliant with Google Chrome Manifest V3 [2]. It interfaces directly with the Pod.ai REST APIs by extracting authentication tokens via browser cookies [4]. The scope includes fetching and categorizing classroom activities, automating PDF uploads for practicals, and visualizing theory/practical attendance analytics. It does not modify backend databases directly outside of standard authorized API calls.

#### 1.5 Definitions, Acronyms, and Abbreviations
- **SRS:** Software Requirements Specification
- **MV3:** Chrome Extension Manifest Version 3
- **API:** Application Programming Interface
- **RBAC:** Role-Based Access Control
- **DOM:** Document Object Model

#### 1.6 References
1. IEEE Recommended Practice for Software Requirements Specifications (IEEE Std 830-1998) - [Link](https://standards.ieee.org/ieee/830/1423/)
2. Google Chrome Extension Manifest V3 Documentation - [Link](https://developer.chrome.com/docs/extensions/mv3/)
3. MDN Web Docs: Fetch API - [Link](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API)
4. Chrome.cookies API reference - [Link](https://developer.chrome.com/docs/extensions/reference/cookies/)

---

### 2. Overall Description

#### 2.1 Product Perspective
Podmitra is a standalone browser extension that augments the existing user interface and capabilities of the Pod.ai student portal. It acts as a middleware layer residing in the user's browser, intercepting and formatting data provided by the Pod.ai backend for better accessibility and automation.

#### 2.2 Product Functions
- **Automated Submission:** One-click PDF upload for lab assignments.
- **Unified Dashboard:** Subject-wise categorization of activities (Assignments, Labs, Quizzes).
- **Smart Attendance Analytics:** Theory and practical attendance percentages, including a predictive calculator for the 75% mandate.
- **Smart Filtering:** Automatic removal of irrelevant "garbage" activities (e.g., empty recaps).

#### 2.3 User Classes and Characteristics
- **Students (End-Users):** Require an intuitive UI, fast load times, and accurate attendance data to manage their academic standing.
- **Developers/Admins:** Maintain the extension, update API endpoints if Pod.ai changes its structure, and monitor bug reports.

#### 2.4 Operating Environment
- **Operating System:** Any OS supporting Google Chrome or Chromium-based browsers (Windows, macOS, Linux).
- **Hardware:** Standard PC/Laptop capabilities.
- **Browser:** Google Chrome (Version 88+ for Manifest V3 support), Microsoft Edge, Brave.

#### 2.5 Design and Implementation Constraints
- Must comply with strict Content Security Policy (CSP) rules dictated by Chrome MV3.
- Relies on the stability of undocumented Pod.ai APIs; any changes to the backend structure by the institution may require immediate updates to the extension.
- Cannot use remote code execution or external CDNs for scripts (must be bundled locally).

#### 2.6 User Documentation
A standard `README.md` and an inline 'Help/About' section within the extension popup will be provided. A step-by-step installation guide (developer mode) will be available on the GitHub repository.

#### 2.7 Assumptions and Dependencies
- The user is logged into the Pod.ai portal with an active session.
- The structure of the `user_auth_token` cookie remains consistent.
- Pod.ai continues to serve JSON payloads for its classroom and assessment endpoints.

---

### 3. System Features & Functional Requirements

#### 3.1 Feature 1: Automated Lab Submission
- **3.1.1 Description and Priority:** High Priority. Allows users to upload a PDF directly to a practical assignment without navigating deep into the Pod.ai UI.
- **3.1.2 Functional Requirements:**
  - FR-1.1: The system shall convert user-selected PDF files into Base64 or Blob objects for API transmission.
  - FR-1.2: The system shall append required metadata (`activityId`, filename) to a `FormData` object.
  - FR-1.3: The system shall display real-time upload progress and success/failure alerts.

#### 3.2 Feature 2: Subject-Wise Activity Dashboard
- **3.2.1 Description and Priority:** High Priority. Groups pending and completed activities under their respective subjects.
- **3.2.2 Functional Requirements:**
  - FR-2.1: The system shall fetch data from both `/classes/index-list` and `/assessments/index-list` endpoints.
  - FR-2.2: The system shall merge assessments with their parent class to prevent duplicate or orphaned entries.
  - FR-2.3: The system shall filter out non-essential activities based on the `type.name` property.

#### 3.3 Feature 3: Smart Attendance Viewer & Predictor
- **3.3.1 Description and Priority:** High Priority. Displays current attendance and calculates upcoming requirements.
- **3.3.2 Functional Requirements:**
  - FR-3.1: The system shall retrieve attendance data separated by Theory and Practical components for each enrolled subject.
  - FR-3.2: The system shall calculate the percentage of attended classes out of total classes held.
  - FR-3.3: The system shall calculate and display the exact number of consecutive upcoming classes the student must attend to reach a 75% safe threshold.

#### 3.4 Feature 4: Background Authentication (Token Extraction)
- **3.4.1 Description and Priority:** Medium Priority. Seamlessly logs the extension into the API.
- **3.4.2 Functional Requirements:**
  - FR-4.1: The system shall query `chrome.cookies` for the `user_auth_token` on the `pod.ai` domain.
  - FR-4.2: The system shall inject this token as a `Bearer` or `Token` header in all `fetch()` requests.

---

### 4. External Interface Requirements

#### 4.1 User Interfaces
- **Extension Popup:** A modern, minimal UI (`350px` width) with a fixed bottom navigation bar (Activity Tab | Attendance Tab).
- **Color Scheme:** Primary blue (`#4361ee`) for actions, green (`#4CAF50`) for safe status, and red (`#f44336`) for danger/pending status.
- **Typography:** Segoe UI or system default sans-serif for readability.

#### 4.2 Hardware Interfaces
- No specific hardware interfaces required other than a standard mouse/keyboard or touch input for navigating the popup UI.

#### 4.3 Software Interfaces
- **Google Chrome Extension API:** Utilizes `chrome.runtime`, `chrome.cookies`, and `chrome.tabs` APIs.
- **Pod.ai REST API:** Communicates over HTTP/HTTPS to fetch user-specific academic data.

#### 4.4 Communications Interfaces
- **Protocol:** HTTPS (Port 443) for secure communication with Pod.ai servers.
- **Data Format:** JSON for request/response payloads; `multipart/form-data` for PDF uploads.

---

### 5. Non-Functional Requirements

#### 5.1 Performance Requirements
- The extension popup must render within 200ms of the user clicking the icon.
- Background API requests must resolve or timeout within 5000ms.

#### 5.2 Safety Requirements
- In the event of an API failure or network loss, the extension shall gracefully display an error message rather than crashing or freezing the browser.

#### 5.3 Security Requirements
- The authentication token (`user_auth_token`) must never be stored persistently in `localStorage` or `syncStorage`; it must be dynamically fetched from active cookies in memory.
- Cross-Site Scripting (XSS) prevention shall be enforced via strict MV3 CSP guidelines [2].

#### 5.4 Software Quality Attributes
- **Usability:** The interface must be intuitive, requiring zero configuration (no manual token pasting).
- **Reliability:** Data displayed must accurately reflect the official Pod.ai portal.
- **Maintainability:** Codebase must be modular (separation of background tasks and UI logic) for easy updates.

#### 5.5 Compliance Requirements
- The extension must comply with Google Chrome Web Store Developer Program Policies if published.
- Handling of user data must respect institutional privacy guidelines (no data is sent to third-party servers, only back to Pod.ai).

---

### 6. Conclusion
The Podmitra extension is a critical utility for students, bridging the gap between a complex academic portal and efficient daily workflows. By prioritizing automated submissions and actionable attendance insights, this tool significantly reduces administrative overhead for its users.

---

### 7. Verification & Approval

#### 7.1 Deliver for Approval
This SRS document is submitted for review and approval to the project stakeholders. Further development of the Subject-wise dashboard and API integrations will proceed based on these documented specifications.

#### 7.2 Sign-off Table

| Stakeholder Role | Name | Signature | Date |
| :--- | :--- | :--- | :--- |
| Project Manager / Lead | Ayush Patidar | ____________ | 03 Sept 2026 |
| Lead Developer | Antigravity AI | ____________ | 03 Sept 2026 |
| Quality Assurance | End-User Testing Team | ____________ | 03 Sept 2026 |
